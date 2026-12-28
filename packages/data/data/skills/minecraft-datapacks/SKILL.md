---

name: minecraft-datapacks
description: Create, review, debug or migrate Minecraft Java Edition data packs. Use for data/ files, .mcfunction commands, load and tick tags, recipes, advancements and data pack metadata.
---

# Minecraft Datapacks

Find the pack root and the requested or pinned Java Edition release. A root `pack.mcmeta`
can describe either pack type, and a format can span releases. If the files don't settle
which type or version matters, ask before changing paths. For a request targeting the
latest release, resolve `minecraft-skills minecraft latest` and name the version you used.

## Trace the failing behavior

Start with `minecraft-skills datapack validate-project <version> <root>` on an existing
pack. Follow the first relevant diagnostic from its `path` to its `reference`. For example,
a call to `demo:welcome` in `start.mcfunction` can point to a missing `welcome.mcfunction`.
Check who supplies the namespace before adding a file.

- For a function that never runs, trace the load or tick tag, call or schedule to the
  function. Check executor, position, dimension and conditions. Look up the
  [argument path](references/versioning.md#commands-and-functions) if the syntax is in doubt.
- For a recipe, compare the declared result with the requested item and count. Check
  [ingredients and crafting behavior](references/versioning.md#recipes) independently.
- For a broken advancement, follow its parent chain and check for a missing parent or cycle.
  For a tag shared across packs, inspect [pack order](references/versioning.md#tags-and-dependencies).

For a command review that spans several functions, find a matching scenario with
`minecraft-skills datapack search-scenarios function --limit 3` and use its ID in
`minecraft-skills datapack plan <scenario-id> <version>` for the target preflight and evidence.

## Create or migrate a pack

Check `minecraft-skills minecraft pack-format <version> datapack` and the
[target paths and JSON shapes](references/versioning.md#paths-and-json-files) before writing.
For an upgrade, run `minecraft-skills datapack migration-plan <from> <to>`. Keep the two
releases separate and validate the finished pack against the destination.

Keep a review read-only. For a requested fix, preserve namespace IDs, selectors, quoting and
unrelated files. Rerun the failing check. If authorized to test in a world, reload and
exercise the actual entry point with a known input. In the user's language, identify the
target, file, cause and result. State which references or runtime effects remain unverified.
