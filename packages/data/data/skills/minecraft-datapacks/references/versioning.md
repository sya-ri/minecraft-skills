# Java Data Pack Versioning

Use `minecraft-skills minecraft show <version>` for coverage. If the CLI is unavailable,
inspect local files for the target release and state which checks you could not run.
Prefer Mojang metadata and extracted server reports. Do not fetch, crawl, summarize or
cite Minecraft Wiki pages in AI workflows.

## Commands and functions

Use `minecraft-skills datapack commands <version> --prefix <root>` to find a command.
Look up a particular argument by its name in the command tree. For example, `targets`
below names a node where a player selector would appear in a real command.

```sh
minecraft-skills minecraft command-details 26.3 execute as targets --depth 1
```

A matching root doesn't validate arguments. Check parser constraints, redirects and any
truncation. For an upgrade, run `minecraft-skills datapack compare-commands <from> <to>`.

## Paths and JSON files

Check `minecraft-skills datapack vanilla-paths <version> --prefix data/minecraft/` for
examples. Java 1.21 changed `functions/` to `function/` and `tags/functions/` to
`tags/function/`. A vanilla inventory can omit directories used only by custom packs.

Run `minecraft-skills datapack validate-files <version> <file> --pack-root <root>` for one
file. Use `minecraft-skills datapack search-schema <version> --kind <kind>` for observed
shapes. If the data is missing, check `minecraft-skills data manifest` and, when downloads
are appropriate, run `minecraft-skills data fetch datapack-schema-surface --version <version>`.
Examples from vanilla do not cover every custom value.

## Tags and dependencies

List pack roots from lowest to highest priority. Check the release coverage first.

```sh
minecraft-skills datapack resolve-tag 26.2 minecraft:item demo:tools --pack-root ./base --pack-root ./addon
```

Inspect nested tags, optional entries and replacement order. Only add
`--allow-merged-namespace-dependencies` to `validate-project` when another pack actually
contributes to a local namespace. Confirm the dependency before treating the reference as resolved.

## Recipes

For a fixed output, add `--expect-recipe <recipe>=<item>,<count>` to `validate-project`
using the requested result. If the installed CLI lacks this option, compare the JSON directly.
Test legal offsets and mirrors for a shaped recipe. Then remove or add an ingredient and
confirm the invalid craft fails. Check the target version's result field and count separately.
