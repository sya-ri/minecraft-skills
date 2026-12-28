# Contributing

This repository uses mise, pnpm workspaces, TypeScript, ArkType, tsdown, tsgo, Vitest, Biome, and
sherif.

## Setup

```sh
mise trust
mise install
mise exec -- pnpm install
CI=true mise exec -- pnpm run check
```

The root `pnpm test` ends with one full scan through the built maintainer CLI. Use
`pnpm validate` to run that scan on its own.

## Documentation

The [site](https://minecraft-skills.s7a.dev/) follows `main`. Start with the implementation
and an example you can reproduce. Check the npm release before adding an install command
and flag any differences in [Unreleased](CHANGELOG.md#unreleased). Keep the root and npm
READMEs short enough to try the first example. Put option details and limits in the
[CLI](docs/USAGE.md), [MCP](docs/mcp.md) or [TypeScript](docs/catalog.md) reference.

```sh
mise exec -- pnpm docs:dev
mise exec -- pnpm docs:build
mise exec -- pnpm docs:preview
```

Use `docs:dev` while editing. The build writes `docs/.vitepress/dist/` and checks
internal links, README links to the site, heading IDs and assets. Preview that build and check the edited route on a narrow screen. Only
commit the sources and lockfiles.

- Edit [the overview](docs/README.md) and guides in `docs/`. Use relative Markdown links
  so readers can also follow them on GitHub. Add new pages to `docs/.vitepress/config.mts`.
- Edit this file and `CHANGELOG.md` at the repository root. VitePress includes them
  directly. The version table in `docs/VERSION_SUPPORT.md` comes from the data refresh.
- For agent changes, update the [setup guide](docs/agents.md) when the installation,
  examples or expected results change. Check the [packaged skill files](#skill-payloads).

The Documentation workflow builds and checks pull requests. A push to `main` or a manual
run on `main` publishes the generated site to GitHub Pages. The Pages source is GitHub
Actions and the custom domain is `minecraft-skills.s7a.dev`. After changing a workflow
dependency, run `gh actions-lock` and commit the updated `.github/workflows/actions.lock`.
Use `gh actions-lock --verify-local` to check it without contacting GitHub.

## Evaluation Feedback

The optional evaluation-history feature can record raw MCP tool arguments and results locally for
later scoring and gap analysis. It is disabled by default. Contributors who explicitly opt in can
use this workflow:

```sh
mise exec -- pnpm --filter minecraft-skills build
node packages/cli/dist/cli.mjs evaluation enable
```

Restart the MCP server after enabling the feature. Use `evaluation search`, `evaluation show`,
`evaluation rate`, and `evaluation gaps` to identify useful improvements. Records remain only under
`~/.minecraft-skills/evaluation` until explicitly deleted; the project never uploads them or opens
an issue automatically.

For a bounded triage report while preparing a repository change, build the CLI and run the
repository-local evaluation maintenance helper with explicit ISO timestamps:

```sh
mise exec -- pnpm build
mise exec -- pnpm run evaluation:window -- scan \
  --since 2026-09-01T00:00:00.000Z \
  --until 2026-09-02T00:00:00.000Z
```

The helper itself is read-only with respect to evaluation history, uses one safe `evaluation search`
snapshot, and omits free-form information needs from its output. A strict read-only audit must not
build first; follow the `mcp-evaluation-maintenance` skill for that branch and when turning a
reported gap into a tested pull request.

Before sharing feedback, review the complete record locally and manually remove credentials,
personal data, private logs, IP addresses, paths, configuration values, and unrelated content.
Copy only the smallest sanitized excerpt into the **MCP evaluation feedback** Issue Form. Never
commit or attach a raw record. See [Optional Evaluation History](docs/EVALUATION_HISTORY.md) for the
score anchors, exact commands, storage schema, and sanitization checklist.

For a sensitive working tree, create `.minecraft-skills/evaluation.disabled`; the marker overrides
global recording. This repository ignores that path. In other repositories, add it to
`.git/info/exclude` when the opt-out should remain local.

## Release Readiness

Published package manifests are checked with pnpm because pnpm rewrites `workspace:` dependencies to
concrete versions in packed packages.

```sh
mise exec -- pnpm run check
mise exec -- pnpm run pack:dry-run
mise exec -- pnpm run pack:smoke
mise exec -- pnpm run publish:dry-run
```

Public publishing is intentionally manual. The `Release` GitHub Actions workflow defaults to a dry
run. Configure each public package's npm trusted publisher for the `sya-ri/minecraft-skills`
repository and workflow filename `release.yml`, then run the workflow from `main` with `dry_run`
set to `false`. The job authenticates through GitHub OIDC without `NPM_TOKEN` and enables npm
provenance; see [npm trusted publishing](https://docs.npmjs.com/trusted-publishers). It publishes:

- `@minecraft-skills/data`
- `@minecraft-skills/catalog`
- `@minecraft-skills/lint`
- `@minecraft-skills/rcon`
- `minecraft-skills`
- `@minecraft-skills/mcp`

Keep the catalog, linter and CLI versions aligned with their exact workspace dependencies.
Use `pnpm run pack:smoke` to verify that the packaged CLI and linter work together.

Java manifest ingestion also updates the catalog's latest Java alias from the official release
index. Paper build ingestion preserves each latest build's official channel in `latestChannel`
and the global latest build's `channel`; a missing channel remains `null`.

The `Data Refresh` GitHub Actions workflow runs weekly and can also be started manually. It first
runs source audits and rechecks Paper Javadocs, including existing Minecraft versions. Source drift,
changed Paper API surfaces, or a manual force run triggers regeneration. When
regeneration and repository checks pass, the workflow pushes a `data-refresh/<run-id>` branch and
opens a pull request.

The workflow runs `write-version-support` after generating the data manifest. Run the same
maintainer command after a local data refresh to update the coverage table and aliases in
`docs/VERSION_SUPPORT.md` from the bundled data.

Paper surface refreshes can add hierarchy coverage to an existing Minecraft version. Tests that
exercise bundled surfaces must accept the coverage recorded in that surface. Keep declared-only
fallback tests isolated from bundled coverage so an upstream Javadoc improvement does not block
the refresh checks.

If Mojang releases a Java version whose server reports cannot be generated by the existing
maintainer commands, the refresh workflow should fail before opening a PR. Treat that as a manual
data-ingestion task rather than filling missing reports with placeholders.

## Skill payloads

Edit the payloads under `packages/data/data/skills/`. The repository's `skills` link points
there. A checkout with Git symlinks disabled may show only a file containing the target path.
Keep the real files inside the data package so they ship in the tarball. Consumers can use
`minecraft-skills skill write <name> --output <dir>`.

After building, run a targeted check with
`node packages/lint/dist/cli.mjs skill packages/data/data/skills/minecraft-datapacks`.
Repository validation uses the same checks against the shipped reference list. The CLI
dispatcher and the skill checks share the grouped commands in
`packages/catalog/src/cliCommands.ts`. When adding a command, update dispatch, help, and a
CLI test together. Keep task-specific instructions in the skill and detailed examples in
its linked references. Exercise the shortest applicable path on a failing and repaired input.

Use an empty output directory to review the files an agent will receive. For example,
after `pnpm build`, export a skill and compare it with the source directory.

```sh
out=$(mktemp -d)
node packages/cli/dist/cli.mjs skill write minecraft-datapacks --output "$out"
diff -ru packages/data/data/skills/minecraft-datapacks "$out/minecraft-datapacks"
node packages/lint/dist/cli.mjs skill "$out/minecraft-datapacks"
```

To try the local MCP build, set the client's command to `node` with the absolute path to
`packages/mcp/dist/server.mjs` as its only argument. Follow the
[connection check](docs/agents.md#connect-an-mcp-client) and confirm that the skill
resource matches the exported `SKILL.md`.

## Downloadable Data Manifest

Heavy generated facts can be published as downloadable data entries in
`packages/data/data/data-manifest.json`. Each entry must identify the relative data path, kind,
version when applicable, byte size, SHA-256 digest, and download URL. Runtime fetchers verify the
digest before moving files into the cache.

Use this policy when adding entries:

- Keep small indexes and skill payloads bundled so agents can start offline.
- Put large generated surfaces in the manifest when they are expensive to ship repeatedly or useful
  to refresh independently of code.
- Never point an entry at prose copied from Minecraft Wiki, Paper docs, Javadocs, or community
  dataset documentation. The downloadable file must contain redistributable generated facts, source
  links, or original guidance.
- Do not add Minecraft Wiki pages as AI-fetchable sources. Treat them as human-only background; use
  Mojang/Paper sources, generated data, or allowed structured community datasets for machine
  evidence.
- Keep [docs/SOURCE_STRATEGY.md](docs/SOURCE_STRATEGY.md) aligned with source policy, validation,
  and any structured community dataset importers.
- Prefer immutable release asset URLs for public releases. `raw.githubusercontent.com/.../main/...`
  is acceptable only while the repository is unreleased or for development snapshots.
- Increment `dataVersion` when changing a downloadable file's bytes, path, hash, or semantics.

Cache locations are runtime behavior and should stay stable:

- macOS: `~/Library/Caches/minecraft-skills`
- Linux: `${XDG_CACHE_HOME:-~/.cache}/minecraft-skills`
- Windows: `%LOCALAPPDATA%\minecraft-skills\Cache`
- Override: `MINECRAFT_SKILLS_CACHE_DIR`

Current downloadable heavy surfaces are observed datapack schema surfaces, Paper Javadocs
type/member API surfaces, and resourcepack model summaries. After adding or regenerating
downloadable entries, update the manifest size and SHA-256 from the checked-in files and run package
smoke tests. A packed consumer must be able to read the manifest, support matrix, bundled fallback
data, and cached data paths.

## Maintainer Flow

Before publishing or claiming the bundled data is current, compare checked-in latest metadata with
Mojang and PaperMC:

```sh
mise exec -- pnpm --filter @minecraft-skills/maintainer build
node packages/maintainer/dist/cli.mjs audit-current-sources
```

Regenerate the Java 1.13+ release index from Mojang's version manifest:

```sh
curl -fsSL -o /tmp/minecraft-version-manifest-v2.json \
  https://piston-meta.mojang.com/mc/game/version_manifest_v2.json
mise exec -- pnpm --filter @minecraft-skills/maintainer build
node packages/maintainer/dist/cli.mjs ingest-java-manifest \
  --input /tmp/minecraft-version-manifest-v2.json \
  --retrieved-at 2026-06-22T00:00:00+09:00
```

Regenerate Java release details:

```sh
node packages/maintainer/dist/cli.mjs ingest-java-version-details \
  --force \
  --retrieved-at 2026-06-22T00:00:00+09:00
```

Generate and ingest server reports for a Java release. For modern bundled server jars, run the
server jar once with `--help` to unpack the inner server jar and libraries, then run Mojang's data
generator main class:

```sh
java -jar /tmp/minecraft-26.2-server.jar --help
cd /tmp/minecraft-skills-reports-26.2
CP=$(find libraries -name '*.jar' -print | paste -sd: -)
java -cp "versions/26.2/server-26.2.jar:$CP" net.minecraft.data.Main \
  --reports \
  --output /tmp/minecraft-skills-reports-26.2/generated
node packages/maintainer/dist/cli.mjs ingest-java-reports \
  --version 26.2 \
  --reports-dir /tmp/minecraft-skills-reports-26.2/generated/reports \
  --retrieved-at 2026-06-22T00:00:00+09:00
```

To generate every missing report summary and repair summaries that list
`reports/registries.json` but contain no registries, use the all-version command. It downloads and
deletes one official server jar at a time, preserves an existing summary's source timestamp during
a repair, and skips complete summaries unless `--force` is supplied:

```sh
node packages/maintainer/dist/cli.mjs audit-java-reports
node packages/maintainer/dist/cli.mjs ingest-java-reports-all \
  --retrieved-at 2026-06-22T00:00:00+09:00
```

Regenerate Paper plugin support data:

```sh
curl -fsSL -o /tmp/papermc-paper-project.json https://api.papermc.io/v2/projects/paper
curl -fsSL -o /tmp/papermc-paper-1.21.11-builds.json \
  https://api.papermc.io/v2/projects/paper/versions/1.21.11
node packages/maintainer/dist/cli.mjs ingest-paper-project \
  --project-json /tmp/papermc-paper-project.json \
  --latest-builds-json /tmp/papermc-paper-1.21.11-builds.json \
  --retrieved-at 2026-06-22T00:00:00+09:00
node packages/maintainer/dist/cli.mjs ingest-paper-builds \
  --retrieved-at 2026-06-22T00:00:00+09:00
node packages/maintainer/dist/cli.mjs ingest-paper-api-indexes \
  --retrieved-at 2026-06-22T00:00:00.000Z
node packages/maintainer/dist/cli.mjs ingest-paper-api-surfaces \
  --version 1.21.11 \
  --retrieved-at 2026-06-22T00:00:00.000Z
```

Paper API surface ingestion reads the Javadocs type/member search indexes and `overview-tree.html`.
Existing versions are rechecked. Saved ETag or Last-Modified validators allow conditional HEAD
requests to skip body downloads when all indexed sources return HTTP 304. The first check, missing
validators, unsupported conditional requests, or changed sources require downloading the indexes.
Parsed content and source validators are compared without retrieval timestamps;
unchanged surfaces retain their original bytes and provenance, while `--force` rewrites them.
Failed lookups or loss of previously indexed hierarchy coverage preserve the existing surface.
Hierarchy coverage is recorded only when known direct-supertype edges can be extracted; otherwise
type-scoped member searches remain explicitly declared-members-only.

Regenerate all Java 1.13+ vanilla client asset and server data inventories:

```sh
node packages/maintainer/dist/cli.mjs ingest-vanilla-inventories \
  --retrieved-at 2026-06-22T00:00:00+09:00
```

Regenerate the observed datapack JSON schema surface for a Java release from an already downloaded
server jar:

```sh
node packages/maintainer/dist/cli.mjs ingest-datapack-schema \
  --version 26.2 \
  --server-jar /tmp/minecraft-26.2-server.jar \
  --retrieved-at 2026-06-22T00:00:00.000Z
```

Regenerate all Java 1.13+ resource pack model summaries:

```sh
node packages/maintainer/dist/cli.mjs ingest-resourcepack-models-all \
  --retrieved-at 2026-06-22T00:00:00+09:00
```

Regenerate the downloadable data manifest after changing any heavy surface:

```sh
node packages/maintainer/dist/cli.mjs write-data-manifest \
  --data-version 2026.06.22-5 \
  --base-url https://raw.githubusercontent.com/sya-ri/minecraft-skills/v0.1.0/packages/data/data
```

After changing generated reports, inventories, resource pack model summaries, Paper build data,
Paper API indexes, Paper API surfaces, or datapack schema surfaces, materialize derived coverage
facts into the checked-in version detail JSON:

```sh
node packages/maintainer/dist/cli.mjs materialize-version-details
```

Regenerate one vanilla inventory from already downloaded jars:

```sh
node packages/maintainer/dist/cli.mjs ingest-vanilla-inventory \
  --version 26.2 \
  --client-jar /tmp/minecraft-26.2-client.jar \
  --server-jar /tmp/minecraft-26.2-server.jar \
  --retrieved-at 2026-06-22T00:00:00+09:00
```
