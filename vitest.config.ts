import { availableParallelism } from "node:os";
import { readMcpToolNames } from "./packages/maintainer/src/mcpToolNames.ts";

// Limit simultaneous catalog imports and full data scans on many-core Windows hosts.
export default {
  define: { __MCP_TOOL_NAMES__: JSON.stringify(readMcpToolNames(import.meta.dirname)) },
  test: process.platform === "win32" && availableParallelism() > 4 ? { maxWorkers: 4 } : {},
};
