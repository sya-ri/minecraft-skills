# TypeScript API

Use `@minecraft-skills/catalog` from a Node.js program when you already have file contents
or want typed results. Use the [CLI](USAGE.md) to scan a directory. Node.js 22.12 or newer
is required.

```sh
pnpm add @minecraft-skills/catalog
```

## Examples

### Look up both formats

```ts
import { getPackFormat } from "@minecraft-skills/catalog";

for (const domain of ["datapack", "resourcepack"] as const) {
  const result = getPackFormat("java", "1.21", domain);
  console.log(domain, result.format);
}
```

For Java 1.21 the two lines end in 48 and 34. When generating metadata for another
release, also read `minor` and `status`. Check the [version table](VERSION_SUPPORT.md#version-table)
for gaps before selecting a target.

### Follow a function reference

This is the [two-file data pack](getting-started.md#data-packs) expressed in memory.
Supply paths relative to the root. The project check can follow references between files.

```ts
import { validateDatapackProject } from "@minecraft-skills/catalog";

const result = validateDatapackProject({
  version: "1.21",
  files: [
    {
      path: "pack.mcmeta",
      content: { pack: { pack_format: 48, description: "Check a function" } },
    },
    { path: "data/demo/function/start.mcfunction", content: "function demo:welcome" },
  ],
});
console.log(result.diagnostics[0]?.code);
```

The output is `missing-datapack-reference`. Add an entry with
`path: "data/demo/function/welcome.mcfunction"` and `content: "say Welcome"` to the
array and run it again. Check `valid`, `validationComplete` and any remaining diagnostics.

For a specific recipe on `main`, include `expectedRecipeResults` with entries such as
`{ recipe: "example:arrows", item: "minecraft:spectral_arrow", count: 4 }`. This compares
the declared output. Test ingredient matching separately.

### Check a resource pack

```ts
import { validateResourcepackProject } from "@minecraft-skills/catalog";

const resourcepackProject = validateResourcepackProject({
  version: "26.2",
  files: [
    {
      path: "assets/example/items/widget.json",
      content: { model: { type: "minecraft:model", model: "example:item/widget" } },
    },
    {
      path: "assets/example/models/item/widget.json",
      content: { parent: "minecraft:item/generated" },
    },
  ],
});
console.log(resourcepackProject.validationIncompleteReasons);
```

The files omit `pack.mcmeta`, so the project is incomplete. Inspect
`unsupportedReferenceKinds` before claiming coverage of a custom asset. To adjust a scan
on `main`, set `limits.maxTextContentCharacters`, `limits.maxContentNodes` or
`limits.maxModelGraphOperations` independently.

### Plan a listener review

```ts
import { getAuthoringPlan } from "@minecraft-skills/catalog";

const plan = getAuthoringPlan({ scenario: "paper-event-listener-review", version: "26.2" });
console.log(plan.domain, plan.scenario.id);
```

Use `plan.preflight` to check version coverage and `plan.evidence` to find the sources.
Verify cancellation and threading on the event type you intend to handle.

## Search inputs

Use `searchAll`, `searchCatalog` or `searchAuthoringScenarios` to match indexed fields.
Use `kind: "community-dataset"` to narrow `searchCatalog` to community sources.
See `searchInputJsonSchemas.catalog` for the accepted `kind` values.
Call validators directly, for example `validatePaperPluginJar({ archive })` for JAR bytes.
For migrations, call `getPackMigrationPlan` with `domain`, `from` and `to`. For Modrinth compatibility,
pass `projects` and any `gameVersion` or `loader` constraints to `resolveModrinthCompatibility`.

CLI filters, MCP schemas and catalog calls share the same ArkType definitions. For example,
`searchInputs.crossSearch.assert(rawInput)` checks the filters for `searchAll` and applies defaults.
`searchInputJsonSchemas.crossSearch` exposes its JSON Schema. Unknown fields, invalid
enum values and wrong types are rejected before the search.

| Schema keys                                                                                                                   | Accepted limit                                |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `authoringScenarios`                                                                                                          | 1–100                                         |
| `catalog`, `crossSearch`                                                                                                      | 1–200                                         |
| `datapackEntries`, `resourcepackAssetFind`, `paperTypes`, `paperMembers`, `registryEntries`, `commands`, `resourcepackModels` | 1–500                                         |
| `resourcepackAssets`                                                                                                          | Numeric slice limit for the asset path index. |

The runtime `paperMembersWithData` schema also accepts the explicit recovery flag. Version
resolution, source coverage, cache rules and file safety checks still apply.

## Authoring and pack lookups

Call `getAuthoringRecipe(id)` for a single procedure. `getAuthoringPlan({ scenario, version })`
returns the scenario's recipes, diagnostics, claim policies and fact surfaces. It includes
`preflight` and `evidence` only when you supply `version`.

`getAuthoringContext` includes preflight, evidence and a domain index of `{ id, title }` entries
(`{ id, claim }` for claim policies). `getAuthoringPreflight` reports version coverage, downloads
and warnings with a compact checklist. Use `getAuthoringChecklist` for each step's tools or
`getSupportMatrix` for the full support table.

Authoring plans, contexts, preflight results and pack migration plans use `schemaVersion: 2`.
Use the format, path and schema changes in a migration plan to choose the checks for your files.

`getPackFormat` requires a third argument of `"datapack"` or `"resourcepack"`. Pass the same
`domain` to `classifyPackFiles` and `getPackFileSchema` when the path alone is ambiguous, such
as a root `pack.mcmeta`. Use `validatePackFilesContent` with `domain` and `files` to check contents.

`resolveDatapackTag({ version, registry, tag, packs })` resolves one tag across a low-to-high
priority pack stack, with bounded membership and provenance. See
[datapack tag resolution](DATAPACK_TAG_RESOLUTION.md) for the input and completeness
contracts for supported Java releases.

### Commands, blocks and entities

`getCommandDetails({ version: "26.3", path: ["execute", "as", "targets"], depth: 1 })`
reads parser properties and redirects at a named argument. It reports truncation and
missing command-tree data. Paths contain node names, so pass `targets` where the command
would take a selector.

`getEntityMetadata({ version, entityId })` returns inherited static accessor indexes, value types,
serializers and source hashes for exactly 26.3, 26.2 or 1.21.11. Fetch `entity-metadata-surface` in
installed packages first. See [entity metadata](ENTITY_METADATA.md) for coverage.
Default values and bit semantics are not established.

`getBlockStateDefinition({ version, blockId, offset?, limit? })` returns official reported block
properties, allowed values, the explicit default state, and a bounded state page. Coverage
is 26.3, 26.2 and 1.21.11. Fetch `block-state-surface` data first in packed installations. Unsupported
versions, absent cached data, and unknown IDs are distinct outcomes.

## Paper API lookups

When the bundled Paper surface reports Javadocs overview-tree coverage, a type-scoped
`searchPaperMembers` call also searches known supertypes. The result reports `searchedTypes` and
`inheritanceCoverage`, while each member keeps its declaring `qualifiedTypeName`.

Paper surfaces remain downloadable rather than included in the npm package. `searchPaperMembers`
is synchronous and read-only. To explicitly allow a missing surface to be cached before searching,
use `await searchPaperMembersWithData({ version: "26.2", type: "JavaPlugin", contains: "onDisable",
fetchMissing: true })`. This downloads only the resolved version's single manifest entry, verifies
its exact byte size and SHA-256, and applies a 30-second download deadline. Without `fetchMissing:
true`, the async helper also stays read-only. Existing data is never refreshed or replaced on lookup
failure, unsupported versions do not fall back, and failed downloads do not produce member facts.
The results remain search-index metadata, not deprecation details or Javadocs behavioral prose.

Use `searchPaperMembers({ version: "26.2", type: "org.bukkit.entity.Player", contains: "teleportAsync" })`
after caching the surface. To fetch the selected declaration's Javadocs, pass the exact
indexed URL as `memberUrl` alongside `version` to `getPaperMemberDetails`. Compare overloads
between releases with `comparePaperApiSurface`.

## Java target inspection

`inspectJavaJarTargets({ archive, targetJavaRelease, previewEnabled? })` inspects JAR bytes
without loading code or extracting files. `validateJavaTargetMetadata({ classes,
classEntriesComplete, multiRelease, targetJavaRelease, previewEnabled? })` shares the target analysis
but treats every input field as caller-supplied evidence. The required Java release is 8–26.
Preview defaults to disabled. Results include standard Multi-Release selection, exact-release
preview constraints, selected target requirements, completeness and bounded per-class diagnostics.
Binary integrity is never inferred from metadata. See [the full contract](JAVA_TARGET_INSPECTION.md).

## JAR inventories

`inspectJarInventoryRecord(archiveName, bytes)` extracts a bounded Fabric, Paper/Bukkit or Velocity
identity/version and hashes a JAR without loading code. `normalizeJarInventory` and
`summarizeJarInventory` accept `{ schemaVersion: 1, scanComplete, records }` metadata.
`compareJarInventories({ left, right })` compares exact platform/ID groups, retaining duplicates,
unknown hashes and incomplete inventory evidence. Caller metadata never grants byte-verification
claims. See [the inventory contract](JAR_INVENTORY.md) for record fields, limits and scope.

## Fabric mod sets

`validateFabricModSet(options)` checks a fixed selection of Fabric schema-v1 metadata against
Loader dependency predicates, aliases, physical environment, and caller-supplied runtime versions.
Its result separates hard failures, soft warnings, and incomplete or nested selection coverage.
See [selected Fabric set validation](FABRIC_MOD_SET.md) for the payload and bounds.

## Plugin and mod archives

`validatePaperPluginJar({ archive })` performs a bounded offline inspection of Paper/Bukkit plugin
JAR bytes. It verifies ZIP central/local structure, selects root `paper-plugin.yml` before
`plugin.yml` like Paper does, checks the active descriptor's CRC and UTF-8/YAML structure, and
correlates declared entry-point classes with exact archive paths.
`validatePaperPluginArchiveMetadata` performs the same active-versus-shadowed descriptor checks
from caller-supplied text and entries without claiming binary integrity. An incomplete entry list
that observes only `plugin.yml` cannot prove it is active, so semantic validation waits until
`paper-plugin.yml` absence is established. A declared class absent
from the plugin JAR produces a warning, not an incompatibility error, because Paper may resolve it
through library or dependency classloaders. Invalid or truncated metadata cannot even prove that
archive-local absence. Syntactically valid `api-version` values outside current known Paper release
identifiers remain unknown rather than being accepted or rejected speculatively. The result keeps
Paper's experimental `paper-plugin.yml`, unknown keys, unchecked class bytecode and resolution,
YAML runtime-parser parity, and unexecuted server loading in `incompleteReasons`. Hard ceilings are
exported as `paperPluginJarValidationLimits`. No network is used.

`validateVelocityPluginJar({ archive })` performs bounded binary inspection of a Velocity plugin
JAR. It verifies ZIP central/local structure, descriptor and entrypoint CRC, fatal UTF-8 JSON,
current descriptor structure and IDs, the exact main-class path, bounded classfile identity and Java
target, and runtime-visible `@Plugin` evidence. `validateVelocityPluginArchiveMetadata` accepts
descriptor JSON plus caller-supplied entries and cannot claim any binary, CRC, classfile, Java
target, or annotation proof. Text descriptors reject duplicate object keys before JSON parsing.
Parsed descriptor objects cannot retain that source-level evidence and report it as incomplete.
Both functions leave dependency satisfaction, complete bytecode/JVM
linkage, exact Gson runtime coercion, classpath and Velocity API compatibility, Guice
construction/injection, actual Velocity loading, runtime behavior, and security unverified.
Annotation absence or mismatch is evidence, not proof of loader rejection. Fixed ceilings are
exported as `velocityPluginJarValidationLimits`. Runtime targets start at the current Velocity 4
Java 25 floor, and older Velocity lines are not modeled.

`validateMixinConfig` is a pure bounded preflight for raw Mixin config JSON text or parsed JSON
objects plus optional logical entry paths from one supplied archive. Raw text retains duplicate-key
source evidence. A complete entry list is complete only for that archive. Missing local entries are
unknown because dependencies, the runtime classpath, and plugin-generated mixins are not inspected.
The function does not inspect class bytecode, targets, injections, mappings, or launcher behavior.
See [Mixin configuration validation](MIXIN_CONFIG_VALIDATION.md) for the pinned Mixin and
Gson sources, evidence levels, bounds, and non-goals.

`validateFabricMod` checks bounded structural rules for current `fabric.mod.json` schema v1 data.
Without `archiveEntries` it proves metadata structure only. Caller-supplied entries additionally
check archive paths and referenced-file presence. `validateFabricModJar` adds bounded inspection of
the actual ZIP bytes and reports binary evidence. Neither API validates dependency predicates or
satisfaction, entrypoint classes or runtime loading, mixin/access-widener syntax, nested JAR
metadata, or icon pixels.

### Blockbench projects

`inspectBlockbenchProject` is a pure, bounded inspector for raw `.bbmodel` JSON text or a safe
structured object. It reports format metadata and exact case-sensitive animation/group name
evidence. Raw text also reports duplicate-key evidence. Requested absence is `missing` only when
the relevant collection in an audited core layout was completely scanned. Newer versions, `<lz>`
compression, custom/plugin formats, unsupported shapes, and limit exhaustion return `unknown`
instead of claiming invalidity or absence.

The inspector follows the official
[Blockbench `.bbmodel` documentation](https://www.blockbench.net/wiki/docs/bbmodel/) and a pinned
[Blockbench 5.1.6 format implementation](https://github.com/JannisX11/blockbench/blob/47e633e4a1338f957ee7baa0acbcf54da11e77df/js/formats/bbmodel.js). It does not validate runtime
animations/keyframes, textures, rendering/export, plugin semantics, or ModelEngine compatibility.
A group named `seat` has no special meaning in this result.

## Fabric API lookups

`searchFabricApiMembers({ gameVersion, ... })` returns exact Fabric API artifact identity plus
archive-relative member selectors. Pass one result's `fabricApiVersion`, `javadocPath`, and raw
`javadocFragment` to `getFabricApiMemberDetails` to extract bounded documentation from that same
SHA-256-verified official fat Javadoc. The lookup rejects artifact drift and reports unavailable or
truncated fields. Documentation text is not an inferred runtime or lifecycle guarantee.

`getFabricToolchainCompatibility` reports the maintained `mappingMode`, `mappingsRequired`, and
`loomPluginId` policy alongside live Fabric Meta candidates. Minecraft 26.1 and newer use the
officially documented unobfuscated, no-remap Loom mode, including weekly snapshot IDs from
`26w14a` onward. Earlier `26w` IDs report an `unknown` mapping policy with no asserted mappings
requirement or Loom plugin. `recommendedLoader` remains available when Fabric Meta has no Yarn
entries or its supplemental no-remap mapping endpoints fail or exceed the lookup deadline. The legacy
`recommended` field continues to represent a complete Loader, Intermediary, and Yarn tuple for
older mapped versions.

`searchFabricApiTypes` and `searchFabricApiMembers` resolve the highest numeric Fabric API release
with an exact `+gameVersion` Maven suffix and search `net.fabricmc.fabric.api` and its
dot-delimited subpackages, including rendering, networking, and GameTest. `gameVersion` is required.
No latest/nearest game version is guessed. Optional `fabricApiVersion` selects an exact listed
artifact with that game suffix (CLI: `--fabric-api-version`). Omission selects the highest match.
Member details keep using the copied artifact even if a newer release appears. `query` is case-insensitive substring matching across
names, owners, labels, and decoded
Javadoc URL signatures as applicable. `packagePrefix` has dot-delimited package boundaries.
Member `type` is an exact simple/nested or qualified declaring type. `limit` is 1–200 (default 50)
and `timeoutMs` is 100–60,000 (default 15,000) across all fixed official requests.

The selected aggregate POM and SHA-256-verified fat Javadoc archive provide provenance. Results
include source URLs, exact artifact/module coordinates, checksum, retrieval time, coverage, and
archive-relative Javadoc paths. `signature` decodes the index's `u` fragment if present, otherwise
retains `l`. `signatureSource` identifies which. It is not a full Java declaration: return types,
generic bounds, parameter names, inherited members, Java visibility, deprecation, behavior, and
Mojang client APIs are not inferred. `modules` contains all aggregate POM dependencies in the
`net.fabricmc.fabric-api` group. `renderingModules` retains the rendering-related subset. Either
array may be empty. Neither attributes individual symbols to modules. Fabric implementation and
Loader packages are excluded. No prose, binary bytes, or disk cache is returned.

`FabricApiModule`, `FabricApiType`, and `FabricApiMember` are the general public types. The previous
`FabricApiRenderingModule`, `FabricApiRenderingType`, and `FabricApiRenderingMember` names remain
compatible aliases. `fabricApiRenderingPackagePrefixes` retains the original two rendering roots
for callers that want to restrict searches, while `fabricApiPackagePrefixes` describes the expanded
default scope. Existing input fields and `schemaVersion: 1` are retained. See
[source boundaries](SOURCE_STRATEGY.md#fabric-api-surface).

## Images and profiles

`validateResourcepackPng` validates complete bytes against the
[W3C PNG specification](https://www.w3.org/TR/png-3/) with bounded signature, chunk framing, IHDR,
method, ordering, and CRC checks. It does not decompress IDAT, validate rendered pixels, interpret
APNG or animation `.mcmeta` semantics, or require square, power-of-two, or fixed-size `pack.png`
dimensions. `validationComplete` and `exceededLimits` distinguish a completed structural result
from an input or scan that stopped at a safety boundary. Project validation applies the same checks
when a `.png` file supplies complete `Uint8Array` content and reports omitted content explicitly.

`inspectResourcepackPngAlphaBounds` reuses that CRC-verified structure walk, then boundedly inflates
and unfilters the static image for every legal PNG color-type/bit-depth combination and Adam7. It
defines content only as alpha other than zero and returns counts, zero-based half-open content
bounds, transparent margins, and caller policy. It does not crop, rewrite, render, or return paths,
pixels, or RGB samples. Empty images are valid facts unless the caller requests `nonEmpty`. An
expected filtered byte count above `maxInflatedBytes` leaves structural validation intact and makes
pixel inspection explicitly indeterminate.

`validatePlayerSkinLayout` accepts only structured dimensions and optional source rectangles. It
recognizes current 64x64 and legacy 64x32 Java skins, returns normalized 64x64 layout evidence, and
checks canonical zero-based half-open base-face `(8,8,8,8)` and hat `(40,8,8,8)` rectangles. It
does not accept image bytes or identity data and does not infer slim/wide from pixels. PNG structure,
IDAT, pixels, alpha/conversion results, display scaling, filtering, blending, clipping, and scissor
state are not checked by this API.

`inspectJavaPlayerTextureBytes` snapshots at most one MiB of direct `Uint8Array` or `Buffer` input,
records its SHA-256, applies bounded PNG structure validation, and applies player-layout validation
only for `skin`. `downloadJavaPlayerTexture` adds a fixed five-second request/body boundary for the
internally constructed `https://textures.minecraft.net/texture/<64-lowercase-hex>` URL. Redirects,
non-200 responses, non-PNG content, non-identity encoding, oversized bodies, hostile chunks, and
excess chunk counts are closed outcomes. Successful Catalog results retain bounded bytes for API
callers. The CLI deliberately omits them from JSON. The requested reference hash is not required to
equal the downloaded SHA-256 and neither value proves profile signatures, provenance, account or
texture ownership, freshness, licensing, rendered pixels, or cape/elytra layout.

`lookupJavaPlayerProfileByName` and `getVerifiedJavaPlayerTextures` use only fixed Mojang service
URLs and send the supplied name or UUID to those services. They accept an injected fetch function
for deterministic testing, but no caller endpoint, headers, request body, or cache path. They write
no disk cache or application log. Pure normalization, session inspection, and signature helpers are
also exported for offline validation of already-supplied data.

The exact paths, schemas, and SHA1withRSA compatibility behavior are pinned to the official
Minecraft 26.2 Authlib 9.0.75 artifact and are version-specific, undocumented service behavior. A
`verified` result proves only the textures-property signature and session/payload UUID-name binding.
The 64-hex references are extracted from verified signed metadata. Canonical HTTPS URLs are derived
by placing those references into the fixed official URL shape and are not themselves signed
strings. Neither API claims that a reference proves PNG bytes, a content digest, current skin
selection, ownership, or licensing. `getVerifiedJavaPlayerTextures` does not download images. Use
the separate `downloadJavaPlayerTexture` API or CLI
[`player-texture download`](USAGE.md#player-textures) command when bytes are needed. Layout
inspection and face cropping remain separate operations.

## Modrinth packs

`validateModrinthPack` is a pure, offline validator for parsed index JSON plus optional archive
entry metadata. `validateModrinthPackArchive` accepts local `.mrpack` bytes. Neither function
downloads or resolves files listed by the pack. Validation follows the
[official Modrinth pack format](https://support.modrinth.com/en/articles/8802351-modrinth-modpack-format-mrpack).

The result reports `validationStrength` as `none` (index only), `metadata` (caller-supplied archive
metadata), or `binary` (the archive bytes were inspected). Binary inspection verifies ZIP central
and local headers, extra-field record bounds, flags, compression, bounded expansion, expanded
sizes, CRC-32, entry overlap, and Unix regular-file/directory markers according to the
[PKWARE ZIP APPNOTE](https://support.pkware.com/pkzip/appnote). It rejects symlinks and other
special files, malformed extra fields, and Unicode Path extras that could expose a name other than
the validated ZIP entry name.

Default limits are 512 MiB of archive input, 25,000 entries, a 16 MiB index, 512 MiB per expanded
entry, 4 GiB total expanded data, a 200:1 compression ratio, and 200 retained diagnostics. Lower
individual values through `limits`. Totals still include diagnostics omitted from the bounded
result array. Download URLs default to Modrinth's four documented hosts (`cdn.modrinth.com`,
`github.com`, `raw.githubusercontent.com`, and `gitlab.com`). `additionalDownloadHosts` explicitly
allows exact extra hosts and emits a warning for every non-official URL.

Portable paths are capped at 4,096 characters, URLs at 8,192 characters, downloads at 64 per file,
and explicit additional hosts at 64 so object-form Catalog/MCP inputs remain bounded too.

## Server properties and logs

`validateServerProperties` is a pure offline validator for one text payload. It follows
[`java.util.Properties.load(Reader)`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Properties.html#load(java.io.Reader))
logical-line, separator, continuation, and escape behavior,
then checks duplicate last-wins semantics, conservative stable scalar types, and only correlations
provable within the file. The API caps UTF-8 bytes, physical/logical lines and lengths,
continuations, entries, decoded key/value lengths, unknown-key evidence, and diagnostics. Limit
overrides may only lower the published ceilings. No values are retained in the result. Passwords,
seeds, URL credentials/query strings, and token-like values are classified before parsed records
are retained for duplicate resolution or diagnostics.
Because no generated target-version default set or runtime reader is bundled, recognized keys do
not prove version membership and `validationComplete` remains false.

`analyzeMinecraftLog` is a pure bounded parser for Minecraft Java log text, Java stack traces, and
crash reports. It separates primary cause and suppressed branches, records only explicit
platform/version and mod/plugin statements, and never infers ownership from Java package names.
Minecraft versions include explicit Fabric `Loading Minecraft … with Fabric Loader …` and
dedicated or integrated server startup statements. `platforms` retains the first line for each
distinct platform/version pair. Bounded `events` retains the individual structured log messages.
These statements do not establish startup completion, test coverage, or runtime compatibility.
UTC ISO timestamps at the start of a line, optionally preceded by tab-separated CI job and step
labels, and a leading `##[error]` payload marker are removed before parsing. Payload indentation and
original line numbers are preserved. Job or step changes end the current exception chain. Prefixes count
against input and line limits. This accepts wrapped runtime evidence, without interpreting Gradle
task output, test summaries, thread dumps, or native VM reports as Minecraft exception chains.
All limits may be lowered but not raised. Credentials, IP addresses, absolute paths, ANSI/OSC and
unsafe Unicode controls are sanitized before values are retained or deduplicated. No raw input
line is returned. `mixinFailures` contains bounded facts only when explicit Mixin exception
messages state that a shadow or injection target was not found, an injection check failed, a class
from a defined mixin package was loaded directly, or a mixin contains a non-private static member.
The categories do not assign blame or validate mappings, refmaps, configuration, target bytecode,
fixes, or runtime compatibility. `noRefmapReported: false` means only that the same exception
message did not contain the recognized no-refmap statement. It does not prove that a refmap was
loaded or correct. Category-specific evidence fields are null when the message does not state them.
Counts that cannot be represented as safe integers are also null. `mixinFailureTotal`, retained and
omitted counts, `maxMixinFailures`, and `exceededLimits` expose truncation explicitly.
It also groups explicit `NoClassDefFoundError` and
`ClassNotFoundException` symbols within each exception chain. Slash and dot symbol forms normalize
to one dotted value. `initialization-failed` requires explicit `Could not initialize class` wording.
The result does not infer dependencies, classpaths, JAR contents, shading, ownership, fixes, or root
causes. `classLoadingFailureTotal`, retained and omitted counts, `maxClassLoadingFailures`, and
`exceededLimits` expose truncation explicitly.

## Performance Time-Series Analysis

`analyzeMinecraftPerformance(input, limits?)` is a deterministic, offline pure function for
normalized Minecraft performance observations:

```ts
import { analyzeMinecraftPerformance } from "@minecraft-skills/catalog";

const performance = analyzeMinecraftPerformance({
  samples: [
    { timestamp: "2026-08-25T00:00:00.000Z", tps: 20, mspt: 41.5 },
    { timestamp: "2026-08-25T00:01:00.000Z", tps: 19.7, mspt: 48.2 },
  ],
  expectedIntervalSeconds: 60,
});
```

The fixed series are TPS, MSPT, CPU percent, heap used bytes, loaded chunks, entities, players, and
GC pause milliseconds. Samples require strictly increasing canonical UTC timestamps and finite,
non-negative values. The API accepts no identity, UUID, coordinate, host, or metric-source label.
Only the [Paper-documented](https://docs.papermc.io/paper/reference/commands/) 20 TPS target and 50
ms tick budget are defaults. Every other threshold is caller-supplied.

Results include coverage, min/p50/p95/max, bounded violation intervals, trends, optional
before/after summaries, and exact-row MSPT associations when at least ten aligned observations are
non-constant. Missing values are not interpolated. Associations, deltas, and trends are descriptive
candidate evidence, never causal or statistically significant conclusions. Threshold violations
only recommend a scoped spark profile using Paper's
[profiling guidance](https://docs.papermc.io/paper/profiling/).

The default ceilings are 4 MiB of UTF-8 and 4,194,304 UTF-16 code units for normalized input,
10,000 samples, a 366-day window, 500 retained diagnostics, eight series, and 100 retained intervals
per series. Limits may
only be lowered. Inputs must be plain, dense data structures without proxies, accessors, symbols,
sparse entries, or extra fields. Because this API receives an already-parsed object, it cannot
detect duplicate keys that existed in source JSON. Use the file CLI when source-level uniqueness
must be checked.

## Data files and cache

For raw data, install `@minecraft-skills/data`. Use `readDataJson` for JSON and
`readDataText` for text. For example, `readDataText("skills/minecraft-datapacks/SKILL.md")`
reads the bundled instructions. To copy the complete folder, use
[`skill write`](agents.md#install-a-skill).

`java/registry-entries/<version>.tsv` uses the stable columns `registry_id`, `entry_id`, and
`entry_protocol_id`. A blank protocol column means the official generated report did not record
one. The companion server report summary distinguishes indexed registries, known but unindexed
registries, and versions where an official registry report was unavailable.

Downloaded data is cached under the platform cache directory for the manifest data version. Set
`MINECRAFT_SKILLS_CACHE_DIR` to override that location.
`fetchData` bounds every downloaded entry by its manifest byte size and verifies exact size and
SHA-256 before writing it. Its optional `timeoutMs` (1–120000) bounds each entry's request and body
consumption. Existing callers do not acquire an implicit deadline.
External resource pack asset references are cached under `minecraft-assets/<version>` in the same
cache root.
`scanCachedMojangServerJarText` reads a cached server jar from disk once, validates ZIP metadata and
entry checksums, extracts selected text entries in one bounded batch, and applies entry-count,
per-entry, and total-byte limits. For modern Mojang bundler jars, `META-INF/versions.list` selects the
exact versioned nested server payload and its declared SHA-256 is verified before entries are listed
or read. Exact text reads are limited to 2 MiB. `cleanMojangServerJar` removes one stale cache entry.

`openZipArchive`, `listZipEntries`, `readZipEntry`, and `readZipEntries` expose the same bounded ZIP
reader for higher-level artifact validators. It rejects ZIP64, encrypted or unsupported flags,
duplicate names, inconsistent central/local metadata, overlapping records, malformed data
descriptors, oversized names, unsupported compression, and CRC/expanded-size mismatches. Only
requested entries are expanded. Callers must apply concern-specific archive, entry-count, and
expanded-byte ceilings before reading untrusted content.

## Coverage

Primary support starts at Java Edition 1.13 and includes Java data packs, Java resource packs, and
Paper-first plugins. The package treats unknown fields as gaps instead of inferred facts.

`getSourcePolicy()` returns source priorities, usage limits and recommended community datasets.
Use `listSourceTiers()` or `listCommunityDatasets()` for one list and
`getEvidenceBundle({ domain, version })` for version-specific sources.
Minecraft Wiki is human-only background. AI workflows should not fetch, crawl, summarize or cite Wiki pages.
