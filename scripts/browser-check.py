"""Browser check (Python Playwright, Chromium): both widths, every non-local request blocked, zero page errors, no NaN/undefined,
no horizontal overflow, controls do what their labels say, and the numbers on screen equal the committed exact oracle.
Run:  npm run serve   (in one terminal)
      python scripts/browser-check.py http://localhost:4173/mirror-lab shots
The page also loads the UNI site's shared chrome (nav, page-view script, i18n); a local run aborts those files, a run against the live site lets them through.
"""
import json
import pathlib
import re
import sys
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding="utf-8")   # the page prints a real minus sign; a Windows console would choke on it

target = sys.argv[1]
shots = pathlib.Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
url = target if target.startswith("http") else pathlib.Path(target).resolve().as_uri()
local_host = urlparse(url).netloc if target.startswith("http") else None
telemetry = []   # same-origin page-view beacons are aborted so the check adds no page views
golden = json.load(open(pathlib.Path(__file__).resolve().parent.parent / "oracle/mirror_lab_golden.json", encoding="utf-8"))
fails = 0
SITE_CHROME = {"/nav.css", "/nav.js", "/measure-family.js", "/assets/i18n.js", "/assets/i18n.css"}
MINUS = "\u2212"


def ok(name, cond, detail=""):
    global fails
    print(f"[{'PASS' if cond else 'FAIL'}] {name}{('  ' + str(detail)) if detail else ''}")
    fails += 0 if cond else 1


def frac(s):
    a, _, b = s.partition("/")
    return float(a) / float(b) if b else float(a)


def info_row(n, channel, eps):
    for r in golden["info"]:
        if r["n"] == n and r["channel"] == channel and frac(r["eps"]) == eps:
            return r["bits"]
    raise KeyError((n, channel, eps))


def screen_map(pg):
    """The 49 on-screen map values, re-ordered to the oracle's order (first number major, second number minor)."""
    texts = pg.locator("#mapgrid .cell").all_inner_texts()          # document order: second number 3 down to -3, first number -3 to 3
    assert len(texts) == 49, len(texts)
    out = [None] * 49
    for k, t in enumerate(texts):
        bi, ai = 6 - k // 7, k % 7
        out[ai * 7 + bi] = float(t)
    return out


with sync_playwright() as p:
    b = p.chromium.launch()
    for label, (w, h) in {"desktop": (1366, 900), "phone": (390, 844)}.items():
        ctx = b.new_context(viewport={"width": w, "height": h})
        blocked, errors = [], []

        def gate(route):
            u = route.request.url
            if u.startswith("file:") or u.startswith("data:"):
                return route.continue_()
            if local_host and urlparse(u).netloc == local_host:
                if local_host.startswith(("localhost", "127.0.0.1")) and urlparse(u).path in SITE_CHROME:
                    return route.abort()
                if urlparse(u).path.startswith("/api/") or ("measure" in urlparse(u).path and route.request.method == "POST"):
                    telemetry.append(u); return route.abort()
                return route.continue_()
            blocked.append(u); return route.abort()

        ctx.route("**/*", gate)
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" and "ERR_FAILED" not in m.text else None)
        pg.goto(url)
        pg.wait_for_selector("#chooser button")

        def setup(mirrors="2", ear="full", noise="0", seed="1"):
            pg.select_option("#mirrors", mirrors); pg.select_option("#ear", ear)
            if ear == "full":
                pg.select_option("#noise", noise)
            pg.fill("#seed", seed); pg.dispatch_event("#seed", "change")

        # 1. the opening state: the free pair is on the record and the mirrors are tied
        setup()
        st = pg.evaluate("MIRROR_LAB.state()")
        ok(f"{label}: the round opens with the free pair (1, 1) on the record and two mirrors tied", len(st["rows"]) == 1 and st["rows"][0]["p"] == [1, 1] and st["belief"] == [0.5, 0.5], st["belief"])
        row = pg.locator("#history-table tbody tr").first.all_inner_texts()[0].replace("\t", " | ")
        ok(f"{label}: the history row says free, (1, 1), F and G still possible, 0.000 taught", row.startswith("free") and "(1, 1)" in row and "F, G" in row and row.count("0.000") == 2, row)

        # 2. the map on screen equals the oracle for each ear and noise level (two mirrors, uniform belief)
        for ear, noise in [("full", "0"), ("first", "0"), ("both", "0"), ("sum", "0"), ("full", "0.3"), ("full", "0.6"), ("full", "0.9")]:
            setup("2", ear, noise)
            want = info_row(2, ear, float(noise) if ear == "full" else 0)
            got = screen_map(pg)
            worst = max(abs(g - round(w_, 2)) for g, w_ in zip(got, want))
            ok(f"{label}: map for two mirrors, ear '{ear}', noise {noise}: all 49 on-screen values equal the oracle (to 2 places)", worst < 1e-9, f"worst {worst:.3g}")

        # 3. counts stated on the page equal the oracle's separating lists
        want_counts = {"full": 42, "first": 18, "both": 30}
        for ear, n_want in want_counts.items():
            setup("2", ear, "0")
            s = pg.inner_text("#map-sentence")
            ok(f"{label}: ear '{ear}' says {n_want} of the 49 pairs can teach something", f"{n_want} of the 49 pairs" in s, s[:90])
        setup("2", "sum", "0")
        s = pg.inner_text("#map-sentence")
        ok(f"{label}: the total-only ear says no pair can teach anything, and 'send the guesser's pick' is switched off", "no pair can teach the guesser anything" in s and pg.is_disabled("#sendpick"), s[:90])

        # 4. controls do what their labels say
        setup("2", "full", "0", "1")
        pg.click("#sendpick")
        st = pg.evaluate("MIRROR_LAB.state()")
        gain = st["rows"][-1]["gain"]
        ok(f"{label}: the guesser's pick teaches exactly 1 bit and leaves one mirror", abs(gain - 1) < 1e-12 and max(st["belief"]) == 1, (gain, st["belief"]))
        pk = st["rows"][-1]["p"]
        ok(f"{label}: the pick is an unequal pair one step from the cursor it started at", pk[0] != pk[1] and abs(pk[0] - 1) + abs(pk[1] - 1) == 1, pk)
        ok(f"{label}: the status line is generated from the numbers", "taught the guesser 1.000 bit" in pg.inner_text("#status") and "NaN" not in pg.inner_text("#status"), pg.inner_text("#status")[:120])
        # choose a pair with the keyboard-reachable chooser and send it
        setup("2", "full", "0", "1")
        pg.click(f'#chooser button[aria-label="first number 2, second number {MINUS}1"]')
        focused = pg.evaluate("document.activeElement && document.activeElement.getAttribute('aria-pressed')")
        ok(f"{label}: choosing a pair keeps keyboard focus on the chosen pair", focused == "true", focused)
        pg.click("#send")
        st = pg.evaluate("MIRROR_LAB.state()")
        ok(f"{label}: sending (2, {MINUS}1) tells the two mirrors apart with one paid question", len(st["rows"]) == 2 and abs(st["rows"][1]["gain"] - 1) < 1e-12, st["rows"][1])
        # the restricted ear: the pair that works with the whole answer does not work with the first number's direction only
        setup("2", "first", "0", "1")
        pg.click(f'#chooser button[aria-label="first number 2, second number {MINUS}1"]'); pg.click("#send")
        st = pg.evaluate("MIRROR_LAB.state()")
        ok(f"{label}: with only the first number's direction, (2, {MINUS}1) teaches 0 bits (both mirrors say 'went down')", abs(st["rows"][1]["gain"]) < 1e-12 and st["belief"] == [0.5, 0.5], st["rows"][1])

        # 5. eight mirrors: after the free pair two remain, and the map says so
        setup("8", "full", "0", "3")
        st = pg.evaluate("MIRROR_LAB.state()")
        left = sum(1 for x in st["belief"] if x > 1e-12)
        ok(f"{label}: eight mirrors: the free pair leaves exactly two, worth 2 bits of the 3", left == 2 and abs(st["rows"][0]["gain"] - 2) < 1e-12, (left, st["rows"][0]["gain"]))

        # 6. two numbers do not add: the on-screen table equals the engine split for the oracle's two-mirror cases
        setup("2", "full", "0", "1")
        pg.click(f'#chooser button[aria-label="first number 2, second number {MINUS}1"]')
        rows = pg.locator("#tones-table tbody tr").all_inner_texts()
        vals = [float(r.split("\t")[-1]) for r in rows]
        want = next(t for t in golden["tones"] if t["n"] == 2 and t["eps"] == "0" and t["probe"] == [2, -1])
        ok(f"{label}: 'two numbers' table for (2, {MINUS}1), two mirrors, equals the oracle", abs(vals[0] - want["first"]) < 5e-4 and abs(vals[1] - want["second"]) < 5e-4 and abs(vals[3] - want["joint"]) < 5e-4 and abs(vals[4] - want["over"]) < 5e-4, vals)
        ok(f"{label}: the sentence says what is counted twice, from the numbers", "counted twice" in pg.inner_text("#tones-sentence") and "NaN" not in pg.inner_text("#tones-sentence"), pg.inner_text("#tones-sentence")[:130])
        setup("2", "first", "0", "1")
        ok(f"{label}: with a restricted ear the section says it needs the whole answer", pg.locator("#tones-table").is_hidden() and "whole answer" in pg.inner_text("#tones-note"))

        # 7. the noise table is the oracle's
        rows = pg.locator("#noise-table tbody tr").all_inner_texts()
        want_n = golden["named"]["noise_two_mirrors"]
        got_n = [[float(c) for c in r.split("\t")[1:]] for r in rows]
        worst = max(max(abs(g[0] - round(w_["off_diagonal_bits"], 3)), abs(g[1] - abs(round(w_["diagonal_bits"], 3)))) for g, w_ in zip(got_n, want_n))
        ok(f"{label}: noise table shows 1.000 / 0.770 / 0.387 / 0.040 and 0.000 for the equal pair, equal to the oracle", worst < 1e-9 and len(rows) == 4, got_n)

        # 8. the check G = log2 N - information is on the page and tiny
        setup("2", "full", "0.3", "1")
        idt = pg.inner_text("#identity")
        diff = float(re.search(r"difference is ([0-9.e+-]+)\.", idt).group(1))
        ok(f"{label}: the expected-free-energy check on the page agrees to 1e-9 (noise 0.3)", diff < 1e-9, idt[:160])

        # 9. a call reveals the truth and starts a new round; the seed replays the same mirror
        setup("2", "full", "0", "5")
        k1 = pg.evaluate("MIRROR_LAB.state().key"); pg.fill("#seed", "5"); pg.dispatch_event("#seed", "change"); k2 = pg.evaluate("MIRROR_LAB.state().key")
        ok(f"{label}: the same round number gives the same hidden mirror", k1 == k2, (k1, k2))
        pg.locator("#calls button").first.click()
        rv = pg.inner_text("#reveal")
        st = pg.evaluate("MIRROR_LAB.state()")
        ok(f"{label}: a call says which mirror it was, whether you were right, and starts a new round", "It was mirror" in rv and "A new round has started" in rv and len(st["rows"]) == 1 and pg.input_value("#seed") == "6", rv[:150])

        # 10. words on the page
        pg.evaluate("document.querySelector('details').open = true")
        body = pg.inner_text("body")
        ok(f"{label}: the credit names Tiga and ThotBot and says the game itself is not published here", "made by Tiga with ThotBot" in body and "not published here" in body)
        ok(f"{label}: the privacy sentence is the shared one", "The simulation runs entirely in your browser. This site records anonymous page views" in body)
        ok(f"{label}: three 'Check it' pointers are on the page", body.count("Check it:") == 3)
        ok(f"{label}: no NaN / undefined / [object] anywhere on screen", not any(s in body for s in ("NaN", "undefined", "[object")))
        ow = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        ok(f"{label}: no horizontal overflow", ow <= 0, ow)
        ok(f"{label}: zero page errors, zero blocked (non-local) requests", not errors and not blocked, (errors, blocked))
        setup("2", "full", "0", "1")
        pg.screenshot(path=str(shots / f"{label}_full.png"), full_page=True)
        ctx.close()
    b.close()
print("FAILS", fails)
sys.exit(1 if fails else 0)
