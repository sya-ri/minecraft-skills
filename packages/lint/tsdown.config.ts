import { resolve } from "node:path";
import { defineConfig } from "tsdown";
import { readMcpToolNames } from "../maintainer/src/mcpToolNames.ts";

export default defineConfig({
  entry: ["src/index.ts", "src/files.ts", "src/cli.ts"],
  format: ["esm"],
  define: {
    __MCP_TOOL_NAMES__: JSON.stringify(readMcpToolNames(resolve(import.meta.dirname, "../.."))),
  },
  dts: true,
  clean: true,
  deps: {
    neverBundle: ["@minecraft-skills/catalog", "yaml"],
  },
});
