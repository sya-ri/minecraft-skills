---
name: minecraft-datapacks
description: Create, review, validate or migrate Java Edition data packs, including functions, command paths, tags, recipes, advancements and pack.mcmeta.
---

# Minecraft Datapacks

Use the requested Java Edition release or the project's pinned target. If neither is known,
state the assumption when using `minecraft-skills minecraft latest`. A pack format can cover
multiple releases. For a migration, keep the source and destination separate.

## Choose the check that answers the request

- **Files on disk** — Run `minecraft-skills datapack validate-project <version> <root>`
  from the directory containing `pack.mcmeta` or pass that directory as the root. Check function
  calls, load/tick tags, advancement parents and cycles. Use
  `--allow-merged-namespace-dependencies` only when other packs contribute to a local namespace.
- **Command or function** — Start with `minecraft-skills datapack commands <version> --prefix <root>`.
  For a specific argument, see [versioning](references/versioning.md). Preserve selectors, quoting
  and namespace IDs. Check whether a scheduled or tagged function actually runs in the intended
  execution context.
- **Recipe** — Verify the result item and count. For a shaped recipe, try valid offsets and
  mirrors, then remove or add an ingredient and confirm the craft fails.
- **Create or migrate** — Check `minecraft-skills minecraft pack-format <version> datapack`
  and the target's directory names. Use `minecraft-skills datapack migration-plan <from> <to>`
  for changes, then validate the resulting files against the destination. Look up a specific
  JSON shape only if the task needs it.

If the task is unclear, translate non-English user intent into concise English canonical
Minecraft terms for `minecraft-skills datapack search-scenarios "<task>" --limit 3` and
keep the user's requested response language. Keep exact identifiers, namespace IDs, file paths, and content literals unchanged.
Use `minecraft-skills datapack plan <scenario-id> <version>` only for a matching scenario.
The plan already includes preflight and evidence.

Report the target, failing file and reference, and any checks that remain incomplete. Static
checks cannot establish runtime success. When an authorized test world is available, reload
and exercise the affected entry point with a known input and expected result.
