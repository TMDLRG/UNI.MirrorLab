// Engine vs the committed exact oracle (oracle/mirror-lab-oracle.py -> oracle/mirror_lab_golden.json).
// Run: npx tsx test/mirror_lab_oracle.ts
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  GRID, RULES, CHANNELS, apply, obsKey, outcomes, dist, uniform, infoBits, efe, step, gainBits, rank, best, toneInfo, separating, entropy,
  predictive, rng, makeWorld, worldObserve, type Channel, type Pair,
} from "../src/mirror_lab.js";

const g = JSON.parse(readFileSync(resolve("oracle/mirror_lab_golden.json"), "utf8"));
let fails = 0, passes = 0;
const ok = (name: string, cond: boolean, detail = "") => { cond ? passes++ : fails++; console.log(`[${cond ? "PASS" : "FAIL"}] ${name}${detail ? "  " + detail : ""}`); };
const frac = (s: string) => { const [a, b] = s.split("/"); return b ? Number(a) / Number(b) : Number(a); };
const key = (p: Pair) => p[0] + "," + p[1];

// 1. the rule table and the four ears, against the oracle
let bad = 0;
RULES.forEach((r, i) => GRID.forEach((p, k) => { const o = apply(i, p); if (o[0] !== g.apply[r.name][k][0] || o[1] !== g.apply[r.name][k][1]) bad++; }));
ok("rule table: all 8 mirrors x 49 pairs match the oracle", bad === 0, `mismatches ${bad}`);
bad = 0;
for (const c of CHANNELS) RULES.forEach((r, i) => GRID.forEach((p, k) => { if (obsKey(c, apply(i, p), p) !== g.obs_keys[c][r.name][k]) bad++; }));
ok("ears: what each ear reports for every mirror, pair and ear matches the oracle (1568 readings)", bad === 0, `mismatches ${bad}`);

// 2. which pairs separate which mirrors
bad = 0;
for (const c of CHANNELS) for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (separating(i, j, c) !== g.separating[c][RULES[i].name + RULES[j].name]) bad++;
ok("separating counts for all 28 pairs of mirrors, four ears, match the oracle", bad === 0, `mismatches ${bad}`);
for (const c of CHANNELS) {
  const mine = GRID.filter((p) => obsKey(c, apply(0, p), p) !== obsKey(c, apply(1, p), p)).map(key);
  ok(`F vs G, ${c} ear: the exact list of separating pairs matches the oracle (${mine.length})`, JSON.stringify(mine) === JSON.stringify(g.separating_FG_probes[c]));
}

// 3. A columns normalised (item 2 of the lab yardstick)
let worstA = 0;
for (let i = 0; i < 8; i++) for (const p of GRID) for (const c of CHANNELS) for (const e of [0, 0.3, 0.6, 0.9]) worstA = Math.max(worstA, Math.abs(dist(i, p, c, e).reduce((a, b) => a + b, 0) - 1));
ok("every column of A sums to one (8 mirrors x 49 pairs x 4 ears x 4 noise levels)", worstA < 1e-14 && g.a_sums_ok === true, `worst ${worstA.toExponential(2)}`);

// 4. information and expected free energy of every pair, against the oracle
let wi = 0, wg = 0, count = 0;
const ep = (c: Channel, e: string) => (c === "full" ? frac(e) : 0);
for (const row of g.info) { const b = uniform(row.n); GRID.forEach((p, k) => { wi = Math.max(wi, Math.abs(infoBits(b, p, row.channel, ep(row.channel, row.eps)) - row.bits[k])); count++; }); }
for (const row of g.efe) { const b = uniform(row.n); GRID.forEach((p, k) => { wg = Math.max(wg, Math.abs(efe(b, p, row.channel, ep(row.channel, row.eps)) - row.g[k])); }); }
ok(`information gain: ${count} (mirrors, ear, noise, pair) points match the oracle`, wi < 1e-12, `worst ${wi.toExponential(2)}`);
ok("expected free energy (risk + ambiguity): the same points match the oracle", wg < 1e-12, `worst ${wg.toExponential(2)}`);

// 5. the identity G = log2 N - I, checked on random beliefs as well as uniform ones (it holds for flat preferences)
{
  const R = rng(5); let worst = 0, n = 0;
  for (let t = 0; t < 400; t++) {
    const m = [2, 3, 5, 8][Math.floor(R() * 4)], raw = Array.from({ length: m }, () => R() + 0.01), z = raw.reduce((a, b) => a + b, 0), b = raw.map((x) => x / z);
    const c = CHANNELS[Math.floor(R() * 4)], e = c === "full" ? [0, 0.3, 0.6, 0.9][Math.floor(R() * 4)] : 0, p = GRID[Math.floor(R() * 49)];
    const N = outcomes(c).length;
    worst = Math.max(worst, Math.abs(efe(b, p, c, e) - (Math.log2(N) - infoBits(b, p, c, e)))); n++;
  }
  ok(`G + I = log2 N for ${n} random beliefs, ears, noise levels and pairs`, worst < 1e-12, `worst ${worst.toExponential(2)}`);
  const r = rank(uniform(8), "full", 0, [1, 1]);
  const byG = Math.min(...r.map((x) => x.g)), byI = Math.max(...r.map((x) => x.info));
  ok("the lowest G and the highest information gain pick the same value (eight mirrors, exact)", Math.abs((Math.log2(49) - byG) - byI) < 1e-12);
}

// 6. two tones do not add
let wt = 0;
for (const t of g.tones) { const r = toneInfo(uniform(t.n), t.probe as Pair, frac(t.eps)); wt = Math.max(wt, Math.abs(r.first - t.first), Math.abs(r.second - t.second), Math.abs(r.joint - t.joint), Math.abs(r.over - t.over)); }
ok(`tones: first, second, joint and double-count match the oracle (${g.tones.length} cases)`, wt < 1e-12, `worst ${wt.toExponential(2)}`);
{
  const t = toneInfo(uniform(8), [2, 1], 0);
  ok("eight mirrors at (2,1): first tone 2 bits, second tone 2 bits, together 3, double-count 1", Math.abs(t.first - 2) < 1e-12 && Math.abs(t.second - 2) < 1e-12 && Math.abs(t.joint - 3) < 1e-12 && Math.abs(t.over - 1) < 1e-12);
  // the double-count is exactly the information the two numbers share with each other
  let worst = 0;
  for (const [b, p, e] of [[uniform(8), [2, 1], 0], [uniform(8), [2, 1], 0.3], [uniform(2), [2, -1], 0.6], [uniform(8), [3, -2], 0]] as [number[], Pair, number][]) {
    const { Q } = predictive(b, p, "full", e);
    const q1 = Array(7).fill(0), q2 = Array(7).fill(0);
    for (let a = 0; a < 7; a++) for (let c = 0; c < 7; c++) { q1[a] += Q[a * 7 + c]; q2[c] += Q[a * 7 + c]; }
    const shared = entropy(q1) + entropy(q2) - entropy(Q);
    worst = Math.max(worst, Math.abs(toneInfo(b, p, e).over - shared));
  }
  ok("the double-count equals the information the two numbers share (given the mirror they are independent)", worst < 1e-12, `worst ${worst.toExponential(2)}`);
}

// 7. filter trajectories, exact rationals vs the engine, and surprisal = -log2 evidence
let wb = 0, ws = 0, wgn = 0, steps = 0;
for (const c of g.trajectories) {
  let b = uniform(c.n); const e = ep(c.channel, c.eps);
  c.steps.forEach((s: { probe: Pair; obs: number }, t: number) => {
    const prev = b, r = step(b, s.probe, c.channel, e, s.obs); b = r.belief; steps++;
    wgn = Math.max(wgn, Math.abs(gainBits(prev, b) - c.gain[t]));
    c.beliefs[t].forEach((x: string, i: number) => { wb = Math.max(wb, Math.abs(frac(x) - b[i])); });
    ws = Math.max(ws, Math.abs(r.surprisal + Math.log2(frac(c.evidence[t]))), Math.abs(r.evidence - frac(c.evidence[t])));
  });
}
ok(`filter: ${g.trajectories.length} trajectories (${steps} readings) match exact rationals`, wb < 1e-12, `worst ${wb.toExponential(2)}`);
ok("evidence and surprisal (-log2 p(reading)) match the oracle", ws < 1e-12, `worst ${ws.toExponential(2)}`);
ok("what each reading taught (KL of the new belief from the old, in bits) matches the oracle", wgn < 1e-12, `worst ${wgn.toExponential(2)}`);
{
  // averaged over the readings a pair can give, what a reading teaches IS the information gain; and with no noise it equals the surprise
  const R = rng(9); let worst = 0, n = 0;
  for (let t = 0; t < 300; t++) {
    const m = [2, 3, 8][Math.floor(R() * 3)], raw = Array.from({ length: m }, () => R() + 0.01), z = raw.reduce((a, b) => a + b, 0), b = raw.map((x) => x / z);
    const c = CHANNELS[Math.floor(R() * 4)], e = c === "full" ? [0, 0.3, 0.6, 0.9][Math.floor(R() * 4)] : 0, p = GRID[Math.floor(R() * 49)];
    const { Q } = predictive(b, p, c, e); let exp = 0;
    Q.forEach((qj, j) => { if (qj > 0) { const r = step(b, p, c, e, j); exp += qj * gainBits(b, r.belief); } });
    worst = Math.max(worst, Math.abs(exp - infoBits(b, p, c, e))); n++;
  }
  ok(`expected "taught" equals information gain (${n} random beliefs, ears, noise levels, pairs)`, worst < 1e-12, `worst ${worst.toExponential(2)}`);
  const u = uniform(8); let w2 = 0;
  for (const p of GRID) for (const j of outcomes("full").keys()) { if (dist(0, p, "full", 0)[j] === 0) continue; const r = step(u, p, "full", 0, j); w2 = Math.max(w2, Math.abs(gainBits(u, r.belief) - r.surprisal)); }
  ok("with no noise, what a reading taught equals its surprise (every pair, uniform belief over eight)", w2 < 1e-12, `worst ${w2.toExponential(2)}`);
  const two = uniform(2), j0 = outcomes("full").indexOf("-1,-1"), loud = step(two, [1, 1], "full", 0.9, j0), rare = step(two, [1, 1], "full", 0.9, outcomes("full").indexOf("3,-3"));
  ok("with loud noise a reading can be surprising yet teach nothing (pair (1,1), both mirrors answer alike)", Math.abs(gainBits(two, loud.belief)) < 1e-12 && Math.abs(gainBits(two, rare.belief)) < 1e-12 && rare.surprisal > loud.surprisal && rare.surprisal > 4, `surprise ${rare.surprisal.toFixed(3)} bits, taught 0`);
}

// 8. the numbers the page copy states
const n = g.named;
ok("F vs G: 42 pairs separate them with the full answer, 18 with the first tone's direction, 30 with both directions, 0 with the total", n.fg_separating.full === 42 && n.fg_separating.first === 18 && n.fg_separating.both === 30 && n.fg_separating.sum === 0 && separating(0, 1, "full") === 42 && separating(0, 1, "first") === 18 && separating(0, 1, "both") === 30 && separating(0, 1, "sum") === 0);
{
  const b8 = uniform(8), one = GRID.filter((p) => Math.abs(infoBits(b8, p, "full", 0) - 3) < 1e-12);
  ok("eight mirrors: 24 pairs tell all eight apart in one go, each with both numbers nonzero and different sizes", one.length === 24 && n.one_shot_probes === 24 && one.every((p) => p[0] !== 0 && p[1] !== 0 && Math.abs(p[0]) !== Math.abs(p[1])));
  ok("the free first pair (1,1) is worth 2 bits among eight mirrors", Math.abs(infoBits(b8, [1, 1], "full", 0) - 2) < 1e-12);
}
{
  const cls = new Map<number, string[]>();
  RULES.forEach((r, i) => { const o = apply(i, [2, 1]); const s = o[0] + o[1]; cls.set(s, [...(cls.get(s) ?? []), r.name]); });
  const groups = [...cls.values()].map((v) => v.sort().join("")).sort();
  ok("total-only ear at (2,1): the eight mirrors fall into four tied groups AB, CJ, DH, FG", JSON.stringify(groups) === JSON.stringify(["AB", "CJ", "DH", "FG"]));
  let most = 0;
  for (const p of GRID) most = Math.max(most, new Set(RULES.map((_, i) => { const o = apply(i, p); return o[0] + o[1]; })).size);
  ok("total-only ear never separates more than four groups (at most 2 bits)", most === 4 && n.sum_classes_max === 4);
}
{
  let worst = 0;
  for (const r of n.noise_two_mirrors) { const e = frac(r.eps); worst = Math.max(worst, Math.abs(infoBits(uniform(2), [2, -1], "full", e) - r.off_diagonal_bits), Math.abs(infoBits(uniform(2), [1, 1], "full", e) - r.diagonal_bits)); }
  ok("noise table (two mirrors): 1.000, 0.770, 0.387, 0.040 bits for an unequal pair; 0 for an equal pair at every level", worst < 1e-12 && Math.abs(infoBits(uniform(2), [2, -1], "full", 0.3) - 0.7697968629) < 1e-9 && [0, 0.3, 0.6, 0.9].every((e) => Math.abs(infoBits(uniform(2), [1, 1], "full", e)) < 1e-12), `worst ${worst.toExponential(2)}`);
  ok("two ears, one per number: they fail exactly on the pairs whose numbers share a sign or are both zero", n.pooled_fail_all_same_sign_or_zero === true && GRID.filter((p) => obsKey("both", apply(0, p), p) === obsKey("both", apply(1, p), p)).every((p) => Math.sign(p[0]) === Math.sign(p[1])));
}

// 9. the guesser's pick
{
  let b = uniform(8);
  const first = step(b, [1, 1], "full", 0, outcomes("full").indexOf(obsKey("full", apply(2, [1, 1]), [1, 1])));
  b = first.belief;
  const pick = best(rank(b, "full", 0, [1, 1]));
  ok("after the free pair, two mirrors tie; the guesser picks an unequal pair one step away (never an equal pair)", Math.abs(pick.info - 1) < 1e-12 && pick.steps === 1 && pick.p[0] !== pick.p[1], `pick ${key(pick.p)}`);
  const same = best(rank(b, "full", 0, [1, 1])), far = best(rank(b, "full", 0, [-3, 3]));
  ok("ties go to the nearest pair to the cursor (so the pick can change with the cursor but never its information)", Math.abs(same.info - far.info) < 1e-12 && far.steps <= 1 && key(same.p) !== key(far.p));
  const fresh = best(rank(uniform(8), "full", 0, [1, 1]));
  ok("with all eight mirrors still open, the pick tells all eight apart (3 bits)", Math.abs(fresh.info - 3) < 1e-12);
  const FG = uniform(2);
  ok("total-only ear, two mirrors: no pair can teach anything (every pair is worth 0 bits)", GRID.every((p) => Math.abs(infoBits(FG, p, "sum", 0)) < 1e-12));
  ok("first-tone ear, two mirrors: the pick is an unequal pair that this ear can separate; (2,-1) is not one of them", (() => { const pk = best(rank(FG, "first", 0, [1, 1])); return Math.abs(pk.info - 1) < 1e-12 && infoBits(FG, [2, -1], "first", 0) < 1e-12; })());
}

// 10. process vs model (LAB_STANDARDS item 1): worlds that look the same through the readings give the agent the same beliefs and picks
{
  const wF = makeWorld(0, 11), wG = makeWorld(1, 22);                  // hidden mirrors F and G
  const probes: Pair[] = [[1, 1], [2, 2], [-3, -3]];                   // pairs on which F and G answer identically
  const run = (w: ReturnType<typeof makeWorld>) => { let b = uniform(2); const picks: string[] = []; for (const p of probes) { b = step(b, p, "full", 0, worldObserve(w, p, "full", 0)).belief; picks.push(key(best(rank(b, "full", 0, [1, 1])).p)); } return JSON.stringify([b, picks]); };
  ok("the same readings under different hidden mirrors (F or G) give identical beliefs and picks", run(wF) === run(wG) && wF.key !== wG.key);
  const wX = makeWorld(0, 1), wY = makeWorld(1, 1);
  ok("the hidden mirrors really are different: a pair with unequal numbers shows them apart", worldObserve(wX, [2, -1], "full", 0) !== worldObserve(wY, [2, -1], "full", 0));
}

// 11. seeded replay, with noise
{
  const take = (seed: number) => { const w = makeWorld(3, seed); return Array.from({ length: 40 }, (_, i) => worldObserve(w, GRID[(i * 7) % 49], "full", 0.6)).join(","); };
  ok("a seed replays its world exactly (noisy ear); another seed differs", take(7) === take(7) && take(7) !== take(8));
  const w0 = makeWorld(3, 5), w1 = makeWorld(3, 5);
  const a = Array.from({ length: 20 }, (_, i) => worldObserve(w0, GRID[i], "full", 0)).join(","), b = Array.from({ length: 20 }, (_, i) => worldObserve(w1, GRID[i], "full", 0)).join(",");
  ok("with no noise the answers are the mirror's answers exactly", a === b && Array.from({ length: 20 }, (_, i) => outcomes("full").indexOf(obsKey("full", apply(3, GRID[i]), GRID[i]))).join(",") === a);
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
