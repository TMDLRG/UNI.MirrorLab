"""Committed producer of every exact number the Mirror Lab tests compare against.  Stdlib only; probabilities are exact rationals,
bits are math.log2 of the exact value converted to a float.  Nothing here is imported from the page or the TypeScript port.
Run:  python -I oracle/mirror-lab-oracle.py > oracle/mirror_lab_golden.json     (deterministic; fixed seed)

The model.  A hidden mirror is one of up to eight rules.  Send it a pair p = (a, b) of whole numbers from -3 to 3; it answers with a pair o.
  F (-a, -b)   G (-b, -a)   A (a, b)   B (b, a)   C (a, -b)   D (-a, b)   H (b, -a)   J (-b, a)
The two-mirror round uses F and G; the eight-mirror round uses all eight.  The listener hears the answer through an ear:
  full   the whole pair o
  first  only whether the first number went up, stayed or went down compared with a (sign of o1 - a)
  both   that for both numbers (two listeners, one per number)
  sum    only o1 + o2
Noise (full ear only): each number of the answer is, with probability eps, replaced by a uniform draw from -3..3.
The agent's beliefs are a vector over the mirrors in play (uniform to start, the rule never changes), updated by exact Bayes.
Expected free energy of sending p with flat preferences over the N possible readings: G = risk + ambiguity,
  risk = KL(Q(o) || uniform over N),  ambiguity = sum_i b_i H(P_i(o)),  Q = sum_i b_i P_i;   information gain I = H(Q) - ambiguity;  G = log2 N - I.
"""
import json
import random
import sys
from fractions import Fraction as F
from math import log2

V = list(range(-3, 4))
GRID = [(a, b) for a in V for b in V]
RULES = [("F", 0, -1, -1), ("G", 1, -1, -1), ("A", 0, 1, 1), ("B", 1, 1, 1), ("C", 0, 1, -1), ("D", 0, -1, 1), ("H", 1, 1, -1), ("J", 1, -1, 1)]
CHANNELS = ["full", "first", "both", "sum"]
EPS_LIST = [F(0), F(3, 10), F(3, 5), F(9, 10)]


def apply(i, p):
    _, sw, sa, sb = RULES[i]
    return (sa * p[sw], sb * p[1 - sw])


def sign(x):
    return (x > 0) - (x < 0)


def obs(c, o, p):
    if c == "full":
        return "%d,%d" % o
    if c == "first":
        return str(sign(o[0] - p[0]))
    if c == "both":
        return "%d,%d" % (sign(o[0] - p[0]), sign(o[1] - p[1]))
    return str(o[0] + o[1])


def outcomes(c):
    if c == "full":
        return ["%d,%d" % (a, b) for a in V for b in V]
    if c == "first":
        return ["-1", "0", "1"]
    if c == "both":
        return ["%d,%d" % (a, b) for a in (-1, 0, 1) for b in (-1, 0, 1)]
    return [str(s) for s in range(-6, 7)]


def dist(i, p, c, eps):
    o = apply(i, p)
    outs = outcomes(c)
    if c != "full" or eps == 0:
        k = obs(c, o, p)
        return [F(1) if x == k else F(0) for x in outs]
    def q(x, t):
        return (1 - eps) * (1 if x == t else 0) + eps / 7
    return [q(a, o[0]) * q(b, o[1]) for a in V for b in V]


def H(ps):
    return -sum(float(p) * log2(float(p)) for p in ps if p > 0)


def predictive(b, p, c, eps):
    P = [dist(i, p, c, eps) for i in range(len(b))]
    Q = [sum(b[i] * P[i][j] for i in range(len(b))) for j in range(len(P[0]))]
    return Q, P


def info(b, p, c, eps):
    Q, P = predictive(b, p, c, eps)
    return H(Q) - sum(float(b[i]) * H(P[i]) for i in range(len(b)))


def efe(b, p, c, eps):
    Q, P = predictive(b, p, c, eps)
    N = len(Q)
    risk = sum(float(q) * log2(float(q) * N) for q in Q if q > 0)
    amb = sum(float(b[i]) * H(P[i]) for i in range(len(b)))
    return risk + amb


def step(b, p, c, eps, j):
    P = [dist(i, p, c, eps) for i in range(len(b))]
    joint = [b[i] * P[i][j] for i in range(len(b))]
    z = sum(joint)
    return [x / z for x in joint], z


def tones(b, p, eps):
    """Information about the mirror carried by the first number, the second number, and both together (full ear)."""
    n = len(b)
    P = [dist(i, p, "full", eps) for i in range(n)]
    def marg(P_i, which):
        m = [F(0)] * 7
        for a in range(7):
            for bb in range(7):
                m[a if which == 0 else bb] += P_i[a * 7 + bb]
        return m
    out = {}
    for which, name in ((0, "first"), (1, "second")):
        M = [marg(P[i], which) for i in range(n)]
        Q = [sum(b[i] * M[i][k] for i in range(n)) for k in range(7)]
        out[name] = H(Q) - sum(float(b[i]) * H(M[i]) for i in range(n))
    out["joint"] = info(b, p, "full", eps)
    out["sum"] = out["first"] + out["second"]
    out["over"] = out["sum"] - out["joint"]
    return out


def separating(i, j, c):
    return sum(1 for p in GRID if obs(c, apply(i, p), p) != obs(c, apply(j, p), p))


def uniform(n):
    return [F(1, n)] * n


def fs(x):
    return str(x)


def main():
    out = {"meta": {"note": "written by scripts/mirror-lab-oracle.py; do not edit", "grid": "49 pairs, a-major, -3..3", "rules": [r[0] for r in RULES]}}
    out["apply"] = {RULES[i][0]: [list(apply(i, p)) for p in GRID] for i in range(8)}
    out["obs_keys"] = {c: {RULES[i][0]: [obs(c, apply(i, p), p) for p in GRID] for i in range(8)} for c in CHANNELS}
    out["separating"] = {c: {RULES[i][0] + RULES[j][0]: separating(i, j, c) for i in range(8) for j in range(i + 1, 8)} for c in CHANNELS}
    out["separating_FG_probes"] = {c: [("%d,%d" % p) for p in GRID if obs(c, apply(0, p), p) != obs(c, apply(1, p), p)] for c in CHANNELS}

    # A columns: every distribution sums to one (exact)
    out["a_sums_ok"] = all(sum(dist(i, p, c, e)) == 1 for i in range(8) for p in GRID for c in CHANNELS for e in EPS_LIST)

    # information and expected free energy of every probe, uniform belief over the first n mirrors
    out["info"], out["efe"] = [], []
    settings = [("full", e) for e in EPS_LIST] + [("first", F(0)), ("both", F(0)), ("sum", F(0))]
    for n in (2, 8):
        for c, e in settings:
            b = uniform(n)
            out["info"].append({"n": n, "channel": c, "eps": fs(e), "bits": [info(b, p, c, e) for p in GRID]})
            out["efe"].append({"n": n, "channel": c, "eps": fs(e), "g": [efe(b, p, c, e) for p in GRID]})

    # tones at named probes
    out["tones"] = []
    for n in (2, 8):
        for e in (F(0), F(3, 10)):
            for p in ((2, 1), (2, -1), (1, 1), (3, -2)):
                t = tones(uniform(n), p, e)
                out["tones"].append({"n": n, "eps": fs(e), "probe": list(p), **t})

    # filter trajectories: exact beliefs and evidence along random sequences of probes and readings
    rnd = random.Random(20261222)
    traj = []
    for _ in range(240):
        n = rnd.choice((2, 8))
        c = rnd.choice(CHANNELS)
        e = rnd.choice(EPS_LIST) if c == "full" else F(0)
        key = rnd.randrange(n)
        b = uniform(n)
        steps, beliefs, evid, gains = [], [], [], []
        for _t in range(rnd.randint(1, 5)):
            p = rnd.choice(GRID)
            P = dist(key, p, c, e)
            j = rnd.choices(range(len(P)), weights=[float(x) for x in P])[0]
            prev = b
            b, z = step(b, p, c, e, j)
            steps.append({"probe": list(p), "obs": j})
            beliefs.append([fs(x) for x in b])
            evid.append(fs(z))
            gains.append(sum(float(x) * log2(float(x / y)) for x, y in zip(b, prev) if x > 0))   # KL(posterior || previous), bits
        traj.append({"n": n, "channel": c, "eps": fs(e), "steps": steps, "beliefs": beliefs, "evidence": evid, "gain": gains})
    out["trajectories"] = traj

    # numbers the page copy states
    two = uniform(2)
    eight = uniform(8)
    one_shot = [p for p in GRID if abs(info(eight, p, "full", F(0)) - 3.0) < 1e-12]
    classes = {}
    for i in range(8):
        classes.setdefault(sum(apply(i, (2, 1))), []).append(RULES[i][0])
    out["named"] = {
        "fg_separating": {c: separating(0, 1, c) for c in CHANNELS},
        "one_shot_probes": len(one_shot),
        "one_shot_all_nonzero_distinct_abs": all(p[0] != 0 and p[1] != 0 and abs(p[0]) != abs(p[1]) for p in one_shot),
        "free_probe_bits_eight": info(eight, (1, 1), "full", F(0)),
        "sum_classes_at_2_1": sorted(sorted(v) for v in classes.values()),
        "sum_classes_max": max(len({sum(apply(i, p)) for i in range(8)}) for p in GRID),
        "noise_two_mirrors": [{"eps": fs(e), "off_diagonal_bits": info(two, (2, -1), "full", e), "diagonal_bits": info(two, (1, 1), "full", e)} for e in EPS_LIST],
        "pooled_fail_all_same_sign_or_zero": all((obs("both", apply(0, p), p) == obs("both", apply(1, p), p)) == (sign(p[0]) == sign(p[1])) for p in GRID),
    }
    json.dump(out, sys.stdout, separators=(",", ":"))
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
