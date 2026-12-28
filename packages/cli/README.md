# minecraft-skills

Check a Minecraft Java Edition data pack, resource pack or Paper plugin from the command
line. Run this lookup with Node.js 22.12 or newer.

```sh
npx minecraft-skills minecraft pack-format 1.21 datapack
```

The result includes `"format": 48`. To check the files in your own data pack, pass the
target version and the directory containing `pack.mcmeta`.

```sh
npx minecraft-skills datapack validate-project 1.21 ./demo
```

Read the diagnostics even if the command succeeds. `validationComplete` tells you whether
the scan covered all supported checks. [Check a project](https://minecraft-skills.s7a.dev/getting-started.html)
includes a sample pack and a missing function you can fix.

Run `npx minecraft-skills help` for the commands in your installed release. The
[CLI reference](https://minecraft-skills.s7a.dev/usage.html) covers the development
branch. To use these commands in a coding agent, [install a skill](https://minecraft-skills.s7a.dev/agents.html#install-a-skill).
