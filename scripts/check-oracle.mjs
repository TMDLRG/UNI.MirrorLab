// Is the committed oracle/mirror_lab_golden.json exactly what the committed producer writes?
// Usage: node scripts/check-oracle.mjs            (needs Python 3.12 or newer on PATH as `python` or `python3`)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const committed = readFileSync(new URL("../oracle/mirror_lab_golden.json", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const producer = fileURLToPath(new URL("../oracle/mirror-lab-oracle.py", import.meta.url));
let out = null;
for (const py of ["python", "python3"]) {
  try { out = execFileSync(py, ["-I", producer], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).replace(/\r\n/g, "\n"); break; } catch { /* try the next name */ }
}
if (out === null) { console.error("no Python found"); process.exit(1); }
if (out === committed) { console.log("oracle: the committed golden file is exactly what the producer writes"); process.exit(0); }
console.error("oracle: DIFFERENT. Regenerate with `npm run oracle` and review the diff.");
process.exit(1);
