# Set up an agent

A skill gives a coding agent instructions for a particular kind of project. It can run
the CLI on files in your workspace. An MCP client can also query Minecraft data and
submit file contents to a local server over standard input and output. You can use either
integration on its own.

## Install a skill

Use Node.js 22.12 or newer. From the project root, list the names your installed package
provides and inspect the instructions before writing them.

```sh
npx minecraft-skills skill list
npx minecraft-skills skill show minecraft-datapacks
npx minecraft-skills skill write minecraft-datapacks --output .agents/skills
```

Use your agent's skills directory as `--output`. The CLI appends the skill name.
In this example the agent should discover the following files after it reloads the project.

```text
.agents/skills/minecraft-datapacks/
  SKILL.md
  agents/openai.yaml
  references/versioning.md
```

Keep the folder together. `SKILL.md` links to the checks in `references/`, and
`agents/openai.yaml` supplies a suggested prompt. If the agent can't find the
`minecraft-skills` executable, tell it to run the commands with `npx minecraft-skills`.
The instructions alone don't install the CLI.

### Pick the skill for your project

**[minecraft-datapacks](../packages/data/data/skills/minecraft-datapacks/SKILL.md)**
follows function calls, tags and recipe results. Try it on the
[broken example](getting-started.md#data-packs) before adding the second file.

> Use $minecraft-datapacks to review ./demo for Java 1.21. Why does demo:start fail?
> Report the caller and missing function without changing any files.

Look for `data/demo/function/start.mcfunction` and `demo:welcome` in the answer.
A review should leave the pack untouched.

**[minecraft-resourcepacks](../packages/data/data/skills/minecraft-resourcepacks/SKILL.md)**
follows an item or block through its models, textures and metadata.

> Use $minecraft-resourcepacks to find why demo:item/wand is missing in ./art on Java 1.21.
> Trace the texture path and tell me what to check in the client.

Expect the agent to identify the referring model and the expected PNG path, then distinguish
a missing file from an asset another pack supplies.

**[minecraft-paper-plugins](../packages/data/data/skills/minecraft-paper-plugins/SKILL.md)**
checks the built plugin, server API and behavior around events or scheduled tasks.

> Use $minecraft-paper-plugins to review build/libs/example.jar against our pinned Paper
> dependency. Check the entry point and tell me which warnings need a server test.

The answer should name the active descriptor, declared class and matching archive entry
or explain why it couldn't find one. A clean build alone doesn't prove the server can load it.

### Update a local copy

`skill write` exports the instructions bundled with the CLI you run. The source links above
track `main`, so they can be newer than npm. To check an update, export to a temporary
directory and compare it with your installed folder. The CLI refuses to overwrite existing
files by default. Use `--force` only after reviewing any edits you want to keep.

## Connect an MCP client

For clients that use `mcpServers`, add this entry to the existing configuration. Other
clients may ask for the command and arguments separately. Select the stdio transport.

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

Restart the client and ask it to call `get_pack_format` with these arguments.

```json
{ "version": "1.21", "domain": "datapack" }
```

The result should include `"format": 48`. If the client exposes prompts, try
`use_minecraft_datapacks`. A client that reads resources can open
`minecraft-skills://skills/minecraft-datapacks/SKILL.md` directly.

For [file checks](mcp.md#data-packs), send the data the tool expects. Passing a
local filename alone doesn't give `validate_pack_files` its contents. To keep files in your
workspace, run the CLI there. If a tool reports missing schema data, check the requested
version and the [cache](USAGE.md#cache) before approving a download.

[Evaluation history](EVALUATION_HISTORY.md) is off by default. Enabling it records raw tool
arguments and results locally, which can include file contents and private project data.
