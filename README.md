# minecraft-skills

Minecraft Skills helps coding agents build and review data packs, resource packs and
Paper plugins for Minecraft Java Edition. Each skill tells the agent which files to
inspect, how to check them against your target version and what to test in game.

## Agent skills

| Skill                                                                                   | Example request                                             |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [`minecraft-datapacks`](packages/data/data/skills/minecraft-datapacks/SKILL.md)         | Which function calls broke when I upgraded this pack?       |
| [`minecraft-resourcepacks`](packages/data/data/skills/minecraft-resourcepacks/SKILL.md) | Which texture file is my wand model trying to load?         |
| [`minecraft-paper-plugins`](packages/data/data/skills/minecraft-paper-plugins/SKILL.md) | Does the built JAR contain the class named in `plugin.yml`? |

Use Node.js 22.12 or newer. From the project root, pass the skill name and the directory
your agent reads. For example, install the data pack skill in `.agents/skills`.

```sh
npx minecraft-skills skill write minecraft-datapacks --output .agents/skills
```

The command writes `SKILL.md` and its supporting files to `.agents/skills/minecraft-datapacks/`.
Reopen the project and try this request.

> Use $minecraft-datapacks to review this pack for Java 1.21. Show me each missing
> function and the file that calls it. Leave the pack unchanged.

If your agent can't find the CLI, ask it to use `npx minecraft-skills`. The
[agent guide](https://minecraft-skills.s7a.dev/agents.html) also covers skill updates and
[connecting an MCP client](https://minecraft-skills.s7a.dev/agents.html#connect-an-mcp-client) with `npx -y @minecraft-skills/mcp`.

## Run a check yourself

You can use the CLI without an agent. For example, look up the pack format to put in
`pack.mcmeta` for a Java 1.21 data pack.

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
