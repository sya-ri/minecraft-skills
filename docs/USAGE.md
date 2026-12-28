# Usage

This guide maps the public minecraft-skills interfaces and explains what each command or capability
provides. Install the CLI or MCP server first by following the
[installation instructions](../README.md#installation).

Most structured lookup, analysis, and validation commands print JSON. Discovery, cache, and
file-writing commands may return plain text or paths. Missing, unknown, and not-extracted fields are
coverage gaps, not permission to guess.

## Choose an Interface

| Interface                                  | Use it for                                                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| [CLI](#cli)                                | Local files, cache management, optional evaluation history, shell workflows, and direct JSON output.                |
| [Offline lint](../packages/lint/README.md) | Running static checks on a local target with text, JSON or GitHub Actions annotations and configurable exit policy. |
| [MCP](#mcp)                                | Giving an AI agent structured Minecraft lookup, validation, and authoring tools.                                    |
| [Package APIs](#package-apis)              | Calling the same catalog, validation, data, or RCON capabilities from TypeScript.                                   |
| [Agent Skills](#agent-skills)              | Teaching compatible agents the lookup order, evidence rules, and authoring workflow for a domain.                   |

## Choose an operation

Choose the operation from the user's goal and call it directly. Use the CLI for files on disk
and MCP for supplied data. Both pack types use `pack.mcmeta`. If the project context leaves
the type unclear, ask whether the user has a data pack or a resource pack.

| Goal                                | CLI after `minecraft-skills`                                                  | MCP tool and arguments                                                                                                                                                    |
| ----------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Check a Paper plugin                | `plugin paper validate-jar ./build/libs/example.jar`                          | `validate_paper_plugin_jar` with `archiveEntries` (each with `path` and `size` in bytes), `archiveEntriesComplete` and the available `pluginYml` or `paperPluginYml` text |
| Check one data pack JSON file       | `datapack validate-files 26.2 data/example/tags/item/widgets.json`            | `validate_pack_files` with `{"domain":"datapack","version":"26.2","files":[{"path":"data/example/tags/item/widgets.json","content":{"values":[]}}]}`                      |
| Plan a resource pack migration      | `resourcepack migration-plan 1.21.11 26.2`                                    | `get_pack_migration_plan` with `{"domain":"resourcepack","from":"1.21.11","to":"26.2"}`                                                                                   |
| Compare published Modrinth versions | `modrinth compatibility sodium iris --loader fabric`                          | `resolve_modrinth_compatibility` with `{"projects":["sodium","iris"],"loader":"fabric"}`                                                                                  |
| Find a resource pack path           | `minecraft search-all items/bundle.json --domain resourcepack --version 26.2` | `search_all` with `{"query":"items/bundle.json","domain":"resourcepack","version":"26.2"}`                                                                                |

The search domains are `datapack`, `resourcepack` and `paper-plugin`.
Paper commands use the CLI prefix `plugin paper`. For pack formats, migrations and file
validation, select `datapack` or `resourcepack`. The CLI rejects a conflicting `--domain`,
repeated search options and guidance IDs outside the selected group.

Use short indexed terms for search. Whitespace separates terms, and punctuation in IDs,
paths and API names stays intact. Catalog and scenario matches include the fields that matched.
Path, registry and API results require all terms to match the indexed record. Use `domain` or
`kind` where supported to narrow the results.

## CLI

The command tree starts with:

```text
minecraft-skills <group> <subcommand> [arguments] [options]
```

In this guide, `minecraft-skills` denotes the CLI executable. When using the published package as
described in the [installation instructions](../README.md#cli), run it as `npx minecraft-skills`.
Run `npx minecraft-skills help` for complete syntax or append `--help` to a registered command
such as `resourcepack validate-translations` to see its arguments.

For data packs and resource packs, `validate-files` exits with status 1 on invalid files.
Unavailable optional schema data can leave coverage incomplete. Check the report before
claiming a file was fully validated. The linter offers `--require-complete` for stricter CI.

The sections below mirror the public command tree; each heading supplies the prefix for the
subcommands in its table.

### Command Groups

| Group                                                | Use it for                                                                                              |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [`minecraft`](#minecraft-skills-minecraft)           | Versions, pack formats, cross-domain search, registries, logs, performance, and server-file validation. |
| [`datapack`](#minecraft-skills-datapack)             | Data pack authoring guidance, commands, schemas, vanilla data, migration, and project validation.       |
| [`resourcepack`](#minecraft-skills-resourcepack)     | Resource pack guidance, assets, models, images, audio, translations, migration, and validation.         |
| [`plugin`](#minecraft-skills-plugin)                 | Paper authoring and API lookup, plus Paper and Velocity plugin JAR preflight.                           |
| [`fabric`](#minecraft-skills-fabric)                 | Fabric toolchain lookup, rendering API search, and local mod inspection.                                |
| [`velocity`](#minecraft-skills-velocity)             | Current Velocity toolchain lookup.                                                                      |
| [`modrinth`](#minecraft-skills-modrinth)             | Public project/version metadata, compatibility intersections, and modpack validation.                   |
| [`server`](#minecraft-skills-server)                 | Local server configuration validation.                                                                  |
| [`player-profile`](#minecraft-skills-player-profile) | Java profile identity and verified signed texture metadata.                                             |
| [`player-skin`](#minecraft-skills-player-skin)       | Java skin dimensions and face-layout checks.                                                            |
| [`player-texture`](#minecraft-skills-player-texture) | Fixed-host texture download by validated 64-hex reference hash.                                         |
| [`blockbench`](#minecraft-skills-blockbench)         | Bounded Blockbench project metadata inspection.                                                         |
| [`rcon`](#minecraft-skills-rcon)                     | Permission-gated RCON configuration and execution.                                                      |
| [`data`](#minecraft-skills-data)                     | Heavy-data manifests, downloads, cache inspection, and coverage.                                        |
| [`skill`](#minecraft-skills-skill)                   | Bundled Agent Skill discovery and export.                                                               |
| [`source`](#minecraft-skills-source)                 | Source policy, tiers, and structured datasets.                                                          |
| [`domain`](#minecraft-skills-domain)                 | Supported authoring-domain discovery.                                                                   |
| [`reference`](#minecraft-skills-reference)           | Bundled reference discovery.                                                                            |
| [`evaluation`](#minecraft-skills-evaluation)         | Opt-in local MCP request, response, and quality history.                                                |

### Shared Authoring Commands

The `datapack`, `resourcepack`, and `plugin paper` CLI groups share the same authoring commands.
Replace `<domain>` below with one of those three prefixes.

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

### `minecraft-skills minecraft`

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
| `command-details <version> [<node> ...]`                         | Inspect bounded command-tree nodes, parser properties, and redirects; see [command details](#command-details).              |
| `entity-metadata <version> <entity-id>`                          | Inspect extracted static entity accessor declarations; see [entity metadata](#entity-metadata-declarations).                |
| `block-state <version> <block-id>`                               | Read block properties, default state, and paged state IDs; see [block properties and states](#block-properties-and-states). |
| `compare-registry-entries <from> <to>`                           | Compare indexed entries and protocol IDs between versions.                                                                  |
| `analyze-log <file>`                                             | Structure a bounded Minecraft log, crash report, exception chain, and explicit Mixin/class-loading evidence.                |
| `inspect-java-targets <jar> --java <release> [--enable-preview]` | Inspect every bounded classfile target and standard Multi-Release selection for supplied Java 8–26.                         |
| `jars inventory <directory>` / `jars diff <left> <right>`        | Collect and compare bounded Fabric, Paper/Bukkit and Velocity archive identities and hashes.                                |
| `analyze-performance <file>`                                     | Summarize a normalized performance time series and observed threshold violations.                                           |
| `validate-access-list <file>`                                    | Validate canonical whitelist, operator, and ban-list JSON without returning private values.                                 |
| `validate-mixin-config <file>`                                   | Preflight a bounded Mixin configuration and optional archive-entry metadata.                                                |

#### Command details

Run `minecraft-skills minecraft command-details 26.3 execute as targets --depth 1` to inspect syntax-tree nodes, using node names rather than player argument values.
Results include parser properties, redirects, and truncation; fetch `command-tree-surface` if the data is uncached.

#### Entity metadata declarations

`minecraft-skills minecraft entity-metadata 26.3 minecraft:armor_stand` returns inherited static accessor indexes, types, and serializer identities.
See [entity metadata](ENTITY_METADATA.md) for supported versions, downloads, and evidence limits; instance defaults and bit meanings are not established by this lookup.

#### Block properties and states

Fetch `block-state-surface` for the target version, then run `minecraft-skills minecraft block-state 26.3 minecraft:oak_stairs --limit 20`.
Use `--offset` for additional states. Results include properties and the default state; state IDs are version-specific and do not establish behavior such as hardness or collision.

#### Search coverage

`minecraft search-all` is read-only and offline. A partial result reports `searchComplete: false`, `unavailableSurfaces`, and `gaps`.
Use the supplied fetch guidance to download missing data explicitly and retry; unsupported versions are not replaced by another version.
`truncated` indicates result limits separately from source availability. An empty partial result does not prove absence, and a complete search does not prove runtime behavior.

See [Performance Time-Series Analysis](../packages/cli/README.md#performance-time-series-analysis)
for the input contract and [Mixin Configuration Validation](MIXIN_CONFIG_VALIDATION.md) for that
validator's exact scope.

### `minecraft-skills datapack`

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
| `resolve-tag <version> <registry> <tag> --pack-root <directory>`                      | Resolve an ordered pack stack's tag membership with provenance; repeat `--pack-root` from lowest to highest priority. See [tag resolution](DATAPACK_TAG_RESOLUTION.md).            |
| `migration-plan <from> <to> [path...]`                                                | Compare formats and vanilla paths. Supply paths for file classifications and schema changes.                                                                                       |
| `find <query>`                                                                        | Search indexed command paths, schema fields and vanilla paths.                                                                                                                     |
| `commands [version]`                                                                  | Search the Brigadier command tree.                                                                                                                                                 |
| `compare-commands <from> <to>`                                                        | Compare command-tree paths between versions.                                                                                                                                       |
| `vanilla-paths [version]`                                                             | Search extracted vanilla data paths.                                                                                                                                               |
| `compare-vanilla-paths <from> <to>`                                                   | Compare vanilla data paths between versions.                                                                                                                                       |

For a requested fixed output, add `--expect-recipe demo:arrows=minecraft:spectral_arrow,4`.
Repeat once per recipe. A missing recipe or a dynamic output fails that expectation.
Test ingredient combinations and actual crafting separately.

#### `minecraft-skills datapack vanilla-json`

These commands use official server JAR data cached by minecraft-skills.

| Subcommand             | Purpose                                                           |
| ---------------------- | ----------------------------------------------------------------- |
| `status [version]`     | Inspect the cached server JAR status.                             |
| `fetch [version]`      | Download and verify the official server JAR.                      |
| `clean [version]`      | Remove the selected cached server JAR.                            |
| `files [version]`      | Search JSON paths inside the verified server JAR.                 |
| `get <version> <path>` | Read one bounded vanilla `data/**/*.json` file.                   |
| `search <query>`       | Search parsed keys or primitive values across vanilla JSON files. |

### `minecraft-skills resourcepack`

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
| `inspect-png-alpha <file>`                                    | Inspect bounded static PNG alpha content, bounds, margins, and optional policies.                                                                                                                   |
| `validate-png <file>`                                         | Validate complete PNG container structure, methods, ordering, and CRCs.                                                                                                                             |
| `validate-project <version> <directory> [--embedded-assets]`  | Check recognized JSON, models, textures, sounds and local references. Embedded mode selects the mod root’s `assets/` and warns about missing models or textures from absent non-vanilla namespaces. |
| `validate-translations <version> <file...> --pack-root <dir>` | Compare locale keys, duplicate-key evidence, and placeholders for selected locales.                                                                                                                 |
| `migration-plan <from> <to> [path...]`                        | Compare formats and vanilla paths. Supply paths for file classifications and schema changes.                                                                                                        |

When you pass model or item definition paths to `migration-plan`, cache the
`resourcepack-model-summary` for each version that supports those paths. The command
shows how to fetch any missing summary. Omit paths to compare formats and vanilla paths offline.

For local projects you can set `--max-text-bytes`, `--max-content-nodes` and
`--max-model-graph-operations` independently. See the [project limits](../packages/lint/README.md#project-limits)
for defaults and a worked example.

The standalone texture metadata schema covers the JSON container. Project validation also
checks common animation fields and frame bounds when the matching PNG can be inspected.
Verify sampling and rendering in the client. For translation comparisons, include both
`--reference-locale en_us` and a different `--required-locale ja_jp` using the intended locales.

#### `minecraft-skills resourcepack assets`

| Subcommand                     | Purpose                                                                |
| ------------------------------ | ---------------------------------------------------------------------- |
| `status [version]`             | Inspect the external vanilla asset cache for a version.                |
| `fetch [version]`              | Download the searchable asset index and, unless excluded, its archive. |
| `search [version]`             | Search cached vanilla asset paths with path filters.                   |
| `find <query> [--kind <kind>]` | Search asset paths by term and optionally restrict the asset kind.     |
| `get <version> <path>`         | Download and cache one bounded asset, then report its cache metadata.  |

#### `minecraft-skills resourcepack sound`

| Subcommand           | Purpose                                                                  |
| -------------------- | ------------------------------------------------------------------------ |
| `inspect <file.wav>` | Inspect bounded PCM/IEEE-float WAVE structure and sample peak/RMS facts. |

See [WAVE Audio Inspection](WAVE_AUDIO_INSPECTION.md) for the parser and signal-metric boundary.

### `minecraft-skills plugin`

| Subcommand group | Purpose                                                                              |
| ---------------- | ------------------------------------------------------------------------------------ |
| `paper`          | Paper authoring guidance, API lookup, events, comparisons, and plugin JAR preflight. |
| `velocity`       | Velocity plugin JAR preflight.                                                       |

#### `minecraft-skills plugin paper`

This group also supports every [shared authoring command](#shared-authoring-commands).

| Subcommand                        | Purpose                                                                      |
| --------------------------------- | ---------------------------------------------------------------------------- |
| `info`                            | Get Paper support and source metadata.                                       |
| `api [version]`                   | Resolve the Paper API dependency and documentation links.                    |
| `api-index [version]`             | Get the Paper package/class index.                                           |
| `compare-api <from> <to>`         | Compare Paper package/class indexes.                                         |
| `api-surface [version]`           | Get the downloadable type/member surface.                                    |
| `types [version]`                 | Search qualified Paper/Bukkit types.                                         |
| `members [version]`               | Search members within the type/member surface.                               |
| `compare-api-surface <from> <to>` | Compare Paper types and members between versions.                            |
| `events <query>`                  | Find event candidates and cross-check available version evidence.            |
| `validate-jar <file.jar>`         | Preflight a bounded local Paper/Bukkit plugin JAR and its active descriptor. |

`api` returns the version-appropriate dependency coordinate and official setup link.
API indexes establish names, not runtime behavior or thread safety. For inherited-member searches, check `inheritanceCoverage` and `searchedTypes` rather than assuming complete hierarchy coverage.

#### `minecraft-skills plugin velocity`

| Subcommand                | Purpose                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `validate-jar <file.jar>` | Preflight a bounded Velocity plugin JAR, descriptor, entrypoint class, Java target, and annotation evidence. |

### `minecraft-skills fabric`

| Subcommand                 | Purpose                                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `toolchain <game-version>` | Resolve the maintained mapping mode and Loom plugin, plus bounded Loader, Intermediary, and Yarn candidates from official Fabric Meta. |
| `validate-mod <file.jar>`  | Validate bounded current `fabric.mod.json` schema-v1 and archive structure offline.                                                    |

#### `minecraft-skills fabric api`

| Subcommand                                                                                                         | Purpose                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `types <game-version>`                                                                                             | Search official public Fabric API Javadoc type names with `--query`, `--package-prefix`, and `--limit`.          |
| `members <game-version>`                                                                                           | Search declared public Fabric API members with `--query`, `--type`, `--kind`, `--package-prefix`, and `--limit`. |
| `member-details <game-version> --fabric-api-version <version> --javadoc-path <path> --javadoc-fragment <fragment>` | Extract bounded declaration and documentation text for one exact member returned by `members`.                   |

Searches cover public Fabric API types and declared members for the exact Minecraft version.
For `member-details`, copy `fabricApiVersion`, `javadocPath`, and `javadocFragment` from a `members` result to keep the lookup on the same artifact.
Javadoc text supports documented contracts, not undocumented runtime guarantees; see [source and parsing boundaries](SOURCE_STRATEGY.md#fabric-api-surface) for coverage and limits.

#### `minecraft-skills fabric mods`

| Subcommand              | Purpose                                                                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `inventory <directory>` | Inventory direct lowercase `.jar` files and report bounded identity, hash, metadata, and validation facts. |
| `diff <left> <right>`   | Compare two inventories by unique valid mod ID and keep ambiguous entries explicit.                        |

### `minecraft-skills velocity`

| Subcommand  | Purpose                                                                                      |
| ----------- | -------------------------------------------------------------------------------------------- |
| `toolchain` | Resolve the current Velocity API coordinate, documentation, and applicable Java requirement. |

### `minecraft-skills modrinth`

| Subcommand                    | Purpose                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| `search <query>`              | Search public Modrinth projects with optional version, type, loader, and category filters.                |
| `versions <project>`          | List public versions for one project.                                                                     |
| `compatibility <project...>`  | Find common game-version/loader metadata pairs across projects without claiming runtime interoperability. |
| `get <resource> [identifier]` | Read supported public project, version, user, taxonomy, or statistics resources.                          |
| `validate-pack <file.mrpack>` | Validate a local Modrinth pack archive and index without downloading referenced files.                    |

### `minecraft-skills server`

| Subcommand                   | Purpose                                                                                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `validate-properties [file]` | Conservatively validate Java Properties syntax, stable scalar types, duplicates, and file-local correlations without returning values. |

### `minecraft-skills player-profile`

| Subcommand           | Purpose                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `lookup-name <name>` | Resolve bounded Java profile identity through a fixed Mojang service.                      |
| `textures <uuid>`    | Verify signed texture metadata and profile/session binding through a fixed Mojang service. |

### `minecraft-skills player-skin`

| Subcommand               | Purpose                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| `validate-layout <file>` | Combine complete PNG structure checks with accepted Java skin dimensions and optional face rectangles. |

### `minecraft-skills player-texture`

| Subcommand                                                 | Purpose                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `download <hash> --kind <texture-kind> --output <new.png>` | Download one skin, cape, or elytra PNG from the fixed official host into a new file. |

### `minecraft-skills blockbench`

| Subcommand                       | Purpose                                                                                                         |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `inspect-project <file.bbmodel>` | Inspect bounded project metadata and exact animation/group names without claiming rendering or export validity. |

### `minecraft-skills rcon`

| Subcommand         | Purpose                                                              |
| ------------------ | -------------------------------------------------------------------- |
| `init`             | Write a new example configuration with a selected permission preset. |
| `status`           | Inspect resolved configuration without printing secrets.             |
| `run <command...>` | Run one command only when the selected profile allows it.            |

See [RCON](RCON.md) for configuration locations, permission presets, and MCP behavior.

### `minecraft-skills data`

| Subcommand                           | Purpose                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| `manifest`                           | List heavy generated surfaces and their download metadata.                           |
| `fetch <kind> [--version <version>]` | Download and verify data by kind, or select one manifest entry with `--path <path>`. |
| `cache-dir`                          | Print the resolved cache root.                                                       |
| `cache-list`                         | List cached entries.                                                                 |
| `cache-clean`                        | Remove cached generated data for the current data version.                           |
| `coverage`                           | Summarize bundled and downloadable fact coverage.                                    |

### `minecraft-skills skill`

| Subcommand                    | Purpose                                        |
| ----------------------------- | ---------------------------------------------- |
| `list`                        | List bundled Agent Skill folders.              |
| `show <name>`                 | Print one packaged Agent Skill payload.        |
| `write <name> --output <dir>` | Write one packaged Agent Skill folder to disk. |

### `minecraft-skills source`

| Subcommand                       | Purpose                                                                     |
| -------------------------------- | --------------------------------------------------------------------------- |
| `policy`                         | Get the project-wide source and redistribution policy.                      |
| `tiers` / `tier <id>`            | List source tiers or get one tier.                                          |
| `datasets` / `dataset <id>`      | List approved structured community datasets or get one dataset.             |
| `search <query> [--kind <kind>]` | Search the catalog. Set `--kind community-dataset` for structured datasets. |

### `minecraft-skills domain`

| Subcommand      | Purpose                                                           |
| --------------- | ----------------------------------------------------------------- |
| `list`          | List supported authoring domains.                                 |
| `show <domain>` | Get one domain's description, status, skill, and primary sources. |

### `minecraft-skills reference`

| Subcommand | Purpose                                                          |
| ---------- | ---------------------------------------------------------------- |
| `list`     | List bundled reference documents, optionally narrowed by domain. |

### `minecraft-skills evaluation`

Evaluation history is disabled by default. When explicitly enabled, the MCP server stores raw tool
arguments and results under `~/.minecraft-skills/evaluation`; it does not store conversation text,
ordinary CLI commands, MCP resources, or prompts. It never uploads, expires, or deletes records
automatically. Restart the MCP server after enabling recording so agents receive its evaluation
instructions.

| Subcommand                                                           | Purpose                                                                                    |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `status`                                                             | Show global and current-directory effective state, marker, storage path, and record count. |
| `enable` / `disable`                                                 | Change the global opt-in without deleting existing records.                                |
| `search [query] [filters]`                                           | Search newest summaries without displaying raw requests or responses.                      |
| `show <id>`                                                          | Display one complete raw record after a privacy warning.                                   |
| `rate <id> --score <1-5> --information-need <text> --comment <text>` | Add or replace an evaluation; repeat `--missing-feature <key>=<summary>` as needed.        |
| `gaps [query] [filters]`                                             | Group recurring missing capabilities by stable key.                                        |
| `delete <id...>`                                                     | Delete named records.                                                                      |
| `delete --all --yes`                                                 | Explicitly delete all records and owned crash-residue record temp files.                   |

`search` filters are `--tool <name>`, `--evaluated <true|false>`, `--min-score <1-5>`,
`--max-score <1-5>`, `--missing-feature <key>`, `--since <ISO timestamp>`,
`--until <ISO timestamp>`, and `--limit <1-100>`. The free-text query searches only tool and
evaluation metadata. `gaps` accepts the same filters except `--evaluated`; its query searches gap
metadata, and it returns every matching aggregate.

Create `.minecraft-skills/evaluation.disabled` in a sensitive project to override the global
opt-in. See [Optional Evaluation History](EVALUATION_HISTORY.md) for raw-data warnings, MCP-root
fallback behavior, record schema, score anchors, and the manual sanitized Issue flow.

## MCP

The MCP server exposes the same catalog as flat tools, resources, and prompts. This section groups
the flat tool namespace by purpose; see the [MCP package reference](../packages/mcp/README.md#tools)
for package-level tool details and input schemas.

### Evaluation History

When optional recording is enabled, ordinary tool results include an evaluation receipt and record ID.
Use `get_evaluation_status`, `list_pending_evaluations`, and `record_tool_evaluation` to inspect recording and evaluate results.
Evaluate each call from its own receipt; do not match same-name calls by order or timestamp.
Reuse stable missing-feature keys for the same capability. See [evaluation history](EVALUATION_HISTORY.md) for privacy, record fields, and scoring guidance.

### Authoring Guidance

| Tools                                                | Purpose                                                                                                                    |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `search_catalog`                                     | Search guidance, support, sources and references. For datasets, use `{"query":"PrismarineJS","kind":"community-dataset"}`. |
| `get_authoring_context`                              | Get preflight, evidence and a compact index of domain guidance.                                                            |
| `get_authoring_preflight`, `get_evidence_bundle`     | Check support and obtain provenance before authoring.                                                                      |
| `list_authoring_*`, `get_authoring_*`                | Read checklists, recipes, scenarios, guardrails, and diagnostics.                                                          |
| `search_authoring_scenarios`, `get_authoring_plan`   | Find a scenario ID or pass a known ID in `scenario`. Include `version` for preflight and evidence.                         |
| `list_claim_policies`, `get_claim_policy`            | Read evidence and wording policies.                                                                                        |
| `list_output_requirements`, `get_output_requirement` | Read generated-output checks.                                                                                              |
| `list_fact_surfaces`, `get_fact_surface`             | Read what each machine-verifiable surface can prove.                                                                       |

### Versions, Data, and Search

| Tools                                                                  | Purpose                                                                                                        |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `latest_version`, `list_versions`, `get_version`, `compare_versions`   | Resolve, list, inspect, or compare bundled Java versions.                                                      |
| `get_support_matrix`, `list_version_support`                           | Inspect bundled and downloadable support by version and domain.                                                |
| `list_pack_formats`, `get_pack_format`, `find_versions_by_pack_format` | List format mappings. For either lookup, pass `domain` as `datapack` or `resourcepack`.                        |
| `get_coverage_summary`, `get_data_manifest`                            | Inspect fact coverage and downloadable surfaces.                                                               |
| `get_cache_status`, `fetch_data`, `clean_cache`                        | Inspect or manage heavy generated data.                                                                        |
| `get_pack_migration_plan`                                              | Pass `domain`, `from`, `to` and optional `paths` to compare formats, vanilla paths and selected schemas.       |
| `classify_pack_files`, `get_pack_file_schema`                          | Classify `paths` or inspect one `path` for a version. Specify `domain` for shared paths such as `pack.mcmeta`. |
| `validate_pack_files`                                                  | Pass `domain` and a `files` array of `{path, content}` for one or more data pack or resource pack files.       |
| `search_all`                                                           | Search across the major version-aware fact surfaces.                                                           |

### Data Packs

| Tools                                                                                                     | Purpose                                                                                                                    |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `get_server_reports`                                                                                      | Read extracted official server report summaries.                                                                           |
| `search_commands`, `compare_commands`                                                                     | Inspect command-tree paths and changes.                                                                                    |
| `search_registry_entries`, `compare_registry_entries`                                                     | Inspect official registry indexes and changes.                                                                             |
| `get_datapack_schema_surface`, `search_datapack_schema`, `compare_datapack_schema`                        | Inspect observed versioned JSON shapes.                                                                                    |
| `validate_datapack_project`                                                                               | Validate a bounded project and supported reference graphs. Supply `expectedRecipeResults` to check fixed items and counts. |
| `resolve_datapack_tag`                                                                                    | Resolve a selected tag across ordered packs with append/replace, nested/optional entries and bounded evidence.             |
| `find_datapack_entries`                                                                                   | Search indexed data pack commands, schema paths and vanilla paths.                                                         |
| `get_mojang_version_metadata`, `fetch_mojang_server_jar`                                                  | Resolve official downloads and cache a verified server JAR.                                                                |
| `search_vanilla_datapack_json_files`, `search_vanilla_datapack_json_content`, `get_vanilla_datapack_json` | Search or read exact `data/**/*.json` content from the verified JAR.                                                       |
| `get_vanilla_inventory`, `search_vanilla_paths`, `compare_vanilla_paths`                                  | Inspect or compare extracted vanilla paths.                                                                                |

### Resource Packs

| Tools                                                                                               | Purpose                                                                                                                                 |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `get_resourcepack_model_summary`, `search_resourcepack_models`                                      | Read or search model and item-definition summaries.                                                                                     |
| `get_resourcepack_assets_status`, `fetch_resourcepack_assets`                                       | Inspect or populate the external vanilla asset cache.                                                                                   |
| `search_resourcepack_assets`, `find_resourcepack_assets`, `get_resourcepack_asset`                  | Search, discover, or read cached vanilla assets.                                                                                        |
| `search_vanilla_paths`, `compare_vanilla_paths`                                                     | Search or compare extracted vanilla asset paths.                                                                                        |
| `inspect_resourcepack_png_alpha_bounds`, `validate_resourcepack_png`, `validate_player_skin_layout` | Inspect PNG structure, alpha bounds, or Java skin layout.                                                                               |
| `validate_resourcepack_project`                                                                     | Check known asset JSON, paired texture metadata, sounds and supported references. Set `embeddedAssets` for resources supplied by a mod. |
| `validate_resourcepack_translations`                                                                | Compare selected locale keys and placeholders without returning values.                                                                 |

### Plugins, Platforms, and Diagnostics

| Tools                                                                                                                                             | Purpose                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_paper_plugin_data`, `get_paper_api_reference`, `get_paper_api_index`, `compare_paper_api`                                                    | Resolve Paper support, dependencies, documentation, and package/class indexes.                                                                                                                                               |
| `get_paper_api_surface`, `search_paper_types`, `search_paper_members`, `compare_paper_api_surface`                                                | Inspect Paper type/member surfaces and changes. Type-scoped member searches include declarations from known supertypes when Javadocs hierarchy coverage is available and report the declaring type plus every searched type. |
| `get_paper_member_details`                                                                                                                        | Retrieve the exact indexed member's official declaration and documentation notes, with bounded live source evidence.                                                                                                         |
| `search_paper_events`                                                                                                                             | Find Paper/Bukkit event candidates.                                                                                                                                                                                          |
| `search_fabric_api_types`, `search_fabric_api_members`                                                                                            | Search exact-version public Fabric API type/member indexes with artifact, POM, and checksum provenance; excludes implementation, Loader, Mojang client surface, and behavior.                                                |
| `get_fabric_api_member_details`                                                                                                                   | Extract bounded official Javadoc text for one exact indexed Fabric API member; does not infer undocumented lifecycle or runtime guarantees.                                                                                  |
| `validate_paper_plugin_jar`, `validate_velocity_plugin_jar`                                                                                       | Validate bounded descriptors and supplied archive evidence.                                                                                                                                                                  |
| `get_fabric_toolchain`, `validate_fabric_mod`, `resolve_velocity_toolchain`                                                                       | Resolve platform metadata, including Fabric mapping/Loom policy, or validate supplied Fabric mod metadata.                                                                                                                   |
| `validate_fabric_mod_set`                                                                                                                         | Check a fixed selected Fabric metadata set's dependencies, aliases, runtime versions, and environment with explicit incomplete/nested coverage.                                                                              |
| `search_modrinth_projects`, `list_modrinth_project_versions`, `resolve_modrinth_compatibility`, `get_modrinth_resource`, `validate_modrinth_pack` | Search public Modrinth metadata, intersect compatibility labels, or validate supplied pack metadata.                                                                                                                         |
| `validate_server_properties`, `validate_server_access_list`, `validate_mixin_config`                                                              | Validate server configuration and bounded Mixin evidence.                                                                                                                                                                    |
| `analyze_minecraft_log`, `analyze_minecraft_performance`, `inspect_blockbench_project`                                                            | Structure diagnostics or inspect bounded project metadata.                                                                                                                                                                   |
| `inspect_java_targets`                                                                                                                            | Assess bounded extracted classfile metadata for supplied Java and preview settings; no local file or binary access.                                                                                                          |
| `compare_jar_inventories`                                                                                                                         | Compare extracted platform/ID/version/hash records with explicit duplicate and incomplete evidence.                                                                                                                          |
| `get_rcon_config_status`, `create_rcon_config`, `run_rcon_command`                                                                                | Inspect, create, or use permission-gated RCON configuration.                                                                                                                                                                 |
| `lookup_java_player_profile`, `get_verified_java_player_textures`                                                                                 | Resolve profile identity and verified signed texture metadata.                                                                                                                                                               |

### Sources

| Tools                                                         | Purpose                                                                                                          |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `list_domains`, `list_skills`, `get_skill`, `list_references` | Discover supported domains, packaged skills, and bundled references.                                             |
| `get_source_policy`                                           | Read project-wide source priorities and usage limits. For version-specific provenance use `get_evidence_bundle`. |
| `list_source_tiers`, `get_source_tier`                        | Read source priority and automation rules.                                                                       |
| `list_community_datasets`, `get_community_dataset`            | List approved structured datasets or retrieve one by ID.                                                         |

### Resources

| URI family                              | Contents                                            |
| --------------------------------------- | --------------------------------------------------- |
| `minecraft-skills://skills/<skill>/...` | Packaged Agent Skill instructions and metadata.     |
| `minecraft-skills://data/...`           | Bundled versioned data and authoring catalog files. |

### Prompts

| Prompt                        | Domain               |
| ----------------------------- | -------------------- |
| `use_minecraft_datapacks`     | Java data packs.     |
| `use_minecraft_resourcepacks` | Java resource packs. |
| `use_minecraft_paper_plugins` | Paper plugins.       |

## Package APIs

| Package                                            | Purpose                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------- |
| [`@minecraft-skills/catalog`](../packages/catalog) | Typed, validated read, search, comparison, analysis, and validation APIs. |
| [`@minecraft-skills/lint`](../packages/lint)       | Offline target checks with `lint`, `lintExitCode`, and `lintSkill`.       |
| [`@minecraft-skills/data`](../packages/data)       | Direct access to bundled JSON, text, and Agent Skill payloads.            |
| [`@minecraft-skills/rcon`](../packages/rcon)       | RCON configuration, permission, and execution utilities.                  |

The Catalog API follows the same capability groups as the CLI and MCP server:

| API group                 | Purpose                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------- |
| Authoring                 | Context, preflight, plans, recipes, scenarios, diagnostics, policies, and evidence.     |
| Versions and pack formats | Version metadata, support, aliases, pack formats, and comparisons.                      |
| Data packs                | Commands, registries, schemas, vanilla data, migrations, and project validation.        |
| Resource packs            | Paths, models, assets, PNGs, skins, audio, translations, and project validation.        |
| Paper and modding         | Paper APIs/events, Fabric and Velocity metadata, and Modrinth metadata.                 |
| Analysis and validation   | Logs, performance series, access lists, server properties, JARs, Mixin, and Blockbench. |

Use the package README linked in the first table for exact exports, input types, limits, and return
shapes instead of copying a large import list into this guide.

## Agent Skills

| Skill                                                                             | Purpose                                                                                  |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [`minecraft-datapacks`](../packages/data/data/skills/minecraft-datapacks)         | Version-aware data pack commands, schemas, vanilla data, project checks, and migrations. |
| [`minecraft-resourcepacks`](../packages/data/data/skills/minecraft-resourcepacks) | Version-aware pack formats, assets, models, validation, and migrations.                  |
| [`minecraft-paper-plugins`](../packages/data/data/skills/minecraft-paper-plugins) | Paper-first API, event, lifecycle, scheduling, evidence, and migration guidance.         |

Export a skill with the CLI `skill write` command or read it through the MCP skill resources.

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

## Detailed References

| Reference                                                    | Contents                                                                      |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| [Version Support](VERSION_SUPPORT.md)                        | Version-by-version bundled and downloadable coverage.                         |
| [Source Strategy](SOURCE_STRATEGY.md)                        | Source tiers, redistribution, provenance, and safe claim wording.             |
| [RCON](RCON.md)                                              | Configuration, profiles, permissions, and MCP behavior.                       |
| [Optional Evaluation History](EVALUATION_HISTORY.md)         | Local opt-in, privacy, schema, scoring, gap analysis, and sanitized feedback. |
| [Mixin Configuration Validation](MIXIN_CONFIG_VALIDATION.md) | Audited source, checked fields, limits, and explicit non-goals.               |
| [WAVE Audio Inspection](WAVE_AUDIO_INSPECTION.md)            | WAVE parser and sample-metric boundary.                                       |
| [CLI Package Reference](../packages/cli/README.md)           | Exact CLI examples and command-specific behavior.                             |
| [MCP Package Reference](../packages/mcp/README.md)           | Package-level tool details, resources, and prompts.                           |
| [Catalog Package Reference](../packages/catalog/README.md)   | Complete TypeScript API examples and behavior.                                |

Minecraft Wiki is human-only background for this project. Automated workflows should use bundled
data, allowed structured datasets, official sources, and evidence bundles as defined by the
[Source Strategy](SOURCE_STRATEGY.md).

## Migration evidence

See [Bounded comparison of caller-normalized migration snapshots](MIGRATION_SNAPSHOTS.md) for the input contract, CLI/MCP/API entrypoints and evidence limits.
See [Conservative legacy custom-model-data item-model conversion](LEGACY_ITEM_MODEL_MIGRATION.md) for the input contract, CLI/MCP/API entrypoints and evidence limits.
See [Exact decoded-PNG comparison with capture-condition matching](MIGRATION_CAPTURES.md) for the input contract, CLI/MCP/API entrypoints and evidence limits.
