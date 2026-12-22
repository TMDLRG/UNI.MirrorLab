// Mirror Lab engine, TypeScript port. The page carries an inline JS engine that must give identical trajectories
// (api/_lib/worlds/__test__/mirror_lab_parity.ts compares them and includes mutations that must fail).
//
// What this is: exact Bayes over which hidden mirror is in play (the rule never changes, so B is the identity), and a ONE-STEP choice of
// the next pair to send, scored by expected free energy with flat preferences: G = risk + ambiguity = log2 N - information gain.
// What it is not: no learning, no multi-step planning, no policy prior or temperature (the pick is the lowest G; ties go to the nearest pair).
//
// A hidden mirror turns a pair p = (a, b) into an answer o.  F (-a,-b)  G (-b,-a)  A (a,b)  B (b,a)  C (a,-b)  D (-a,b)  H (b,-a)  J (-b,a).
// The listener hears the answer through an ear: full (the pair), first (did the first number go up / stay / go down vs a), both (that for both
// numbers) or sum (o1 + o2).  Noise (full ear only): each number is replaced, with probability eps, by a uniform draw from -3..3.

export type Channel = "full" | "first" | "both" | "sum";
export type Pair = [number, number];

export const V = [-3, -2, -1, 0, 1, 2, 3];
export const GRID: Pair[] = V.flatMap((a) => V.map((b) => [a, b] as Pair));
export const CHANNELS: Channel[] = ["full", "first", "both", "sum"];

export interface Rule { name: string; swap: 0 | 1; sa: number; sb: number; label: string; }
export const RULES: Rule[] = [
  { name: "F", swap: 0, sa: -1, sb: -1, label: "Flip both signs" },
  { name: "G", swap: 1, sa: -1, sb: -1, label: "Swap, then flip both" },
  { name: "A", swap: 0, sa: 1, sb: 1, label: "Keep the pair" },
  { name: "B", swap: 1, sa: 1, sb: 1, label: "Swap places" },
  { name: "C", swap: 0, sa: 1, sb: -1, label: "Flip the second" },
  { name: "D", swap: 0, sa: -1, sb: 1, label: "Flip the first" },
  { name: "H", swap: 1, sa: 1, sb: -1, label: "Swap, flip second" },
  { name: "J", swap: 1, sa: -1, sb: 1, label: "Swap, flip first" },
];

export const sign = (x: number): number => (x > 0 ? 1 : x < 0 ? -1 : 0);

export function apply(i: number, p: Pair): Pair {
  const r = RULES[i];
  return [r.sa * p[r.swap] || 0, r.sb * p[1 - r.swap] || 0];
}

export function obsKey(c: Channel, o: Pair, p: Pair): string {
  if (c === "full") return o[0] + "," + o[1];
  if (c === "first") return String(sign(o[0] - p[0]));
  if (c === "both") return sign(o[0] - p[0]) + "," + sign(o[1] - p[1]);
  return String(o[0] + o[1]);
}

const OUT_CACHE: Partial<Record<Channel, string[]>> = {};
export function outcomes(c: Channel): string[] {
  const hit = OUT_CACHE[c];
  if (hit) return hit;
  let out: string[];
  if (c === "full") out = V.flatMap((a) => V.map((b) => a + "," + b));
  else if (c === "first") out = ["-1", "0", "1"];
  else if (c === "both") out = [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => a + "," + b));
  else out = Array.from({ length: 13 }, (_, k) => String(k - 6));
  OUT_CACHE[c] = out;
  return out;
}

/** P(reading | mirror i, pair p), aligned with outcomes(c).  Columns sum to one.  Noise applies to the full ear only. */
export function dist(i: number, p: Pair, c: Channel, eps: number): number[] {
  const o = apply(i, p), outs = outcomes(c);
  if (c !== "full" || eps === 0) { const k = obsKey(c, o, p); return outs.map((x) => (x === k ? 1 : 0)); }
  const q = (x: number, t: number) => (1 - eps) * (x === t ? 1 : 0) + eps / 7;
  const out: number[] = [];
  for (const a of V) for (const b of V) out.push(q(a, o[0]) * q(b, o[1]));
  return out;
}

export function entropy(q: number[]): number {
  let h = 0;
  for (const x of q) if (x > 0) h -= x * Math.log2(x);
  return h;
}

export const uniform = (n: number): number[] => Array.from({ length: n }, () => 1 / n);

export function predictive(b: number[], p: Pair, c: Channel, eps: number): { Q: number[]; P: number[][] } {
  const P = b.map((_, i) => dist(i, p, c, eps));
  const Q = P[0].map((_, j) => b.reduce((s, bi, i) => s + bi * P[i][j], 0));
  return { Q, P };
}

/** Expected information gain about which mirror, in bits: H(Q) minus the expected entropy of the reading given the mirror. */
export function infoBits(b: number[], p: Pair, c: Channel, eps: number): number {
  const { Q, P } = predictive(b, p, c, eps);
  return entropy(Q) - b.reduce((s, bi, i) => s + bi * entropy(P[i]), 0);
}

/** Expected free energy in bits with flat preferences over the N possible readings: risk + ambiguity.
 *  risk = KL(Q || uniform), ambiguity = the EXPECTED entropy of the reading given the mirror. */
export function efe(b: number[], p: Pair, c: Channel, eps: number): number {
  const { Q, P } = predictive(b, p, c, eps), N = Q.length;
  let risk = 0;
  for (const q of Q) if (q > 0) risk += q * Math.log2(q * N);
  const amb = b.reduce((s, bi, i) => s + bi * entropy(P[i]), 0);
  return risk + amb;
}

/** One exact Bayes step.  The prior is the previous belief (B is the identity: the mirror never changes). */
export function step(b: number[], p: Pair, c: Channel, eps: number, j: number): { belief: number[]; evidence: number; surprisal: number } {
  const joint = b.map((bi, i) => bi * dist(i, p, c, eps)[j]);
  const z = joint.reduce((s, x) => s + x, 0);
  return { belief: joint.map((x) => x / z), evidence: z, surprisal: -Math.log2(z) };
}

/** How far one reading moved the belief, in bits: KL(posterior || previous belief).  Averaged over the readings a pair can give it equals infoBits. */
export function gainBits(prev: number[], post: number[]): number {
  let g = 0;
  for (let k = 0; k < post.length; k++) if (post[k] > 0) g += post[k] * Math.log2(post[k] / prev[k]);
  return g;
}

export interface Ranked { p: Pair; index: number; info: number; g: number; steps: number; }

/** Every pair scored for the current belief.  steps = how many one-step moves from the cursor (a cost that is NOT part of G). */
export function rank(b: number[], c: Channel, eps: number, cursor: Pair): Ranked[] {
  return GRID.map((p, index) => ({ p, index, info: infoBits(b, p, c, eps), g: efe(b, p, c, eps), steps: Math.abs(p[0] - cursor[0]) + Math.abs(p[1] - cursor[1]) }));
}

/** The guesser's pick: the lowest G; pairs within 1e-12 of the lowest are tied and the nearest wins, then the earlier one on the grid. */
export function best(r: Ranked[]): Ranked {
  let top = r[0];
  for (const x of r) {
    if (x.g < top.g - 1e-12) top = x;
    else if (Math.abs(x.g - top.g) <= 1e-12 && (x.steps < top.steps || (x.steps === top.steps && x.index < top.index))) top = x;
  }
  return top;
}

/** Information carried by the first number, the second number, and both, for the full ear. */
export function toneInfo(b: number[], p: Pair, eps: number): { first: number; second: number; sum: number; joint: number; over: number } {
  const P = b.map((_, i) => dist(i, p, "full", eps));
  const marg = (row: number[], which: 0 | 1): number[] => {
    const m = [0, 0, 0, 0, 0, 0, 0];
    for (let a = 0; a < 7; a++) for (let bb = 0; bb < 7; bb++) m[which === 0 ? a : bb] += row[a * 7 + bb];
    return m;
  };
  const one = (which: 0 | 1): number => {
    const M = P.map((row) => marg(row, which));
    const Q = [0, 1, 2, 3, 4, 5, 6].map((k) => b.reduce((s, bi, i) => s + bi * M[i][k], 0));
    return entropy(Q) - b.reduce((s, bi, i) => s + bi * entropy(M[i]), 0);
  };
  const first = one(0), second = one(1), joint = infoBits(b, p, "full", eps);
  return { first, second, sum: first + second, joint, over: first + second - joint };
}

/** How many of the 49 pairs make mirror i and mirror j look different through this ear (noise-free). */
export function separating(i: number, j: number, c: Channel): number {
  let n = 0;
  for (const p of GRID) if (obsKey(c, apply(i, p), p) !== obsKey(c, apply(j, p), p)) n++;
  return n;
}

/** Mulberry32: a small seeded generator so a world replays exactly. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface World { key: number; next: () => number; }
export const makeWorld = (key: number, seed: number): World => ({ key, next: rng(seed) });

/** The world answers through the ear and returns only the INDEX of the reading (into outcomes(c)).  With the full ear it always draws four
 *  numbers, so a seed replays the same stream whatever the noise level.  Only this index crosses to the agent. */
export function worldObserve(w: World, p: Pair, c: Channel, eps: number): number {
  const o = apply(w.key, p);
  if (c === "full") {
    const z: Pair = [o[0], o[1]];
    for (let k = 0; k < 2; k++) { const u = w.next(), v = w.next(); if (u < eps) z[k] = V[Math.floor(v * 7)]; }
    return outcomes(c).indexOf(obsKey(c, z, p));
  }
  return outcomes(c).indexOf(obsKey(c, o, p));
}
