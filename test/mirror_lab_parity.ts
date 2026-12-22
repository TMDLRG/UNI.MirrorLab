// Parity: the page's inline JS engine vs the TypeScript port. Number-level and trajectory-level, plus single-line faults that must be caught.
// Run: npx tsx test/mirror_lab_parity.ts
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";
import * as TS from "../src/mirror_lab.js";

const page = readFileSync(resolve("mirror-lab.html"), "utf8");
const block = page.slice(page.indexOf("/*ENGINE-BEGIN*/"), page.indexOf("/*ENGINE-END*/"));
if (!block) throw new Error("engine markers not found");
const load = (src: string) => vm.runInNewContext(src + "\nMirrorEngine;", {}, { timeout: 5000 }) as any;

let fails = 0, passes = 0;
const ok = (name: string, cond: boolean, detail = "") => { cond ? passes++ : fails++; console.log(`[${cond ? "PASS" : "FAIL"}] ${name}${detail ? "  " + detail : ""}`); };
const mx = (...xs: number[]) => (xs.some((x) => Number.isNaN(x)) ? NaN : Math.max(...xs));   // a NaN anywhere stays NaN, so a broken engine cannot hide

function compare(JS: any) {
  const out: Record<string, number> = { info: 0, efe: 0, tone: 0, step: 0, gain: 0, rank: 0, best: 0, sep: 0, world: 0, dist: 0, outs: 0, apply: 0 };
  const R = TS.rng(2026);
  for (const c of TS.CHANNELS) if (JSON.stringify(TS.outcomes(c)) !== JSON.stringify(JS.outcomes(c))) out.outs += 1;
  for (let i = 0; i < 8; i++) for (const p of TS.GRID) { const a = TS.apply(i, p), b = JS.apply(i, p); if (a[0] !== b[0] || a[1] !== b[1] || Object.is(b[0], -0) || Object.is(b[1], -0)) out.apply += 1; }
  for (let t = 0; t < 300; t++) {
    const m = [2, 3, 8][Math.floor(R() * 3)], raw = Array.from({ length: m }, () => R() + 0.01), z = raw.reduce((a, b) => a + b, 0), b = raw.map((x) => x / z);
    const c = TS.CHANNELS[Math.floor(R() * 4)], e = c === "full" ? [0, 0.3, 0.6, 0.9][Math.floor(R() * 4)] : 0;
    const p = TS.GRID[Math.floor(R() * 49)], cur = TS.GRID[Math.floor(R() * 49)];
    out.info = mx(out.info, Math.abs(TS.infoBits(b, p, c, e) - JS.infoBits(b, p, c, e)));
    out.efe = mx(out.efe, Math.abs(TS.efe(b, p, c, e) - JS.efe(b, p, c, e)));
    const i = Math.floor(R() * m), d1 = TS.dist(i, p, c, e), d2 = JS.dist(i, p, c, e);
    d1.forEach((x, k) => { out.dist = mx(out.dist, Math.abs(x - d2[k])); });
    if (c === "full") { const t1 = TS.toneInfo(b, p, e), t2 = JS.toneInfo(b, p, e); for (const k of ["first", "second", "sum", "joint", "over"] as const) out.tone = mx(out.tone, Math.abs(t1[k] - t2[k])); }
    // one Bayes step on a reading that can happen
    const { Q } = TS.predictive(b, p, c, e); let j = 0, acc = 0; const u = R(); for (let k = 0; k < Q.length; k++) { acc += Q[k]; if (u < acc) { j = k; break; } j = k; } if (Q[j] <= 0) j = Q.findIndex((x) => x > 0);
    const s1 = TS.step(b, p, c, e, j), s2 = JS.step(b, p, c, e, j);
    s1.belief.forEach((x, k) => { out.step = mx(out.step, Math.abs(x - s2.belief[k])); });
    out.step = mx(out.step, Math.abs(s1.evidence - s2.evidence), Math.abs(s1.surprisal - s2.surprisal));
    out.gain = mx(out.gain, Math.abs(TS.gainBits(b, s1.belief) - JS.gainBits(b, s1.belief)));
    if (t % 6 === 0) {
      const r1 = TS.rank(b, c, e, cur), r2 = JS.rank(b, c, e, cur);
      r1.forEach((x, k) => { out.rank = mx(out.rank, Math.abs(x.info - r2[k].info), Math.abs(x.g - r2[k].g), Math.abs(x.steps - r2[k].steps)); });
      if (TS.best(r1).index !== JS.best(r2).index) out.best += 1;
    }
  }
  for (const c of TS.CHANNELS) for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (TS.separating(i, j, c) !== JS.separating(i, j, c)) out.sep += 1;
  for (const seed of [1, 2, 3, 42, 1000]) for (const c of TS.CHANNELS) for (const e of [0, 0.3, 0.9]) for (const key of [0, 1, 5]) {
    const w1 = TS.makeWorld(key, seed), w2 = JS.makeWorld(key, seed);
    const s1 = Array.from({ length: 40 }, (_, i) => TS.worldObserve(w1, TS.GRID[(i * 5) % 49], c, e)).join(","), s2 = Array.from({ length: 40 }, (_, i) => JS.worldObserve(w2, TS.GRID[(i * 5) % 49], c, e)).join(",");
    if (s1 !== s2) out.world += 1;
  }
  return out;
}
const small = (x: number, tol: number) => x < tol;     // false for NaN

const good = compare(load(block));
ok("rule table and ear outcome lists identical", good.apply === 0 && good.outs === 0);
ok("distributions of readings identical (random mirrors, pairs, ears, noise)", small(good.dist, 1e-14), `worst ${good.dist.toExponential(2)}`);
ok("information gain identical (300 random beliefs)", small(good.info, 1e-13), `worst ${good.info.toExponential(2)}`);
ok("expected free energy identical", small(good.efe, 1e-13), `worst ${good.efe.toExponential(2)}`);
ok("exact Bayes step, evidence and surprisal identical", small(good.step, 1e-13), `worst ${good.step.toExponential(2)}`);
ok("what a reading taught (KL) identical", small(good.gain, 1e-13), `worst ${good.gain.toExponential(2)}`);
ok("two-numbers split identical (first, second, sum, joint, counted twice)", small(good.tone, 1e-13), `worst ${good.tone.toExponential(2)}`);
ok("ranked pairs identical, and the guesser's pick is the same pair every time", small(good.rank, 1e-13) && good.best === 0, `worst ${good.rank.toExponential(2)}, pick mismatches ${good.best}`);
ok("separating counts identical for all 28 pairs of mirrors and four ears", good.sep === 0);
ok("seeded worlds emit identical reading streams (5 seeds x 4 ears x 3 noise levels x 3 mirrors)", good.world === 0);

// faults that must be caught (each changes one line of the PAGE engine)
const mutants: [string, string, string][] = [
  ["a mirror reads the wrong number for its second answer", "return [r.sa * p[r.swap] || 0, r.sb * p[1 - r.swap] || 0];", "return [r.sa * p[r.swap] || 0, r.sb * p[r.swap] || 0];"],
  ["noise spread over 6 values instead of 7", "(1 - eps) * (x === t ? 1 : 0) + eps / 7;", "(1 - eps) * (x === t ? 1 : 0) + eps / 6;"],
  ["ambiguity taken as the entropy of the mixed reading, not the expected entropy", "const amb = b.reduce(function (s, bi, i) { return s + bi * entropy(r.P[i]); }, 0);", "const amb = entropy(r.Q);"],
  ["posterior not renormalised", "joint.map(function (x) { return x / z; })", "joint.map(function (x) { return x; })"],
  ["first-number ear compares with the second number sent", "if (c === 'first') return String(sign(o[0] - p[0]));", "if (c === 'first') return String(sign(o[0] - p[1]));"],
  ["tie-break ignores how far the pair is", "(x.steps < top.steps || (x.steps === top.steps && x.index < top.index))", "(x.index < top.index)"],
  ["noise draw reuses the wrong random number", "if (u < eps) z[k] = V[Math.floor(v * 7)];", "if (u < eps) z[k] = V[Math.floor(u * 7)];"],
  ["double-count with the wrong sign", "over: first + second - joint", "over: first + second + joint"],
  ["what a reading taught, with the two beliefs swapped", "g += post[k] * Math.log2(post[k] / prev[k]);", "g += prev[k] * Math.log2(prev[k] / post[k]);"],
];
for (const [name, from, to] of mutants) {
  if (!block.includes(from)) { ok(`mutation target present: ${name}`, false); continue; }
  const bad = compare(load(block.replace(from, to)));
  const caught = [bad.info, bad.efe, bad.tone, bad.step, bad.gain, bad.rank, bad.dist].some((x) => !small(x, 1e-9)) || bad.best > 0 || bad.sep > 0 || bad.world > 0 || bad.apply > 0 || bad.outs > 0;
  ok(`mutation caught: ${name}`, caught);
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
