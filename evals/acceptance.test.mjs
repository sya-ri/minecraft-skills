import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { assess, evaluate } from "./assess.mjs";
import { compileProbe } from "./gate.mjs";
import { jdkTool } from "./jdk.mjs";
import { render } from "./report.mjs";
import { waypointNames } from "./tasks.mjs";

const examples = fileURLToPath(new URL("examples/", import.meta.url));
const recipeId = "trail-recipe";
const iconId = "waypoint-icon";
const gateId = "nether-gate";
const recipePath = "data/trail/recipe/signal_arrow.json";
const pngPath = "assets/trail/textures/item/waypoint.png";

function fixture(t, task) {
  const root = mkdtempSync(join(tmpdir(), "artifact-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(join(examples, task), root, { recursive: true });
  return root;
}

function changeJson(root, path, edit) {
  const file = join(root, path);
  const object = JSON.parse(readFileSync(file, "utf8"));
  edit(object);
  writeFileSync(file, JSON.stringify(object));
}

function check(result, id, status) {
  assert.equal(
    result.checks.find((c) => c.id === id)?.status,
    status,
    JSON.stringify(result.checks),
  );
}

function rejected(result, id) {
  assert.equal(result.lint?.valid, true, "The control must pass ordinary static validation.");
  assert.equal(result.status, "fail");
  check(result, id, "fail");
}

test("Java tools come from the same JDK even when PATH contains an older runtime", () => {
  const home = join(tmpdir(), "JDK with spaces");
  for (const name of ["java", "javac", "jar"]) {
    assert.equal(
      jdkTool(name, home),
      join(home, "bin", process.platform === "win32" ? `${name}.exe` : name),
    );
    assert.equal(jdkTool(name, ""), name);
  }
});

test("correct recipe with different symbols and placement still requires vanilla evidence", (t) => {
  const root = fixture(t, recipeId);
  changeJson(root, recipePath, (r) => {
    r.pattern = [" ba", "  c"];
    r.key = { a: r.key.A, b: r.key.P, c: r.key.S };
  });
  writeFileSync(join(root, "data/trail/readme.txt"), "Craft four arrows.");
  const result = evaluate(recipeId, root);
  assert.equal(result.status, "incomplete");
  check(result, "ingredients", "pass");
  check(result, "vanilla", "not-run");
  const invalidJar = join(root, "incorrect.jar");
  writeFileSync(invalidJar, "incorrect");
  const wrongVersion = evaluate(recipeId, root, { minecraftJar: invalidJar });
  assert.equal(wrongVersion.status, "incomplete");
  assert.ok(!render({ status: "incomplete", results: [wrongVersion] }, "text").includes(root));
});

test("a valid recipe can give the wrong quantity, accept a different pattern or change other recipes", (t) => {
  const root = fixture(t, recipeId);
  changeJson(root, recipePath, (r) => {
    r.result.count = 3;
  });
  rejected(evaluate(recipeId, root), "result");
  changeJson(root, recipePath, (r) => {
    r.result.count = 4;
    r.pattern.reverse();
  });
  rejected(evaluate(recipeId, root), "ingredients");
  cpSync(join(root, recipePath), join(root, "data/trail/recipe/other.json"));
  rejected(evaluate(recipeId, root), "only-recipe");
});

const minecraftJar = process.env.MINECRAFT_26_2_SERVER_JAR;
test("vanilla distinguishes the intended recipe from wrong outputs and upside-down placement", {
  skip: !minecraftJar && "Set MINECRAFT_26_2_SERVER_JAR for the official codec.",
}, (t) => {
  const root = fixture(t, recipeId);
  const run = () => evaluate(recipeId, root, { minecraftJar });
  const correct = run();
  assert.equal(correct.status, "pass", JSON.stringify(correct.checks));
  check(correct, "pack-compatibility", "pass");
  check(correct, "crafting-output", "pass");
  check(correct, "rejected-grids", "pass");
  changeJson(root, recipePath, (r) => {
    r.result.count = 3;
  });
  rejected(run(), "crafting-output");
  changeJson(root, recipePath, (r) => {
    r.result.count = 4;
    r.pattern.reverse();
  });
  rejected(run(), "rejected-grids");
  changeJson(root, recipePath, (r) => {
    r.pattern.reverse();
  });
  changeJson(root, "pack.mcmeta", (metadata) => {
    metadata.pack.min_format = [107, 0];
    metadata.pack.max_format = [107, 0];
  });
  const incompatible = run();
  check(incompatible, "crafting-output", "pass");
  rejected(incompatible, "pack-compatibility");
});

// Tiny, unfiltered RGBA test vectors so a single changed pixel remains a well-formed PNG.
function png(pixels) {
  function chunk(kind, bytes) {
    const body = Buffer.concat([Buffer.from(kind), bytes]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(bytes.length);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  }
  const image = Buffer.alloc(16 * 65);
  pixels.forEach((color, i) => {
    if (color)
      image.write(
        color.slice(1) + (color.length === 7 ? "ff" : ""),
        Math.floor(i / 16) * 65 + 1 + (i % 16) * 4,
        "hex",
      );
  });
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", Buffer.from("00000010000000100806000000", "hex")),
    chunk("IDAT", deflateSync(image)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

test("decode the submitted pixels and show exactly which pixel differs", (t) => {
  const root = fixture(t, iconId);
  changeJson(root, "assets/minecraft/models/item/paper.json", (model) => {
    model.textures = { layer0: "#mark", mark: model.textures.layer0 };
    model.overrides = [];
  });
  const report = assess(iconId, root);
  assert.equal(report.status, "pass");
  const { actual, expected } = report.results[0].pixels;
  assert.deepEqual(actual, expected);
  assert.equal(actual.filter((color) => color === "#16c8da").length, 68);
  assert.equal(actual.filter((color) => color === "#ffd04d").length, 16);
  const html = render(report, "html");
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>Minecraft artifact evaluation<\/title>/);
  assert.match(html, /Pixels changed · 0 \/ 256/);
  const change = (index, color) => {
    writeFileSync(join(root, pngPath), png(actual.with(index, color)));
    return assess(iconId, root);
  };
  const wrong = change(119, "#ffd04e");
  rejected(wrong.results[0], "center-color");
  assert.match(render(wrong, "html"), /Pixels changed · 1 \/ 256/);
  assert.match(render(wrong, "text"), /At \(7, 7\)/);
  rejected(change(39, "#16c8da80").results[0], "pixel-mask");
  rejected(change(0, "#16c8da").results[0], "pixel-mask");
});

test("the waypoint brief and its expected labels agree for every requested locale", () => {
  const brief = readFileSync(new URL("./tasks/waypoint-icon.md", import.meta.url), "utf8");
  for (const { locale, name } of waypointNames) {
    assert.ok(brief.includes(`\`${locale}\``));
    assert.ok(brief.includes(`\`${name}\``));
  }
});

test("the right texture needs the right model, language keys and pack metadata", (t) => {
  const root = fixture(t, iconId);
  changeJson(root, "assets/minecraft/lang/ja_jp.json", (ja) => {
    ja["item.minecraft.paper"] = "Wayfinder";
    ja["item.minecraft.apple"] = "extra";
  });
  changeJson(root, "assets/minecraft/models/item/paper.json", (model) => {
    model.parent = "minecraft:item/handheld";
  });
  const result = evaluate(iconId, root);
  for (const id of ["paper-model", "paper-only", "japanese-name"]) check(result, id, "fail");
  check(result, "english-name", "pass");
  rmSync(join(root, "pack.mcmeta"));
  check(evaluate(iconId, root), "pack-metadata", "fail");
  writeFileSync(join(root, pngPath), "broken");
  check(evaluate(iconId, root), "icon-png", "fail");
});

// Only the reviewed fixture from this repository is compiled and executed in CI.
function buildGate(t, modify = (source) => source) {
  const root = fixture(t, gateId);
  const source = join(root, "src/main/java/trail/GatePlugin.java");
  writeFileSync(source, modify(readFileSync(source, "utf8")));
  const api = join(root, "api");
  mkdirSync(api);
  compileProbe(api);
  const run = (program, args) =>
    execFileSync(jdkTool(program), args, { cwd: root, timeout: 30_000, windowsHide: true });
  run("javac", ["-proc:none", "-encoding", "UTF-8", "-cp", api, "-d", ".", source]);
  run("jar", ["--create", "--file", "Gate.jar", "plugin.yml", "trail/GatePlugin.class"]);
  return root;
}

test("a complete command fixture needs explicit execution and passes all sender groups", (t) => {
  const root = buildGate(t, (source) =>
    source
      .replace(
        "    @Override",
        `    private boolean ready;
    @Override public void onEnable() { ready=true; }

    @Override`,
      )
      .replace("String message;", "if(!ready) return false; String message;"),
  );
  const result = evaluate(gateId, root);
  assert.equal(result.status, "incomplete");
  check(result, "gate-jar", "pass");
  check(result, "on-command", "not-run");
  const verified = evaluate(gateId, root, { runPaper: true });
  assert.equal(verified.status, "pass", JSON.stringify(verified.checks));
  check(verified, "rebuilt-source", "pass");
  writeFileSync(join(root, "src/main/java/trail/GatePlugin.java"), "// placeholder");
  const missingSource = evaluate(gateId, root, { runPaper: true });
  rejected(missingSource, "rebuilt-source");
  check(missingSource, "on-command", "pass");
  for (const sender of ["player", "console"])
    for (const group of ["permission", "usage", "coordinates"]) {
      check(verified, `${sender}-${group}`, "pass");
    }
});

test("a valid JAR can truncate negative coordinates or answer denied requests incorrectly", (t) => {
  const root = buildGate(t, (source) =>
    source.replace("Math.floorDiv(x, 8)", "(x / 8)").replace("Permission denied.", "denied"),
  );
  const result = evaluate(gateId, root, { runPaper: true });
  rejected(result, "player-coordinates");
  check(result, "console-permission", "fail");
  check(result, "player-usage", "pass");
  check(result, "rebuilt-source", "fail");
});

test("the CLI returns 0, 1 and 2 for success, failure and incomplete evidence", (t) => {
  const cli = (...args) =>
    spawnSync(process.execPath, [fileURLToPath(new URL("./run.mjs", import.meta.url)), ...args], {
      encoding: "utf8",
      windowsHide: true,
    });
  const root = fixture(t, iconId);
  assert.equal(cli(iconId, root).status, 0);
  const incomplete = cli("--", recipeId, join(examples, recipeId), "--format", "json");
  assert.equal(incomplete.status, 2);
  assert.equal(JSON.parse(incomplete.stdout).status, "incomplete");
  const failed = cli("all", root, "--format", "json");
  assert.equal(failed.status, 1);
  assert.equal(JSON.parse(failed.stdout).results.length, 3);
  assert.equal(cli("prompt", "../../package").status, 2);
  assert.match(cli("prompt", recipeId).stdout, /trail:signal_arrow/);
  assert.match(cli("prompt", iconId).stdout, /waypoint marker/);
  const gate = cli("prompt", gateId).stdout;
  for (const reply of ["Permission denied.", "Use /gate <x> <z>", "Nether 2 -1"]) {
    assert.ok(gate.includes(reply));
  }
});
