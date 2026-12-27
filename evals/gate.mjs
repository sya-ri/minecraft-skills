import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml";
import { validatePaperPluginJar } from "../packages/catalog/dist/index.mjs";
import { openZipArchive } from "../packages/data/dist/index.mjs";
import { readBoundedArchiveFile, readProjectFiles } from "../packages/lint/dist/files.mjs";
import { runJdk } from "./jdk.mjs";

const sources = fileURLToPath(new URL("./java/paper/", import.meta.url));
const limits = {
  maxContentDepth: 32,
  maxFiles: 1024,
  maxPathLength: 1024,
  maxTextContentCharacters: 1_048_576,
};
const groups = {
  permission: "Permission denial before parsing coordinates",
  coordinates: "Floor division, negative coordinates and integer bounds",
  usage: "Usage for bad arity, fractions and out-of-range input",
};

function commandDeclared(text) {
  if (!text) return false;
  const doc = parseDocument(text);
  if (doc.errors.length) return false;
  const descriptor = doc.toJS({ maxAliasCount: 0 });
  const gate = descriptor?.commands?.gate;
  return (
    descriptor?.main === "trail.GatePlugin" &&
    String(descriptor["api-version"]) === "26.2" &&
    gate !== undefined &&
    !Object.hasOwn(gate ?? {}, "permission")
  );
}

// Keep the trusted probe classes ahead of the submitted classes on the classpath.
export function compileProbe(cwd) {
  const files = [
    "Command",
    "CommandSender",
    "ConsoleCommandSender",
    "Player",
    "JavaPlugin",
    "GateProbe",
  ];
  const result = runJdk(cwd, "javac", [
    "-encoding",
    "UTF-8",
    "-proc:none",
    "-cp",
    ".",
    "-d",
    ".",
    ...files.map((file) => join(sources, `${file}.java`)),
  ]);
  if (result.status !== 0) throw new Error("The Paper probe needs JDK 25.");
}

function exercise(cwd, classpath) {
  const result = runJdk(cwd, "java", ["-Xmx128m", "-cp", `.${delimiter}${classpath}`, "GateProbe"]);
  if (result.error?.code === "ENOENT") throw new Error("Java unavailable.");
  if (result.status !== 0) return;
  const rows = result.stdout
    .split(/\r?\n/)
    .filter((line) => line.startsWith("GATE "))
    .map((line) => /^GATE (player|console)-(permission|coordinates|usage) (\d+) (\d+)$/.exec(line));
  if (
    rows.length === 6 &&
    rows.every(Boolean) &&
    new Set(rows.map(([, sender, group]) => sender + group)).size === 6
  )
    return rows;
}

function runProbe(bytes, source, check) {
  const cwd = mkdtempSync(join(tmpdir(), "gate-probe-"));
  try {
    compileProbe(cwd);
    // Reviewed code runs with the user's privileges. A temporary directory is not a sandbox.
    writeFileSync(join(cwd, "Gate.jar"), bytes);
    writeFileSync(join(cwd, "GatePlugin.java"), source);
    const built = runJdk(cwd, "javac", [
      "-proc:none",
      "-encoding",
      "UTF-8",
      "-cp",
      ".",
      "-d",
      "rebuilt",
      "GatePlugin.java",
    ]);
    const rebuilt = built.status === 0 ? exercise(cwd, "rebuilt") : undefined;
    check(
      "rebuilt-source",
      rebuilt?.every(([, , , passed, total]) => passed === total),
      "The submitted source compiles and passes the same commands independently.",
    );
    const output = exercise(cwd, "Gate.jar");
    check(
      "on-command",
      Boolean(output),
      "GatePlugin extends JavaPlugin directly and completes the command probe.",
    );
    for (const [, sender, group, passed, total] of output ?? []) {
      check(`${sender}-${group}`, passed === total, `${passed}/${total} · ${groups[group]}.`);
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

export function evaluateGate(root, { runPaper }, { check, staticResult, missing }) {
  const files = readProjectFiles(root, limits, /(?:^|\/)(?:GatePlugin\.java|plugin\.yml)$/, {});
  const source = files.find(
    (file) => file.path.endsWith("GatePlugin.java") && file.content,
  )?.content;
  check(
    "source",
    source?.trim() &&
      files.some((file) => file.path.endsWith("plugin.yml") && commandDeclared(file.content)),
    "Include GatePlugin.java and the matching command declaration in plugin.yml.",
  );
  const bytes = readBoundedArchiveFile(join(root, "Gate.jar"), 4 * 1024 * 1024, {
    command: "gate",
    extension: ".jar",
  });
  const validation = validatePaperPluginJar({ archive: bytes });
  staticResult(validation);
  if (!validation.valid) return;
  const archive = openZipArchive(bytes);
  const smallEntry = (name) => {
    const entry = archive.entries.find((item) => item.name === name);
    return entry && entry.uncompressedSize <= 256 * 1024 ? archive.readEntry(name) : undefined;
  };
  const ready =
    !archive.entries.some((item) => item.name === "paper-plugin.yml") &&
    commandDeclared(smallEntry("plugin.yml")?.toString("utf8")) &&
    smallEntry("trail/GatePlugin.class")?.subarray(0, 4).toString("hex") === "cafebabe";
  check(
    "gate-jar",
    Boolean(ready),
    "Gate.jar declares /gate without a command permission, API 26.2 and trail.GatePlugin.",
  );
  if (!ready || !source) return;
  if (!runPaper) {
    missing(
      "on-command",
      "Review the JAR and source first. --run-paper executes both locally without a sandbox.",
    );
    return;
  }
  try {
    runProbe(bytes, source, check);
  } catch {
    missing("on-command", "Cannot run the Paper probe. Check JDK 25 and temporary storage.");
  }
}
