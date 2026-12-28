# Java Resource Pack Versioning

Check `minecraft-skills minecraft show <version>` for coverage. Prefer Mojang metadata
and extracted assets for the exact client release. If the CLI is unavailable, inspect
local target files and report what remains unknown. Do not fetch, crawl, summarize or cite
Minecraft Wiki pages in AI workflows.

## Paths and models

Use `minecraft-skills resourcepack vanilla-paths <version> --prefix assets/minecraft/<directory>/`
for directory examples and `minecraft-skills resourcepack compare-vanilla-paths <from> <to>`
to check changes. Inspect `minecraft-skills resourcepack search-models <version> --contains <name>`
for matching item definitions or models. If data is unavailable, check
`minecraft-skills data manifest` and, when a download is appropriate, run
`minecraft-skills data fetch resourcepack-model-summary --version <version>`.

For a single file, run `minecraft-skills resourcepack validate-files <version> <file> --pack-root <root>`.
Follow up with the whole project for references. Vanilla examples can omit custom models,
fonts and shaders.

## Textures and sounds

For a sprite sheet, pass `minecraft-skills validate-texture-metadata input.json` an object with
`width` and `height` from the PNG and `metadata` from the adjacent file. Check that the frame
grid fits and each frame index exists. Use the client to check atlas sampling and clipping.

Check the source recording with `minecraft-skills resourcepack sound inspect <file.wav>`
only for a WAVE file. Use the project check for references and Ogg Vorbis headers in the pack.
Confirm playback at the intended volume and position in a client when possible.

## Translations

Run `minecraft-skills resourcepack validate-translations <version> <files...> --pack-root <root> --reference-locale en_us --required-locale ja_jp`
with the actual files and requested locales. Verify both locales were present and the comparison
ran before interpreting missing keys or placeholder differences.

## Incomplete scans

Check `exceededLimits` and `validationIncompleteReasons`. If the project is larger than the
default budget, raise only the affected limit when the installed CLI supports it. Use
`--max-text-bytes` for text, `--max-content-nodes` for parsed content or
`--max-model-graph-operations` for model traversal. Repeat the full check with the same input.
