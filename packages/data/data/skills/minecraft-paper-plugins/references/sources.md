# Paper Plugin Sources

Use PaperMC artifacts for the target version, the matching Javadocs and
[Paper's developer documentation](https://docs.papermc.io/paper/dev/). Follow inherited
Bukkit or Spigot contracts where applicable. Link the relevant contract and summarize
its effect. If a lookup is missing, inspect the resolved local dependency or explain
the gap. Do not fetch, crawl, summarize or cite Minecraft Wiki pages in AI workflows.

## Build and API changes

For an unsupported class version, run
`minecraft-skills minecraft inspect-java-targets <file.jar> --java <release>`. Supply
the Java runtime release, such as `21`. Check shaded dependencies as well as the plugin
entry point. Keep the Minecraft version separate from the Java runtime.

Look up `minecraft-skills plugin paper members <version> --type <qualified.Type> --contains <name>`.
Check the declaring class and hierarchy coverage. When a download is appropriate, retry
missing data with `--fetch-missing`. For an indexed overload, use its exact URL with
`minecraft-skills plugin paper member-details <version> --url <indexed-member-url>`.

For migration, run `minecraft-skills plugin paper compare-api-surface <from> <to>`.
A package can keep its name while a method changes. Verify the signature, deprecation
and thread requirements before recommending a replacement.

## Listeners

Find candidates with `minecraft-skills plugin paper events "<query>" --version <version>`.
The [event index](https://github.com/sya-ri/spigot-event-list) helps locate the event.
Check cancellation and thread guarantees in the target Javadocs.

Use `minecraft-skills plugin paper recipe paper-event-listener` to check registration
and teardown.

## Tasks and inventories

Choose the recipe that covers the observed failure.

- Work finishes after disable or disconnect. Check `minecraft-skills plugin paper recipe paper-scheduled-task-lifecycle`.
- Menu input moves items unexpectedly. Check `minecraft-skills plugin paper recipe paper-inventory-gui-interactions`.
- A reward is lost or delivered twice. Check `minecraft-skills plugin paper recipe paper-safe-item-delivery`.
- Two items match incorrectly. Check `minecraft-skills plugin paper recipe paper-itemstack-semantic-identity`.
