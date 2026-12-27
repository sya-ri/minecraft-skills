# Evaluate Minecraft skill output

These three tasks ask an agent to make files. A separate runner checks what those files do.
The runner works offline and accepts submissions from any agent. It never needs a model API key
or an MCP evaluation log.

| Brief | Evidence for a pass |
| --- | --- |
| [trail-recipe](tasks/trail-recipe.md) | Java Edition 26.2 accepts the metadata, decodes the recipe, yields exactly four spectral arrows for 10 placements and rejects 40 invalid grids. |
| [waypoint-icon](tasks/waypoint-icon.md) | The Java Edition 1.21 paper model resolves to the submitted texture, both names match and all 256 decoded pixels meet the brief. |
| [nether-gate](tasks/nether-gate.md) | The submitted JAR and a separate build of its source both handle 15 cases per sender with exactly one correct message and a successful return value. |

## Run a fresh trial

From the repository root, follow [setup](../CONTRIBUTING.md#setup) and build once. Use the
repository JDK 25 for the Java helpers. The runner prefers the tools in `JAVA_HOME` when set.

```sh
mise exec -- pnpm build
mise exec -- pnpm run eval:artifacts -- prompt waypoint-icon
```

1. Give a new agent the printed brief, the relevant [skill folder](../packages/data/data/skills)
   and the same tools you would provide for a real task. Use a clean output folder outside this
   checkout. Keep the evaluator, examples and previous submissions out of its context.
2. Save the first submission unchanged under its task name. Use a separate folder per attempt.
   When comparing skill revisions, hold the brief, model, tools and target versions fixed.
   Compare the failed check IDs and missing evidence across repeated attempts.
3. Grade the output. For one task, point at its directory. For `all`, point at the parent of
   `trail-recipe/`, `waypoint-icon/` and `nether-gate/`.

```sh
mise exec -- node evals/run.mjs waypoint-icon submissions/waypoint-icon --format html > icon.html
mise exec -- node evals/run.mjs trail-recipe submissions/trail-recipe --minecraft-jar /path/to/26.2/server.jar
mise exec -- node evals/run.mjs nether-gate submissions/nether-gate --format json
```

**Review the plugin source and JAR before enabling execution.** The last command only checks
the files and returns 2 for a valid submission awaiting execution. `--run-paper` compiles the
submitted source and runs both builds with your local permissions. Running in a temporary
directory with timeouts does not sandbox Java. Never use this flag on untrusted inputs in CI.

```sh
mise exec -- node evals/run.mjs all submissions --minecraft-jar /path/to/26.2/server.jar --run-paper --format html > report.html
```

The default text report lists each requirement. JSON includes stable task and check IDs, status,
lint coverage and decoded colors. The self-contained HTML report shows the expected icon,
the submission and a highlighted pixel difference. The top-level status is the verdict on
the brief. Each result retains the linter's `validationComplete` and limits separately.

| Exit | Meaning |
| --- | --- |
| 0 | All requested task checks passed, or a prompt or help was printed. |
| 1 | At least one requirement failed, including unreadable or missing submissions. |
| 2 | Required evidence is unavailable, or the command or setup needs correction. |

## What the probes establish

- The recipe probe checks the local original 26.2 server JAR against the bundled Mojang
  version record before using its libraries. It calls the vanilla pack metadata reader, recipe codec, matching
  and assembly code directly. It does not download the JAR, start a server or load a world.
- The icon check bounds PNG input, decodes it with ImageIO and compares the opaque pixels
  and transparent margins. It does not render the client, shaders or other installed packs.
- The command probe uses small Java doubles for the API in the brief. It compiles the
  self-contained `GatePlugin.java` and exercises the entry point in each build separately.
  It checks permission denial, malformed input, integer bounds and negative division.
  A real Paper build and server load remain separate integration checks.

## Regression suite

```sh
mise exec -- pnpm run test:artifacts
```

`pnpm run check` includes this suite. CI uses the reviewed [examples](examples) and creates
controlled mistakes in temporary copies, including a one-pixel color change and truncation
toward zero for negative coordinates. It builds the plugin fixture from source. Set
`MINECRAFT_26_2_SERVER_JAR` to the path of the original JAR to include the optional vanilla
regression. Without it the test runner reports a skip and a recipe submission stays incomplete.
A green regression suite verifies the grader. Measure agent performance on fresh submissions.
