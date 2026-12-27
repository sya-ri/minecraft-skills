// Compatibility hints for free-text discovery. Keep these separate from the
// validator registry. Neither a selected target nor lint depends on these terms.
import type { DomainIdData } from "./schemas.js";
import type { ValidationTarget } from "./validationLookups.js";

export function mentionsModrinthCompatibility(text: string): boolean {
  return (
    /\b(modrinth|mods?|modpacks?)\b/.test(text) &&
    /\b(compatibility|compatible|common versions?|same versions?|together|work with)\b|互換|共通.*バージョン|一緒に使/.test(
      text,
    )
  );
}

export function mentionsPackMigration(text: string): boolean {
  return (
    /\b(migrat(?:e|es|ed|ing|ion)?|upgrad(?:e|es|ed|ing)|port(?:s|ed|ing)?|version|pack format)\b|移行|アップグレード|バージョン/.test(
      text,
    ) ||
    (/\bfrom\b/.test(text) && /\bto\b/.test(text))
  );
}

export function mentionsPaperPlugin(text: string): boolean {
  return /\bpaper plugins?\b|\bpaper\s*(?:の)?プラグイン/.test(text);
}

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
export function inferValidationTargets(
  query: string,
  text: string,
  domain?: DomainIdData,
): ValidationTarget[] {
  const results: ValidationTarget[] = [];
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
    results.push("datapack");
  }
  const assetCheck =
    packCheck &&
    (resource || (domain === "resourcepack" && !data)) &&
    (!domain || domain === "resourcepack");
  const translations = /\b(?:translations?|locales?|lang)\b|翻訳|言語ファイル/.test(text);
  const png =
    /\bpng\b/.test(text) && !/\b(?:png mcmeta|references?|missing)\b|参照|欠落/.test(text);
  if (assetCheck && translations) {
    results.push("translations");
  }
  if (assetCheck && png) {
    const alpha = /\b(?:alpha|transparent|transparency)\b|透過|透明|アルファ/.test(text);
    results.push(alpha ? "png-alpha" : "png");
  }
  if (assetCheck && !translations && !png && (resource || scopedPack)) {
    results.push("resourcepack");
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
    results.push("paper-jar");
  }
  if (domain) return results;
  if (check && /\bfabric\b/.test(text) && (artifact || /\bfabric mod json\b/.test(text))) {
    results.push("fabric-jar");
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
    results.push("velocity-jar");
  }
  if (
    check &&
    /\bmixins?\b/.test(text) &&
    (/\bmixins? (?:config|configuration|json)\b/.test(text) || /設定|構成/.test(text))
  ) {
    results.push("mixin");
  }
  if (serverProperties) {
    results.push("server-properties");
  }
  if (mentionsAccessList(text, check)) {
    results.push("access-list");
  }
  return results;
}
