# minecraft-skills

Minecraft Skills helps you build and review data packs, resource packs and Paper plugins
for Minecraft Java Edition.

An [agent skill](#agent-skills) guides a project review. The [MCP server](#mcp-server)
gives your agent tools to look up Minecraft data and validate file contents. You can use
either on its own, combine them or [run the CLI yourself](#run-a-check-yourself).
The examples require Node.js 22.12 or newer.

## Agent skills

Each skill tells the agent which files to inspect, how to check them against your
target version and what to test in game.

| Skill                                                                                   | Example request                                             |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [`minecraft-datapacks`](packages/data/data/skills/minecraft-datapacks/SKILL.md)         | Which function calls broke when I upgraded this pack?       |
| [`minecraft-resourcepacks`](packages/data/data/skills/minecraft-resourcepacks/SKILL.md) | Which texture file is my wand model trying to load?         |
| [`minecraft-paper-plugins`](packages/data/data/skills/minecraft-paper-plugins/SKILL.md) | Does the built JAR contain the class named in `plugin.yml`? |

From the project root, pass the skill name and the directory your agent reads.
For example, install the data pack skill in `.agents/skills`.

```sh
npx minecraft-skills skill write minecraft-datapacks --output .agents/skills
```

The command writes `SKILL.md` and its supporting files to `.agents/skills/minecraft-datapacks/`.
Reopen the project and try this request.

> Use $minecraft-datapacks to review this pack for Java 1.21. Show me each missing
> function and the file that calls it. Leave the pack unchanged.

If your agent can't find the CLI, ask it to use `npx minecraft-skills`. See the
[agent guide](https://minecraft-skills.s7a.dev/agents.html#update-a-local-copy) to update a skill.

## MCP server

Your Model Context Protocol (MCP) client starts the server locally over stdio.
If your client uses `mcpServers`, add the `minecraft-skills` entry to its configuration.

```json
{
  "mcpServers": {
    "minecraft-skills": {
      "command": "npx",
      "args": ["-y", "@minecraft-skills/mcp"]
    }
  }
}
```

For clients that accept a single command line, enter `npx -y @minecraft-skills/mcp`.
Restart the client and try this request.

> Use the minecraft-skills MCP server to look up the pack format for a Java 1.21 data pack.

Look for a call to `get_pack_format` with `{"version":"1.21","domain":"datapack"}`.
The result should include `"format": 48`.

The [client guide](https://minecraft-skills.s7a.dev/agents.html#connect-an-mcp-client)
shows how to open a skill as an MCP resource. See the
[MCP reference](https://minecraft-skills.s7a.dev/mcp.html) for tools, resources and prompts.

## Run a check yourself

To find the `pack.mcmeta` format for a Java 1.21 data pack, run this in a terminal.

```sh
npx minecraft-skills minecraft pack-format 1.21 datapack
```

The JSON result includes `"format": 48`. The
[sample data pack](https://minecraft-skills.s7a.dev/getting-started.html#data-packs)
uses that format. Try it to see which line calls `demo:welcome` and how to fix the
missing function.

## Documentation

- [Minecraft Skills documentation](https://minecraft-skills.s7a.dev/)
- [Version coverage](https://minecraft-skills.s7a.dev/version-support.html)
- [Offline checks and GitHub Actions](https://minecraft-skills.s7a.dev/lint.html)
- [Package APIs](https://minecraft-skills.s7a.dev/usage.html#package-apis)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
