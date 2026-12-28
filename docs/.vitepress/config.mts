import { readdirSync } from "node:fs";
import { defineConfig } from "vitepress";

const repository = "https://github.com/sya-ri/minecraft-skills";
const sources = `${repository}/blob/main/`;
const included = new Map([
  ["changelog.md", "CHANGELOG.md"],
  ["contributing.md", "CONTRIBUTING.md"],
]);
const rewrites: Record<string, string> = { "README.md": "index.md" };
for (const file of readdirSync(new URL("../", import.meta.url))) {
  if (file !== "README.md" && file.endsWith(".md") && file !== file.toLowerCase()) {
    rewrites[file] = file.toLowerCase().replaceAll("_", "-");
  }
}

// Keep Markdown links relative to their original files on GitHub, including shared pages.
function siteLink(href: string, page: string) {
  const source = included.get(page) ?? `docs/${page}`;
  const url = new URL(href, sources + source);
  if (!url.href.startsWith(sources)) return href;
  const file = url.href.slice(sources.length).split("#")[0];
  for (const [route, original] of included) {
    if (file === original) return `/${route}${url.hash}`;
  }
  if (file === "docs/README.md") return `/${url.hash}`;
  if (file.startsWith("docs/") && file.endsWith(".md")) {
    const name = file.slice("docs/".length);
    return `/${rewrites[name] ?? name}${url.hash}`;
  }
  if (file.startsWith("packages/") && !file.endsWith(".md")) {
    return `${repository}/tree/main/${file}${url.hash}`;
  }
  return url.href;
}

export default defineConfig({
  title: "Minecraft Skills",
  description:
    "Check Java Edition data packs, resource packs and Paper plugins with the CLI or a coding agent.",
  lang: "en-US",
  rewrites,
  head: [["link", { rel: "icon", href: "/logo.svg", type: "image/svg+xml" }]],
  sitemap: { hostname: "https://minecraft-skills.s7a.dev/" },
  themeConfig: {
    logo: "/logo.svg",
    search: { provider: "local" },
    nav: [
      { text: "Guide", link: "/getting-started" },
      { text: "Reference", link: "/usage" },
      { text: "Changelog", link: "/changelog" },
    ],
    socialLinks: [{ icon: "github", link: repository }],
    sidebar: [
      {
        text: "Getting started",
        items: [
          { text: "Overview", link: "/" },
          { text: "Check a project", link: "/getting-started" },
          { text: "Set up an agent", link: "/agents" },
        ],
      },
      {
        text: "Reference",
        items: [
          { text: "CLI commands", link: "/usage" },
          { text: "MCP tools and resources", link: "/mcp" },
          { text: "TypeScript API", link: "/catalog" },
          { text: "Version coverage", link: "/version-support" },
          { text: "Offline linter", link: "/lint" },
        ],
      },
      {
        text: "Packs and worlds",
        items: [
          { text: "Resolve data pack tags", link: "/datapack-tag-resolution" },
          { text: "Textures and sounds", link: "/assets" },
          { text: "Check a migration", link: "/migrations" },
          { text: "Entity metadata", link: "/entity-metadata" },
        ],
      },
      {
        text: "Plugins, mods and servers",
        items: [
          { text: "Compare JARs", link: "/jar-inventory" },
          { text: "Java compatibility", link: "/java-target-inspection" },
          { text: "Fabric dependencies", link: "/fabric-mod-set" },
          { text: "Mixin configuration", link: "/mixin-config-validation" },
          { text: "RCON", link: "/rcon" },
        ],
      },
      {
        text: "Project",
        items: [
          { text: "Data sources", link: "/source-strategy" },
          { text: "MCP evaluation history", link: "/evaluation-history" },
          { text: "Contributing", link: "/contributing" },
          { text: "Changelog", link: "/changelog" },
        ],
      },
    ],
  },
  transformPageData(page) {
    if (page.relativePath === "index.md") {
      page.frontmatter.aside = false;
      page.frontmatter.pageClass = "overview";
      page.title = "Minecraft Skills documentation";
      page.titleTemplate = false;
    }
  },
  markdown: {
    config(md) {
      const render = md.renderer.rules.link_open;
      if (!render) throw new Error("Expected the VitePress link renderer.");
      md.renderer.rules.link_open = (tokens, index, options, env, self) => {
        const token = tokens[index];
        const href = token.attrGet("href");
        if (href && !href.startsWith("#")) token.attrSet("href", siteLink(href, env.relativePath));
        return render(tokens, index, options, env, self);
      };
    },
  },
});
