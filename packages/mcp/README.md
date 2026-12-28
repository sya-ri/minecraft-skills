# @minecraft-skills/mcp

Give an MCP client versioned Minecraft Java Edition lookups and checks for pack files
and Paper plugins. The server runs locally over stdio using Node.js 22.12 or newer.

Add this entry to your client's server configuration and restart the client.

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

Ask the client to call `get_pack_format` with `{"version":"1.21","domain":"datapack"}`.
Look for `"format": 48` in the response. The [agent guide](https://minecraft-skills.s7a.dev/agents.html)
also shows how to use the packaged instructions.

Use `tools/list` for the schemas in your installed release. See the
[MCP reference](https://minecraft-skills.s7a.dev/mcp.html) for examples and input limits.
[Evaluation history](https://minecraft-skills.s7a.dev/evaluation-history.html) is disabled
by default. If enabled it stores raw arguments and results locally.
