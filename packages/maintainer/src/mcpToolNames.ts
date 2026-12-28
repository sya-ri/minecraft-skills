import { readFileSync } from "node:fs";
import { join } from "node:path";

// Read the tool declarations without importing the server or its runtime dependencies.
export function readMcpToolNames(root: string): string[] {
  return ["tools.ts", "evaluation.ts"].flatMap((file) => {
    const source = readFileSync(join(root, "packages/mcp/src", file), "utf8");
    return Array.from(source.matchAll(/^[ \t]+name: "([a-z0-9_]+)",/gm), ([, name]) => name ?? "");
  });
}
