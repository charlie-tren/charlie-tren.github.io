(function () {
var G = window.CFA_GEN;
G.add("ci-016", {
  base: { e: 84, t: 30, ic: 480, w: 9.0 },
  draw: function (r) {
    var p;
    for (var i = 0; i < 200; i++) {
      p = { e: r.int(40, 160), t: r.pick([25, 28, 30]), ic: r.step(300, 900, 20), w: r.step(7.0, 10.5, 0.5) };
      var roic = p.e * (100 - p.t) / p.ic;
      var spread = roic - p.w;
      var pre = p.e * 100 / p.ic - p.w;
      var tw = p.e * p.t / p.ic - p.w;
      var gu = roic - p.w / (1 - p.t / 100);
      p.k = r.pick([0, 5, 1]);
      var d = G.keep([spread, pre, roic, tw, gu], p.k).map(function (x) { return G.fix(x, 2); });
      if (spread >= 1 && spread <= 5 && new Set(d).size === 3) return p;
    }
    return { e: 84, t: 30, ic: 480, w: 9.0 };
  },
  make: function (p) {
    var f = G.fix;
    var nopat = Number((p.e * (100 - p.t) / 100).toFixed(2));
    var roic = nopat / p.ic * 100;
    var spread = roic - p.w;
    var preRoic = p.e / p.ic * 100;
    var pre = preRoic - p.w;
    var pc = function (x) { return f(x, 2) + "%"; };
    var twice = p.e * p.t / p.ic - p.w;
    var grossW = p.w / (1 - p.t / 100);
    var gu = roic - grossW;
    var o = G.order(
      G.keep([pc(spread), pc(pre), pc(roic), pc(twice), pc(gu)], p.k),
      G.keep([
        "",
        "This uses pre-tax operating profit, " + pc(preRoic) + " - " + f(p.w, 1) + "%, which leaves out the tax on operating profit.",
        "This is ROIC itself, " + nopat + " / " + p.ic + ", without deducting the " + f(p.w, 1) + "% cost of capital.",
        "This multiplies operating profit by the tax rate rather than one minus the tax rate, " + p.e + " × " + f(p.t / 100, 2) + " / " + p.ic + " - " + f(p.w, 1) + "%.",
        "This deducts the cost of capital grossed up for tax, " + f(p.w, 1) + "% / " + f(1 - p.t / 100, 2) + " = " + pc(grossW) + "."
      ], p.k),
      0,
      function (i) { return G.keep([spread, pre, roic, twice, gu], p.k)[i]; }
    );
    return {
      stem: "A company has operating profit (EBIT) of A$" + p.e + " million, a tax rate of " + p.t + "% and invested capital of A$" + p.ic +
        " million. Its weighted average cost of capital is " + f(p.w, 1) + "%. Its ROIC less its cost of capital is closest to:",
      choices: o.choices,
      answer: o.answer,
      distractors: o.distractors,
      solution: [
        "Tax the operating profit, because ROIC is measured on after-tax operating profit: NOPAT = " + p.e + " × (1 - " + f(p.t / 100, 2) + ") = A$" + nopat + " million.",
        "Divide by invested capital: ROIC = " + nopat + " / " + p.ic + " = " + pc(roic) + ".",
        "Deduct the cost of capital, because value is created only on the excess return: " + pc(roic) + " - " + f(p.w, 1) + "% = " + pc(spread) + "."
      ]
    };
  }
});
})();
