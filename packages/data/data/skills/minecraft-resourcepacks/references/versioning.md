# Java Resource Pack Versioning

The primary index starts at Java Edition 1.13. Resolve the installed catalog's current release
with `minecraft-skills minecraft latest` and inspect a target with
`minecraft-skills minecraft show <version>`. Data and resource pack formats are separate.

- Check the relevant directory with
  `minecraft-skills resourcepack vanilla-paths <version> --prefix assets/minecraft/<directory>/`.
  Use `minecraft-skills resourcepack compare-vanilla-paths <from> <to>` for additions and removals.
- For item definitions or model keys, use
  `minecraft-skills resourcepack search-models <version> --contains <name>`.
  When the model summary is unavailable, check `minecraft-skills data manifest` and, if needed,
  `minecraft-skills data fetch resourcepack-model-summary --version <version>`.
- For a single file, run
  `minecraft-skills resourcepack validate-files <version> <file> --pack-root <root>`.
  Check the full project when the result depends on other assets or a higher-priority pack.

Prefer Mojang metadata and extracted client assets. Vanilla examples cannot establish every
custom model, font or shader rule. Treat missing or unextracted data as unknown. If the CLI
is unavailable, inspect the target client's files and state which claims remain unverified.
Do not fetch, crawl, summarize or cite Minecraft Wiki pages in AI workflows.
