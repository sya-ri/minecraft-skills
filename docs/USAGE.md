# CLI reference

Use these commands for files on disk. For structured inputs, see the
[MCP tools](mcp.md) or the [Node.js APIs](#package-apis). To try an example, [check a sample project](getting-started.md)
or [install a skill](agents.md).

This reference follows the repository. See the [changelog](../CHANGELOG.md) for changes
since the last npm release. For a local checkout, run `pnpm build` and substitute
`node packages/cli/dist/cli.mjs` for `minecraft-skills`. The separate
[offline linter](lint.md) supports GitHub Actions annotations and
policies for warnings and incomplete checks.

## Choose an operation

Both data packs and resource packs have a `pack.mcmeta`. Check for `data/` or `assets/`
and specify which part of the project you want to validate. If the only input is
`pack.mcmeta`, ask the author which format they need.

### Check one data pack file

From the pack root, run the command with a relative path.

```sh
minecraft-skills datapack validate-files 26.2 data/example/tags/item/widgets.json
```

For `validate_pack_files`, pass the file contents as well as the path.

```json
{
  "domain": "datapack",
  "version": "26.2",
  "files": [{ "path": "data/example/tags/item/widgets.json", "content": { "values": [] } }]
}
```

If the installed package reports a missing schema, check the [cache](#cache) for that
version. To resolve references across the whole pack, use `datapack validate-project`.

### Check a Paper plugin

Run `minecraft-skills plugin paper validate-jar ./build/libs/example.jar`. For MCP,
`validate_paper_plugin_jar` takes `archiveEntries` with `path` and `size` in bytes,
`archiveEntriesComplete` and the available `pluginYml` or `paperPluginYml` text.
A list of paths omits the binary checks available to the CLI.

### Compare versions or find a file

| CLI after `minecraft-skills`                                                  | MCP tool and arguments                                                                     |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `resourcepack migration-plan 1.21.11 26.2`                                    | `get_pack_migration_plan` with `{"domain":"resourcepack","from":"1.21.11","to":"26.2"}`    |
| `modrinth compatibility sodium iris --loader fabric`                          | `resolve_modrinth_compatibility` with `{"projects":["sodium","iris"],"loader":"fabric"}`   |
| `minecraft search-all items/bundle.json --domain resourcepack --version 26.2` | `search_all` with `{"query":"items/bundle.json","domain":"resourcepack","version":"26.2"}` |

The search domains are `datapack`, `resourcepack` and `paper-plugin`.
Paper commands use the CLI prefix `plugin paper`. For pack formats, migrations and file
validation, select `datapack` or `resourcepack`. The CLI rejects a conflicting `--domain`,
repeated search options and guidance IDs outside the selected group.

Use short indexed terms for search. Whitespace separates terms, and punctuation in IDs,
paths and API names stays intact. Catalog and scenario matches include the fields that matched.
Path, registry and API results require all terms to match the indexed record. Use `domain` or
`kind` where supported to narrow the results.

## CLI

Run `npx minecraft-skills help` for full syntax. For command-specific arguments, append
`--help` to a registered command such as `resourcepack validate-translations`. The examples use `minecraft-skills`
for the executable. Prefix it with `npx` when using the published package without a global
installation. Each group gives the prefix for its command table.

```text
minecraft-skills <group> <subcommand> [arguments] [options]
```

Lookups and checks usually print JSON. Discovery, cache and file-writing commands can print
text or paths. On `main`, `validate-files` exits with status 1 for invalid pack files.
Read the report for any checks skipped because of missing data.

### Command groups

| Group                                               | Use it for                                                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [`minecraft`](#minecraft-versions-and-server-files) | Versions, pack formats, cross-domain search, registries, logs, performance, and server-file validation. |
| [`datapack`](#data-packs)                           | Data pack authoring guidance, commands, schemas, vanilla data, migration, and project validation.       |
| [`resourcepack`](#resource-packs)                   | Resource pack guidance, assets, models, images, audio, translations, migration, and validation.         |
| [`plugin`](#plugins)                                | Paper authoring and API lookup, plus Paper and Velocity plugin JAR preflight.                           |
| [`fabric`](#fabric)                                 | Fabric toolchain lookup, rendering API search, and local mod inspection.                                |
| [`velocity`](#velocity)                             | Current Velocity toolchain lookup.                                                                      |
| [`modrinth`](#modrinth)                             | Public project/version metadata, compatibility intersections, and modpack validation.                   |
| [`server`](#server-properties)                      | Local server configuration validation.                                                                  |
| [`player-profile`](#player-profiles)                | Java profile identity and verified signed texture metadata.                                             |
| [`player-skin`](#skin-layout)                       | Java skin dimensions and face-layout checks.                                                            |
| [`player-texture`](#player-textures)                | Fixed-host texture download by validated 64-hex reference hash.                                         |
| [`blockbench`](#blockbench)                         | Bounded Blockbench project metadata inspection.                                                         |
| [`rcon`](#rcon)                                     | Permission-gated RCON configuration and execution.                                                      |
| [`data`](#data-downloads)                           | Heavy-data manifests, downloads, cache inspection, and coverage.                                        |
| [`skill`](#skill-files)                             | Bundled Agent Skill discovery and export.                                                               |
| [`source`](#data-sources)                           | Source policy, tiers, and structured datasets.                                                          |
| [`domain`](#domains)                                | Supported authoring-domain discovery.                                                                   |
| [`reference`](#references)                          | Bundled reference discovery.                                                                            |
| [`evaluation`](#evaluation-history)                 | Opt-in local MCP request, response, and quality history.                                                |

## Standalone checks

These commands follow `minecraft-skills` directly, without a group prefix.

| Command                                                  | Input and result                                                                                             |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `validate-texture-metadata <input.json>`                 | Check [animation frames](assets.md#check-a-texture-and-its-animation) against the supplied image dimensions. |
| `migrate-legacy-item-model <modelId> <model.json>`       | Preview [item geometry and dispatch rules](migrations.md#convert-a-legacy-item-model).                       |
| `normalize-migration-block-states <input.json>`          | Fill omitted block properties from the supplied report.                                                      |
| `compare-migration-snapshots <before.json> <after.json>` | Compare [keyed observations](migrations.md#compare-world-snapshots) with matching coverage.                  |
| `compare-migration-captures <before.json> <after.json>`  | Compare [decoded PNGs](migrations.md#compare-client-captures) from the same test case.                       |

## Shared authoring commands

The `datapack`, `resourcepack`, and `plugin paper` CLI groups share the same authoring commands.
Replace `<domain>` below with one of those three prefixes. Each group accepts
`scenario-search` as an alias for `search-scenarios`.

The CLI, MCP and catalog return `schemaVersion: 2` for context, preflight, authoring plans
and pack migration plans. Context indexes guidance by `{id, title}` and claim policies by
`{id, claim}`. Use the matching singular command for details. Preflight reports coverage
for the selected version and omits tool references from checklist steps. Use
`minecraft support-matrix` for cross-version availability or `<domain> checklist` for the full steps.

| Subcommand                                                          | Purpose                                                                                                        |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `<domain> context [version]`                                        | Get preflight, evidence and a compact index of guidance for the domain.                                        |
| `<domain> preflight [version]`                                      | Check version support, available data surfaces, downloads, and known gaps before authoring.                    |
| `<domain> evidence [version]`                                       | Get the source policy, relevant files, links, and warnings for a source-backed answer.                         |
| `<domain> search <query>`                                           | Search lightweight catalog entries, optionally narrowed by entry kind.                                         |
| `<domain> search-scenarios <query>`                                 | Match indexed scenario and recipe fields to find a scenario ID for `plan`.                                     |
| `<domain> plan <scenario-id> [version]`                             | Get full recipes, diagnostics, claim policies and fact surfaces. Include a version for preflight and evidence. |
| `<domain> checklists` / `<domain> checklist`                        | List checklists for the domain or get its checklist.                                                           |
| `<domain> recipes` / `<domain> recipe <id>`                         | List authoring workflows or get one workflow.                                                                  |
| `<domain> scenarios` / `<domain> scenario <id>`                     | List realistic task shapes or get one scenario.                                                                |
| `<domain> guardrails` / `<domain> guardrail <id>`                   | List safety constraints or get one guardrail.                                                                  |
| `<domain> diagnostics` / `<domain> diagnostic <id>`                 | List final pass/fail checks or get one diagnostic.                                                             |
| `<domain> fact-surfaces` / `<domain> fact-surface <id>`             | List what machine-verifiable surfaces can prove or get one surface.                                            |
| `<domain> claim-policies` / `<domain> claim-policy <id>`            | List evidence and wording policies or get one policy.                                                          |
| `<domain> output-requirements` / `<domain> output-requirement <id>` | List generated-output checks or get one requirement.                                                           |

```sh
minecraft-skills plugin paper plan paper-event-listener-review 26.2
minecraft-skills plugin paper plan paper-item-delivery-review 1.21.11
```

## Minecraft versions and server files

`minecraft-skills minecraft`

| Subcommand                                                       | Purpose                                                                                                                     |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `latest`                                                         | Print the latest bundled Java release.                                                                                      |
| `list` / `versions`                                              | List bundled Minecraft Java versions.                                                                                       |
| `show <version>`                                                 | Get one version's metadata and domain coverage.                                                                             |
| `compare <from> <to>`                                            | Compare version metadata and support.                                                                                       |
| `support [--domain <domain>]`                                    | List version support entries, optionally narrowed by authoring domain.                                                      |
| `support-matrix`                                                 | Get aliases plus bundled and downloadable data availability.                                                                |
| `pack-formats`                                                   | List known data pack and resource pack formats.                                                                             |
| `pack-format [version] <domain>`                                 | Specify `datapack` or `resourcepack` once, positionally or with `--domain`. The version defaults to `latest`.               |
| `versions-for-pack-format <domain> <format> [minor]`             | Find versions that use a pack format.                                                                                       |
| `vanilla-inventory [version]`                                    | Get the extracted vanilla client/server path inventory.                                                                     |
| `search <query>`                                                 | Search catalog guidance, references, datasets, and support entries.                                                         |
| `search-all <query> [--domain <domain>]`                         | Search indexed catalog records, commands, registries, schemas, paths, models, assets and Paper APIs.                        |
| `registry-entries [version]`                                     | Search official registry entry indexes.                                                                                     |
| `command-details <version> [<node> ...]`                         | Inspect command-tree nodes, parser properties, and redirects. See [command details](#command-details).                      |
| `entity-metadata <version> <entity-id>`                          | Inspect extracted static entity accessor declarations. See [entity metadata](#entity-metadata-declarations).                |
| `block-state <version> <block-id>`                               | Read block properties, default state, and paged state IDs. See [block properties and states](#block-properties-and-states). |
| `compare-registry-entries <from> <to>`                           | Compare indexed entries and protocol IDs between versions.                                                                  |
| `analyze-log <file>`                                             | Structure a Minecraft log, crash report, exception chain, and explicit Mixin/class-loading evidence.                        |
| `inspect-java-targets <jar> --java <release> [--enable-preview]` | Inspect every bounded classfile target and standard Multi-Release selection for supplied Java 8–26.                         |
| `jars inventory <directory>` / `jars diff <left> <right>`        | Collect and compare bounded Fabric, Paper/Bukkit and Velocity archive identities and hashes.                                |
| `analyze-performance <file>`                                     | Summarize a normalized performance time series and observed threshold violations.                                           |
| `validate-access-list <file>`                                    | Validate canonical whitelist, operator, and ban-list JSON without returning private values.                                 |
| `validate-mixin-config <file>`                                   | Preflight a Mixin configuration and optional archive-entry metadata.                                                        |

### Command details

Run `minecraft-skills minecraft command-details 26.3 execute as targets --depth 1` to inspect syntax-tree nodes, using node names rather than player argument values.
Results include parser properties, redirects, and truncation. Fetch `command-tree-surface` if the data is uncached.

### Entity metadata declarations

`minecraft-skills minecraft entity-metadata 26.3 minecraft:armor_stand` returns inherited static accessor indexes, types, and serializer identities.
See [entity metadata](ENTITY_METADATA.md) for supported versions, downloads, and evidence limits. Instance defaults and bit meanings are not established by this lookup.

### Block properties and states

Fetch `block-state-surface` for the target version, then run `minecraft-skills minecraft block-state 26.3 minecraft:oak_stairs --limit 20`.
Use `--offset` for additional states. Results include properties and the default state. State IDs are version-specific and do not establish behavior such as hardness or collision.

### Search coverage

`minecraft search-all` is read-only and offline. A partial result reports `searchComplete: false`, `unavailableSurfaces`, and `gaps`.
Use the supplied fetch guidance to download missing data explicitly and retry. Unsupported versions are not replaced by another version.
`truncated` indicates result limits separately from source availability. An empty partial result does not prove absence, and a complete search does not prove runtime behavior.

See [Performance Time-Series Analysis](#performance-time-series-analysis)
for the input contract and [Mixin Configuration Validation](MIXIN_CONFIG_VALIDATION.md) for that
validator's exact scope.

```sh
minecraft-skills minecraft pack-formats
minecraft-skills minecraft pack-format 26.2 datapack
minecraft-skills minecraft versions-for-pack-format resourcepack 88
minecraft-skills minecraft show 26.2
minecraft-skills minecraft compare 1.20.6 1.21
```

For `minecraft pack-format [version] <domain>`, specify `datapack` or `resourcepack` once,
either as the final argument or with `--domain`. Omitting the version selects `latest`.
For either pack type, `migration-plan <from> <to> [path...]` returns version, path and schema
changes and classifies the supplied paths. The result uses `schemaVersion: 2`.

### Registry changes

```sh
minecraft-skills minecraft registry-entries 26.2 --registry minecraft:item --exact minecraft:stone
minecraft-skills minecraft compare-registry-entries 26.1.2 26.2 --registry minecraft:attribute --prefix minecraft:armor
```

Registry comparisons emit entry and protocol ID changes only for registries indexed in both
versions. `outcome` reports whether the requested scope was fully, partially, or not comparable.
`excludedRegistries` contains bounded per-version coverage statuses. Protocol changes require
numeric IDs in both versions. Null-to-number and number-to-null observations are not classified as
changes.

### Java requirements and JAR inventories

```sh
minecraft-skills minecraft inspect-java-targets ./plugins/example.jar --java 21
minecraft-skills minecraft jars inventory ./plugins
minecraft-skills minecraft jars diff ./before ./after
```

`minecraft inspect-java-targets <jar> --java <release> [--enable-preview]` reads a local regular `.jar`
file up to 64 MiB and inspects classfiles throughout the archive, including shaded helper classes.
It requires an explicit audited Java release from 8 through 26. `--enable-preview` describes the
supplied runtime configuration and does not inspect or alter JVM flags. Standard Multi-Release JAR
selection uses the main manifest and the highest eligible version directory. Preview classes require
their exact release and enabled preview, even when the supplied Java is newer.

JSON distinguishes incompatible targets (`targetCompatible: false`) from unresolved requirements
(`null`), and records per-class selection, bounded diagnostics, byte evidence and scan completeness.
Exit status is 0 only for a complete compatible target scan. Incompatible or incomplete results return
1 with JSON. Invalid arguments and local file errors return 1 with stderr. Symlinks and special files
are refused. Nothing is extracted or executed, and no network requests are made. Nested JARs remain
uninspected and make overall requirements unknown. This does not prove runtime, linkage, dependency
or Minecraft API compatibility. See [inspection details](JAVA_TARGET_INSPECTION.md).

`minecraft jars inventory <directory>` collects direct `.jar` files case-insensitively using stable
bounded reads, SHA-256 hashes and existing Fabric/Paper/Velocity descriptor parsers. Its `inventory`
field is the versioned metadata input for `compare_jar_inventories`. `summary` reports duplicate
platform/ID groups and unknown metadata. `minecraft jars diff <left> <right>` collects both directories
and compares exact platform/ID identities, known hashes, versions and basenames. Missing hashes do
not prove content changes. Incomplete or unidentified opposite inventories do not prove additions
or removals. Both commands are offline, non-recursive and reject links/special files. Limits are
512 JARs, 64 MiB per file and 1 GiB total. Inventory exits 0 only when collection and identities are
complete without duplicates. Diff exits 0 only for complete inventories with no observed differences.
Incomplete/changed results return 1 with JSON. Existing `fabric mods inventory` and `fabric mods diff`
retain their output formats, exact lowercase `.jar` selection and existing limits through the same
directory scanner. See [the contract](JAR_INVENTORY.md).

### Server logs

```sh
minecraft-skills minecraft analyze-log ./logs/latest.log --max-mixin-failures 50
```

`minecraft analyze-log <file>` accepts a regular file or a symlink to a regular file, reads it from
one stable file handle, rejects a size/timestamp change during the read, and requires valid UTF-8.
CI UTC timestamp prefixes and optional tab-separated job/step labels are accepted. Payload
indentation and source line numbers are preserved, and prefixes count against all input limits.
The default ceilings are 2 MiB of UTF-8 input and 2 Mi decoded characters. `--max-input-bytes` and
every analysis option (`--max-characters`, `--max-lines`, `--max-line-characters`, `--max-events`,
`--max-exception-chains`, `--max-mixin-failures`, `--max-class-loading-failures`,
`--max-exception-depth`,
`--max-exception-entries`, `--max-stack-frames`, `--max-platforms`, `--max-artifacts`,
`--max-components`, `--max-text-characters`, and `--max-retained-text-characters`) may lower but
never raise the published Catalog limits. Output distinguishes primary, cause, and suppressed
branches. `deepestCause` follows only the explicit primary `Caused by` chain. Credentials, IP
addresses, absolute paths, ANSI/OSC controls, unsafe controls, bidi overrides, and malformed
Unicode are sanitized before parsing or retention. JAR, mod, and plugin labels remain evidence,
not attribution. `mixinFailures` records bounded facts from five explicit Mixin message shapes:
missing shadow targets, missing injection targets, failed injection checks, direct class loads from
a defined mixin package, and non-private static members. It does not identify responsibility or
validate mappings, refmaps, configuration, target bytecode, fixes, or runtime compatibility.
Explicit `NoClassDefFoundError` and `ClassNotFoundException` symbols are normalized
and grouped only within the same exception chain. They do not establish a dependency, classpath,
JAR content, shading decision, owner, fix, or root cause.

### Performance time-series analysis

`minecraft analyze-performance <file>` accepts a regular, final non-symlink UTF-8 JSON file with
2-10,000 strictly ordered canonical UTC samples. Each sample may contain only `timestamp` and the
normalized `tps`, `mspt`, `cpuPercent`, `heapUsedBytes`, `loadedChunks`, `entities`, `players`, or
`gcPauseMs` metrics. Player names, UUIDs, coordinates, hosts, and source labels are not accepted.

```json
{
  "samples": [
    { "timestamp": "2026-08-25T00:00:00.000Z", "tps": 20, "mspt": 41.5 },
    { "timestamp": "2026-08-25T00:01:00.000Z", "tps": 19.7, "mspt": 48.2 }
  ],
  "expectedIntervalSeconds": 60,
  "thresholds": { "cpuPercent": { "maximum": 85 } }
}
```

Only Paper's [20 TPS target and 50 ms tick budget](https://docs.papermc.io/paper/reference/commands/)
are default thresholds. Other thresholds must be explicit. Output includes missing-data coverage,
min/p50/p95/max, bounded violation intervals, trends, optional before/after summaries, and
exact-timestamp MSPT associations when there are at least ten aligned non-constant observations.
These are descriptive candidate signals, not causal or statistically significant conclusions. A
violation recommends only a scoped spark capture following Paper's
[profiling guidance](https://docs.papermc.io/paper/profiling/).

The CLI checks the 4 MiB UTF-8 byte and 4,194,304 UTF-16-code-unit ceilings before analysis and
rejects path or same-handle identity changes during positioned reads, malformed UTF-8, duplicate
JSON object keys, more than 16 nested containers, or more than `12 * maxSamples + 256` JSON value
nodes before parsing. Invalid or insufficient input and threshold violations exit 1. Only an
analyzed result with no violations exits 0.

### Access lists and Mixin configurations

```sh
minecraft-skills minecraft validate-access-list ./whitelist.json
minecraft-skills minecraft validate-access-list ./custom.json --kind banned-players
minecraft-skills minecraft validate-mixin-config ./example.mixins.json
minecraft-skills minecraft validate-mixin-config ./example.mixins.json --archive-entries ./archive-entries.json --archive-entries-complete true
```

`minecraft validate-access-list` infers the list kind from the four canonical vanilla filenames or
accepts an explicit `--kind whitelist|ops|banned-players|banned-ips`. It rejects symbolic links,
directories, and special files, then verifies a stable regular-file identity around the positioned
bounded read and requires strict UTF-8. Results never contain input identities, addresses, reasons,
sources, or local paths. Validation is offline. It does not resolve player names or verify UUID/IP
ownership.
Pass canonical UTC `--evaluated-at 2026-08-25T00:00:00.000Z` to reproduce ban-expiry
classification. Otherwise, the returned `evaluatedAt` records the instant chosen by the validator.
The check uses canonical serializer output. The server can still load some files that fail
validation because its loaders supply defaults and clamp operator levels.

`minecraft validate-mixin-config` reads one regular UTF-8 configuration file,
rechecking both the named path and opened descriptor before and after positioned reads. Optional
`--archive-entries` input is a JSON string array of logical paths from one supplied archive.
`--archive-entries-complete` defaults to `false` and cannot be claimed without that array. Raw config
text preserves duplicate-key evidence. Definitive config errors return exit code 1, while warnings
and unknown local-absence evidence remain valid and return 0. The command does not inspect the wider
runtime classpath, bytecode, targets, injection behavior, mappings, or launcher integration. See
[Mixin configuration validation](MIXIN_CONFIG_VALIDATION.md).

## Data packs

`minecraft-skills datapack`

This group also supports every [shared authoring command](#shared-authoring-commands).

| Subcommand                                                                            | Purpose                                                                                                                                                                            |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server-reports [version]`                                                            | Get extracted server report summaries.                                                                                                                                             |
| `schema [version]`                                                                    | Get the downloadable data pack schema surface for a version.                                                                                                                       |
| `search-schema [version]`                                                             | Search observed data pack JSON kinds, paths, and fields.                                                                                                                           |
| `compare-schema <from> <to>`                                                          | Compare observed JSON schema surfaces.                                                                                                                                             |
| `classify-files <path...>`                                                            | Classify paths by version-independent data pack file kind.                                                                                                                         |
| `file-schema [version] <path>`                                                        | Get the best available non-normative schema for a path.                                                                                                                            |
| `validate-files <version> <file...>`                                                  | Validate caller-selected files against available pack schemas.                                                                                                                     |
| `validate-project <version> <directory> [--expect-recipe <recipe>=<item>,<count>]...` | Check a bounded local project, including function command names and supported references. Unrecognized command names leave coverage incomplete. Arguments still need verification. |
| `resolve-tag <version> <registry> <tag> --pack-root <directory>`                      | Resolve an ordered pack stack's tag membership with provenance. Repeat `--pack-root` from lowest to highest priority. See [tag resolution](DATAPACK_TAG_RESOLUTION.md).            |
| `migration-plan <from> <to> [path...]`                                                | Compare formats and vanilla paths. Supply paths for file classifications and schema changes.                                                                                       |
| `find <query>`                                                                        | Search indexed command paths, schema fields and vanilla paths.                                                                                                                     |
| `commands [version]`                                                                  | Search the Brigadier command tree.                                                                                                                                                 |
| `compare-commands <from> <to>`                                                        | Compare command-tree paths between versions.                                                                                                                                       |
| `vanilla-paths [version]`                                                             | Search extracted vanilla data paths.                                                                                                                                               |
| `compare-vanilla-paths <from> <to>`                                                   | Compare vanilla data paths between versions.                                                                                                                                       |

For a requested fixed output, add `--expect-recipe demo:arrows=minecraft:spectral_arrow,4`.
Repeat once per recipe. A missing recipe or a dynamic output fails that expectation.
Test ingredient combinations and actual crafting separately.

### `minecraft-skills datapack vanilla-json`

These commands use official server JAR data cached by minecraft-skills.

| Subcommand             | Purpose                                                           |
| ---------------------- | ----------------------------------------------------------------- |
| `status [version]`     | Inspect the cached server JAR status.                             |
| `fetch [version]`      | Download and verify the official server JAR.                      |
| `clean [version]`      | Remove the selected cached server JAR.                            |
| `files [version]`      | Search JSON paths inside the verified server JAR.                 |
| `get <version> <path>` | Read one bounded vanilla `data/**/*.json` file.                   |
| `search <query>`       | Search parsed keys or primitive values across vanilla JSON files. |

```sh
minecraft-skills datapack vanilla-json fetch 26.2
minecraft-skills datapack vanilla-json search minecraft:diamond --version 26.2 --kind recipe --scope values
minecraft-skills datapack vanilla-json clean 26.2
```

`datapack vanilla-json status|fetch|files|get|search|clean` manages and searches exact vanilla
`data/**/*.json` files from the cached official Mojang server jar. `search` matches parsed JSON keys
or primitive values and reports incomplete scans instead of silently treating resource limits as no
matches. `clean [version]` removes a stale cached server jar.

### Resolve a tag

```sh
minecraft-skills datapack resolve-tag 26.2 minecraft:item example:tools --pack-root ./base-pack --pack-root ./higher-pack
```

`datapack resolve-tag` accepts explicit roots in lowest-to-highest priority order and resolves
one tag across nested entries, optional values and replacements. Incomplete results return a
nonzero exit code. See [tag resolution](DATAPACK_TAG_RESOLUTION.md) for supported versions
and the rules for including cached vanilla data.

### Validate a project

```sh
minecraft-skills datapack validate-project 26.2 ./my-data-pack
```

`datapack validate-project` recursively scans a stable regular local directory tree. It rejects
observed symbolic links and special entries, identity-binds every text-file handle, and aborts when
captured ancestor or entry identities change. Node does not expose openat-style relative directory
traversal, so callers handling a malicious local writer must quiesce the tree while validation runs.
The command validates safe paths, version-correct plural/singular directories, duplicate/case
collisions, root `pack.mcmeta`, version-aware file content, command-position function calls,
function and registry tags, advancement parents, and local tag/advancement cycles. It bounds files,
directory depth, paths, aggregate UTF-8 text, parsed JSON, graph work, and diagnostics. By default,
submitted namespaces are treated as a closed project so missing references fail. Use
`--allow-merged-namespace-dependencies` when another pack or mod may contribute to the same
namespace. Unresolved dependencies then make `validationComplete` false. Schema-unavailable JSON,
macro-expanded commands, pack overlays, and unsupported graph kinds are likewise reported as
incomplete rather than guessed.

Use `--expect-recipe demo:arrows=minecraft:spectral_arrow,4` once per requested output.
The validator compares the declared item and count for shaped and shapeless crafting,
smelting, blasting, smoking, campfire cooking and stonecutting. Missing or unsupported
results and unresolved pack overlays fail the expectation. Test ingredients, mirroring and
actual crafting separately.

## Resource packs

`minecraft-skills resourcepack`

This group also supports every [shared authoring command](#shared-authoring-commands).

| Subcommand                                                    | Purpose                                                                                                                                                                                             |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `models [version]`                                            | Get the downloadable model and item-definition summary.                                                                                                                                             |
| `search-models [version]`                                     | Search model and item-definition paths and observed shapes.                                                                                                                                         |
| `vanilla-paths [version]`                                     | Search extracted vanilla asset paths.                                                                                                                                                               |
| `compare-vanilla-paths <from> <to>`                           | Compare vanilla asset paths between versions.                                                                                                                                                       |
| `classify-files <path...>`                                    | Classify paths by version-independent resource pack file kind.                                                                                                                                      |
| `file-schema [version] <path>`                                | Get the best available non-normative schema for a path.                                                                                                                                             |
| `validate-files <version> <file...>`                          | Validate caller-selected files against available pack schemas.                                                                                                                                      |
| `inspect-png-alpha <file>`                                    | Inspect static PNG alpha content, bounds, margins, and optional policies.                                                                                                                           |
| `validate-png <file>`                                         | Validate complete PNG container structure, methods, ordering, and CRCs.                                                                                                                             |
| `validate-project <version> <directory> [--embedded-assets]`  | Check recognized JSON, models, textures, sounds and local references. Embedded mode selects the mod root’s `assets/` and warns about missing models or textures from absent non-vanilla namespaces. |
| `validate-translations <version> <file...> --pack-root <dir>` | Compare locale keys, duplicate-key evidence, and placeholders for selected locales.                                                                                                                 |
| `migration-plan <from> <to> [path...]`                        | Compare formats and vanilla paths. Supply paths for file classifications and schema changes.                                                                                                        |

When you pass model or item definition paths to `migration-plan`, cache the
`resourcepack-model-summary` for each version that supports those paths. The command
shows how to fetch any missing summary. Omit paths to compare formats and vanilla paths offline.

For local projects you can set `--max-text-bytes`, `--max-content-nodes` and
`--max-model-graph-operations` independently. See the [project limits](lint.md#project-limits)
for defaults and a worked example.

The standalone texture metadata schema covers the JSON container. Project validation also
checks common animation fields and frame bounds when the matching PNG can be inspected.
Verify sampling and rendering in the client. For translation comparisons, include both
`--reference-locale en_us` and a different `--required-locale ja_jp` using the intended locales.

### `minecraft-skills resourcepack assets`

| Subcommand                     | Purpose                                                                |
| ------------------------------ | ---------------------------------------------------------------------- |
| `status [version]`             | Inspect the external vanilla asset cache for a version.                |
| `fetch [version]`              | Download the searchable asset index and, unless excluded, its archive. |
| `search [version]`             | Search cached vanilla asset paths with path filters.                   |
| `find <query> [--kind <kind>]` | Search asset paths by term and optionally restrict the asset kind.     |
| `get <version> <path>`         | Download and cache one bounded asset, then report its cache metadata.  |

### `minecraft-skills resourcepack sound`

| Subcommand           | Purpose                                                          |
| -------------------- | ---------------------------------------------------------------- |
| `inspect <file.wav>` | Inspect PCM/IEEE-float WAVE structure and sample peak/RMS facts. |

See [WAVE Audio Inspection](assets.md#inspect-a-wave-source-file) for the parser and signal-metric boundary.

### PNG content and transparency

```sh
minecraft-skills resourcepack inspect-png-alpha ./assets/example/textures/item/widget.png --require-nonempty --minimum-transparent-margin-pixels 1
minecraft-skills resourcepack validate-png ./pack.png
```

`resourcepack validate-png` reads one regular local file through a bounded handle and validates its
PNG signature, chunk framing, IHDR fields, method values, ordering, and scanned CRCs. It rejects
symlinks and special files. Lower the conservative limits with `--max-bytes`, `--max-width`,
`--max-height`, `--max-pixels`, `--max-chunks`, and `--max-diagnostics`.

`resourcepack inspect-png-alpha` reuses that stable regular-file reader and structural validation,
then boundedly decodes the static PNG image. Content is exactly a decoded alpha sample other than
zero. The JSON result contains alpha counts, zero-based half-open content bounds, and transparent
top/right/bottom/left margins. It contains no paths, pixels, or RGB samples and never modifies the
file. Use `--max-inflated-bytes` to lower the filtered-image byte ceiling. Optional
`--require-nonempty` and `--minimum-transparent-margin-pixels <n>` apply caller policy without
turning an unrequested empty image into an invalid PNG. Exit code 0 requires complete pixel
inspection and a policy status of `met` or `not-requested`. Structurally invalid, indeterminate,
not-met, and not-checked results return exit code 1.

PNG validation follows the [W3C PNG specification](https://www.w3.org/TR/png-3/) but does not
decompress IDAT or prove rendered texture validity. It does not impose square, power-of-two, or a
fixed `pack.png` size.

### Project scans

```sh
minecraft-skills resourcepack validate-project 26.2 ./my-resource-pack
```

`resourcepack validate-project` reads JSON and `.mcmeta` under the shared text budget and checks
supplied target-version root `pack.mcmeta`, blockstate variant/multipart model references,
item-definition and legacy override model targets,
model parents, textures, inherited texture variables, `sounds.json` file/event references, and local
model and sound-event cycles against the project and target-version vanilla assets. Special
item-model base references are included. PNG files receive the same bounded structural validation,
while OGG files are read only through their strict 58-byte Ogg/Vorbis
identification page using exact bounded prefix reads from regular files. Full audio decoding is out
of scope. Stereo is accepted with a positional-attenuation warning. More than two channels is an
error. Unverified external sound references keep a warning-only project valid but set validation
completeness false. Directory traversal is iterative and applies file, directory-depth, path, and
aggregate JSON- and binary-byte limits before loading project content. Invalid graphs, PNG files,
or audio headers are printed as JSON and return exit code 1. Missing root metadata is accepted
for partial inputs and keeps exit code 0 when no errors are found, but reports
`pack-metadata-unavailable` in `validationIncompleteReasons`. `unsupportedReferenceKinds` lists
unverified fonts, atlases, particles, equipment, shaders, post effects, overlays, filters, and
asset metadata. These gaps also set `validationComplete: false`. Blockstate conditions, property
names/values, rotations, weights, state coverage, and rendering are outside this check.

For local resource packs, set `--max-text-bytes` (default 16 MiB), `--max-content-nodes`
(default 250,000) and `--max-model-graph-operations` (default 250,000) independently.
These positive integer limits apply to the project, including in `--embedded-assets` mode.
`--max-bytes` continues to apply to each PNG.

### Translations and source audio

```sh
minecraft-skills resourcepack validate-translations 26.2 ./my-resource-pack/assets/example/lang/en_us.json ./my-resource-pack/assets/example/lang/ja_jp.json --pack-root ./my-resource-pack --required-locale ja_jp
minecraft-skills resourcepack sound inspect ./source.wav
```

`resourcepack validate-translations` reads only explicitly listed regular UTF-8 files. It rejects
symlink files, pack-root escapes, unstable file snapshots, malformed UTF-8, and aggregate input
bounds before Catalog analysis. Raw JSON duplicate-key evidence is preserved, while output omits
translation values and local paths. Repeat `--required-locale` to select comparisons. No discovered
locale is compared implicitly.

`resourcepack sound inspect` accepts exactly one lower-case `.wav` final regular file entry and
performs a bounded, identity-stable read. It prints RIFF/WAVE PCM or IEEE-float metadata, SHA-256,
duration, sample peak dBFS, unweighted sample RMS dBFS, and a factual full-scale sample count without
including the input path or bytes. It does not convert or normalize audio, measure LUFS, or prove
clipping or decoder compatibility. Invalid or incomplete inspections return exit code 1.

## Plugins

| Subcommand group | Purpose                                                                              |
| ---------------- | ------------------------------------------------------------------------------------ |
| `paper`          | Paper authoring guidance, API lookup, events, comparisons, and plugin JAR preflight. |
| `velocity`       | Velocity plugin JAR preflight.                                                       |

### `minecraft-skills plugin paper`

This group also supports every [shared authoring command](#shared-authoring-commands).

| Subcommand                        | Purpose                                                              |
| --------------------------------- | -------------------------------------------------------------------- |
| `info`                            | Get Paper support and source metadata.                               |
| `api [version]`                   | Resolve the Paper API dependency and documentation links.            |
| `api-index [version]`             | Get the Paper package/class index.                                   |
| `compare-api <from> <to>`         | Compare Paper package/class indexes.                                 |
| `api-surface [version]`           | Get the downloadable type/member surface.                            |
| `types [version]`                 | Search qualified Paper/Bukkit types.                                 |
| `members [version]`               | Search members within the type/member surface.                       |
| `compare-api-surface <from> <to>` | Compare Paper types and members between versions.                    |
| `events <query>`                  | Find event candidates and cross-check available version evidence.    |
| `validate-jar <file.jar>`         | Preflight a local Paper/Bukkit plugin JAR and its active descriptor. |

`api` returns the version-appropriate dependency coordinate and official setup link.
API indexes establish names, not runtime behavior or thread safety. For inherited-member searches, check `inheritanceCoverage` and `searchedTypes` rather than assuming complete hierarchy coverage.

```sh
minecraft-skills plugin paper info
minecraft-skills plugin paper api 26.2
minecraft-skills plugin paper api-index 26.2
minecraft-skills plugin paper api-surface 26.2
minecraft-skills plugin paper types 26.2 --contains org.bukkit.entity.Player
minecraft-skills plugin paper members 26.2 --type org.bukkit.entity.Player --contains sendMessage
minecraft-skills plugin paper compare-api 1.20.4 26.2
minecraft-skills plugin paper events "player join" --version 26.2
minecraft-skills plugin paper validate-jar ./build/libs/example.jar
```

`plugin paper members` is read-only unless `--fetch-missing` is explicitly supplied. This flag
downloads only a missing exact-version surface into the local cache, checks manifest size and
SHA-256, and bounds the download to 30 seconds. It does not refresh existing data or fall back to
another version. The equivalent separate recovery command is
`minecraft-skills data fetch paper-api-surface --version 26.2`, followed by the original lookup.

`plugin paper member-details [version] --url <member-url>` retrieves one exact member's official
Javadocs declaration, annotations, description, deprecation, and labeled parameter/return/throws
notes. Copy the URL from `plugin paper members` for the same version. `latest` is the default.
Membership in the locally available versioned API surface is checked before the network request.
Use `--timeout-ms` to set the 100–30,000 ms deadline (default 10,000). The page is bounded to 8 MiB,
documentation output to 32,768 characters, and redirects are refused. Modern and legacy doclets
are supported, with explicit unavailable fields and source URL/time/SHA-256 evidence. Missing or
truncated detail extraction returns exit code 1. Complete extraction returns 0. This observes
documentation without inferring behavioral guarantees or fetching other pages or versions.

### Paper JAR checks

`plugin paper validate-jar` requires a regular, non-symlink `.jar` file and performs no network
requests. It opens the file with no-follow and nonblocking flags where the platform exposes them,
identity-checks the path and handle before and after a bounded read under a 64 MiB ceiling (which
`--max-archive-bytes` may only lower), and validates ZIP structure. It follows Paper's
`paper-plugin.yml`-first probing, checks only the active descriptor's CRC and bounded alias-free
YAML, and compares declared main/bootstrap/loader class paths with the complete JAR listing. An
archive-local class absence is a warning because external classloaders may supply it. The output
does not include descriptor values or class bytes. Errors return 1.
Warnings and explicitly incomplete/experimental coverage do not by themselves make the artifact
invalid.

### Paper review scenarios

Search by a term such as `listener`, select an ID from the results, then ask for the plan.
The recipes describe checks to run against your code. They don't run the server for you.

```sh
minecraft-skills plugin paper recipes
minecraft-skills plugin paper recipe paper-event-listener
minecraft-skills plugin paper search-scenarios "Paper event listener"
minecraft-skills plugin paper plan paper-event-listener-review 26.2
```

Replace `paper-event-listener-review` in the last command with the scenario ID for the
problem you are investigating. Use `plugin paper scenarios` to see the full list.

| Symptom or review question                                                                       | Scenario ID                                       |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Can the console and a player run the command with the right permissions and see a useful result? | `paper-administrative-command-operability-review` |
| Does an item keep its identity if a player changes the name or lore?                             | `paper-itemstack-semantic-identity-review`        |
| Does a rejected reload leave the previous configuration usable?                                  | `paper-plugin-configuration-lifecycle-review`     |
| Can a death or reconnect duplicate an item or experience award?                                  | `paper-death-respawn-handoff-review`              |
| Which controller owns a mob's path after another plugin intervenes?                              | `paper-mob-navigation-ownership-review`           |
| Which claims need a server or client test after the unit tests pass?                             | `paper-plugin-testing-evidence-review`            |
| Does a data migration preserve keys owned by another plugin?                                     | `paper-persistent-data-contract-review`           |
| Do two recipes match the same input, and can players discover the intended recipe?               | `paper-custom-recipe-review`                      |
| Does the clickable area line up with the displayed object?                                       | `paper-display-interaction-contract-review`       |
| Which side effects cross a protected region boundary?                                            | `paper-region-protection-policy-review`           |

### `minecraft-skills plugin velocity`

| Subcommand                | Purpose                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `validate-jar <file.jar>` | Preflight a Velocity plugin JAR, descriptor, entrypoint class, Java target, and annotation evidence. |

```sh
minecraft-skills plugin velocity validate-jar ./build/libs/example.jar
minecraft-skills plugin velocity validate-jar ./build/libs/example.jar --target-java 26
```

`plugin velocity validate-jar` applies the same regular-file, non-symlink, stable-read, 64 MiB
ceiling before bounded ZIP inspection. It checks root `velocity-plugin.json` integrity and current
structural fields, exact entrypoint class presence, bounded classfile identity, that entrypoint's
selected Java target (Java 25 by default), and runtime-visible `@Plugin` evidence. Other classfiles
are not target-scanned. Targets below the current Velocity 4 Java 25 floor are rejected. Older
Velocity lines are not modeled. It does not resolve dependency
satisfaction, prove full JVM linkage or Guice injection, check classpath/API compatibility, load
Velocity, or establish runtime behavior or security. Annotation absence or mismatch is evidence,
not a claim about loader rejection. Errors return 1. Warnings and explicit unknowns return 0.

## Fabric

`minecraft-skills fabric`

| Subcommand                 | Purpose                                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `toolchain <game-version>` | Resolve the maintained mapping mode and Loom plugin, plus bounded Loader, Intermediary, and Yarn candidates from official Fabric Meta. |
| `validate-mod <file.jar>`  | Validate current `fabric.mod.json` schema-v1 and archive structure offline.                                                            |

```sh
minecraft-skills fabric toolchain 1.21.11 --limit 10 --timeout-ms 5000
```

`fabric toolchain` resolves a maintained mapping mode and Loom plugin ID, then reads Loader,
Intermediary, and Yarn candidates from the official live Fabric Meta v2 API. Minecraft 26.1 and
newer, including weekly snapshot IDs from `26w14a` onward, use
Fabric's documented unobfuscated mode with `net.fabricmc.fabric-loom`. Older mapped versions use
`net.fabricmc.fabric-loom-remap`. It prefers upstream `stable` entries without treating that flag as
a complete project compatibility guarantee. Earlier `26w` IDs report an `unknown` mapping policy
with no asserted mappings requirement or Loom plugin. A Loader can be recommended without Yarn,
and a failure or deadline overrun from a supplemental mapping endpoint does not discard the Loader
result in no-remap mode.
Only older mapped versions require Yarn for the legacy complete-tuple recommendation. Generated
tuples only combine entries listed for the same game version and are not a separately published
Fabric Meta guarantee.

### `minecraft-skills fabric api`

| Subcommand                                                                                                         | Purpose                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `types <game-version>`                                                                                             | Search official public Fabric API Javadoc type names with `--query`, `--package-prefix`, and `--limit`.          |
| `members <game-version>`                                                                                           | Search declared public Fabric API members with `--query`, `--type`, `--kind`, `--package-prefix`, and `--limit`. |
| `member-details <game-version> --fabric-api-version <version> --javadoc-path <path> --javadoc-fragment <fragment>` | Extract bounded declaration and documentation text for one exact member returned by `members`.                   |

Searches cover public Fabric API types and declared members for the exact Minecraft version.
For `member-details`, copy `fabricApiVersion`, `javadocPath`, and `javadocFragment` from a `members` result to keep the lookup on the same artifact.
Javadoc text supports documented contracts, not undocumented runtime guarantees. See [source and parsing boundaries](SOURCE_STRATEGY.md#fabric-api-surface) for coverage and limits.

```sh
minecraft-skills fabric api types 26.2 --query LevelRenderEvents --limit 10
minecraft-skills fabric api members 26.2 --type ArmorRenderer --query register --kind method
```

`fabric api types` and `fabric api members` search bounded official Fabric API Javadoc
indexes for one exact Minecraft version. Selection ignores Maven's global `latest` / `release`
and chooses the highest numeric version with the exact game-version suffix. The POM, SHA-256,
ZIP structure, and index CRCs are verified before results are returned. Filters are `--query`
(case-insensitive substring), `--package-prefix` (`net.fabricmc.fabric.api` or a dot-delimited
subpackage), and,
for members, exact `--type` and `--kind`. Results default to 50 with a 200 maximum.
`--timeout-ms` defaults to 15,000 with a 60,000 maximum shared across all requests.

The default scope includes all `net.fabricmc.fabric.api` packages, including rendering, networking,
and GameTest. Fabric implementation, Loader, and Mojang client packages are excluded.
Results contain exact artifact provenance, Fabric API group POM coordinates in `modules`, the
original rendering-related subset in `renderingModules`, names, owners,
display labels and Javadoc URL signatures, not full Java declarations, prose, behavior, inherited
members, or Mojang client API evidence. No file is written. Empty query matches succeed with
`totalMatches: 0`. An absent exact version or invalid/unavailable source returns exit code 1.
See [source boundaries](SOURCE_STRATEGY.md#fabric-api-surface).

`fabric api member-details <game-version> --fabric-api-version <version> --javadoc-path <path>
--javadoc-fragment <fragment>` extracts the bounded declaration and documentation prose for one
exact member in that verified official fat Javadoc. Copy all three option values from a
`fabric api members` result so the selected artifact, archive entry, and member fragment stay
pinned. `--timeout-ms` uses the same 100–60,000 ms range and 15,000 ms default as the search
commands. Complete extraction returns exit code 0. Unavailable or incomplete extraction returns
exit code 1. The prose is evidence for the selected declaration, not an inferred runtime, lifecycle,
thread-safety, or compatibility guarantee.

### Client tests

`minecraft search "Fabric Client GameTest visual evidence"` returns guidance for stable case IDs,
bounded readiness, full-frame and runtime-bounds crop evidence, explicit compare versus
baseline-update modes, and manifest reconciliation across selected or resumed cases. The records
use the existing `resourcepack` client-asset authoring domain. Search the matching scenario,
guardrail, diagnostic, claim policy, and output requirement by kind for the complete
contract. The records distinguish non-render assertions, virtual-framebuffer client runs, and
interactive clients. Concrete test APIs still require current official Fabric documentation and
target-version API or mappings.

`minecraft search "Fabric GUI scale clipping"` returns domain-neutral Fabric client UI guidance
without introducing a full Fabric authoring context. The recipe and guardrail prevent reapplying
GUI scale to an already-scaled viewport, keep draw, clip, and hit-test rectangles in one layout
result, and require pre-clip content bounds plus paired geometry and actual-render checks. Any
concrete Screen, window, drawing, input, or scissor API still requires current official Fabric
documentation and target-version mappings.

### Validate a mod or a selected set

```sh
minecraft-skills fabric validate-mod ./example-mod.jar
minecraft-skills fabric validate-set ./selection.json
```

`fabric validate-mod` requires one regular local `.jar` file. It checks the configured byte ceiling
before allocation and verifies the same file identity, size, and timestamps before and after the
read. `--max-archive-bytes` can lower but never raise the 256 MiB default. Validation checks
bounded structural rules for current `fabric.mod.json` schema v1, portable JAR paths, ZIP bounds,
and referenced-file presence. Invalid results return exit code 1. It does not validate dependency
predicates or satisfaction, entrypoint classes or runtime loading, mixin/access-widener syntax,
nested JAR metadata, or icon pixels.

`fabric validate-set <selection.json>` checks a fixed selection of schema-v1 Fabric mod metadata,
physical environment, exact Loader-reported runtime versions, and explicit `selectionComplete`.
The input is a regular UTF-8 JSON file bounded to 8 MiB. Predicate failures, alias collisions, and
soft warnings are distinguished from incomplete selection or nested-JAR coverage. Only a
`satisfied` result returns exit code 0. It does not select candidates or prove runtime loading.
See [input schema, dependency rules, and bounds](FABRIC_MOD_SET.md).

### `minecraft-skills fabric mods`

| Subcommand              | Purpose                                                                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `inventory <directory>` | Inventory direct lowercase `.jar` files and report bounded identity, hash, metadata, and validation facts. |
| `diff <left> <right>`   | Compare two inventories by unique valid mod ID and keep ambiguous entries explicit.                        |

`fabric mods inventory <directory>` scans no subdirectories and selects only direct entries whose
basenames end in exact lowercase `.jar`. `.JAR` and nested JARs are ignored. The root must be a
direct directory, and JAR candidates must be regular files rather than symbolic links, directory
junctions, directories, or special entries. After a bounded entry scan, candidates are sorted by
basename and read one at a time with stable identity, size, and timestamp checks. Results contain
no absolute input path, archive bytes/base64, or operating-system error details. Each retained entry
reports its basename, byte length, SHA-256, Fabric mod ID/version/environment, and binary
validation strength, validity, and error/warning counts. Duplicate declared mod IDs are reported
as facts. Invalid, rejected, duplicate, or incomplete inventories return exit code 1.

The inventory hard ceilings are 10,000 direct entries, 512 JAR candidates, 256 MiB per JAR, 1 GiB
of `accountedJarBytes`, 200 retained scan diagnostics, and 100 retained duplicate-ID groups. Entry
or JAR-count overflow discards the incomplete candidate selection. The complete bounded candidate
set is otherwise sorted before the total-byte ceiling is applied. Lower internal test/library
limits cannot raise these public ceilings.

`fabric mods diff <left> <right>` inventories both directories and pairs only unique, valid,
non-null mod IDs. It reports additions, removals, and version, environment, SHA-256,
validation-status, and filename changes. Duplicate IDs or identified invalid entries go to
`ambiguous`. Rejected or missing-ID entries go to `unidentified`, so neither is arbitrarily paired.
`comparisonComplete` requires both scans to complete without ambiguous or unidentified entries.
`hasDifferences` covers reported added, removed, or changed pairs among retained pairable entries.
When a scan is incomplete, additions and removals are not a complete directory comparison. Use
`comparisonComplete` as that completeness guard. A difference, ambiguity, unidentified entry, or
incomplete scan returns exit code 1. A complete identical comparison returns 0.

Inventory and diff leave local files unchanged. Use [Fabric dependency checks](FABRIC_MOD_SET.md)
for the selected set. Verify the source of each mod, its compatibility, load order and startup
separately.

## Velocity

`minecraft-skills velocity`

| Subcommand  | Purpose                                                                                      |
| ----------- | -------------------------------------------------------------------------------------------- |
| `toolchain` | Resolve the current Velocity API coordinate, documentation, and applicable Java requirement. |

`velocity toolchain` reads the current `com.velocitypowered:velocity-api` version from bounded
official PaperMC Maven metadata and cross-checks the official development guide and Java FAQ. It
returns the repository, development docs, Javadocs, retrieval time, and per-source provenance.
Documentation drift or temporary docs failures become actionable warnings when Maven metadata is
still usable. Missing or malformed Maven metadata fails the command. Candidate ordering is
deterministic and bounded by `--limit`. Velocity API/server versions are never used to infer
Minecraft game-version compatibility.

## Modrinth

`minecraft-skills modrinth`

| Subcommand                    | Purpose                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| `search <query>`              | Search public Modrinth projects with optional version, type, loader, and category filters.                |
| `versions <project>`          | List public versions for one project.                                                                     |
| `compatibility <project...>`  | Find common game-version/loader metadata pairs across projects without claiming runtime interoperability. |
| `get <resource> [identifier]` | Read supported public project, version, user, taxonomy, or statistics resources.                          |
| `validate-pack <file.mrpack>` | Validate a local Modrinth pack archive and index without downloading referenced files.                    |

```sh
minecraft-skills modrinth search "voice chat" --version 1.21.11 --type mod --loader fabric
minecraft-skills modrinth versions simple-voice-chat --game-version 1.21.11 --loader fabric
minecraft-skills modrinth compatibility sodium iris --game-version 1.21.11 --loader fabric
```

The Modrinth command uses the public v2 search API and supports `--category`, sorting with
`--index`, and pagination with `--offset` and `--limit` in addition to the filters shown above.

`modrinth versions` accepts a project ID or slug and optional `--featured` and
`--include-changelog` boolean filters.
`modrinth compatibility` accepts 2-10 project IDs or slugs and reports bounded common
game-version/loader metadata pairs plus the latest published concrete version for each project in
each pair. IDs and slugs are canonicalized before version filters, so aliases remain deduplicated
when no versions match. When a slug begins with `--`, place the option terminator `--` before it.
Common pairs are ordered by the least-recent latest candidate across all projects before bounded
output is applied. This is metadata compatibility, not proof of runtime interoperability.
`modrinth get` exposes the remaining common public read resources, including dependencies, version
and file-hash metadata, users, tags, and statistics.
`modrinth validate-pack` requires the `.mrpack` extension and a regular file. It bounds reads from
one opened file handle, rejecting oversized files and files whose size changes during the read,
then validates the index plus binary ZIP integrity offline. `--max-archive-bytes` can lower, but
never raise, the 512 MiB default. It does not
download or resolve referenced files. Downloads are restricted to Modrinth's documented four
hosts unless an exact host is repeated with `--allow-download-host`. An explicitly allowed
non-official host produces a warning. Invalid packs return exit code 1. Warning-only packs return 0.

## Server properties

`minecraft-skills server`

| Subcommand                   | Purpose                                                                                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `validate-properties [file]` | Conservatively validate Java Properties syntax, stable scalar types, duplicates, and file-local correlations without returning values. |

```sh
minecraft-skills server validate-properties ./server.properties --version 1.21.11
```

`server validate-properties` requires one regular `.properties` file (default:
`./server.properties`). It opens with no-follow/nonblocking flags where the host exposes them,
binds the handle to bigint path identity and timestamps before and after reading, enforces strict
UTF-8 and the Catalog byte ceiling, and performs no network access. Node does not expose
openat-style ancestor-relative traversal, so quiesce a tree that a malicious local writer can
replace concurrently. Output never contains property values. Java Properties syntax, Java-width
stable scalar checks, duplicate effective values, and file-local RCON/resource-pack correlations
are reported separately from unknown keys, target-version membership, runtime encoding, proxy
configuration, and fork behavior. Invalid or preflight-rejected files return exit code 1.
Warning-only files return 0.

## Player profiles

`minecraft-skills player-profile`

| Subcommand           | Purpose                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `lookup-name <name>` | Resolve bounded Java profile identity through a fixed Mojang service.                      |
| `textures <uuid>`    | Verify signed texture metadata and profile/session binding through a fixed Mojang service. |

```sh
minecraft-skills player-profile lookup-name jeb_
minecraft-skills player-profile textures 853c80ef-3c37-49fd-aa49-938b674adae6
```

`player-profile lookup-name` and `player-profile textures` send the supplied Java name or UUID to
fixed Mojang services. They do not accept caller endpoints, headers, bodies, or cache paths and do
not write a disk cache or application log. Only `found` and `verified` return exit code 0. Every
other structured JSON outcome returns 1. This statement describes the CLI commands themselves. The
separate optional evaluation-history feature can store equivalent raw MCP tool calls only after
explicit opt-in.

The exact service paths and response shapes are derived from the official Minecraft 26.2 Authlib
9.0.75 artifact and are version-specific, undocumented behavior. `verified` means only that the
textures property signature and UUID/name binding passed. The 64-hex reference is extracted from
verified signed metadata. The returned canonical HTTPS URL is derived by placing that reference
into the fixed official URL shape and is not itself a signed string. Neither proves PNG bytes, a
content digest, freshness/current selection, account ownership, or a license. This profile command
does not download the PNG. Pass a returned hash to the separate `player-texture download <hash>
--kind skin|cape|elytra --output <new.png>` command when bytes are needed. Skin layout inspection and
face cropping remain separate operations.

## Skin layout

`minecraft-skills player-skin`

| Subcommand               | Purpose                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| `validate-layout <file>` | Combine complete PNG structure checks with accepted Java skin dimensions and optional face rectangles. |

```sh
minecraft-skills player-skin validate-layout ./skin.png --base-rect 8,8,8,8 --hat-rect 40,8,8,8
```

`player-skin validate-layout` first applies the same bounded complete-PNG validation, then checks
Minecraft Java current 64x64 or legacy 64x32 layout and optional zero-based half-open base-face and
hat source rectangles. A PNG CRC, critical-chunk, truncation, or safety-limit error leaves layout
explicitly not checked and makes the command fail. The JSON validation result omits the input path
and does not decode pixels or validate alpha, legacy conversion output, or GUI rendering behavior.

## Player textures

`minecraft-skills player-texture`

| Subcommand                                                 | Purpose                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `download <hash> --kind <texture-kind> --output <new.png>` | Download one skin, cape, or elytra PNG from the fixed official host into a new file. |

`player-texture download` accepts one strict lowercase 64-hex texture reference, one
`skin|cape|elytra` kind, and one new exact-`.png` output path. The HTTPS host and path shape, request
headers, redirect policy, five-second timeout, identity encoding, and one-MiB response cap are
fixed. Existing files, links/reparse points, special paths, changed parents, and create races are
rejected without overwrite. Partial writes are identity-gated for cleanup. Exit code 0 means both
bounded download validation and verified save succeeded. JSON never contains the output path,
downloaded byte array, or base64. It reports the requested reference and downloaded SHA-256 as
separate observations and does not claim signatures, provenance, identity, ownership, freshness,
or licensing.

## Blockbench

`minecraft-skills blockbench`

| Subcommand                       | Purpose                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `inspect-project <file.bbmodel>` | Inspect project metadata and exact animation/group names without claiming rendering or export validity. |

```sh
minecraft-skills blockbench inspect-project ./model.bbmodel --require-animation idle --require-group seat
```

`blockbench inspect-project` reads one stable regular UTF-8 `.bbmodel` file without following a
link. Repeat `--require-animation` and `--require-group` for exact case-sensitive requirements. It
returns exit code 0 only when the supported project layout was completely inspected and every
requested name is present. Missing, unknown, unsafe, or invalid input returns 1. Output contains
bounded metadata/name evidence, not local paths, textures, embedded image data, or editor state.
It is not a complete `.bbmodel`, runtime-animation, rendering/export, plugin-format, or ModelEngine
validator. In particular, a group named `seat` proves only that exact group name.

## RCON

`minecraft-skills rcon`

| Subcommand         | Purpose                                                              |
| ------------------ | -------------------------------------------------------------------- |
| `init`             | Write a new example configuration with a selected permission preset. |
| `status`           | Inspect resolved configuration without printing secrets.             |
| `run <command...>` | Run one command only when the selected profile allows it.            |

See [RCON](RCON.md) for configuration locations, permission presets, and MCP behavior.

## Data downloads

`minecraft-skills data`

| Subcommand                           | Purpose                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| `manifest`                           | List heavy generated surfaces and their download metadata.                           |
| `fetch <kind> [--version <version>]` | Download and verify data by kind, or select one manifest entry with `--path <path>`. |
| `cache-dir`                          | Print the resolved cache root.                                                       |
| `cache-list`                         | List cached entries.                                                                 |
| `cache-clean`                        | Remove cached generated data for the current data version.                           |
| `coverage`                           | Summarize bundled and downloadable fact coverage.                                    |

`minecraft support-matrix` shows the latest bundled aliases and which generated surfaces are bundled or
downloadable. `data manifest`, `data cache-dir`, `data cache-list`, `data cache-clean`, and
`data fetch` manage SHA-256 verified heavyweight data in the local OS cache.

## Skill files

`minecraft-skills skill`

| Subcommand                              | Purpose                                                          |
| --------------------------------------- | ---------------------------------------------------------------- |
| `list`                                  | List bundled Agent Skill folders.                                |
| `show <name>`                           | Print one packaged Agent Skill payload.                          |
| `write <name> --output <dir> [--force]` | Export one skill. Existing files require `--force` to overwrite. |

## Data sources

`minecraft-skills source`

| Subcommand                       | Purpose                                                                     |
| -------------------------------- | --------------------------------------------------------------------------- |
| `policy`                         | Get the project-wide source and redistribution policy.                      |
| `tiers` / `tier <id>`            | List source tiers or get one tier.                                          |
| `datasets` / `dataset <id>`      | List approved structured community datasets or get one dataset.             |
| `search <query> [--kind <kind>]` | Search the catalog. Set `--kind community-dataset` for structured datasets. |

## Domains

`minecraft-skills domain`

| Subcommand      | Purpose                                                           |
| --------------- | ----------------------------------------------------------------- |
| `list`          | List supported authoring domains.                                 |
| `show <domain>` | Get one domain's description, status, skill, and primary sources. |

## References

`minecraft-skills reference`

| Subcommand | Purpose                                                          |
| ---------- | ---------------------------------------------------------------- |
| `list`     | List bundled reference documents, optionally narrowed by domain. |

## Evaluation history

`minecraft-skills evaluation`

Evaluation history is disabled by default. When explicitly enabled, the MCP server stores raw tool
arguments and results under `~/.minecraft-skills/evaluation`. It does not store conversation text,
ordinary CLI commands, MCP resources, or prompts. It never uploads, expires, or deletes records
automatically. Restart the MCP server after enabling recording so agents receive its evaluation
instructions.

| Subcommand                                                           | Purpose                                                                                    |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `status`                                                             | Show global and current-directory effective state, marker, storage path, and record count. |
| `enable` / `disable`                                                 | Change the global opt-in without deleting existing records.                                |
| `search [query] [filters]`                                           | Search newest summaries without displaying raw requests or responses.                      |
| `show <id>`                                                          | Display one complete raw record after a privacy warning.                                   |
| `rate <id> --score <1-5> --information-need <text> --comment <text>` | Add or replace an evaluation. Repeat `--missing-feature <key>=<summary>` as needed.        |
| `gaps [query] [filters]`                                             | Group recurring missing capabilities by stable key.                                        |
| `delete <id...>`                                                     | Delete named records.                                                                      |
| `delete --all --yes`                                                 | Explicitly delete all records and owned crash-residue record temp files.                   |

`search` filters are `--tool <name>`, `--evaluated <true|false>`, `--min-score <1-5>`,
`--max-score <1-5>`, `--missing-feature <key>`, `--since <ISO timestamp>`,
`--until <ISO timestamp>`, and `--limit <1-100>`. The free-text query searches only tool and
evaluation metadata. `gaps` accepts the same filters except `--evaluated`. Its query searches gap
metadata, and it returns every matching aggregate.

Create `.minecraft-skills/evaluation.disabled` in a sensitive project to override the global
opt-in. See [Optional Evaluation History](EVALUATION_HISTORY.md) for raw-data warnings, MCP-root
fallback behavior, record schema, score anchors, and the manual sanitized Issue flow.

## Package APIs

| Package                                                     | Purpose                                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| [`@minecraft-skills/catalog`](catalog.md)                   | Typed, validated read, search, comparison, analysis, and validation APIs. |
| [`@minecraft-skills/lint`](lint.md)                         | Offline target checks with `lint`, `lintExitCode`, and `lintSkill`.       |
| [`@minecraft-skills/data`](catalog.md#data-files-and-cache) | Direct access to bundled JSON, text, and Agent Skill payloads.            |
| [`@minecraft-skills/rcon`](RCON.md)                         | RCON configuration, permission, and execution utilities.                  |

See the [catalog examples](catalog.md#examples) for typed inputs,
return values and the limits of each check.

## Agent skills

[Choose and install a skill](agents.md#install-a-skill) for data packs, resource packs or
Paper plugins. Use [`skill show`](#skill-files) to inspect the payload bundled
with your installed CLI.

## Cache

| Data                          | Cache entry                        | Managed by                                            |
| ----------------------------- | ---------------------------------- | ----------------------------------------------------- |
| Heavy generated surfaces      | Data cache root                    | `data manifest`, `data fetch`, and `data cache-*`.    |
| External resource pack assets | `minecraft-assets/<version>`       | `resourcepack assets status`, `fetch`, and `get`.     |
| Official server JARs          | `mojang-server-jars/<version>.jar` | `datapack vanilla-json status`, `fetch`, and `clean`. |

| Platform | Default cache root                             |
| -------- | ---------------------------------------------- |
| macOS    | `~/Library/Caches/minecraft-skills`            |
| Linux    | `${XDG_CACHE_HOME:-~/.cache}/minecraft-skills` |
| Windows  | `%LOCALAPPDATA%\minecraft-skills\Cache`        |

Set `MINECRAFT_SKILLS_CACHE_DIR` to override the cache root.

Check the manifest for the exact kind and version before downloading a missing entry.
For example, to add the Java 26.2 data pack schemas to the local cache, run the following
in the same environment as the CLI or MCP server.

```sh
minecraft-skills data manifest
minecraft-skills data fetch datapack-schema-surface --version 26.2
minecraft-skills data cache-list
```

The MCP equivalent is `fetch_data` with `{"kind":"datapack-schema-surface","version":"26.2"}`.
Retry the original check. If the [version table](VERSION_SUPPORT.md#version-table) has no
coverage for that release, use the [source policy](SOURCE_STRATEGY.md) to identify what
you can verify separately.
