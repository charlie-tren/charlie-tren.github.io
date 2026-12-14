(function () {
  var G = CFA_GEN, fix = G.fix;

  function tr(x, min, max) {
    var p = x.toFixed(max).split("."), f = (p[1] || "").replace(/0+$/, "");
    while (f.length < min) f += "0";
    return f.length ? p[0] + "." + f : p[0];
  }
  function rd(x, dp) { return Number(x.toFixed(dp)); }
  function done(stem, ch, di, ai, vals, sol, p) {
    if (ch.length > 3) {
      var ix = ch.map(function (c, i) { return i; }).filter(function (i) { return i !== ai; }), pr = [], a, b, pick;
      for (a = 0; a < ix.length; a++) for (b = a + 1; b < ix.length; b++) pr.push([ix[a], ix[b]]);
      pick = pr[0];
      if (p.k !== undefined) {
        var ok = pr.filter(function (q) {
          var n = (vals[q[0]] > vals[ai]) + (vals[q[1]] > vals[ai]);
          return (n === 2 ? 0 : n === 1 ? 1 : 2) === p.k;
        });
        if (ok.length) pick = ok[p.j % ok.length];
      }
      var idx = [ai, pick[0], pick[1]];
      ch = idx.map(function (i) { return ch[i]; }); di = idx.map(function (i) { return di[i]; });
      vals = idx.map(function (i) { return vals[i]; }); ai = 0;
    }
    var o = G.order(ch, di, ai, function (i) { return vals[i]; });
    return { stem: stem, choices: o.choices, answer: o.answer, distractors: o.distractors, solution: sol };
  }

  G.add("ec-001", {
    base: { a: 0.645, b: 148.2 },
    draw: function (r) { return { a: r.step(0.6, 0.72, 0.0005), b: r.step(130, 160, 0.05), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var ans = rd(p.a * p.b, 2), inv = 1 / ans, div = p.b / p.a;
      return done(
        "A dealer quotes USD/AUD " + fix(p.a, 4) + " and JPY/USD " + fix(p.b, 2) + ", where each quote states the price currency first. The JPY/AUD cross rate is closest to:",
        [fix(inv, 4), fix(ans, 2), fix(div, 2), fix(p.b, 2), fix(p.a, 4)],
        ["This is the reciprocal, 1 / " + fix(ans, 2) + ", which is Australian dollars per yen rather than yen per Australian dollar.", "",
         "This divides rather than multiplies, " + fix(p.b, 2) + " / " + fix(p.a, 4) + ", which is the AUD/JPY relationship inverted and gives an implausible number of yen per Australian dollar.",
         "This ignores the USD/AUD quote and reports the JPY/USD rate of " + fix(p.b, 2) + " as the cross.",
         "This ignores the JPY/USD quote and reports the USD/AUD rate of " + fix(p.a, 4) + " as the cross."],
        1, [inv, ans, div, p.b, p.a],
        ["Chain the quotes so USD cancels: JPY/AUD = JPY/USD × USD/AUD.",
         "Substitute: " + fix(p.b, 2) + " × " + fix(p.a, 4) + " = " + fix(ans, 2) + " yen per Australian dollar."], p);
    }
  });

  G.add("ec-004", {
    base: { s: 0.65, ia: 4, iu: 1.5 },
    draw: function (r) {
      for (;;) {
        var ia = r.step(2, 6, 0.25), iu = ia - r.step(0.5, 3, 0.25);
        if (iu >= 0.25) return { s: r.step(0.6, 0.75, 0.005), ia: ia, iu: iu, k: r.int(0, 2), j: r.int(0, 5) };
      }
    },
    make: function (p) {
      var u = 1 + p.iu / 100, a = 1 + p.ia / 100, ratio = rd(u / a, 5), ans = p.s * ratio, up = p.s * a / u, raw = p.s * p.iu / p.ia, diff = p.s - (p.ia - p.iu) / 100;
      var f = function (x) { return "USD" + fix(x, 4) + " per AUD"; };
      return done(
        "The spot rate is USD" + fix(p.s, 4) + " per AUD. One-year interest rates are " + fix(p.ia, 2) + "% in Australian dollars and " + fix(p.iu, 2) +
          "% in US dollars. The one-year forward rate consistent with covered interest rate parity is closest to:",
        [f(ans), f(p.s), f(up), f(raw), f(diff)],
        ["", "The forward equals the spot only where the two interest rates are equal.",
         "This applies the ratio the wrong way up, " + fix(p.s, 4) + " × (" + tr(a, 2, 4) + " / " + tr(u, 2, 4) +
           "), which would have the high-yielding currency at a forward premium and leave a riskless profit on the table.",
         "This divides the interest rates directly, " + fix(p.s, 4) + " × " + fix(p.iu, 2) + " / " + fix(p.ia, 2) + ", leaving the 1 out of each interest factor.",
         "This subtracts the interest rate differential from the spot rate directly, " + fix(p.s, 4) + " - " + fix((p.ia - p.iu) / 100, 4) + "."],
        0, [ans, p.s, up, raw, diff],
        ["Covered interest parity ties the forward to the spot and the interest factors, with USD the price currency: F = S × (1 + i_USD) / (1 + i_AUD).",
         "Substitute: F = " + fix(p.s, 4) + " × " + tr(u, 2, 4) + " / " + tr(a, 2, 4) + ".",
         "Compute: " + fix(p.s, 4) + " × " + fix(ratio, 5) + " = USD" + fix(ans, 4) + " per AUD, a forward discount because AUD carries the higher rate."], p);
    }
  });
})();
