# UNI.MirrorLab

**Which question is worth asking?** A hidden mirror answers any pair of numbers you send. An exact Bayesian guesser works out which mirror it is and scores every pair by expected free energy, which with flat preferences equals how much the pair is expected to teach. The lab shows which pairs teach nothing, how a pair's worth changes with how you can listen and with noise, and that two numbers do not teach twice as much as one.

**Play it:** <https://universalnaturalintelligence.com/mirror-lab>

This repository is the source of that page. It is part of [Universal Natural Intelligence](https://universalnaturalintelligence.com) (UNI).

## What is here

| Path | What it is |
|---|---|
| `mirror-lab.html` | The page, exactly as the site serves it. The engine is inline between `/*ENGINE-BEGIN*/` and `/*ENGINE-END*/`. |
| `src/mirror_lab.ts` | The same engine as a TypeScript port, for tests and for tools that run it outside a browser. |
| `oracle/mirror-lab-oracle.py` | An independent producer of every exact number the tests compare against (Python standard library, exact rationals). |
| `oracle/mirror_lab_golden.json` | What that producer writes. Committed so a change to the engine cannot quietly move the numbers. |
| `test/` | The engine against the oracle, and the page's engine against the port. |
| `scripts/browser-check.py` | A browser check (Python Playwright) that operates the page and compares what is on screen with the oracle. |
| `scripts/check-live.mjs` | Checks that the page served live is byte-for-byte this repo's `mirror-lab.html`. |
| `docs/LESSON.md` | A short lesson built around the lab: predict, choose your own experiments, then name the idea. |

## Run the tests

You need Node 22 or newer. Python 3.12 is only needed to regenerate or check the oracle.

```
npm ci
npm test            # engine vs oracle, page engine vs port (with injected faults), type check
npm run check:oracle   # the committed oracle file is what its producer writes (exact values exactly; floating-point to 1e-12)
npm run check:live     # the live page is exactly this repo's page (reads one public page)
```

To operate the page yourself, `npm run serve` and open <http://localhost:4173/mirror-lab>. The site's shared menu and page-view script are not in this repo, so a local copy runs without them.

The browser check needs Python Playwright (`pip install playwright && playwright install chromium`):

```
npm run serve
python scripts/browser-check.py http://localhost:4173/mirror-lab shots
```

## What the model is

- A hidden state: which mirror is in play (two kinds, F and G, or eight). The rule never changes within a round.
- An action: the pair `(a, b)` you send, with both numbers from -3 to 3 (49 pairs).
- What you hear, through one of four ears: the whole answer, the direction (up, same or down) of the first number, of both numbers, or only the total. The whole answer can be noisy: each number is replaced, with probability ε, by a uniform draw from -3 to 3.
- The guesser does exact Bayes over the mirrors, and picks the next pair by the lowest expected free energy `G = risk + ambiguity` with flat preferences, which equals `log2 N - information gain`. Ties go to the pair fewest steps away.

## What it is not

It is a small made-up model of one idea. It is not a claim that brains or real sensors work this way, that these are the best questions in general (only for these mirrors and ears), or that the guesser plans several questions ahead, learns, or accounts for what asking costs. Nothing here is medical or clinical. The page states this too, and lists every choice that is made up rather than measured.

## What the tests establish, and what they do not

- The oracle and the engine are written separately, and the engine matches the oracle on every reading of every mirror, 686 information-gain points, and 240 filter trajectories (`test/mirror_lab_oracle.ts`).
- The page's inline engine and the TypeScript port give identical numbers, and nine deliberate one-line faults in the page's engine are all caught (`test/mirror_lab_parity.ts`).
- The browser check shows the numbers on screen equal the oracle's. That is a check of this model against its own exact arithmetic, not evidence about the world.
- Not tested here: screen readers, browsers other than Chromium, or whether people learn from the lesson.

## Credit

The two puzzles (two kinds of mirror, then eight) and the free first pair come from **The Mirror Game**, an exploratory game made by Tiga with ThotBot and shared with UNI to build on. That game is not part of this repository, and none of its page, text or sounds is used. The ears, the noise, the map of what every pair is worth, the guesser, and the check that two numbers do not add up are this lab's own.

## License

No license has been chosen yet, so by default all rights are reserved: you may read and run the code, but nothing here grants permission to reuse or redistribute it. This will be settled by the owners; open an issue to ask.
