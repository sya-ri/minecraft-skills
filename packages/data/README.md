# @minecraft-skills/data

Read the JSON, text and agent instructions shipped with Minecraft Skills. For typed lookups
and validators, use the [catalog API](https://minecraft-skills.s7a.dev/catalog.html).

Install with Node.js 22.12 or newer.

```sh
pnpm add @minecraft-skills/data
```

```js
import { readDataText } from "@minecraft-skills/data";

const skill = readDataText("skills/minecraft-paper-plugins/SKILL.md");
console.log(skill.includes("# Minecraft Paper Plugins"));
```

This prints `true` for the bundled instructions. To copy the complete folder, including
its references, [export the skill](https://minecraft-skills.s7a.dev/agents.html#install-a-skill)
with the CLI.

Use `getDataManifest()` to find the downloads available for this package version. The
[data and cache reference](https://minecraft-skills.s7a.dev/catalog.html#data-files-and-cache)
covers local files, optional downloads and archive limits.
