# Java Data Pack Versioning

The primary index starts at Java Edition 1.13. Resolve the installed catalog's current
release with `minecraft-skills minecraft latest` and inspect a specific target with
`minecraft-skills minecraft show <version>`.

- Use `minecraft-skills datapack vanilla-paths <version> --prefix data/minecraft/` to
  check directory spelling. For example, a function path can change from `functions/` to
  `function/` across releases. Check its tag directory too.
- Use `minecraft-skills minecraft command-details <version> <node>` for a command tree,
  or `minecraft-skills datapack compare-commands <from> <to>` for a migration. A known
  root alone does not establish the validity of its arguments.
- Use `minecraft-skills datapack search-schema <version> --kind <kind>` for observed vanilla
  JSON shapes. For one file, run
  `minecraft-skills datapack validate-files <version> <file> --pack-root <root>`.
  If schema data is missing, check `minecraft-skills data manifest` and, when needed,
  `minecraft-skills data fetch datapack-schema-surface --version <version>`.

Prefer Mojang metadata and extracted server reports. Observed examples cannot prove every
custom value is valid. Treat missing or unextracted data as unknown. If the CLI is unavailable, check
local target-version files and state which claims remain unverified. Do not fetch, crawl,
summarize or cite Minecraft Wiki pages in AI workflows.
