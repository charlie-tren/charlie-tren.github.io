/* Fresh numbers for a calculation's repeat showings.
   CFA_GEN.add(id, {base, draw, make}): make(base) rebuilds the bank question exactly,
   make(draw(r)) a new one. tools/test_gens.js holds every generator to that. */
(function () {
  var all = {};

  function fix(x, dp) {
    var neg = x < 0 && Number(Math.abs(x).toFixed(dp)) !== 0;
    var s = Math.abs(x).toFixed(dp).split(".");
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "-" : "") + s.join(".");
  }

  function rng(rand) {
    rand = rand || Math.random;
    return {
      int: function (a, b) { return a + Math.floor(rand() * (b - a + 1)); },
      pick: function (list) { return list[Math.floor(rand() * list.length)]; },
      step: function (a, b, s) {   // a multiple of s in [a, b], free of float dust
        var n = Math.floor(rand() * (Math.round((b - a) / s) + 1));
        return Number((a + n * s).toFixed(10));
      }
    };
  }

  window.CFA_GEN = {
    all: all,
    add: function (id, g) { all[id] = g; },
    rng: rng,
    fix: fix,
    pct: function (x, dp) { return fix(x, dp) + "%"; },
    /* items = [right, slip 1, ...]: keeps the right answer and the k-th pair of slips,
       pairs in the order [1,2] [1,3] [2,3] [1,4] [2,4] [3,4]. k 0 (and the bank
       question, which has no k) keeps slips 1 and 2. */
    keep: function (items, k) {
      if (items.length < 4) return items;
      var p = [[1, 2], [1, 3], [2, 3], [1, 4], [2, 4], [3, 4]][k || 0];
      return [items[0], items[p[0]], items[p[1]]];
    },
    /* Sorts figure choices ascending, carrying distractors and the answer. */
    order: function (choices, distractors, answer, value) {
      var right = choices[answer];
      var pairs = choices.map(function (c, i) { return [c, distractors[i], value(i)]; });
      pairs.sort(function (a, b) { return a[2] - b[2]; });
      return {
        choices: pairs.map(function (p) { return p[0]; }),
        distractors: pairs.map(function (p) { return p[1]; }),
        answer: pairs.map(function (p) { return p[0]; }).indexOf(right)
      };
    }
  };
})();
