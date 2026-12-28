# @minecraft-skills/rcon

Check whether a Minecraft server command matches a profile's permission rules before
sending it over RCON. Install the package with Node.js 22.12 or newer.

```sh
pnpm add @minecraft-skills/rcon
```

```ts
import { evaluateRconPermission } from "@minecraft-skills/rcon";

const decision = evaluateRconPermission("list", { preset: "readonly" });
console.log(decision.allowed, decision.normalizedCommand);
```

This prints `true list`. The check runs locally without opening a connection.
To select a server and run an allowed command, follow the
[RCON guide](https://minecraft-skills.s7a.dev/rcon.html#node-js-api).
