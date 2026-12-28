<div class="intro">

# Minecraft Skills

Find out why a function never runs, a texture is missing or a plugin fails to load.
Check the files against your Minecraft Java Edition release and see what still needs
a test in game.

- [Check a project](getting-started.md)
- [Set up an agent](agents.md)

</div>

## What are you working on?

### Data packs

[Trace a missing function](getting-started.md#data-packs) from the call site to its file.
When more than one pack contributes to a tag, [inspect the pack order](DATAPACK_TAG_RESOLUTION.md)
to see which entries survive.

### Resource packs

[Follow a texture reference](getting-started.md#resource-packs) from a model to its PNG.
If an item looks different after an upgrade, check the
[item model conversion](migrations.md#convert-a-legacy-item-model) and
[compare captures from both clients](migrations.md#compare-client-captures).

### Paper plugins

[Inspect the built JAR](getting-started.md#paper-plugins) to see whether it contains the
class named in the descriptor. For an API change, look up the
[Paper member or event](USAGE.md#minecraft-skills-plugin-paper) for your server version.

## Find a command

Use the [CLI reference](USAGE.md) for files on disk or the [MCP reference](mcp.md) for
tool inputs. To call a check from your own code, try the [TypeScript examples](catalog.md#examples).
Check [version coverage](VERSION_SUPPORT.md) before relying on an empty result.

This site follows `main`. The [changelog](../CHANGELOG.md) lists changes awaiting release.
