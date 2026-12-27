import { spawnSync } from "node:child_process";
import { isAbsolute, join } from "node:path";

// Windows may have an older java.exe on PATH but javac from the active mise JDK.
export function jdkTool(name, home = process.env.JAVA_HOME) {
  if (!home || !isAbsolute(home)) return name;
  return join(home, "bin", process.platform === "win32" ? `${name}.exe` : name);
}

export function runJdk(cwd, tool, args, { input, encoding = "utf8", timeout = 30_000 } = {}) {
  return spawnSync(jdkTool(tool), args, {
    cwd,
    input,
    encoding,
    timeout,
    killSignal: "SIGKILL",
    maxBuffer: 128 * 1024,
    windowsHide: true,
    env: {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      HOME: cwd,
      TEMP: cwd,
      TMP: cwd,
    },
  });
}
