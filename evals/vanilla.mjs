import { hash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { getDataRoot, openZipArchive } from "../packages/data/dist/index.mjs";
import { readBoundedArchiveFile } from "../packages/lint/dist/files.mjs";
import { runJdk } from "./jdk.mjs";

function verifiedBundle(path) {
  try {
    // Never fall back to a user cache for the manifest that authorizes executable JARs.
    const manifest = join(getDataRoot(), "java/version-details/26.2.json");
    const { size, sha1 } = JSON.parse(readFileSync(manifest, "utf8")).downloads.server;
    const bytes = readBoundedArchiveFile(path, size, { command: "vanilla", extension: ".jar" });
    // Match Mojang's release manifest and only open the exact bytes we checked.
    if (bytes.length === size && hash("sha1", bytes) === sha1) return openZipArchive(bytes);
  } catch {
    // Never expose input paths or archive contents in the report.
  }
  throw new Error("Expected the original Java Edition 26.2 server JAR.");
}

function probe(bundle, text, metadataText) {
  const cwd = mkdtempSync(join(tmpdir(), "signal-probe-"));
  try {
    const classpath = [];
    for (const { name } of bundle.entries) {
      if (!/^META-INF\/(libraries|versions)\/.+\.jar$/.test(name)) continue;
      const file = `${classpath.length}.jar`;
      writeFileSync(join(cwd, file), bundle.readEntry(name));
      classpath.push(file);
    }
    copyFileSync(new URL("java/SignalProbe.java", import.meta.url), join(cwd, "SignalProbe.java"));
    if (typeof metadataText === "string") writeFileSync(join(cwd, "pack.mcmeta"), metadataText);
    const result = runJdk(
      cwd,
      "java",
      [
        "-Xmx768m",
        "-Djava.awt.headless=true",
        "-cp",
        classpath.join(delimiter),
        "SignalProbe.java",
      ],
      { input: text, timeout: 120_000 },
    );
    if (result.status !== 0 || result.error) return null;
    return /^SIGNAL (true|false) (?:rejected|(\d+) (\d+))$/.exec(
      result.stdout.trim().split(/\r?\n/).at(-1),
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

export function evaluateVanilla(serverJarPath, recipeText, check, metadataText) {
  if (typeof recipeText !== "string" || Buffer.byteLength(recipeText) > 64 * 1024) {
    throw new Error("Expected a recipe JSON file of at most 64 KiB.");
  }
  const bundle = verifiedBundle(serverJarPath);
  let result;
  try {
    result = probe(bundle, recipeText, metadataText);
  } catch {
    // Surface only a fixed, path-free tool error for setup or cleanup failures.
  }
  if (!result)
    throw new Error("Cannot run the vanilla crafting probe. Check JDK 25 and temporary storage.");
  const [, compatible, correct, rejected] = result;
  check(
    "pack-compatibility",
    compatible === "true",
    compatible === "true"
      ? "Vanilla recognized pack.mcmeta as compatible with Java Edition 26.2."
      : "Vanilla could not read pack.mcmeta or found it incompatible with Java Edition 26.2.",
  );
  const decoded = correct !== undefined;
  check(
    "vanilla-decode",
    decoded,
    decoded ? "Vanilla decoded the shaped recipe." : "Vanilla did not decode a shaped recipe.",
  );
  if (!decoded) return;
  check(
    "crafting-output",
    correct === "10",
    `${correct}/10 placements and mirrors produced exactly four spectral arrows.`,
  );
  check("rejected-grids", rejected === "40", `${rejected}/40 incorrect grids were rejected.`);
}
