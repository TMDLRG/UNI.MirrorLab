# Which question is worth asking? A lesson for the Mirror Lab

One lesson built around the [Mirror Lab](https://universalnaturalintelligence.com/mirror-lab). The student feels the need for an idea (information gain) before being given its name. Every number below is asserted by this repository's tests (`npm test`); none of it has yet been tried with a student.

---

## 1. Predict (2 min, before any play)

Show the student the four pairs **(1,1), (3,3), (2,−1), (0,0)** and say only: "A hidden mirror will answer whichever pair you send. Two different mirrors give the same answer to the first pair. Rank the four pairs by how much you expect them to teach you, and write one sentence why."

Keep the paper. You will return to it.

## 2. Choose (10 min, the student drives)

The student plays two rounds in the lab: two kinds of mirror, then eight. They pick every experiment. Say nothing about strategy.

## 3. Name it (5 min)

Ask: "Which of your tests changed how many mirrors still fit? Which didn't? What did the ones that changed have in common?" Take their words first. Then give the name:

> **Information gain** is how much a test is expected to shrink the list of mirrors that could still be true, counted in **bits** (one bit = one halving).

## 4. Worked example (exact mirrors, two kinds, equal odds)

| Pair | F says | G says | Same? | Bits learned |
|---|---|---|---|---|
| (1,1) | (−1,−1) | (−1,−1) | yes | 0 |
| (2,−1) | (−2,1) | (1,−2) | no | 1 |

F negates both numbers; G swaps them, then negates both. They agree **exactly when a = b**. A test earns a bit only where the candidate mirrors predict different answers.

Eight mirrors, equal odds, 3 bits to find: the free pair (1,1) gives **2 bits** (it separates the four sign patterns), and any pair with two different numbers then gives the last bit. One pair with **a, b nonzero and |a| ≠ |b|** (24 of the 49 pairs, for example (2,1)) gives all **3 bits at once**.

## 5. Equation and assumptions

For a pair *p*, hidden mirror *S* with prior P(S), and what the listener hears *O*:

**I(S; O | p) = H(O | p) − H(O | S, p)** (bits)

- **Exact hearing:** H(O | S, p) = 0, so I = H(O | p). With *k* equally likely distinguishable answers, I = log₂ k. Two mirrors: 0 bit or 1 bit. Eight mirrors: up to log₂ 8 = 3.
- **Link to expected free energy.** With flat preferences over N possible answers, risk + ambiguity = **log₂ N − I** exactly. So ranking pairs by lowest expected free energy ranks them by highest information gain.

Assumptions: the mirror is fixed within a round; the prior is uniform; the listener hears what the model describes; asking is free; the numbers are the integers −3 to 3.

## 6. Counterexamples and failed transfers

1. **Bits from separate numbers do not add.** At (2,1) with eight mirrors, the first number alone carries 2 bits, the second number alone 2 bits, together **3** (not 4). The 1 bit of overcount is exactly what the two numbers tell each other. Counting each number as if it were alone double-counts.
2. **Restricted hearing.** If you only hear whether the first number went up, stayed or went down compared with the number you sent, only **18 of 49** pairs separate F from G. **(2,−1) has two different numbers and fails** (both mirrors give "went down"). If two listeners each hear one number's direction, **30 of 49** separate, and the 19 failures are exactly the pairs whose numbers are both zero or share a sign. "Two different numbers" was a stand-in for the real criterion: *do the mirrors disagree about what I can hear?*
3. **A summary that loses the answer.** If you hear only the total of the two numbers, **no pair ever** separates F from G (0 of 49): F gives −(a+b) and G gives −(b+a). G only reorders the numbers, and a total cannot see order.
4. **Noise.** Each number of the answer is replaced, with probability ε, by a random value from −3 to 3. Bits an unequal pair such as (2,−1) teaches about two mirrors:

   | ε | 0 | 0.3 | 0.6 | 0.9 |
   |---|---|---|---|---|
   | bits | 1.000 | 0.770 | 0.387 | 0.040 |

   An equal pair such as (1,1) stays at **0 bits at every noise level**; repeating it never helps.
5. **The cost of asking is a different quantity.** Count one cost unit per step across the grid. From the free pair (1,1), a pair that separates the mirrors can be one step away, such as (0,1) or (1,0), while (2,−1) is three steps away. Under exact hearing they teach the same 1 bit, so information learned and cost to learn it are separate columns.

## 7. One unfamiliar test (give after step 6, no hints)

*"A listener hears only the total of the mirror's two answer numbers. Among the eight mirrors, which can she tell apart at best, and which stay tied no matter what you send?"*

Follow-up if time: *"Two listeners, one hears only whether the first number went up or down, the other only the second. Can they separate F from G with the pair (1,2)? With (1,−2)?"*

## 8. Instructor answer key

- **Unfamiliar test.** She can separate four groups: **{F,G}, {A,B}, {C,J}, {D,H}**, and cannot split within any group. At (2,1) the totals are −3, 3, 1, −1. At most 2 bits, ever.
- **Follow-up.** (1,2): **no**. Same sign, both listeners hear "down, down" for F and for G. (1,−2): **yes**, F gives (down, up), G gives (up, up), so the first listener separates them.
- **Prediction sheet (step 1).** (1,1), (3,3) and (0,0) all give 0 bits (equal numbers). (2,−1) gives the 1 bit. Some students may rank (3,3) first ("bigger numbers show more"); that is a guess to watch for, not an observation.

## 9. What a wrong answer might reveal

| Wrong answer | What it suggests |
|---|---|
| "(3,3) is best, bigger numbers tell more" | Equating informative with large or extreme |
| "Repeat (1,1) to be sure" | Treating repetition as evidence even when both mirrors predict the same thing |
| "Each number gives 2 bits, so (2,1) gives 4" | Assuming the two numbers are independent |
| "Any pair with different numbers works" (under up/down only) | Learned the shortcut, not the criterion |
| "The total is as good as the pair" | Hasn't noticed that a summary can destroy order |
| "I got it right, so my test was good" | Counting a lucky guess as evidence |

## 10. What is established, what is conditional, what is open

- **Established mathematics:** the mutual-information formula and its chain rule (the overcount in 6.1); the identity risk + ambiguity = log₂ N − I for flat preferences on a finite set of answers.
- **Conditional on the lab's rules:** every count of separating pairs, every bit value, the 24-of-49 single-shot pairs, and the noise table (it depends on the noise model stated on the page).
- **Open, not settled by this lesson:** how a cost of asking should enter (see below), and whether a student's sense of *needing* the idea actually arrives earlier after this lesson. That last one is an empirical question and needs real students.

## 11. A design decision for whoever teaches this

**Should the cost of asking sit inside the score or outside it?** In the lab, expected free energy is risk plus ambiguity with flat preferences, and has no movement cost. A cost could enter as a preference over an observed cost (inside), or stay as a budget that limits which pairs are allowed (outside). The lab keeps it outside, as a tie-break, and 6.5 shows the two quantities can disagree. Decide this before the student version of the lesson names "expected free energy" at all.
