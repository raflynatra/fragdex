// Runs the web app and the worker together (ADR-3); stops both when either exits.
import { spawn, spawnSync } from "node:child_process"

const children = [
  spawn("npx", ["next", "start"], { stdio: "inherit", shell: true }),
  spawn("npx", ["tsx", "--env-file-if-exists=.env.local", "worker.ts"], { stdio: "inherit", shell: true }),
]
// On Windows child.kill() only ends the cmd.exe shell and orphans npx/next/tsx, so kill the whole tree.
const killTree = (child) =>
  process.platform === "win32" && child.pid
    ? spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" })
    : child.kill()
const stopAll = (code) => {
  for (const child of children) killTree(child)
  process.exit(code ?? 0)
}
for (const child of children) child.on("exit", stopAll)
process.on("SIGINT", () => stopAll(0))
process.on("SIGTERM", () => stopAll(0))
