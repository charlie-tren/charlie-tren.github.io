(function () {
var G = window.CFA_GEN;
G.add("ec-018", {
  base: { s: 0.652, pts: -68 },
  draw: function (r) {
    return { s: r.step(0.60, 0.72, 0.0005), pts: r.int(20, 120) * r.pick([-1, 1]), k: r.pick([0, 1, 2, 2, 2, 2]) };
  },
  make: function (p) {
    var f = G.fix, a = Math.abs(p.pts), neg = p.pts < 0;
    var adj = a * 0.0001;
    var right = p.s + p.pts * 0.0001;
    var wrongSign = p.s - p.pts * 0.0001;
    var wrongScale = p.s + p.pts * 0.001;
    var tag = function (x) { return "USD" + f(x, 4) + " per AUD"; };
    var idx = G.keep([1, 0, 2, 3], p.k);
    var cs = [tag(wrongScale), tag(right), tag(wrongSign), tag(p.s)], vs = [wrongScale, right, wrongSign, p.s];
    var ds = [
        "This reads one point as USD0.001, so the adjustment is " + (neg ? "-" : "+") + f(a * 0.001, 4) + " rather than " + (neg ? "-" : "+") + f(adj, 4) + ".",
        "",
        "This applies the points with the wrong sign, " + f(p.s, 4) + (neg ? " + " : " - ") + f(adj, 4) +
          ", which treats a forward " + (neg ? "discount as a premium." : "premium as a discount."),
      "This ignores the forward points and quotes the spot rate."
    ];
    var o = G.order(
      idx.map(function (i) { return cs[i]; }),
      idx.map(function (i) { return ds[i]; }),
      0,
      function (i) { return vs[idx[i]]; }
    );
    return {
      stem: "The spot rate is USD" + f(p.s, 4) + " per AUD. The one-year forward points are " + (neg ? "-" : "+") + a +
        ", where one point is USD0.0001. The one-year forward rate is closest to:",
      choices: o.choices,
      answer: o.answer,
      distractors: o.distractors,
      solution: [
        "Convert the points to a price, because one point is USD0.0001: " + (neg ? "-" : "+") + a + " × 0.0001 = " + (neg ? "-" : "+") + f(adj, 4) + ".",
        "Add the adjustment to spot, because forward = spot + points: " + f(p.s, 4) + (neg ? " - " : " + ") + f(adj, 4) +
          " = " + tag(right) + ", a forward " + (neg ? "discount" : "premium") + " on the AUD."
      ]
    };
  }
});
})();
