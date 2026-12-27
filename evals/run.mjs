import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { render } from "./report.mjs";
import { tasks } from "./tasks.mjs";

const help = `Usage: pnpm run eval:artifacts -- prompt <task>
       pnpm run eval:artifacts -- <task|all> <folder> [--format text|json|html]
         [--minecraft-jar <original 26.2 server.jar>] [--run-paper]

Tasks: ${tasks.join(", ")}
Use one submission folder or a parent containing all three named folders.
--run-paper executes the reviewed plugin JAR and source on this computer without a sandbox.`;

async function run(args) {
  const { values, positionals } = parseArgs({
    args: args[0] === "--" ? args.slice(1) : args,
    allowPositionals: true,
    options: {
      format: { type: "string", default: "text" },
      "minecraft-jar": { type: "string" },
      "run-paper": { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [name, folder] = positionals;
  if (values.help) {
    console.log(help);
    return 0;
  }
  if (positionals.length !== 2 || !folder) throw new Error();
  if (name === "prompt" && tasks.includes(folder)) {
    process.stdout.write(readFileSync(new URL(`./tasks/${folder}.md`, import.meta.url)));
    return 0;
  }
  if (
    !["text", "json", "html"].includes(values.format) ||
    (name !== "all" && !tasks.includes(name))
  )
    throw new Error();
  const { assess } = await import("./assess.mjs");
  const report = assess(name, folder, {
    minecraftJar: values["minecraft-jar"],
    runPaper: values["run-paper"],
  });
  console.log(render(report, values.format));
  return { pass: 0, fail: 1, incomplete: 2 }[report.status];
}

try {
  process.exitCode = await run(process.argv.slice(2));
} catch (error) {
  if (error.code === "ERR_MODULE_NOT_FOUND")
    console.error("Run pnpm install and pnpm build before grading submissions.");
  else console.error(help);
  process.exitCode = 2;
}
