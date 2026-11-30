// Runs the web app and the worker together (ADR-3); stops both when either exits.
import { spawn } from "node:child_process"

const children = [
  spawn("npx", ["next", "start"], { stdio: "inherit", shell: true }),
  spawn("npx", ["tsx", "--env-file-if-exists=.env.local", "worker.ts"], { stdio: "inherit", shell: true }),
]
const stopAll = (code) => {
  for (const child of children) child.kill()
  process.exit(code ?? 0)
}
for (const child of children) child.on("exit", stopAll)
process.on("SIGINT", () => stopAll(0))
process.on("SIGTERM", () => stopAll(0))
