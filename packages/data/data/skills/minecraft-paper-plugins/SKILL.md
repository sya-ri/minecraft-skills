---
name: minecraft-paper-plugins
description: Build, review, debug or migrate Paper and Bukkit server plugins. Use for plugin JARs, API compatibility, events, inventories, lifecycle and Folia scheduling.
---

# Minecraft Paper Plugins

Use the requested server version or the project's pinned Paper dependency. Check the build,
plugin descriptor and deployment target for conflicts. For an unspecified new target,
`minecraft-skills plugin paper info` reports bundled support and build channel. Report any
assumption. A Java Edition release alone does not establish Paper availability.

## Choose the check that answers the request

- **Built plugin** — Run `minecraft-skills plugin paper validate-jar <file.jar>` on the
  deliverable. Check which descriptor is active, its declared entry points and the class
  paths actually shipped. Read warnings even if `valid` is true. A missing main class
  can be a warning when runtime resolution is unknown. For a load failure, correlate the
  first relevant cause in the server log with that JAR and the running Java version.
- **API or migration** — Resolve `minecraft-skills plugin paper api <version>` and use
  [sources](references/sources.md) for exact member, event and version comparisons. Verify
  behavior against the matching API contract. Compile against the project's dependencies.
- **Command** — Exercise the built handler as each supported sender. Check the reply and side
  effects for permitted, denied, malformed and boundary inputs.
- **Listener** — Use `minecraft-skills plugin paper recipe paper-event-listener`. Check
  registration, priority, prior-cancellation behavior, execution context and teardown. Keep MONITOR
  read-only. Unregistration does not stop a handler already running.
- **Delayed or async work** — Use `minecraft-skills plugin paper recipe paper-scheduled-task-lifecycle`.
  On Folia, choose the owner for the affected entity or region. Recheck ownership and session
  validity before applying results. Stop accepting work before cleanup. Cancellation alone
  does not stop running work.
- **Inventory or reward** — Use the relevant [recipe](references/sources.md). Test shift-click,
  drag, full inventory, repeated activation and disconnect where they affect item delivery.

For a less familiar task, translate non-English user intent into concise English canonical
Minecraft terms for `minecraft-skills plugin paper search-scenarios "<task>" --limit 3` and
keep the user's requested response language. Keep exact identifiers, namespace IDs, file paths, and content literals unchanged.
A matching `minecraft-skills plugin paper plan <scenario-id> <version>` includes preflight and evidence.

Report the target, evidence and remaining gaps. Distinguish descriptor checks and compilation
from an actual server load and a test of the requested behavior.
