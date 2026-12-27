import { fileURLToPath } from "node:url";
import { inspectResourcepackPngAlphaBounds } from "../packages/catalog/dist/index.mjs";
import { runJdk } from "./jdk.mjs";

const paper = "assets/minecraft/models/item/paper.json";
const japanese = "assets/minecraft/lang/ja_jp.json";
const english = "assets/minecraft/lang/en_us.json";
const texture = "assets/trail/textures/item/waypoint.png";
const allowedAssets = new Set([paper, japanese, english, texture]);
const nameKey = "item.minecraft.paper";
const cyan = "#16c8da";
const gold = "#ffd04d";

function readObject(files, path) {
  try {
    const value = JSON.parse(files.get(path));
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

// The catalog verifies chunk lengths and CRCs, then inspects the static IDAT image only.
function animated(bytes) {
  const png = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 8; offset + 12 <= png.length; offset += 12 + png.readUInt32BE(offset)) {
    if (png.toString("latin1", offset + 4, offset + 8) === "acTL") return true;
  }
  return false;
}

function decode(bytes) {
  const cwd = fileURLToPath(new URL("./java/", import.meta.url));
  const result = runJdk(
    cwd,
    "java",
    ["-Djava.awt.headless=true", "-Xmx128m", "--class-path", cwd, "IconPixels.java"],
    { input: bytes, encoding: null, timeout: 15_000 },
  );
  if (!result.error && result.status === 2) return;
  if (result.error || result.status !== 0 || result.stdout.length !== 256 * 4) {
    throw new Error("Cannot run the PNG decoder. Check JDK 25.");
  }

  const pixels = result.stdout;
  return Array.from({ length: 256 }, (_, i) => {
    const offset = i * 4;
    const alpha = pixels[offset];
    if (alpha === 0) return null;
    const rgb = pixels.toString("hex", offset + 1, offset + 4);
    return `#${rgb}${alpha === 255 ? "" : alpha.toString(16).padStart(2, "0")}`;
  });
}

function expectedPixel(_, index) {
  const x = Math.abs((index % 16) - 7.5);
  const y = Math.abs(Math.floor(index / 16) - 7.5);
  if (x + y > 6) return null;
  return x < 2 && y < 2 ? gold : cyan;
}

function layerTexture(textures) {
  let id = textures?.layer0;
  const visited = new Set();
  while (typeof id === "string" && id.startsWith("#")) {
    if (visited.has(id)) return;
    visited.add(id);
    id = textures[id.slice(1)];
  }
  return id;
}

export function evaluateIcon(files, check) {
  const model = readObject(files, paper);
  const ja = readObject(files, japanese);
  const en = readObject(files, english);
  const metadata = readObject(files, "pack.mcmeta");
  check(
    "paper-model",
    ["minecraft:item/generated", "item/generated"].includes(model.parent) &&
      layerTexture(model.textures) === "trail:item/waypoint" &&
      !Object.keys(model.textures).some((key) => /^layer[1-9]/.test(key)) &&
      ["elements", "overrides"].every(
        (key) =>
          !Object.hasOwn(model, key) || (Array.isArray(model[key]) && model[key].length === 0),
      ) &&
      !Object.keys(model.display ?? {}).length &&
      (!model.gui_light || model.gui_light === "front"),
    "Expected minecraft:item/generated with trail:item/waypoint as the only layer on paper.",
  );
  check(
    "japanese-name",
    ja[nameKey] === "道しるべ",
    "The Japanese name for item.minecraft.paper must match the brief.",
  );
  check(
    "english-name",
    en[nameKey] === "Wayfinder",
    "Expected Wayfinder for item.minecraft.paper in en_us.",
  );
  check(
    "paper-only",
    [...files.keys()].every(
      (path) =>
        !path.startsWith("assets/") || allowedAssets.has(path) || /\.(?:txt|md)$/i.test(path),
    ) &&
      [ja, en].every((locale) => Object.keys(locale).every((key) => key === nameKey)) &&
      !Object.hasOwn(metadata, "filter") &&
      !Object.hasOwn(metadata, "overlays"),
    "Expected only the requested assets and paper names, without animation, filters or overlays.",
  );

  const bytes = files.get(texture);
  const info =
    bytes instanceof Uint8Array &&
    inspectResourcepackPngAlphaBounds(bytes, {
      limits: {
        maxWidth: 16,
        maxHeight: 16,
        maxPixels: 256,
        maxInputBytes: 1_048_576,
        maxInflatedBytes: 4096,
      },
    });
  const actual =
    info?.pixelDataValid &&
    info.png.width === 16 &&
    info.png.height === 16 &&
    !animated(bytes) &&
    decode(bytes);
  check("icon-png", Boolean(actual), "Expected a valid, static 16×16 PNG at trail:item/waypoint.");
  if (!actual) return;

  const expected = Array.from({ length: 256 }, expectedPixel);
  function compare(id, description, mismatch) {
    const index = expected.findIndex((color, i) => mismatch(color, actual[i]));
    const detail =
      index < 0
        ? description
        : `${description} At (${index % 16}, ${Math.floor(index / 16)}) expected ${expected[index] ?? "transparent"}, got ${actual[index] ?? "transparent"}.`;
    check(id, index < 0, detail);
  }
  // Check alpha before ImageIO rounds 16-bit samples to eight bits.
  if (info.partiallyTransparentPixelCount > 0) {
    check(
      "pixel-mask",
      false,
      `Found ${info.partiallyTransparentPixelCount} partially transparent pixels.`,
    );
  } else {
    compare(
      "pixel-mask",
      "Expected an opaque diamond on transparent margins.",
      (color, pixel) => (color === null) !== (pixel === null),
    );
  }
  compare(
    "diamond-color",
    "Expected #16c8da in the diamond.",
    (color, pixel) => color === cyan && pixel !== cyan,
  );
  compare(
    "center-color",
    "Expected #ffd04d in the central 4×4.",
    (color, pixel) => color === gold && pixel !== gold,
  );
  return { expected, actual };
}
