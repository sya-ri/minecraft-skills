import { discoveryVocabulary } from "./discoveryVocabulary.js";
import type { DomainIdData } from "./schemas.js";
import { scanValidationIdentifiers, type ValidationTarget } from "./validationLookups.js";

export function normalizeSearchText(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Preserve technical punctuation until filenames are identified. Word boundaries
// also occur without spaces, for example between a filename and a particle.
let segmenter: Intl.Segmenter | undefined;
export function separateWords(value: string): string {
  if (/^\p{ASCII}*$/u.test(value)) return value;
  segmenter ??= new Intl.Segmenter("und", { granularity: "word" });
  let result = "";
  let word = false;
  for (const { segment, isWordLike } of segmenter.segment(value)) {
    if (word && isWordLike) result += " ";
    result += segment;
    word = Boolean(isWordLike);
  }
  return result;
}

type Hint = keyof typeof discoveryVocabulary;
const phrases = new Map<Hint, string[]>();

// Tokenize aliases the same way as the query. Explicit targets and standalone
// descriptors do not need the optional prose vocabulary.
function queryTerms(normalized: string) {
  const words = ` ${normalized} `;
  const has = (...values: string[]) => values.some((value) => words.includes(` ${value} `));
  function hint(key: Hint): boolean {
    if (!normalized) return false;
    let terms = phrases.get(key);
    if (!terms) {
      terms = discoveryVocabulary[key].map((term) => normalizeSearchText(separateWords(term)));
      phrases.set(key, terms);
    }
    return has(...terms);
  }
  return { has, hint };
}

type Terms = ReturnType<typeof queryTerms>;

function addPackTargets(
  targets: Set<ValidationTarget>,
  { has, hint }: Terms,
  server: boolean,
  domain?: DomainIdData,
) {
  const packCheck =
    hint("referenceProblem") ||
    (hint("check") &&
      !hint("research") &&
      (!(hint("version") || has("support")) ||
        hint("file") ||
        hint("project") ||
        hint("reference")));
  if (!packCheck || domain === "paper-plugin") return;

  const data =
    hint("datapack") || has("mcfunction", "function tag", "function tags", "advancement parent");
  const resource = hint("resourcepack") && !server;
  const scopedPack = !data && !resource && (hint("pack") || hint("project"));
  if ((!domain && data) || (domain === "datapack" && (data || scopedPack))) targets.add("datapack");

  if (domain === "datapack" || !(resource || (domain === "resourcepack" && !data))) return;
  const png = has("png") && !hint("reference") && !hint("missing");
  if (hint("translations")) targets.add("translations");
  if (png) targets.add(hint("alpha") ? "png-alpha" : "png");
  if (!hint("translations") && !png && (resource || scopedPack)) targets.add("resourcepack");
}

function addArtifactTargets(
  targets: Set<ValidationTarget>,
  { has, hint }: Terms,
  archive: boolean,
  domain?: DomainIdData,
) {
  if (domain && domain !== "paper-plugin") return;
  const jar = archive || has("jar", "jars");
  if (!jar && !hint("check")) return;

  const paper = has("paper", "bukkit", "spigot");
  const scopedPaper =
    domain === "paper-plugin" &&
    !has("velocity", "fabric", "forge", "neoforge", "quilt", "bungeecord");
  if ((jar || hint("artifact")) && ((paper && (jar || hint("plugin"))) || scopedPaper)) {
    targets.add("paper-jar");
  }
  if (domain) return;
  if (has("fabric") && (jar || hint("artifact"))) targets.add("fabric-jar");
  if (!has("velocity") || hint("motion") || hint("dependency")) return;
  if (
    (jar && !paper) ||
    hint("velocityPlugin") ||
    has("velocity artifact", "velocity descriptor", "velocity entrypoint", "velocity classfile")
  ) {
    targets.add("velocity-jar");
  }
}

export function discoveryHints(query: string, domain?: DomainIdData) {
  // A URL may contain words that the segmenter would otherwise split apart.
  const prose = query.replace(/(?:[a-z][a-z0-9+.-]{0,31}:\/\/|\/\/|www\.)[^\s<>"'`]+/gi, " ");
  const { targets, archive, text, recognized, serverKey } = scanValidationIdentifiers(
    separateWords(prose),
    domain,
  );
  const normalized = normalizeSearchText(text);
  const terms = queryTerms(normalized);
  const { has, hint } = terms;
  const context = {
    standalone: recognized && !normalized,
    surroundingText: archive ? `${text} jar` : text,
    datapack: hint("datapack"),
    resourcepack: hint("resourcepack"),
    paperPlugin: hint("paperPlugin"),
    migration: hint("migration") || hint("version") || (has("from") && has("to")),
    modrinth: has("modrinth", "mod", "mods", "modpack", "modpacks") && hint("compatibility"),
    targets,
  };

  // Files in documentation and API requests can be incidental.
  if (!hint("check") && (hint("author") || has("api"))) {
    targets.clear();
    return context;
  }

  const server =
    hint("properties") || targets.has("server-properties") || (serverKey && hint("server"));
  addPackTargets(targets, terms, server, domain);
  addArtifactTargets(targets, terms, archive, domain);
  if (domain) return context;
  if (hint("check") && hint("mixin")) targets.add("mixin");
  if (server && (hint("check") || hint("review") || normalized === "server properties"))
    targets.add("server-properties");
  if (hint("check") && hint("accessList")) targets.add("access-list");
  return context;
}
