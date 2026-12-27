import { join } from "node:path";
import {
  validateDatapackProject,
  validateResourcepackProject,
} from "../packages/catalog/dist/index.mjs";
import {
  readDatapackProjectFiles,
  readResourcepackProjectFiles,
} from "../packages/lint/dist/files.mjs";
import { evaluateGate } from "./gate.mjs";
import { evaluateIcon } from "./icon.mjs";
import { tasks } from "./tasks.mjs";
import { evaluateVanilla } from "./vanilla.mjs";

const recipePath = "data/trail/recipe/signal_arrow.json";
const ingredients = new Map([
  ["amethyst_shard", "A"],
  ["paper", "P"],
  ["stick", "S"],
]);

function item(id) {
  return typeof id === "string" ? id.replace(/^minecraft:/, "") : "";
}

// Match the specified ingredients regardless of symbol names, padding or horizontal reflection.
function matchesPattern({ type, pattern, key }) {
  if (
    item(type) !== "crafting_shaped" ||
    !Array.isArray(pattern) ||
    !key ||
    pattern.length > 3 ||
    pattern.some(
      (row) => typeof row !== "string" || row.length !== pattern[0].length || row.length > 3,
    )
  )
    return false;
  const rows = pattern.filter((row) => row.trim().length > 0);
  if (rows.length !== 2 || pattern.indexOf(rows[1]) !== pattern.indexOf(rows[0]) + 1) return false;
  const start = Math.min(...rows.map((row) => row.search(/[^ ]/)));
  const shape = rows
    .map((row) =>
      Array.from(row.slice(start), (symbol) => {
        if (symbol === " ") return ".";
        const value = key[symbol];
        const ingredient = Array.isArray(value) && value.length === 1 ? value[0] : value;
        return ingredients.get(item(ingredient)) ?? "?";
      }).join(""),
    )
    .join("/");
  return ["AP/S.", "PA/.S", "AP./S..", "PA./.S."].includes(shape);
}

function readObject(text) {
  try {
    return JSON.parse(text) ?? {};
  } catch {
    return {};
  }
}

function evaluateRecipe(files, { minecraftJar }, { check, missing }) {
  const text = files.get(recipePath);
  const recipe = readObject(text);
  const metadata = readObject(files.get("pack.mcmeta"));
  check(
    "only-recipe",
    typeof text === "string" &&
      [...files.keys()].every(
        (path) => path === "pack.mcmeta" || path === recipePath || /\.(?:txt|md)$/i.test(path),
      ) &&
      !Object.hasOwn(metadata, "overlays") &&
      !Object.hasOwn(metadata, "filter"),
    "Only trail:signal_arrow is added, without filters or overlays.",
  );
  check(
    "ingredients",
    matchesPattern(recipe),
    "Amethyst and paper on top, stick under amethyst, fourth slot empty.",
  );
  check(
    "result",
    item(recipe.result?.id) === "spectral_arrow" &&
      recipe.result.count === 4 &&
      Object.keys(recipe.result.components ?? {}).length === 0,
    "One craft yields four ordinary spectral arrows.",
  );
  if (typeof text !== "string") return;
  if (!minecraftJar) {
    missing(
      "vanilla",
      "Supply --minecraft-jar with the original Java Edition 26.2 server JAR to test crafting.",
    );
  } else {
    try {
      evaluateVanilla(minecraftJar, text, check, files.get("pack.mcmeta"));
    } catch (error) {
      missing("vanilla", error.message);
    }
  }
}

function evaluatePack(task, root, options, record) {
  const data = task === "trail-recipe";
  const files = data
    ? readDatapackProjectFiles(root, undefined, {}, ["pack.mcmeta", "data"])
    : readResourcepackProjectFiles(root, undefined, undefined, ["pack.mcmeta", "assets"]);
  record.staticResult(
    data
      ? validateDatapackProject({ version: "26.2", files })
      : validateResourcepackProject({ version: "1.21", files }),
  );
  const snapshot = new Map(files.map((file) => [file.path, file.content]));
  record.check("pack-metadata", snapshot.has("pack.mcmeta"), "The pack root contains pack.mcmeta.");
  if (data) return evaluateRecipe(snapshot, options, record);
  try {
    return evaluateIcon(snapshot, record.check);
  } catch {
    record.missing("icon-png", "Could not inspect the icon. Check JDK 25.");
  }
}

function summarize(entries) {
  if (entries.some((entry) => entry.status === "fail")) return "fail";
  return entries.length && entries.every((entry) => entry.status === "pass")
    ? "pass"
    : "incomplete";
}

export function evaluate(task, root, options = {}) {
  if (!tasks.includes(task)) throw new Error("Unknown task.");
  const checks = [];
  const check = (id, passed, detail) =>
    checks.push({ id, status: passed ? "pass" : "fail", detail });
  const result = { task, checks };
  const record = {
    check,
    missing: (id, detail) => checks.push({ id, status: "not-run", detail }),
    staticResult(validation) {
      const { valid, validationComplete, errorCount, warningCount } = validation;
      result.lint = {
        valid,
        validationComplete,
        errorCount,
        warningCount,
        reasons: validation.validationIncompleteReasons ?? validation.incompleteReasons,
      };
      check(
        "lint",
        valid,
        `Static validation found ${errorCount} errors and ${warningCount} warnings.`,
      );
    },
  };
  try {
    if (task === "nether-gate") evaluateGate(root, options, record);
    else {
      const pixels = evaluatePack(task, root, options, record);
      if (pixels) result.pixels = pixels;
    }
  } catch {
    check(
      "input",
      false,
      "Cannot read this submission. Check the folder, file types, size limits and archive.",
    );
  }
  return { ...result, status: summarize(checks) };
}

export function assess(name, root, options) {
  const results =
    name === "all"
      ? tasks.map((task) => evaluate(task, join(root, task), options))
      : [evaluate(name, root, options)];
  return { schemaVersion: 1, status: summarize(results), results };
}
