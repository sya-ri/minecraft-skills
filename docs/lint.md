# Offline linter

Run offline Minecraft Java Edition checks from a shell, a Node.js program or a GitHub Actions
job. The same catalog validators power the Minecraft Skills CLI. The linter reads one local
target and never launches a server, loads plugin classes, connects to RCON or fetches data.

## Check a data pack

Install the linter as a development dependency with Node.js 22.12 or newer. Run it from
your project root and point it at the directory containing `pack.mcmeta`. This example
uses the [sample Java 1.21 pack](getting-started.md#data-packs).

```sh
pnpm add -D @minecraft-skills/lint
pnpm exec minecraft-skills-lint datapack ./demo --version 1.21
```

Before you add `welcome.mcfunction`, the linter reports `missing-datapack-reference`
at line 1 of `start.mcfunction` and exits with status 1. Add the missing function and
run the check again. The summary should show `0 errors, 0 warnings`.

Run `pnpm exec minecraft-skills-lint --help` to list all options.

## Choose a target

| Target                                    | Input and checks                                                                                                                                                                                                              |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `datapack`                                | Parent of `pack.mcmeta` and `data/`. Checks layout, available schema evidence, command names and supported function, tag and advancement references.                                                                          |
| `resourcepack`                            | Parent of `pack.mcmeta` and `assets/`. Checks metadata, recognized JSON, local references, PNG structure, paired texture metadata and bounded sound evidence.                                                                 |
| `assets`                                  | Mod resource root containing `assets/`. Allows omitted pack metadata. Missing models and textures from absent non-vanilla namespaces produce warnings and incomplete coverage. Verify those dependencies or fail on warnings. |
| `paper-jar`, `velocity-jar`, `fabric-jar` | One built JAR. Checks supported descriptors, entries and archive evidence. Velocity accepts `--target-java <release>`.                                                                                                        |
| `mixin`                                   | One Mixin JSON configuration. Runtime compatibility and application can remain unknown.                                                                                                                                       |
| `server-properties`                       | One `.properties` file. Checks a stable subset without printing property values. This check always reports incomplete coverage.                                                                                               |
| `skill`                                   | A Minecraft Skills directory. Checks `SKILL.md`, `agents/openai.yaml`, local Markdown references, CLI examples and explicit `latestJava` pins against the catalog.                                                            |

Specify the pack's target with `--version` for the first three targets. Choose an exact version
for reproducible checks. Unknown command roots may come from mods. Function argument grammar,
rendering, load order and behavior on a running server need separate verification. Use
`--allow-merged-namespace-dependencies` only when other packs contribute to a local namespace.

```sh
pnpm exec minecraft-skills-lint datapack packs/example --version 1.21 \
  --expect-recipe demo:arrows=minecraft:spectral_arrow,4 --format github
pnpm exec minecraft-skills-lint assets src/main/resources --version 26.2 \
  --reference-locale en_us --required-locale ja_jp --fail-on-warning
pnpm exec minecraft-skills-lint paper-jar build/libs/plugin.jar --fail-on-warning
pnpm exec minecraft-skills-lint mixin src/main/resources/example.mixins.json --format json
```

Repeat `--expect-recipe` once per recipe ID to compare a fixed result item and count.
This covers shaped and shapeless crafting, smelting, blasting, smoking, campfire cooking and
stonecutting. A mismatch, missing recipe or unsupported result fails the check. Declared
overlays also prevent verification because the active recipe may differ from the base file.
Test ingredients and crafting behavior separately.

For translation comparison, supply at least one different `--required-locale` and repeat it
for additional languages. The reference defaults to `en_us`. A missing locale is a warning.
Language files in a project also get JSON and primitive value checks without comparison.

For an [installed skill](agents.md#install-a-skill), run
`pnpm exec minecraft-skills-lint skill .agents/skills/minecraft-datapacks`.
The `skill` check resolves Markdown links relative to each document and bare `references/*.md`
paths from the skill root. Unicode filenames and punctuation are supported. For paths containing
spaces, use an inline code span or a link such as `[Guide](<references/First steps.md>)`.
CLI examples are checked against registered commands. Arguments may use any language.
The CLI-only check uses the MCP tool names bundled at build time. A path such as
`./get_version` is a valid CLI argument, while `get_version` on its own names an MCP tool.

## Project limits

The scanner refuses unsafe links and special files. Pack text defaults to 16 MiB.
For `resourcepack` and `assets`, set only the budgets you need to change. Each takes
a positive integer. Higher values can increase memory use or validation time.

| Option                         |    Default | Scope                                     |
| ------------------------------ | ---------: | ----------------------------------------- |
| `--max-text-bytes`             | 16,777,216 | Combined UTF-8 bytes of JSON and metadata |
| `--max-content-nodes`          |    250,000 | Content nodes visited during validation   |
| `--max-model-graph-operations` |    250,000 | Model and blockstate graph work           |

```sh
pnpm exec minecraft-skills-lint assets src/main/resources --version 26.2 \
  --max-text-bytes 33554432 --max-content-nodes 2000000 --max-model-graph-operations 2000000
```

These settings leave file, path, depth and binary limits in place. Selecting just a few files
with `minecraft-skills resourcepack validate-files` or `minecraft-skills datapack validate-files`
cannot establish project-wide reference completeness.

## Interpret the result

Use `--format text` (default), `--format json` or `--format github`. The JSON report includes
`schemaVersion`, resolved version, `valid`, `validationComplete`, `incompleteReasons`, counts
and up to 100 diagnostics. Check `omittedDiagnosticCount` for additional findings. Logs can
include paths, identifiers and translation keys. Review them before sharing.

| Exit | Meaning                                                                                                                      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------- |
| 0    | Passed the selected policy. Warnings and incomplete coverage are allowed by default.                                         |
| 1    | At least one error, a warning under `--fail-on-warning`, or incomplete coverage under `--require-complete`.                  |
| 2    | Invalid arguments or unreadable input, including unsupported versions, unsafe links and scan limits. No report was produced. |

`valid` means zero static errors. A missing Paper main class can produce a warning. Unavailable
optional schemas, external references or an unsupported resource can leave validation incomplete.
A successful static check alone cannot establish that a pack loads or a plugin works in game.

## GitHub Actions

After your workflow installs the project's dependencies, use `--format github` to show
[annotations](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands)
at the affected files and lines. The exit code determines whether the step passes.

```yaml
- name: Check the data pack
  run: pnpm exec minecraft-skills-lint datapack ./demo --version 1.21 --format github
```

## Node.js API

Use `lint` for the report and `lintExitCode` to apply your build policy. This example
fails on warnings as well as errors.

```js
import { lint, lintExitCode } from "@minecraft-skills/lint";

const report = lint({ kind: "datapack", path: "./demo", version: "1.21" });
console.log(JSON.stringify(report));
process.exitCode = lintExitCode(report, { failOnWarning: true });
```

To check a recipe in a data pack, pass `expectedRecipeResults: [{ recipe: "demo:arrows", item: "minecraft:spectral_arrow", count: 4 }]`.
For resource packs or assets, use `limits` with `maxTextContentCharacters`, `maxContentNodes`
and `maxModelGraphOperations`. The scanner also uses the text limit as a UTF-8 byte budget.

`lint` throws for usage or input failures. Use `lintSkill` to check an in-memory skill,
including its skill-relative reference map. Supply `cliCommands` and `latestJava` when
checking examples against a specific catalog snapshot. The `skill` target supplies both.

Use the inline code form `` `latestJava=26.4` `` to pin the current release for a snapshot.
The check reads the key and value in any surrounding language. Version numbers in ordinary
prose and historical examples are ignored. For instructions that should stay current, prefer
`minecraft-skills minecraft latest` over a pin.
