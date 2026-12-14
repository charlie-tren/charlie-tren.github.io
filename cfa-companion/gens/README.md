# Generators

A calculation is shown with its bank numbers the first time and fresh numbers on
every repeat. Each file registers one generator per question with `CFA_GEN.add`
(helpers in `_lib.js`); `tools/build_bank.py` inlines them into `bank.js`.

    CFA_GEN.add("pm-001", {
      base: { rf: 3.5, erp: 5.0, beta: 1.20 },          // the bank question's numbers
      draw: function (r) {                               // r.int, r.pick, r.step
        return { rf: r.step(1.0, 5.0, 0.5), erp: r.step(3.0, 7.0, 0.5), beta: r.step(0.6, 1.8, 0.05) };
      },
      make: function (p) {                               // -> stem, choices, answer, distractors, solution
        ...
      }
    });

- `make(base)` rebuilds the bank question exactly: stem, choices, answer, distractors
  and every solution step, character for character.
- Each wrong choice comes from the same slip its distractor text names, computed, not
  offset from the answer.
- Figures sort ascending (`CFA_GEN.order`), and the three must stay distinct at the
  printed precision for every draw.
- The right answer's slot varies between draws (at most 70% in any one). Where the
  slips fall on fixed sides, write a third and let `CFA_GEN.keep(items, k)` show two
  of the three, with `k` set in `draw` only.
- Ranges stay realistic and every intermediate stays sane (no negative prices or
  rates above 30% unless the question is about them).
- `node tools/test_gens.js` checks all of this over 3,000 draws.
