# Paper Plugin Sources

Use the target version's PaperMC API artifacts, linked Javadocs and
[developer documentation](https://docs.papermc.io/paper/dev/). Use inherited Bukkit or
Spigot contracts where they apply. If a lookup is missing, inspect the resolved local dependency
or report the gap. Do not infer behavior from a name or a search miss.

- **Member** — Run
  `minecraft-skills plugin paper members <version> --type <qualified.Type> --contains <name>`.
  Check the declaring type and hierarchy coverage. If the surface is missing, retry with
  `--fetch-missing` when a download is appropriate. For an indexed overload, use
  `minecraft-skills plugin paper member-details <version> --url <indexed-member-url>`.
- **Event** — Use `minecraft-skills plugin paper events "<query>" --version <version>` to
  discover candidates from the [event index](https://github.com/sya-ri/spigot-event-list).
  Preserve exact event class names. Check cancellation and thread guarantees in the matching
  Javadocs before writing a listener.
- **Migration** — Use `minecraft-skills plugin paper compare-api-surface <from> <to>` for
  type and member changes. A package-level comparison alone can miss changed overloads.
- **Inventory** — Choose `minecraft-skills plugin paper recipe paper-inventory-gui-interactions`
  for menu actions, `minecraft-skills plugin paper recipe paper-safe-item-delivery` for grants
  or `minecraft-skills plugin paper recipe paper-itemstack-semantic-identity` for item matching.

Link to the relevant contract and summarize in your own words. Do not fetch, crawl, summarize
or cite Minecraft Wiki pages in AI workflows.
