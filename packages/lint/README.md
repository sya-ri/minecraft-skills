# @minecraft-skills/lint

Check Minecraft Java Edition packs, JARs, configuration files and agent skills from local
files. The linter runs without a server or network access after installation.

With Node.js 22.12 or newer, install the linter and check a Java 1.21 data pack.
Replace `./demo` with the directory containing `pack.mcmeta` or use the
[sample pack](https://minecraft-skills.s7a.dev/getting-started.html#data-packs).

```sh
pnpm add -D @minecraft-skills/lint
pnpm exec minecraft-skills-lint datapack ./demo --version 1.21
```

Each finding includes a diagnostic code. An error fails the check. To reject warnings
too, add `--fail-on-warning`. The [linter guide](https://minecraft-skills.s7a.dev/lint.html)
covers other targets, GitHub Actions annotations and exit codes.
