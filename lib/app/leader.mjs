// The first process of one service's group. Its command line names the copy and the service, which is how `down` knows
// that a saved process number is still ours. Usage: node leader.mjs <copy> <service> <program> <arguments...>
import { spawn } from "node:child_process";

const [, , , , program, ...args] = process.argv;
const child = spawn(program, args, { stdio: "inherit" });
// the group gets the signal as a whole: stay until the service has gone
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => {});
child.on("error", (err) => {
  console.error(err.message);
  process.exit(1);
});
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
