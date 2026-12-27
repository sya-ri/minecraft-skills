import { titles } from "./tasks.mjs";

const labels = { pass: "Pass", fail: "Fail", incomplete: "Incomplete", "not-run": "Not run" };
const escapeHtml = (value) =>
  String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function limits(result) {
  return result.lint && !result.lint.validationComplete
    ? `Static validation has limits · ${result.lint.reasons.join(", ")}`
    : "";
}

function grid(name, pixels) {
  const tiles = pixels
    .map((color, i) =>
      /^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(color)
        ? `<rect x="${i % 16}" y="${Math.floor(i / 16)}" width="1" height="1" fill="${color}"/>`
        : "",
    )
    .join("");
  return `<figure><svg role="img" aria-label="${name}" viewBox="0 0 16 16" shape-rendering="crispEdges">${tiles}</svg><figcaption>${name}</figcaption></figure>`;
}

function preview({ expected, actual }) {
  const diff = expected.map((pixel, index) => (pixel === actual[index] ? null : "#df3659"));
  const count = diff.filter(Boolean).length;
  return `<div class="preview">${grid("Expected", expected)}${grid("Submitted PNG", actual)}${grid(`Pixels changed · ${count} / 256`, diff)}</div>`;
}

function section(result) {
  const rows = result.checks
    .map(
      ({ id, status, detail }) =>
        `<li><b class="${status}">${labels[status]}</b><code>${escapeHtml(id)}</code><span>${escapeHtml(detail)}</span></li>`,
    )
    .join("");
  return `<section><h2><b class="${result.status}">${labels[result.status]}</b> ${titles[result.task]}</h2>
    ${result.pixels ? preview(result.pixels) : ""}<ul>${rows}</ul>
    ${limits(result) ? `<aside>${escapeHtml(limits(result))}</aside>` : ""}</section>`;
}

export function render(report, format) {
  if (format === "json") return JSON.stringify(report, null, 2);
  if (format === "text")
    return [
      report.status.toUpperCase(),
      ...report.results.map((result) =>
        [
          "",
          `${result.task} · ${result.status}`,
          ...result.checks.map((c) => `  [${c.status}] ${c.id}  ${c.detail}`),
          limits(result),
        ]
          .join("\n")
          .trimEnd(),
      ),
    ].join("\n");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Minecraft artifact evaluation</title>
<style>
*{box-sizing:border-box}body{background:#f2f5f6;color:#1e303c;font:15px/1.6 system-ui,sans-serif;margin:0 auto;max-width:1060px;padding:4vw}
h1{font-size:clamp(22px,4vw,34px);margin:0}h2{font-size:1.15rem;margin:0 0 1em}
b{border-radius:5px;padding:.22em .65em;display:inline-block;font-size:.85rem;text-align:center;white-space:nowrap;vertical-align:middle}
.pass{background:#d8f3e7;color:#075b46}.fail{background:#ffe1e6;color:#a31a39}.incomplete,.not-run{background:#ffedbe;color:#714600}
section{margin:24px 0;background:white;padding:clamp(14px,3vw,32px);border:1px solid #dce5e6;border-radius:16px}
ul{list-style:none;margin:0;padding:0}li{display:grid;grid-template-columns:5.5em 12em 1fr;align-items:baseline;gap:1em;border-top:1px solid #e6edef;padding:9px 0}
code{font-size:13px;overflow-wrap:anywhere}aside,p{color:#52636f;font-size:14px;overflow-wrap:anywhere}aside{margin-top:1em}
.preview{display:flex;gap:4%;justify-content:center;margin:1.4em 0}figure{width:28%;max-width:192px;text-align:center;margin:0;font-size:13px}
svg{display:block;margin-bottom:.6em;width:100%;background:conic-gradient(#e7ecef 25%,#fafafa 0 50%,#e7ecef 0 75%,#fafafa 0) 0/12.5% 12.5%}
@media(max-width:690px){li{grid-template-columns:5.5em 1fr;gap:6px}li span{grid-column:1/-1}}
</style></head>
<body><main><h1>Minecraft artifact evaluation <b class="${report.status}">${labels[report.status]}</b></h1>
<p>The checks compare each submission with its brief using vanilla crafting rules, decoded pixels and simulated command senders. They do not cover in-game rendering or plugin loading on a live server.</p>
${report.results.map(section).join("")}</main></body></html>`;
}
