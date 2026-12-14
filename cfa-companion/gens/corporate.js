(function () {
  var G = CFA_GEN, fix = G.fix, pct = G.pct;

  function tr(x, min, max) {
    var p = x.toFixed(max).split("."), f = (p[1] || "").replace(/0+$/, "");
    while (f.length < min) f += "0";
    return f.length ? p[0] + "." + f : p[0];
  }
  function rd(x, dp) { return Number(x.toFixed(dp)); }
  function done(stem, ch, di, ai, vals, sol, k) {
    if (ch.length > 3) {
      var ix = G.keep([ai].concat(ch.map(function (c, i) { return i; }).filter(function (i) { return i !== ai; })), k);
      ch = ix.map(function (i) { return ch[i]; }); di = ix.map(function (i) { return di[i]; });
      vals = ix.map(function (i) { return vals[i]; }); ai = 0;
    }
    var o = G.order(ch, di, ai, function (i) { return vals[i]; });
    return { stem: stem, choices: o.choices, answer: o.answer, distractors: o.distractors, solution: sol };
  }

  G.add("ci-001", {
    base: { wd: 40, kd: 6.5, ke: 11, t: 30 },
    draw: function (r) {
      for (;;) {
        var p = { wd: r.step(20, 45, 5), kd: r.step(4, 8, 0.5), ke: r.step(9, 14, 0.5), t: r.pick([20, 30]), k: r.pick([0, 5, 1]) };
        var c = G.all["ci-001"].make(p).choices;
        if (new Set(c).size === 3) return p;
      }
    },
    make: function (p) {
      var ws = 100 - p.wd, w = p.wd / 100, v = ws / 100, kdA = rd(p.kd * (1 - p.t / 100), 2);
      var d = rd(w * kdA, 2), e = rd(v * p.ke, 2), ans = d + e;
      var swap = v * kdA + w * p.ke, keA = p.ke * (1 - p.t / 100), both = w * kdA + v * keA, pre = w * p.kd + v * p.ke;
      var up = w * p.kd * (1 + p.t / 100) + v * p.ke;
      return done(
        "A company funds itself with " + p.wd + "% debt and " + ws + "% equity at market values. Its before-tax cost of debt is " + fix(p.kd, 1) +
          "%, its cost of equity is " + fix(p.ke, 1) + "%, and its marginal tax rate is " + p.t + "%. Its weighted average cost of capital is closest to:",
        [pct(swap, 2), pct(ans, 2), pct(both, 2), pct(pre, 2), pct(up, 2)],
        ["This swaps the weights, " + fix(v, 2) + " × " + fix(kdA, 2) + "% + " + fix(w, 2) + " × " + fix(p.ke, 1) + "%.", "",
         "This applies the tax shield to equity as well as debt: " + fix(w, 2) + " × " + fix(kdA, 2) + "% + " + fix(v, 2) + " × " + fix(keA, 2) + "% = " + pct(both, 2) + ".",
         "This uses the before-tax cost of debt, " + fix(w, 2) + " × " + fix(p.kd, 1) + "% + " + fix(v, 2) + " × " + fix(p.ke, 1) + "% = " + pct(pre, 2) + ".",
         "This adds the tax rate to the cost of debt instead of deducting the shield, " + fix(w, 2) + " × " + fix(p.kd * (1 + p.t / 100), 2) + "% + " + fix(v, 2) + " × " + fix(p.ke, 1) + "% = " + pct(up, 2) + "."],
        1, [swap, ans, both, pre, up],
        ["Only debt earns a tax shield, because interest is deductible and dividends are not: after-tax cost of debt = " + fix(p.kd, 1) + "% × (1 - " +
           fix(p.t / 100, 2) + ") = " + fix(kdA, 2) + "%.",
         "Weight the debt component, because debt is " + p.wd + "% of capital: " + fix(w, 2) + " × " + fix(kdA, 2) + "% = " + pct(d, 2) + ".",
         "Weight the equity component at its untaxed cost, because equity gets no shield: " + fix(v, 2) + " × " + fix(p.ke, 1) + "% = " + pct(e, 2) + ".",
         "Sum the components, because WACC is the weighted total: " + pct(d, 2) + " + " + pct(e, 2) + " = " + pct(ans, 2) + "."], p.k);
    }
  });

  G.add("ci-004", {
    base: { o: 1000000, cf: 400000, r: 8, n: 3 },
    draw: function (r) {
      for (;;) {
        var o = r.step(500000, 2000000, 100000), k = r.step(5, 12, 0.5), n = r.pick([3, 4, 5]), cf = r.step(100000, 700000, 10000);
        var af = rd((1 - Math.pow(1 + k / 100, -n)) / (k / 100), 4), npv = Math.round(cf * af) - o;
        if (npv >= 5000 && npv <= o * 0.2) return { o: o, cf: cf, r: k, n: n, k: r.pick([2, 3, 0]) };
      }
    },
    make: function (p) {
      var words = { 3: "three", 4: "four", 5: "five" }, f = tr(1 + p.r / 100, 2, 3), rt = tr(p.r / 100, 2, 3);
      var af = rd((1 - Math.pow(1 + p.r / 100, -p.n)) / (p.r / 100), 4), pv = Math.round(p.cf * af), npv = pv - p.o;
      var k = function (x) { return Math.round(x / 1000) * 1000; }, raw = p.n * p.cf, due = Math.round(pv * (1 + p.r / 100)) - p.o;
      var lump = Math.round(p.cf / Math.pow(1 + p.r / 100, p.n)) - p.o;
      return done(
        "A project requires an outlay of USD" + fix(p.o, 0) + " today and is expected to generate USD" + fix(p.cf, 0) + " at the end of each of the next " + words[p.n] +
          " years. At a cost of capital of " + fix(p.r, 1) + "%, its net present value is closest to:",
        ["negative USD" + fix(k(npv), 0), "positive USD" + fix(k(npv), 0), "positive USD" + fix(k(raw - p.o), 0), "positive USD" + fix(k(due), 0), "negative USD" + fix(k(-lump), 0)],
        ["This has the sign the wrong way round. The discounted inflows exceed the outlay.", "",
         "This is the undiscounted sum of the cash flows less the outlay, " + fix(raw, 0) + " - " + fix(p.o, 0) + ", which ignores the time value of money.",
         "This treats the cash flows as arriving at the start of each year, so the present value of the inflows is multiplied by " + f + ".",
         "This discounts only the final cash flow, " + fix(p.cf, 0) + " / " + f + "^" + p.n + ", rather than all " + words[p.n] + " with the annuity factor."],
        1, [-npv, npv, raw - p.o, due, lump],
        ["Treat the inflows as an ordinary annuity, because they arrive at the end of each of " + words[p.n] + " years: factor = [1 - " + f + "^-" + p.n + "] / " + rt + " = " + fix(af, 4) + ".",
         "Present value of the inflows = " + fix(p.cf, 0) + " × " + fix(af, 4) + " = USD" + fix(pv, 0) + ".",
         "NPV is present value of inflows less the outlay: " + fix(pv, 0) + " - " + fix(p.o, 0) + " = USD" + fix(npv, 0) + ", closest to positive USD" + fix(k(npv), 0) + "."], p.k);
    }
  });

  G.add("ci-007", {
    base: { dso: 45, dio: 60, dpo: 30 },
    draw: function (r) {
      for (;;) {
        var s = r.step(25, 70, 5), i = r.step(20, 90, 5), o = r.step(15, 60, 5);
        if (s + i - o >= 10 && i - o >= 5 && s !== i) return { dso: s, dio: i, dpo: o, k: r.pick([0, 5, 1]) };
      }
    },
    make: function (p) {
      var gross = p.dio + p.dso, ans = gross - p.dpo, all = gross + p.dpo, nor = p.dio - p.dpo, noi = p.dso - p.dpo;
      return done(
        "A company reports days sales outstanding of " + p.dso + ", days of inventory on hand of " + p.dio + " and days payables outstanding of " + p.dpo +
          ". Its cash conversion cycle is closest to:",
        [ans + " days", gross + " days", all + " days", nor + " days", noi + " days"],
        ["", "This omits the payables benefit. Supplier credit shortens the cycle because the company holds the cash for longer.",
         "This adds all three figures rather than deducting payables.",
         "This omits the receivables period, " + p.dio + " - " + p.dpo + ".",
         "This omits the inventory period, " + p.dso + " - " + p.dpo + "."],
        0, [ans, gross, all, nor, noi],
        ["Cash conversion cycle = DIO + DSO - DPO, because cash is tied up in stock and receivables and funded by payables.",
         "Add the cash-absorbing days: " + p.dio + " + " + p.dso + " = " + gross + ".",
         "Deduct the days of supplier credit: " + gross + " - " + p.dpo + " = " + ans + " days."], p.k);
    }
  });
})();
