import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/files.ts", "src/cli.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  deps: {
    neverBundle: ["@minecraft-skills/catalog", "yaml"],
  },
});
