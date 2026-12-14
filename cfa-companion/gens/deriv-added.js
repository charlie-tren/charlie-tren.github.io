/* One-period binomial call value. */
(function () {
  var G = window.CFA_GEN;
  function r2(x) { return G.fix(x, 2); }
  function usd(x) { return "USD" + r2(x); }

  G.add("dv-013", {
    base: { s: 50, up: 20, dn: 20, r: 5 },
    draw: function (r) {
      for (;;) {
        var p = { s: r.pick([40, 50, 60, 80, 100]), up: r.step(10, 30, 5), dn: r.step(5, 25, 5), r: r.int(2, 6) };
        var u = 1 + p.up / 100, d = 1 - p.dn / 100, pi = (1 + p.r / 100 - d) / (u - d);
        if (u > 1 + p.r / 100 && pi > 0.1 && pi < 0.9 && pi > 0.56) { p.k = r.pick([1, 4, 0]); var cc = G.all["dv-013"].make(p).choices; if (new Set(cc).size === 3) return p; }
      }
    },
    make: function (p) {
      var u = 1 + p.up / 100, d = 1 - p.dn / 100, rf = 1 + p.r / 100;
      var cu = p.s * u - p.s;
      var pi = (rf - d) / (u - d);
      var right = pi * cu / rf;
      var noDisc = pi * cu;
      var half = 0.5 * cu / rf;
      var piTxt = G.fix(pi, 4);
      var allUp = cu / rf, wrongP = (1 - pi) * cu / rf;
      var ch = [usd(right), usd(noDisc), usd(half), usd(allUp), usd(wrongP)];
      var di = [
        "",
        "This weights the up-state payoff by the risk-neutral probability but forgets to discount the expected payoff one period at the risk-free rate, " + piTxt + " × " + r2(cu) + ".",
        "This takes the up and down states as equally likely, 50% × " + r2(cu) + " / " + G.fix(rf, 2) + ", instead of using the risk-neutral probability.",
        "This discounts the up-state payoff without weighting it by a probability, " + r2(cu) + " / " + G.fix(rf, 2) + ".",
        "This weights the up-state payoff by the down-state probability, " + G.fix(1 - pi, 4) + " × " + r2(cu) + " / " + G.fix(rf, 2) + "."
      ];
      var ix = G.keep([0, 1, 2, 3, 4], p.k);
      var vv = ch.map(function (c) { return Number(c.replace(/[^0-9.]/g, "")); });
      ch = ix.map(function (i) { return ch[i]; }); di = ix.map(function (i) { return di[i]; }); vv = ix.map(function (i) { return vv[i]; });
      var o = G.order(ch, di, 0, function (i) { return vv[i]; });
      return {
        stem: "A share trades at USD" + G.fix(p.s, 0) + ". At the end of one period it will either rise " + p.up + "% or fall " + p.dn + "%. The one-period risk-free rate is " + p.r + "%. A European call on the share with a strike of USD" + G.fix(p.s, 0) + " that expires at the end of the period is worth closest to:",
        choices: o.choices,
        answer: o.answer,
        distractors: o.distractors,
        solution: [
          "Terminal prices: up " + r2(p.s * u) + ", down " + r2(p.s * d) + ". The call pays " + r2(cu) + " in the up state and 0 in the down state, because the strike is above the down price.",
          "Risk-neutral probability of the up move: (1 + r - d) / (u - d) = (" + G.fix(rf, 2) + " - " + G.fix(d, 2) + ") / (" + G.fix(u, 2) + " - " + G.fix(d, 2) + ") = " + piTxt + ".",
          "Expected payoff = " + piTxt + " × " + r2(cu) + " + " + G.fix(1 - pi, 4) + " × 0 = " + r2(noDisc) + ".",
          "Discount one period at the risk-free rate: " + r2(noDisc) + " / " + G.fix(rf, 2) + " = " + r2(right) + ". The answer is " + usd(right) + "."
        ]
      };
    }
  });
})();
