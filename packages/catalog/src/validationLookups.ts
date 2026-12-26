import type { DomainIdData } from "./schemas.js";

type ValidationLookup = {
  domain: DomainIdData | "minecraft";
  surface: string;
  kind: string;
  title: string;
  matches: string[];
  lookup: string;
  mcpTool: string;
  reason: string;
};

export function mentionsDatapack(text: string): boolean {
  return /\bdata ?packs?\b|データパック/.test(text);
}

export function mentionsResourcepack(text: string): boolean {
  return /\bresource ?packs?\b|リソースパック|リソパ/.test(text);
}

function mentionsServerProperties(query: string, text: string, check: boolean): boolean {
  if (text === "server properties") return true;
  if (!check && !/\b(parse|review)\b/.test(text)) return false;
  if (/\bserver properties\b|サーバー?の?プロパティ/.test(text)) return true;
  if (/サーバー?のresource-pack\b/i.test(query)) return true;
  return (
    /\b(enable-rcon|online-mode|query\.port|rcon\.(?:password|port)|resource-pack-(?:sha1|id|prompt)|server-port)\b/i.test(
      query,
    ) && /\b(config|configuration|properties|server)\b|サーバ|設定/.test(text)
  );
}

function mentionsAccessList(text: string, check: boolean): boolean {
  const file = text.match(/\b(whitelist json|ops json|banned players json|banned ips json)\b/);
  if (file) return check || file[0] === text;
  return (
    check &&
    /\b(server access list|server allowlist|server whitelist|server operator list|minecraft operator list|player ban list|ip ban list|whitelist file|server ban list file)\b|ホワイトリストの?ファイル/.test(
      text,
    )
  );
}

// Use the original query for literal filenames. Never substitute task text for paths or binary inputs.
export function validationLookups(
  query: string,
  text: string,
  version: string,
  domain?: DomainIdData,
): ValidationLookup[] {
  const results: ValidationLookup[] = [];
  const check =
    /\b(?:check(?:s|ing|ed)?|inspect|lint|audit|verif(?:y|ies|ied|ying|ication)|validat(?:e|es|ed|ing|ion|or)|diagnose|preflight)\b|検査|検証|確認|チェック|診断|監査|バリデーション/.test(
      text,
    );
  const referenceProblem =
    /\b(?:missing|broken|unresolved|cycles?)\b|参照切れ|循環参照|参照漏れ/.test(text);
  // A file mention can also be a request for documentation, API or vanilla data.
  const research =
    /\b(?:vanilla|commands?|api|how to|pack status)\b|バニラ|コマンド|書き方|適用結果|適用状況/.test(
      text,
    );
  const packFact = /\b(?:pack format|version|support)\b|バージョン|対応版/.test(text);
  const packEvidence =
    /\b(?:project|directory|files?|references?|pack mcmeta)\b|プロジェクト|ファイル|参照/.test(
      text,
    );
  const packCheck = referenceProblem || (check && !research && (!packFact || packEvidence));
  const data =
    mentionsDatapack(text) || /\b(mcfunction|function tags?|advancement parent)\b/.test(text);
  const serverProperties = mentionsServerProperties(query, text, check);
  const resource = mentionsResourcepack(
    serverProperties
      ? text.replace(/\bresource pack(?: (?:sha1|id|prompt|property))?\b/g, "")
      : text,
  );
  // pack.mcmeta exists in both pack kinds. A caller-supplied domain resolves the ambiguity.
  const scopedPack =
    !data && !resource && /\b(pack mcmeta|pack|project|directory)\b|パック|プロジェクト/.test(text);
  if (
    packCheck &&
    (!domain || domain === "datapack") &&
    (data || (domain === "datapack" && scopedPack))
  ) {
    results.push({
      domain: "datapack",
      surface: "datapack-project-validator",
      kind: "offline-validator",
      title: "Validate a Java data pack project",
      matches: ["pack.mcmeta", "function and tag references", "advancement parents"],
      lookup: `datapack validate-project ${version} <directory>`,
      mcpTool: "validate_datapack_project",
      reason: "Validate a complete datapack directory, including local and vanilla references.",
    });
  }
  const assetCheck =
    packCheck &&
    (resource || (domain === "resourcepack" && !data)) &&
    (!domain || domain === "resourcepack");
  const translations = /\b(?:translations?|locales?|lang)\b|翻訳|言語ファイル/.test(text);
  const png =
    /\bpng\b/.test(text) && !/\b(?:png mcmeta|references?|missing)\b|参照|欠落/.test(text);
  if (assetCheck && translations) {
    results.push({
      domain: "resourcepack",
      surface: "resourcepack-translation-validator",
      kind: "offline-validator",
      title: "Check resource pack translations",
      matches: ["language files", "missing keys", "placeholder references"],
      lookup: `resourcepack validate-translations ${version} <files...> --pack-root <root> --reference-locale <source> --required-locale <target>`,
      mcpTool: "validate_resourcepack_translations",
      reason:
        "Supply both locales and their language files to check missing keys and placeholders.",
    });
  }
  if (assetCheck && png) {
    const alpha = /\b(?:alpha|transparent|transparency)\b|透過|透明|アルファ/.test(text);
    results.push({
      domain: "resourcepack",
      surface: alpha ? "resourcepack-png-alpha" : "resourcepack-png-validator",
      kind: "offline-validator",
      title: alpha ? "Inspect PNG transparency" : "Check PNG structure",
      matches: alpha ? ["alpha bounds", "transparent margins"] : ["PNG chunks", "CRC"],
      lookup: alpha ? "resourcepack inspect-png-alpha <file>" : "resourcepack validate-png <file>",
      mcpTool: alpha ? "inspect_resourcepack_png_alpha_bounds" : "validate_resourcepack_png",
      reason: alpha
        ? "Measure nonzero-alpha bounds and transparent margins in one static PNG."
        : "Validate the structure and checksums of one complete PNG.",
    });
  }
  if (assetCheck && !translations && !png && (resource || scopedPack)) {
    results.push({
      domain: "resourcepack",
      surface: "resourcepack-project-validator",
      kind: "offline-validator",
      title: "Validate a Java resource pack project",
      matches: ["pack.mcmeta", "blockstate and model references", "textures and sounds"],
      lookup: `resourcepack validate-project ${version} <directory>`,
      mcpTool: "validate_resourcepack_project",
      reason: "Check project metadata and supported asset references without assuming rendering.",
    });
  }
  const artifact =
    /\b(?:jars?|artifacts?|descriptors?|(?:plugin|mod) metadata|classfile|entrypoint)\b|成果物|記述子/.test(
      text,
    );
  const paperPlugin =
    /\b(?:paper|bukkit|spigot)\b/.test(text) && /\bplugins?\b|プラグイン/.test(text);
  const scopedPaper =
    domain === "paper-plugin" &&
    !/\b(?:velocity|fabric|forge|neoforge|quilt|bungeecord)\b/.test(text);
  if (
    check &&
    (!domain || domain === "paper-plugin") &&
    (/(?:^|[^\w.-])(?:paper-)?plugin\.yml\b/i.test(query) ||
      (artifact && (paperPlugin || scopedPaper)))
  ) {
    results.push({
      domain: "paper-plugin",
      surface: "paper-plugin-validator",
      kind: "offline-jar-validator",
      title: "Validate a Paper or Bukkit plugin JAR",
      matches: ["plugin.yml", "paper-plugin.yml", "archive entries"],
      lookup: "plugin paper validate-jar <file.jar>",
      mcpTool: "validate_paper_plugin_jar",
      reason: "Check Paper/Bukkit descriptors and archive entries. Use the CLI for binary JARs.",
    });
  }
  if (domain) return results;
  if (check && /\bfabric\b/.test(text) && (artifact || /\bfabric mod json\b/.test(text))) {
    results.push({
      domain: "minecraft",
      surface: "fabric-mod-validation",
      kind: "offline-artifact-validation",
      title: "Fabric mod metadata and JAR validation",
      matches: ["fabric.mod.json schemaVersion 1", "JAR paths", "referenced files"],
      lookup: "fabric validate-mod <file.jar>",
      mcpTool: "validate_fabric_mod",
      reason: "Check Fabric Loader v1 metadata and file references. Use the CLI for binary JARs.",
    });
  }
  const velocity = text.replace(/\b(?:player|entity|projectile|set|get) velocity\b/g, "");
  const velocityPlugin = /\bvelocity plugins?\b|\bvelocity\s*の?プラグイン/.test(velocity);
  const velocityArtifact = /\bvelocity (?:jar|artifact|descriptor|entrypoint|classfile)\b/.test(
    velocity,
  );
  if (
    check &&
    (velocityArtifact ||
      (velocityPlugin && (artifact || !/\b(?:api|dependency|toolchain)\b|依存/.test(text))))
  ) {
    results.push({
      domain: "minecraft",
      surface: "velocity-plugin-validator",
      kind: "offline-jar-validator",
      title: "Validate a Velocity plugin JAR",
      matches: [
        "velocity-plugin.json",
        "entrypoint class",
        "runtime-visible @Plugin metadata",
        "Java classfile target",
      ],
      lookup: "plugin velocity validate-jar <file.jar>",
      mcpTool: "validate_velocity_plugin_jar",
      reason:
        "Check Velocity descriptors and archive metadata. Use the CLI for JAR and classfile evidence.",
    });
  }
  if (
    check &&
    /\bmixins?\b/.test(text) &&
    (/\bmixins? (?:config|configuration|json)\b/.test(text) || /設定|構成/.test(text))
  ) {
    results.push({
      domain: "minecraft",
      surface: "mixin-config-validator",
      kind: "offline-validator",
      title: "Validate a Mixin configuration",
      matches: ["Mixin config JSON", "optional archive entries"],
      lookup: "minecraft validate-mixin-config <config.json>",
      mcpTool: "validate_mixin_config",
      reason:
        "Check Mixin configuration and optional entry evidence without claiming runtime application.",
    });
  }
  if (serverProperties) {
    results.push({
      domain: "minecraft",
      surface: "server-properties-tools",
      kind: "bounded-validator",
      title: "Validate a Java Edition server.properties file",
      matches: [
        "Java Properties syntax",
        "duplicate last-wins evidence",
        "RCON and resource-pack correlations",
      ],
      lookup: `server validate-properties server.properties --version ${version}`,
      mcpTool: "validate_server_properties",
      reason:
        "Check Java properties syntax, duplicate keys and supported value rules without returning values.",
    });
  }
  if (mentionsAccessList(text, check)) {
    results.push({
      domain: "minecraft",
      surface: "server-access-list-tools",
      kind: "offline-validator",
      title: "Validate vanilla server access-list JSON",
      matches: [
        "whitelist.json and ops.json",
        "banned-players.json and banned-ips.json",
        "privacy-preserving offline validation",
      ],
      lookup:
        "minecraft validate-access-list <file> [--kind whitelist|ops|banned-players|banned-ips]",
      mcpTool: "validate_server_access_list",
      reason:
        "Validate a vanilla server access-list JSON file offline without returning identities or ban text.",
    });
  }
  return results;
}
