---
name: minecraft-resourcepacks
description: Create, review, validate or migrate Java Edition resource packs and embedded assets, including models, textures, animations, fonts, sounds, translations and pack.mcmeta.
---

# Minecraft Resourcepacks

Use the requested Java Edition release or the project's pinned target. If neither is known,
state the assumption when using `minecraft-skills minecraft latest`. Keep the source and
destination separate for migrations.

## Choose the check that answers the request

- **Existing assets** — Run `minecraft-skills resourcepack validate-project <version> <root>`
  on the directory containing `assets/`. Trace a missing asset from the blockstate or item
  definition through the model, parent and texture variable to the exact PNG. Check namespace,
  path case and the adjacent `.png.mcmeta`. For embedded mod assets, append
  `--embedded-assets` and verify external references against the supplying mod.
- **Invisible or clipped textures** — Use `minecraft-skills resourcepack inspect-png-alpha <png> --require-nonempty`.
  Compare decoded pixels with the requested dimensions, transparency and colors. Check scaling,
  atlas sampling and clipping in the target client when available.
- **Translations** — Compare actual locale files with
  `minecraft-skills resourcepack validate-translations <version> <files...> --pack-root <root> --reference-locale en_us --required-locale ja_jp`.
  Substitute the requested locales. Check that the comparison actually ran.
  Keep placeholders and intentional fallback behavior intact.
- **Create or migrate** — Resolve `minecraft-skills minecraft pack-format <version> resourcepack`
  and check the target paths in [versioning](references/versioning.md). For upgrades use
  `minecraft-skills resourcepack migration-plan <from> <to>`, then validate the destination.

If the task is unclear, translate non-English user intent into concise English canonical
Minecraft terms for `minecraft-skills resourcepack search-scenarios "<task>" --limit 3` and
keep the user's requested response language. Keep exact identifiers, namespace IDs, file paths, and content literals unchanged.
A matching `minecraft-skills resourcepack plan <scenario-id> <version>` includes preflight and evidence.

Report the target, broken reference and any incomplete checks. For a visual or sound change,
distinguish file validation from reloading the pack and observing the affected asset in game.
