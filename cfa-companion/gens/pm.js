/* Portfolio management generators. */
(function () {
  var G = CFA_GEN, fix = G.fix, pct = G.pct;
  function tr(x, min, max) {
    max = max == null ? 4 : max;
    var d = (String(Number(x.toFixed(max))).split(".")[1] || "").length;
    return fix(x, Math.max(min || 0, d));
  }
  function val(c) { return Number((c.match(/-?[0-9,]*\.?[0-9]+/) || ["NaN"])[0].replace(/,/g, "")); }
  function asc(c) { return c[0] < c[1] && c[1] < c[2]; }
  function near(x, k) { return Math.abs(x * k - Math.round(x * k)) < 1e-7; }
  function build(stem, items, solution, sk) {
    items = G.keep(items, sk);
    var ch = items.map(function (i) { return i[0]; });
    var ds = items.map(function (i, k) { return k === 0 ? "" : i[1]; });
    var o = G.order(ch, ds, 0, function (i) { return val(ch[i]); });
    return { stem: stem, choices: o.choices, answer: o.answer, distractors: o.distractors, solution: solution };
  }
  function reg(id, base, gen, make, ok, kw) {
    G.add(id, {
      base: base,
      draw: function (r) {
        var p, n = 0;
        do {
          p = gen(r); n++;
          if (kw) p.sk = r.pick(kw);
          if (n > 20000) throw new Error(id + ": no valid draw");
        } while (!((!ok || ok(p)) && asc(make(p).choices.map(val))));
        return p;
      },
      make: make
    });
  }

  /* pm-001 CAPM */
  reg("pm-001", { rf: 3.5, erp: 5.0, beta: 1.20 },
    function (r) { return { rf: r.step(2, 5, 0.5), erp: r.step(4, 7, 0.5), beta: r.step(0.6, 1.8, 0.05) }; },
    function (p) {
      var prem = Number((p.beta * p.erp).toFixed(2)), ans = Number((p.rf + prem).toFixed(2)), sum = p.rf + p.erp;
      return build(
        "The risk-free rate is " + pct(p.rf, 1) + ", the equity risk premium is " + pct(p.erp, 1) + " and a share has a beta of " + fix(p.beta, 2) +
        ". The required return on the share under the capital asset pricing model is closest to:",
        [[pct(ans, 2), ""],
         [pct(sum, 2), "This omits the beta adjustment, simply adding the premium to the risk-free rate."],
         [pct(prem, 2), "This omits the risk-free rate, leaving beta × premium alone, " + fix(p.beta, 2) + " × " + fix(p.erp, 1) + "%."]],
        ["CAPM: required return = risk-free rate + beta × equity risk premium.",
         "Beta applies to the premium only: " + fix(p.beta, 2) + " × " + fix(p.erp, 1) + "% = " + fix(prem, 1) + "%.",
         "Add the risk-free rate: " + fix(p.rf, 1) + "% + " + fix(prem, 1) + "% = " + pct(ans, 2) + ". The answer is " + pct(ans, 2) + "."]);
    },
    function (p) { return Math.abs(p.beta - 1) > 0.04 && near(p.beta * p.erp, 10); });

  /* pm-002 two asset portfolio standard deviation */
  reg("pm-002", { w1: 0.6, s1: 20, s2: 10, rho: 0.30 },
    function (r) { return { w1: r.step(0.3, 0.7, 0.1), s1: r.step(10, 30, 5), s2: r.step(5, 20, 5), rho: r.step(0.1, 0.7, 0.1) }; },
    function (p) {
      var w2 = Number((1 - p.w1).toFixed(1)), a = p.w1 * p.w1 * p.s1 * p.s1, b = w2 * w2 * p.s2 * p.s2,
        c = 2 * p.w1 * w2 * p.rho * p.s1 * p.s2, v = a + b + c;
      return build(
        "A portfolio holds " + fix(p.w1 * 100, 0) + "% in an asset with a standard deviation of " + p.s1 + "% and " + fix(w2 * 100, 0) + "% in an asset with a standard deviation of " + p.s2 +
        "%. The correlation between them is " + fix(p.rho, 2) + ". The portfolio standard deviation is closest to:",
        [[pct(Math.sqrt(v), 2), ""],
         [pct(Math.sqrt(a + b), 2), "This assumes zero correlation, dropping the covariance term: the square root of " + tr(a + b, 0) + "."],
         [pct(p.w1 * p.s1 + w2 * p.s2, 2), "This is the weighted average of the two standard deviations, which holds only at a correlation of exactly one."],
         [pct(Math.sqrt(a + b - c), 2), "This subtracts the covariance term instead of adding it."]],
        ["Portfolio variance = w1^2 s1^2 + w2^2 s2^2 + 2 w1 w2 rho s1 s2, because the correlation term captures the covariance.",
         "Asset 1 term: " + tr(p.w1, 1) + "^2 × " + p.s1 + "^2 = " + fix(p.w1 * p.w1, 2) + " × " + p.s1 * p.s1 + " = " + tr(a, 0) + ".",
         "Asset 2 term: " + tr(w2, 1) + "^2 × " + p.s2 + "^2 = " + fix(w2 * w2, 2) + " × " + p.s2 * p.s2 + " = " + tr(b, 0) + ".",
         "Covariance term: 2 × " + tr(p.w1, 1) + " × " + tr(w2, 1) + " × " + fix(p.rho, 2) + " × " + p.s1 + " × " + p.s2 + " = " + tr(c, 1) + ".",
         "Variance = " + tr(a, 0) + " + " + tr(b, 0) + " + " + tr(c, 1) + " = " + tr(v, 1) + ".",
         "Standard deviation = sqrt(" + tr(v, 1) + ") = " + pct(Math.sqrt(v), 2) + ". The answer is " + pct(Math.sqrt(v), 2) + "."], p.sk);
    }, null, [0, 1, 1, 2]);

  /* pm-004 Sharpe ratio */
  reg("pm-004", { ret: 12.0, sd: 15.0, rf: 3.0 },
    function (r) { return { ret: r.step(6, 16, 0.5), sd: r.step(8, 20, 0.5), rf: r.step(1, 4, 0.5) }; },
    function (p) {
      var ex = p.ret - p.rf;
      return build(
        "A portfolio returns " + pct(p.ret, 1) + " with a standard deviation of " + pct(p.sd, 1) + ". The risk-free rate is " + pct(p.rf, 1) + ". Its Sharpe ratio is closest to:",
        [[fix(ex / p.sd, 2), ""],
         [fix(p.rf / p.sd, 2), "This divides the risk-free rate by the standard deviation, or otherwise omits the portfolio return."],
         [fix(p.ret / p.sd, 2), "This divides the total return rather than the excess return by standard deviation, " + fix(p.ret, 1) + " / " + fix(p.sd, 1) + "."],
         [fix(ex / (p.sd * p.sd), 2), "This divides the excess return by variance rather than standard deviation, " + fix(ex, 1) + " / " + fix(p.sd, 1) + "^2."]],
        ["Sharpe ratio = (portfolio return - risk-free rate) / portfolio standard deviation.",
         "Excess return: " + pct(p.ret, 1) + " - " + pct(p.rf, 1) + " = " + pct(ex, 1) + ".",
         fix(ex, 1) + " / " + fix(p.sd, 1) + " = " + fix(ex / p.sd, 2) + ". The answer is " + fix(ex / p.sd, 2) + "."], p.sk);
    },
    function (p) { return p.ret - p.rf >= 3; }, [0, 1, 1, 2]);

  /* pm-005 portfolio beta */
  reg("pm-005", { w: 0.4, b1: 1.4, b2: 0.8 },
    function (r) { return { w: r.step(0.2, 0.8, 0.1), b1: r.step(0.6, 1.6, 0.1), b2: r.step(0.6, 1.6, 0.1) }; },
    function (p) {
      var w2 = Number((1 - p.w).toFixed(1)), t1 = Number((p.w * p.b1).toFixed(2)), t2 = Number((w2 * p.b2).toFixed(2)), bp = Number((t1 + t2).toFixed(2));
      return build(
        "A portfolio holds " + fix(p.w * 100, 0) + "% in a fund with a beta of " + fix(p.b1, 2) + " and " + fix(w2 * 100, 0) + "% in a fund with a beta of " + fix(p.b2, 2) +
        ". The portfolio beta is closest to:",
        [[fix(bp, 2), ""],
         [fix((p.b1 + p.b2) / 2, 2), "This is the simple average of the two betas, which would apply only at equal weights."],
         [fix(p.b1 + p.b2, 2), "This sums the two betas without weighting them."]],
        ["Portfolio beta is the weighted average of the component betas, because beta is linear in weights and needs no correlation term.",
         "Fund 1: " + fix(p.w, 2) + " × " + fix(p.b1, 2) + " = " + fix(t1, 2) + ".",
         "Fund 2: " + fix(w2, 2) + " × " + fix(p.b2, 2) + " = " + fix(t2, 2) + ".",
         "Sum: " + fix(t1, 2) + " + " + fix(t2, 2) + " = " + fix(bp, 2) + ". The answer is " + fix(bp, 2) + "."]);
    },
    function (p) { return Math.abs(p.w - 0.5) > 0.05 && Math.abs(p.b1 - p.b2) >= 0.3; });

  /* pm-006 Treynor ratio */
  reg("pm-006", { ret: 12.0, beta: 1.20, rf: 3.0 },
    function (r) { return { ret: r.step(8, 16, 0.5), beta: r.step(0.8, 1.5, 0.05), rf: r.step(1, 4, 0.5) }; },
    function (p) {
      var ex = Number(((p.ret - p.rf) / 100).toFixed(4)), R = p.ret / 100;
      return build(
        "A portfolio returns " + pct(p.ret, 1) + " and has a beta of " + fix(p.beta, 2) + ". The risk-free rate is " + pct(p.rf, 1) + ". Its Treynor ratio is closest to:",
        [[fix(ex / p.beta, 3), ""],
         [fix(R / p.beta, 3), "This divides the total return by beta, " + tr(R, 2) + " / " + fix(p.beta, 2) + ", rather than the excess return."],
         [fix(ex * p.beta, 3), "This multiplies the excess return by beta, " + tr(ex, 2) + " × " + fix(p.beta, 2) + ", rather than dividing."]],
        ["Treynor ratio = (portfolio return - risk-free rate) / beta.",
         "Excess return: " + tr(R, 2) + " - " + tr(p.rf / 100, 2) + " = " + tr(ex, 2) + ".",
         tr(ex, 2) + " / " + fix(p.beta, 2) + " = " + fix(ex / p.beta, 3) + ". The answer is " + fix(ex / p.beta, 3) + "."]);
    },
    function (p) {
      var ex = (p.ret - p.rf) / 100, a = p.ret / 100 / p.beta, b = ex * p.beta;
      return Math.abs(a - b) >= 0.003;
    });

  /* pm-010 capital allocation line */
  reg("pm-010", { w: 0.7, er: 11.0, sd: 18, rf: 3.0 },
    function (r) { return { w: r.step(0.2, 0.8, 0.1), er: r.step(7, 13, 0.5), sd: r.step(10, 24, 1), rf: r.step(2, 4, 0.5) }; },
    function (p) {
      var wr = Number((1 - p.w).toFixed(1));
      return build(
        "An investor puts " + fix(p.w * 100, 0) + "% of her money in a risky portfolio with an expected return of " + pct(p.er, 1) + " and a standard deviation of " + pct(p.sd, 1) +
        ", and " + fix(wr * 100, 0) + "% in the risk-free asset at " + pct(p.rf, 1) + ". The standard deviation of the combined holding is closest to:",
        [[pct(p.w * p.sd, 1), ""],
         [pct(wr * p.sd, 1), "This weights the risky portfolio at " + fix(wr * 100, 0) + "% rather than " + fix(p.w * 100, 0) + "%, " + fix(wr, 2) + " × " + fix(p.sd, 1) + "%."],
         [pct(p.w * p.w * p.sd, 1), "This squares the risky weight, " + fix(p.w, 2) + "^2 × " + fix(p.sd, 1) + "%, as if the weighting applied to variance."]],
        ["The risk-free asset has zero volatility and zero covariance with the risky portfolio, so portfolio standard deviation = risky weight × risky standard deviation.",
         "Substitute: " + fix(p.w, 2) + " × " + fix(p.sd, 1) + "% = " + pct(p.w * p.sd, 1) + ". The answer is " + pct(p.w * p.sd, 1) + "."]);
    },
    function (p) { return Math.abs(p.w - 0.5) > 0.05; });
})();
