// Loaded first into programs of a copy: they find no .env file, so only the settings from app.mjs count. Next reads them by
// itself, and tests often call process.loadEnvFile().
import fs from "node:fs";
import path from "node:path";

const isEnvFile = (p) => /^\.env(\..+)?$/.test(path.basename(String(p))) && !String(p).endsWith(".env.example");
const missing = (p) => Object.assign(new Error(`ENOENT: hidden from this copy, open '${p}'`), { code: "ENOENT", path: String(p) });

for (const name of ["statSync", "readFileSync"]) {
  const real = fs[name];
  fs[name] = function (p, ...rest) {
    if (isEnvFile(p)) throw missing(p);
    return real.call(this, p, ...rest);
  };
}
process.loadEnvFile = () => {};
