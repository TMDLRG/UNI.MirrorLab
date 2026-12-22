// Is the committed oracle/mirror_lab_golden.json what the committed producer writes?
// Usage: node scripts/check-oracle.mjs            (needs Python 3.12 or newer on PATH as `python` or `python3`)
//
// Exact rationals and whole numbers must match exactly. Floating-point bit values are compared to 1e-12, because the last
// digit of a floating-point log2 can differ between the C math libraries of different operating systems; the tests that
// use the file already allow 1e-12. The script prints how large the largest difference is, and where the first mismatch is.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const TOL = 1e-12;
const committed = JSON.parse(readFileSync(new URL("../oracle/mirror_lab_golden.json", import.meta.url), "utf8"));
const producer = fileURLToPath(new URL("../oracle/mirror-lab-oracle.py", import.meta.url));
let text = null;
for (const py of ["python", "python3"]) {
  try { text = execFileSync(py, ["-I", producer], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }); break; } catch { /* try the next name */ }
}
if (text === null) { console.error("no Python found"); process.exit(1); }
const fresh = JSON.parse(text);

let worst = 0, floats = 0, exact = 0, firstBad = null;
function walk(a, b, path) {
  if (firstBad) return;
  if (typeof a === "number" && typeof b === "number") {
    if (Number.isInteger(a) && Number.isInteger(b)) { exact++; if (a !== b) firstBad = `${path}: ${a} vs ${b}`; return; }
    floats++; const d = Math.abs(a - b); worst = Math.max(worst, d); if (!(d <= TOL)) firstBad = `${path}: ${a} vs ${b} (difference ${d.toExponential(2)})`; return;
  }
  if (Array.isArray(a) && Array.isArray(b)) { if (a.length !== b.length) { firstBad = `${path}: length ${a.length} vs ${b.length}`; return; } a.forEach((x, i) => walk(x, b[i], `${path}[${i}]`)); return; }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a), kb = Object.keys(b);
    if (ka.join() !== kb.join()) { firstBad = `${path}: keys ${ka.slice(0, 4)} vs ${kb.slice(0, 4)}`; return; }
    ka.forEach((k) => walk(a[k], b[k], `${path}.${k}`)); return;
  }
  exact++; if (a !== b) firstBad = `${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`;
}
walk(committed, fresh, "$");
console.log(`oracle: compared ${exact} exact values and ${floats} floating-point values; largest floating-point difference ${worst.toExponential(2)} (allowed ${TOL})`);
if (firstBad) { console.error(`oracle: DIFFERENT at ${firstBad}. Regenerate with \`npm run oracle\` and review the diff.`); process.exit(1); }
console.log("oracle: the committed golden file is what the producer writes");
