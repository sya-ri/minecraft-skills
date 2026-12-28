# @minecraft-skills/catalog

Look up Minecraft Java Edition data and validate packs or plugin metadata from Node.js.
Use Node.js 22.12 or newer.

```sh
pnpm add @minecraft-skills/catalog
```

```js
import { getPackFormat } from "@minecraft-skills/catalog";

const pack = getPackFormat("java", "1.21", "datapack");
console.log(pack.format);
```

This prints `48`. Use `"resourcepack"` for the corresponding client format.

The [TypeScript examples](https://minecraft-skills.s7a.dev/catalog.html#examples) show how
to validate files in memory and read diagnostics. Check the
[version table](https://minecraft-skills.s7a.dev/version-support.html#version-table)
for data that needs a separate download.
