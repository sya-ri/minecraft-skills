import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  getDataManifest,
  getPaperPluginData,
  getSupportMatrix,
  listVersionSupport,
} from "@minecraft-skills/catalog";
import { hasBundledDataFile } from "@minecraft-skills/data";

const generatedStart = "<!-- version-support:start -->";
const generatedEnd = "<!-- version-support:end -->";

function formatPackVersion(major: number | null, minor: number | null): string {
  return major === null ? "" : minor === null ? String(major) : `${major}.${minor}`;
}

export function writeVersionSupportDocumentation(root: string): void {
  const path = join(root, "docs/VERSION_SUPPORT.md");
  const source = readFileSync(path, "utf8");
  const start = source.indexOf(generatedStart);
  const end = source.indexOf(generatedEnd);
  if (
    start < 0 ||
    end < start ||
    start !== source.lastIndexOf(generatedStart) ||
    end !== source.lastIndexOf(generatedEnd)
  ) {
    throw new Error("docs/VERSION_SUPPORT.md must contain one version support section");
  }

  const { aliases, bundled } = getSupportMatrix();
  const paper = getPaperPluginData();
  const versions = listVersionSupport({ edition: "java" });
  const downloadable = new Set(getDataManifest().downloadable.map((entry) => entry.version));
  const packageIndexes = paper.versions.filter((version) =>
    hasBundledDataFile(`java/paper-api-indexes/${version}.json`),
  );

  const rows = versions.map(({ version, releaseTime, packFormats, paper, surfaces }) => ({
    version,
    release: releaseTime.slice(0, 10),
    dataFormat: formatPackVersion(packFormats.data, packFormats.dataMinor),
    resourceFormat: formatPackVersion(packFormats.resource, packFormats.resourceMinor),
    datapack:
      surfaces.datapackSchemaSurface.bundled &&
      hasBundledDataFile(`java/reports/${version}.json`) &&
      hasBundledDataFile(`java/command-paths/${version}.txt`) &&
      hasBundledDataFile(`java/vanilla-paths/${version}.datapack.txt`),
    resourcepack:
      surfaces.resourcepackModels.bundled &&
      hasBundledDataFile(`java/vanilla-paths/${version}.resourcepack.txt`),
    paper,
    paperSurface: surfaces.paperApiSurface.bundled,
  }));

  const generated = [
    generatedStart,
    "",
    "## Summary",
    "",
    `- Java release coverage: ${rows.at(-1)?.version} through ${aliases.latestJava} (${rows.length} releases).`,
    `- Datapack coverage: ${rows.filter((row) => row.datapack).length}/${rows.length} releases.`,
    `- Resourcepack coverage: ${rows.filter((row) => row.resourcepack).length}/${rows.length} releases.`,
    `- Paper support metadata: ${paper.versions.length} Minecraft versions, latest ${paper.latest.minecraftVersion} build ${paper.latest.build} (${paper.latest.channel ?? "channel unreported"}).`,
    `- Paper API package indexes: ${packageIndexes.length}/${paper.versions.length} supported Paper versions.`,
    `- Paper API type/member surfaces: ${bundled.paperApiSurfaces.length}/${paper.versions.length} supported Paper versions.`,
    "",
    "## Aliases",
    "",
    "| Alias | Version |",
    "| --- | --- |",
    ...Object.entries(aliases).map(([alias, version]) => `| ${alias} | ${version ?? ""} |`),
    "",
    "## Version Table",
    "",
    "| Version | Released | Data PF | Resource PF | Datapack | Resourcepack | Paper | Paper build | Paper API surface | Heavy data |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map(
      (row) =>
        `| ${row.version} | ${row.release} | ${row.dataFormat} | ${row.resourceFormat} | ${row.datapack ? "✅" : ""} | ${row.resourcepack ? "✅" : ""} | ${row.paper.supported ? "✅" : ""} | ${row.paper.latestBuild ?? ""} | ${row.paperSurface ? "✅" : ""} | ${downloadable.has(row.version) ? "✅" : ""} |`,
    ),
    "",
    generatedEnd,
  ].join(source.includes("\r\n") ? "\r\n" : "\n");
  const updated = source.slice(0, start) + generated + source.slice(end + generatedEnd.length);
  if (updated !== source) writeFileSync(path, updated);
}
