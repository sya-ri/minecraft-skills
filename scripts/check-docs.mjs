// VitePress checks Markdown targets. Also check fragment IDs, menus and assets in the shipped HTML.
import { glob, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "parse5";

const root = "docs/.vitepress/dist";
const files = new Set(
  (await readdir(root, { recursive: true })).map((file) => file.split(path.sep).join("/")),
);
const pages = new Map();
const origin = "https://minecraft-skills.s7a.dev";

for (const file of files) {
  if (!file.endsWith(".html")) continue;
  const ids = new Set();
  const links = new Set();
  const html = await readFile(path.join(root, file), "utf8");
  function visit(node) {
    for (const { name, value } of node.attrs ?? []) {
      if (name === "id") ids.add(value);
      if (name === "href" || name === "src") links.add(value);
    }
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(parse(html));
  pages.set(file, { ids, links });
}

const errors = [];
function checkLink(file, link) {
  const url = new URL(link, `${origin}/${file}`);
  if (url.origin !== origin) return;
  const target =
    decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith("/") ? "index.html" : "");
  const id = decodeURIComponent(url.hash.slice(1));
  if (!files.has(target) || (id && !pages.get(target)?.ids.has(id))) {
    errors.push(`${file} -> ${link}`);
  }
  return target;
}

const pending = new Set(["index.html"]);
for (const file of pending) {
  const page = pages.get(file);
  if (!page) throw new Error(`Missing page: ${file}`);
  for (const link of page.links) {
    const target = checkLink(file, link);
    if (pages.has(target)) pending.add(target);
  }
}

// Package homepages and READMEs are outside the VitePress source tree.
for await (const file of glob(["package.json", "packages/*/package.json"])) {
  const { homepage } = JSON.parse(await readFile(file, "utf8"));
  if (homepage) checkLink(file, homepage);
}

for await (const file of glob(["README.md", "packages/*/README.md"])) {
  const markdown = await readFile(file, "utf8");
  for (const [, href] of markdown.matchAll(/\]\((https:\/\/[^)\s]+)\)/g)) {
    checkLink(file, href);
  }
}

for (const file of pages.keys()) {
  if (file !== "404.html" && !pending.has(file)) {
    errors.push(`Unreachable page: ${file}`);
  }
}
if (errors.length) throw new Error(errors.join("\n"));
console.log(`Checked links, anchors and assets on ${pending.size} documentation pages.`);
