# Check a project

Use Node.js 22.12 or newer. The examples run the published CLI with `npx`.
You can try the first check in an empty directory. If you already have a project,
substitute its Java Edition version and the directory that contains `pack.mcmeta`.

## Data packs

A function can refer to another function that the server will never find. To see the
diagnostic, create a pack with just the caller. These commands use a POSIX shell.

```sh
mkdir -p demo/data/demo/function
echo '{"pack":{"pack_format":48,"description":"Check a function"}}' > demo/pack.mcmeta
echo 'function demo:welcome' > demo/data/demo/function/start.mcfunction
npx minecraft-skills datapack validate-project 1.21 ./demo
```

The first run exits with status 1. Find `missing-datapack-reference` in the diagnostics.
The `path` points to `data/demo/function/start.mcfunction`, the file that made the call.
The `reference` names what is missing, `demo:welcome`. Java 1.21 looks for it in the
singular `function/` directory under the `demo` namespace.

Add the function and repeat the same check.

```sh
echo 'say Welcome' > demo/data/demo/function/welcome.mcfunction
npx minecraft-skills datapack validate-project 1.21 ./demo
```

The second run exits with status 0 and reports `"valid": true` and `"errorCount": 0`.
To check the behavior, put the pack in a test world's `datapacks/` directory, reload it
and run `/function demo:start`. Look for `Welcome` in chat. The sample has no load tag,
so a reload alone won't call the function.

When porting an older pack, compare the releases before renaming files. For example,
Java 1.20.6 uses `functions/` where 1.21 uses `function/`. Look up the target format and
review the migration plan before testing the converted pack.

```sh
npx minecraft-skills minecraft pack-format 1.21 datapack
npx minecraft-skills datapack migration-plan 1.20.6 1.21
```

## Resource packs

Run this check on the directory that contains `assets/` and `pack.mcmeta`.
For Java 1.21, the resource pack format is 34. The data pack above uses 48.

```sh
npx minecraft-skills minecraft pack-format 1.21 resourcepack
npx minecraft-skills resourcepack validate-project 1.21 ./art
```

Suppose `assets/demo/models/item/wand.json` uses `"layer0": "demo:item/wand"` and
the report says `missing-texture`. Look for `assets/demo/textures/item/wand.png`.
Check the case of each path segment and which pack supplies the texture. If the PNG
exists but animates incorrectly, inspect its [metadata](assets.md#check-a-texture-and-its-animation).
Reload the pack in the target client and view the item in hand and in the inventory.

## Paper plugins

Use the JAR you plan to deploy. A source tree can contain files the build leaves out.

```sh
npx minecraft-skills plugin paper validate-jar ./build/libs/example.jar
```

Read the warnings even when `valid` is true. For example, `class.entry-missing-from-archive`
at `/plugin.yml/main` means the JAR doesn't contain the declared class. For
`main: dev.example.Demo`, check the archive for `dev/example/Demo.class` and confirm how
any external library is loaded. Rebuild and recheck the JAR before trying it on a test
server with the same Java and Paper versions.

## What did the check cover?

- `valid` reports whether the checks found errors. Read `warningCount` and the diagnostics
  for issues that need a decision.
- When `validationComplete` is false, look at `validationIncompleteReasons` for a pack or
  `incompleteReasons` for a Paper JAR. A scan limit, a missing dependency and an untested
  runtime behavior need different follow-up checks.
- If a lookup lacks data for your target, check [version coverage](VERSION_SUPPORT.md)
  and the [local cache](USAGE.md#cache) before changing any files.

Use [the command reference](USAGE.md#choose-an-operation) for individual files, migration
plans and other project types. To have a coding agent run these checks,
[install a skill](agents.md#install-a-skill).
