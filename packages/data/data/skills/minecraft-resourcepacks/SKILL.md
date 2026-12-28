---

name: minecraft-resourcepacks
description: Create, review, debug or migrate Minecraft Java Edition resource packs and mod assets under assets/. Use for item and block models, textures, animations, fonts, sounds, translations and resource pack metadata.
---

# Minecraft Resourcepacks

Identify the requested Java Edition release, active pack order and root containing `assets/`.
A root `pack.mcmeta` alone doesn't identify the pack type. Ask when the target is unclear
and affects the fix. For a request for the latest release, resolve
`minecraft-skills minecraft latest` and record which release you used.

## Find the first broken link

Run `minecraft-skills resourcepack validate-project <version> <root>`. For mod resources,
use the directory above `assets/` and append `--embedded-assets`. Identify which mod or
pack supplies external references. If the scan stops early, check the
[reported limit](references/versioning.md#incomplete-scans) before drawing conclusions.

- For a missing model, follow the item definition or blockstate through each parent and
  texture variable. Check namespace and case. For example, `demo:item/wand` as a texture
  points to `assets/demo/textures/item/wand.png`. As a model it points to a different file.
- For blank or clipped art, run
  `minecraft-skills resourcepack inspect-png-alpha <png> --require-nonempty`. Compare visible
  bounds, dimensions and colors with the request. Check the [animation frames](references/versioning.md#textures-and-sounds)
  in the adjacent `.png.mcmeta`.
- For missing text, [compare the requested locales](references/versioning.md#translations).
  Preserve placeholders and intentional fallback behavior.
- For missing audio, follow the event in `sounds.json` to the [sound file](references/versioning.md#textures-and-sounds)
  and check which pack defines it.

For a wider model review, run `minecraft-skills resourcepack search-scenarios model --limit 3`.
Pass a matching ID to `minecraft-skills resourcepack plan <scenario-id> <version>` to get
the preflight and evidence for your target client.

## Create or migrate assets

Look up `minecraft-skills minecraft pack-format <version> resourcepack` and the
[target paths](references/versioning.md#paths-and-models) before writing files. For an upgrade,
use `minecraft-skills resourcepack migration-plan <from> <to>` and validate the assembled
destination pack. Preserve the original files during a review.

After a fix, rerun the failing check. If a test client is available, reload with the same
pack order and examine the affected item, animation or sound. Report the target, first broken
reference, expected path and what you observed in the user's language. Say which visual or
audio checks still need a client.
