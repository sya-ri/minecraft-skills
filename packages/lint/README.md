# @minecraft-skills/lint

Check Minecraft Java Edition packs, JARs, configuration files and agent skills from local
files. The linter runs without a server or network access after installation.

To try the workspace build, run these commands from the root of the
[minecraft-skills repository](https://github.com/sya-ri/minecraft-skills).

```sh
pnpm install --frozen-lockfile
pnpm build
node packages/lint/dist/cli.mjs skill packages/data/data/skills/minecraft-datapacks
```

The shipped skill should pass with zero errors and warnings. See the
[linter guide](https://minecraft-skills.s7a.dev/lint.html) for project checks,
CI annotations and exit codes.
