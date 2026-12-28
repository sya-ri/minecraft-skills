---

name: minecraft-paper-plugins
description: Build, review, debug or migrate Paper and Bukkit server plugins. Use for plugin JARs, API compatibility, commands, event listeners, inventories, plugin lifecycle and Folia scheduling.
---

# Minecraft Paper Plugins

Read the build dependency, plugin descriptor and requested server version. If they conflict,
identify which artifact and server are involved before changing dependencies. For a new
target, `minecraft-skills plugin paper info` shows the bundled Paper version and build
channel. Check Paper availability separately from the Java Edition release.

## Diagnose a load failure

Run `minecraft-skills plugin paper validate-jar <file.jar>` on the deliverable. Match
the active descriptor and each declared entry point to the archive. For example,
`main: dev.example.Demo` normally needs `dev/example/Demo.class`. A missing class can
be a warning even when `valid` is true. Check the dependency classloader and the first
relevant cause in the server log before blaming the descriptor. Compare the running
Java version with the [compiled target](references/sources.md#build-and-api-changes).

## Review or change behavior

- For a missing method or an upgrade, use `minecraft-skills plugin paper api <version>`.
  Verify the [declaring type and overload](references/sources.md#build-and-api-changes)
  against the project's resolved dependency. Compile and test with the project wrapper.
- For a command, try each supported sender with permitted, denied, malformed and boundary
  inputs. Check both the reply and the resulting state.
- For a listener, check [the event contract](references/sources.md#listeners), registration,
  priority, prior-cancellation behavior and execution context. Test what happens when an
  earlier listener cancels the event. Keep MONITOR read-only. Unregistering a listener
  doesn't stop a handler already running.
- For delayed work, choose the owning entity or region on Folia. Recheck ownership and
  session validity before applying results. Stop accepting work before cleanup and account
  for [running tasks](references/sources.md#tasks-and-inventories) after cancellation.
- For an inventory or reward, trace item ownership before and after each action. Check
  shift-click, drag, full inventory, repeated activation and disconnect when relevant.

For a listener review, use `minecraft-skills plugin paper search-scenarios listener --limit 3`
and pass a matching ID to `minecraft-skills plugin paper plan <scenario-id> <version>`.
Check the preflight and evidence against the actual server.

Preserve identifiers, command literals and unrelated configuration. Keep review requests
read-only. Report the server target, exact entry point or API member, and findings in the
user's language. Name which checks actually ran, including compilation, inspection of the
rebuilt JAR, loading on an authorized test server and exercising the affected behavior.
