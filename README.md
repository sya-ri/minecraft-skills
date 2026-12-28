# minecraft-skills

Check a Minecraft Java Edition data pack, resource pack or Paper plugin against the version
you ship. You can run the checks yourself or give a coding agent the same tools and three
project-specific skills.

With Node.js 22.12 or newer, ask which format a Java 1.21 data pack needs.

```sh
npx minecraft-skills minecraft pack-format 1.21 datapack
```

Look for `"format": 48` in the JSON. A resource pack for the same release uses a different
format, so specify the pack type even when all you have is `pack.mcmeta`.

[Check a project](https://minecraft-skills.s7a.dev/getting-started.html) walks through a
missing function from the first error to a passing check. To work in your editor,
[install an agent skill or connect the MCP server](https://minecraft-skills.s7a.dev/agents.html).

The [documentation](https://minecraft-skills.s7a.dev/) tracks `main`. Check the
[changelog](CHANGELOG.md) for differences from the npm release or see
[Contributing](CONTRIBUTING.md) to build the project locally.
