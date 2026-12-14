/* Quantitative methods generators. */
(function () {
  var G = CFA_GEN, fix = G.fix, pct = G.pct;
  function tr(x, min, max) {
    max = max == null ? 4 : max;
    var d = (String(Number(x.toFixed(max))).split(".")[1] || "").length;
    return fix(x, Math.max(min || 0, d));
  }
  function rd(x, dp) { var k = Math.pow(10, dp); return Math.round(x * k) / k; }
  function val(c) { return Number((c.match(/-?[0-9,]*\.?[0-9]+/) || ["NaN"])[0].replace(/,/g, "")); }
  function asc(c) { return c[0] < c[1] && c[1] < c[2]; }
  var P, BAD;
  function pairOf(items) {
    if (P.k == null) return G.keep(items, 0);
    var a = val(items[0][0]), up = [], dn = [], pairs = [], i, j, x, y;
    for (i = 1; i < items.length; i++) {
      x = val(items[i][0]);
      if (x > a) up.push(i); else if (x < a) dn.push(i);
    }
    function add(u, v) {
      if (items[u][0] !== items[v][0] && val(items[u][0]) !== val(items[v][0])) pairs.push([u, v]);
    }
    if (P.k === 1) { for (i = 0; i < up.length; i++) for (j = 0; j < dn.length; j++) add(up[i], dn[j]); }
    else {
      var s = P.k === 0 ? up : dn;
      for (i = 0; i < s.length; i++) for (j = i + 1; j < s.length; j++) add(s[i], s[j]);
    }
    if (!pairs.length) { BAD = true; return items.slice(0, 3); }
    var q = pairs[(P.j || 0) % pairs.length];
    return [items[0], items[q[0]], items[q[1]]];
  }
  function build(stem, items, solution) {
    items = pairOf(items);
    var ch = items.map(function (i) { return i[0]; });
    var ds = items.map(function (i, k) { return k === 0 ? "" : i[1]; });
    var o = G.order(ch, ds, 0, function (i) { return val(ch[i]); });
    return { stem: stem, choices: o.choices, answer: o.answer, distractors: o.distractors, solution: solution };
  }
  function reg(id, base, gen, make, ok) {
    var raw = make;
    make = function (p) { P = p; return raw(p); };
    G.add(id, {
      base: base,
      draw: function (r) {
        var p, n = 0;
        do {
          p = gen(r); n++;
          if (n > 20000) throw new Error(id + ": no valid draw");
          BAD = false;
        } while (!((!ok || ok(p)) && asc(make(p).choices.map(val)) && !BAD));
        return p;
      },
      make: make
    });
  }

  /* qm-002 continuously compounded return */
  reg("qm-002", { p0: 50, div: 2, p1: 54 },
    function (r) {
      var p0 = r.pick([20, 25, 40, 50, 80, 100]), hpr = r.step(0.06, 0.18, 0.01), div = r.step(0.5, 3, 0.5);
      return { p0: p0, div: div, p1: Number((p0 * hpr + p0 - div).toFixed(2)), k: r.int(0, 2), j: r.int(0, 11) };
    },
    function (p) {
      var num = Number((p.p1 - p.p0 + p.div).toFixed(2)), hpr = num / p.p0;
      var cc = rd(Math.log(1 + hpr), 4);
      return build(
        "An investor buys a share for USD" + fix(p.p0, 2) + ", receives a dividend of USD" + fix(p.div, 2) +
        " at the end of the year, and sells the share for USD" + fix(p.p1, 2) +
        ". The continuously compounded annual return is closest to:",
        [[pct(cc * 100, 2), ""],
         [pct(hpr * 100, 2), "This is the holding period return itself, before converting to a continuously compounded basis."],
         [pct((Math.exp(hpr) - 1) * 100, 2), "This is exp(" + fix(hpr, 2) + ") - 1, which converts in the wrong direction."],
         [pct(Math.log(1 + (p.p1 - p.p0) / p.p0) * 100, 2), "This leaves the dividend out of the holding period return before taking the logarithm."],
         [pct(Math.log(1 + (p.p1 - p.p0 - p.div) / p.p0) * 100, 2), "This subtracts the dividend from the price change instead of adding it before taking the logarithm."]],
        ["Holding period return = (ending price - beginning price + dividend) / beginning price.",
         "Substitute: (" + fix(p.p1, 2) + " - " + fix(p.p0, 2) + " + " + fix(p.div, 2) + ") / " + fix(p.p0, 2) + " = " +
           fix(num, 2) + " / " + fix(p.p0, 2) + " = " + fix(hpr, 2) + ", or " + pct(hpr * 100, 2) + ".",
         "The continuously compounded return is the natural log of one plus the holding period return: ln(" + fix(1 + hpr, 2) + ").",
         "ln(" + fix(1 + hpr, 2) + ") = " + fix(cc, 4) + " = " + pct(cc * 100, 2) + ". The answer is " + pct(cc * 100, 2) + "."]);
    });

  /* qm-003 test statistic for a mean */
  var FOLD = { 25: ["five", 5], 100: ["ten", 10], 400: ["twenty", 20] };
  reg("qm-003", { n: 100, mean: 6.5, sd: 2.0, mu: 6.0 },
    function (r) {
      var mu = r.step(4, 8, 0.5);
      return { n: r.pick([25, 100, 400]), mean: Number((mu + r.step(0.2, 1.0, 0.1)).toFixed(1)), sd: r.step(1, 4, 0.5), mu: mu, k: r.int(0, 2), j: r.int(0, 11) };
    },
    function (p) {
      var sq = FOLD[p.n][1], se = p.sd / sq, diff = Number((p.mean - p.mu).toFixed(1)), t = diff / se;
      return build(
        "A sample of " + p.n + " monthly observations has a mean of " + pct(p.mean, 1) + " and a standard deviation of " + pct(p.sd, 1) +
        ". An analyst tests the hypothesis that the population mean equals " + pct(p.mu, 1) + ". The value of the test statistic is closest to:",
        [[fix(t, 2), ""],
         [fix(diff / p.sd, 2), "This divides by the sample standard deviation rather than the standard error, omitting the square root of the sample size."],
         [fix(t * sq, 2), "This divides by a standard error expressed in the wrong units, inflating the statistic " + FOLD[p.n][0] + "fold."],
         [fix(diff / (p.sd * sq), 2), "This multiplies the standard deviation by the square root of the sample size instead of dividing."],
         [fix(p.mean * sq / p.sd, 2), "This divides the sample mean, rather than its difference from the hypothesised mean, by the standard error."]],
        ["Test statistic = (sample mean - hypothesised mean) / standard error.",
         "Standard error = sample standard deviation / sqrt(n) = " + pct(p.sd, 1) + " / sqrt(" + p.n + ") = " + pct(p.sd, 1) + " / " + sq + " = " + tr(se, 1) + "%" + ".",
         "Numerator: " + pct(p.mean, 1) + " - " + pct(p.mu, 1) + " = " + pct(diff, 1) + ".",
         tr(diff, 1) + " / " + tr(se, 1) + " = " + fix(t, 2) + ". The answer is " + fix(t, 2) + "."]);
    },
    function (p) {
      var t = (p.mean - p.mu) / (p.sd / FOLD[p.n][1]);
      return t >= 1 && t <= 6;
    });

  /* qm-004 effective annual rate */
  var COMP = { 2: ["semiannually", "semiannual"], 4: ["quarterly", "quarterly"] };
  reg("qm-004", { r: 6.0, m: 4 },
    function (r) { return { r: r.step(4, 12, 0.5), m: r.pick([2, 4]), k: r.int(0, 2), j: r.int(0, 11) }; },
    function (p) {
      var alt = 6 - p.m, per = p.r / p.m, g = 1 + per / 100, pw = rd(Math.pow(g, p.m), 5), ear = Number((pw - 1).toFixed(5));
      return build(
        "A loan carries a stated annual rate of " + pct(p.r, 1) + " compounded " + COMP[p.m][0] + ". Its effective annual rate is closest to:",
        [[pct(ear * 100, 2), ""],
         [pct(p.r, 2), "This is the stated rate, which ignores compounding within the year."],
         [pct((Math.pow(1 + p.r / 100 / alt, alt) - 1) * 100, 2), "This compounds " + COMP[alt][0] + ", (1 + " + tr(p.r / 100 / alt, 3, 6) + ")^" + alt + " - 1, rather than " + COMP[p.m][0] + "."],
         [pct((Math.exp(p.r / 100) - 1) * 100, 2), "This applies continuous compounding, exp(" + tr(p.r / 100, 3, 4) + ") - 1, rather than " + COMP[p.m][0] + " compounding."],
         [pct((Math.pow(1 + p.r / 1200, 12) - 1) * 100, 2), "This compounds monthly, (1 + " + tr(p.r / 1200, 3, 6) + ")^12 - 1, rather than " + COMP[p.m][0] + "."],
         [pct(per, 2), "This is the periodic rate, " + pct(p.r, 1) + " / " + p.m + ", which has not been annualised."]],
        ["Periodic rate = stated rate / compounding periods = " + pct(p.r, 1) + " / " + p.m + " = " + tr(per, 1) + "%" + ".",
         "Effective annual rate = (1 + periodic rate)^periods - 1 = (" + tr(g, 3, 6) + ")^" + p.m + " - 1.",
         "(" + tr(g, 3, 6) + ")^" + p.m + " = " + fix(pw, 5) + ", so the rate is " + fix(ear, 5) + ", or " + pct(ear * 100, 2) + ". The answer is " + pct(ear * 100, 2) + "."]);
    },
    function (p) { return true; });

  /* qm-005 present value of an ordinary annuity */
  var NW = { 5: "five", 6: "six", 7: "seven", 8: "eight", 10: "ten", 12: "twelve", 15: "fifteen", 20: "twenty" };
  reg("qm-005", { pmt: 5000, r: 6.0, n: 10 },
    function (r) { return { pmt: r.step(2000, 10000, 500), r: r.step(3, 9, 0.5), n: r.pick([5, 6, 7, 8, 10, 12, 15, 20]), k: r.int(0, 2), j: r.int(0, 11) }; },
    function (p) {
      var i = p.r / 100, f = Math.pow(1 + i, -p.n), af = rd((1 - f) / i, 4), pv = Math.round(p.pmt * (1 - f) / i);
      var due = Math.round(pv * (1 + i));
      return build(
        "An investment pays USD" + fix(p.pmt, 0) + " at the end of each year for " + NW[p.n] + " years. At a discount rate of " + pct(p.r, 1) +
        ", the present value of the payments is closest to:",
        [["USD" + fix(pv, 0), ""],
         ["USD" + fix(due, 0), "This is the annuity due value, " + fix(pv, 0) + " × " + tr(1 + i, 2) + ", which assumes the first payment arrives today rather than in a year."],
         ["USD" + fix(p.pmt * p.n, 0), "This is the sum of the undiscounted payments."],
         ["USD" + fix(Math.round(p.pmt * (1 - Math.pow(1 + i, 1 - p.n)) / i), 0), "This uses " + (p.n - 1) + " payment periods in the annuity factor, dropping the final payment."],
         ["USD" + fix(Math.round(pv / (1 + i)), 0), "This discounts the ordinary annuity value a further year, as if the first payment arrived in two years."]],
        ["Payments are at each year end, so this is an ordinary annuity: PV = payment × [1 - (1 + r)^-n] / r.",
         "Annuity factor: (" + tr(1 + i, 2) + ")^-" + p.n + " = " + fix(f, 5) + ", so [1 - " + fix(f, 5) + "] / " + tr(i, 2) + " = " + fix(af, 4) + ".",
         "PV = " + fix(p.pmt, 0) + " × " + fix(af, 4) + " = " + fix(pv, 0) + ". The answer is USD" + fix(pv, 0) + "."]);
    });

  /* qm-006 geometric and arithmetic mean */
  reg("qm-006", { u: 50, d: 50 },
    function (r) { return { u: r.step(10, 60, 5), d: r.step(10, 60, 5), k: r.int(0, 2), j: r.int(0, 11) }; },
    function (p) {
      var a = 1 + p.u / 100, b = 1 - p.d / 100, w = Number((a * b).toFixed(6)), s = rd(Math.sqrt(w), 4);
      return build(
        "A portfolio returns positive " + p.u + "% in one year and negative " + p.d + "% in the next. The compound annual rate of return over the two years is closest to:",
        [[pct((s - 1) * 100, 1), ""],
         [pct((w - 1) * 100, 1), "This is the cumulative two-year return rather than the annual rate."],
         [pct((p.u - p.d) / 2, 1), "This is the arithmetic mean of the two returns. It always exceeds the geometric mean where returns vary, and it does not tie back to ending wealth."],
         [pct(s * 100, 1), "This leaves out the subtraction of 1, reporting the two-year growth factor as a return."],
         [pct((2 * w / (a + b) - 1) * 100, 1), "This is the harmonic mean of the two wealth relatives less 1, rather than the geometric mean."]],
        ["Cumulative growth is the product of the wealth relatives: " + fix(a, 2) + " × " + fix(b, 2) + " = " + tr(w, 2) + ".",
         "The compound annual rate is the geometric mean: " + tr(w, 2) + "^(1/2) - 1.",
         "sqrt(" + tr(w, 2) + ") = " + fix(s, 4) + ", so the rate is " + fix(s, 4) + " - 1 = " + pct((s - 1) * 100, 1) + ". The answer is " + pct((s - 1) * 100, 1) + "."]);
    },
    function (p) { return (1 + p.u / 100) * (1 - p.d / 100) < 1; });

  /* qm-007 coefficient of variation */
  reg("qm-007", { m: 8.0, s: 12.0 },
    function (r) { var m = r.step(4, 12, 0.5); return { m: m, s: r.step(m + 1, 24, 0.5), k: r.int(0, 2), j: r.int(0, 11) }; },
    function (p) {
      return build(
        "A fund has an average annual return of " + pct(p.m, 1) + " and a standard deviation of returns of " + pct(p.s, 1) + ". Its coefficient of variation is closest to:",
        [[fix(p.s / p.m, 2), ""],
         [fix(p.m / p.s, 2), "This inverts the ratio, dividing the mean by the standard deviation, which is a return-per-unit-of-risk measure rather than the coefficient of variation."],
         [fix(p.s - p.m, 2), "This subtracts rather than divides, or otherwise mixes the two figures. The measure is a simple ratio."],
         [fix(p.m / (p.s * p.s), 2), "This divides the mean by the variance rather than dividing the standard deviation by the mean."],
         [fix(p.s * p.m, 2), "This multiplies the standard deviation by the mean rather than dividing."],
         [fix(p.s * p.s / p.m, 2), "This divides the variance by the mean rather than dividing the standard deviation by the mean."]],
        ["Coefficient of variation = standard deviation / mean return.",
         fix(p.s, 1) + " / " + fix(p.m, 1) + " = " + fix(p.s / p.m, 2) + ". The answer is " + fix(p.s / p.m, 2) + "."]);
    });

  /* qm-008 confidence interval for a mean */
  var RT = { 16: 4, 25: 5, 64: 8, 100: 10, 144: 12 };
  function span(c, w) { return fix(c - w, 2) + "% to " + fix(c + w, 2) + "%"; }
  reg("qm-008", { n: 64, mean: 10.0, sd: 4.0 },
    function (r) { return { n: r.pick([16, 25, 64, 100, 144]), mean: r.step(6, 14, 0.5), sd: r.step(2, 6, 0.5), k: r.int(0, 2), j: r.int(0, 11) }; },
    function (p) {
      var sq = RT[p.n], se = p.sd / sq, mg = rd(1.96 * se, 2), wide = rd(1.96 * p.sd, 2);
      return build(
        "A sample of " + p.n + " observations has a mean return of " + pct(p.mean, 1) + " and a standard deviation of " + pct(p.sd, 1) +
        ". Using a critical value of 1.96, the 95% confidence interval for the population mean is closest to:",
        [[span(p.mean, mg), ""],
         [span(p.mean, se), "This uses one standard error either side rather than 1.96 of them, which gives roughly a 68% interval."],
         [span(p.mean, wide), "This uses the sample standard deviation in place of the standard error, so the interval describes the spread of individual observations rather than the precision of the mean."],
         [span(p.mean, rd(1.96 * p.sd / p.n, 2)), "This divides the standard deviation by n rather than by the square root of n when forming the standard error."],
         [span(p.mean, rd(2.576 * se, 2)), "This uses the 99% critical value, 2.576, in place of 1.96."],
         [span(p.mean, rd(1.645 * se, 2)), "This uses the 90% critical value, 1.645, in place of 1.96."]],
        ["Confidence interval = mean +/- critical value × standard error.",
         "Standard error = " + pct(p.sd, 1) + " / sqrt(" + p.n + ") = " + pct(p.sd, 1) + " / " + sq + " = " + tr(se, 1) + "%.",
         "Margin = 1.96 × " + tr(se, 1) + "% = " + fix(mg, 2) + "%.",
         "Lower bound: " + pct(p.mean, 1) + " - " + fix(mg, 2) + "% = " + fix(p.mean - mg, 2) + "%. Upper bound: " + pct(p.mean, 1) + " + " + fix(mg, 2) + "% = " + fix(p.mean + mg, 2) + "%.",
         "The interval is " + span(p.mean, mg) + "."]);
    },
    function (p) { return p.mean - 1.96 * p.sd > 0.5; });

  /* qm-010 total probability */
  reg("qm-010", { pr: 30, d1: 20, d2: 5 },
    function (r) { return { pr: r.pick([10, 20, 30, 40]), d1: r.step(10, 30, 5), d2: r.step(2, 8, 1), k: r.int(0, 2), j: r.int(0, 11) }; },
    function (p) {
      var t1 = p.pr * p.d1, t2 = (100 - p.pr) * p.d2, tot = (t1 + t2) / 10000;
      return build(
        "An analyst assigns a " + p.pr + "% probability to a recession next year. She estimates the probability that a bond defaults at " + p.d1 +
        "% if a recession occurs and " + p.d2 + "% if it does not. The unconditional probability of default is closest to:",
        [[pct(tot * 100, 1), ""],
         [pct((p.d1 + p.d2) / 2, 1), "This is the simple average of the two conditional probabilities, which ignores that the recession scenario carries only " + p.pr + "% weight."],
         [pct(p.d1 + p.d2, 1), "This adds the two conditional probabilities. Probabilities of mutually exclusive scenarios are weighted, not summed."],
         [pct(t1 / 100, 1), "This is the recession branch alone, " + p.pr + "% × " + p.d1 + "%, and omits the no-recession branch."],
         [pct(t2 / 100, 1), "This is the no-recession branch alone, " + (100 - p.pr) + "% × " + p.d2 + "%, and omits the recession branch."]],
        ["Total probability: P(default) = P(recession) × P(default | recession) + P(no recession) × P(default | no recession).",
         "Recession branch: " + fix(p.pr / 100, 2) + " × " + fix(p.d1 / 100, 2) + " = " + fix(t1 / 10000, 3) + ".",
         "No recession branch: " + fix((100 - p.pr) / 100, 2) + " × " + fix(p.d2 / 100, 2) + " = " + fix(t2 / 10000, 3) + ".",
         "Sum: " + fix(t1 / 10000, 3) + " + " + fix(t2 / 10000, 3) + " = " + fix(tot, 3) + ". The answer is " + pct(tot * 100, 1) + "."]);
    });

  /* qm-011 standard deviation of a discrete distribution */
  reg("qm-011", { q: 25, m: 5, s: 15 },
    function (r) { return { q: r.pick([20, 25, 30]), m: r.step(2, 8, 1), s: r.pick([10, 15, 20]), k: r.int(0, 2), j: r.int(0, 11) }; },
    function (p) {
      var q = p.q / 100, mid = 1 - 2 * q, up = p.m + p.s, dn = p.s - p.m, s2 = p.s * p.s, v = 2 * q * s2, sd = Math.sqrt(v);
      return build(
        "A holding returns positive " + up + "% with probability " + fix(q, 2) + ", positive " + p.m + "% with probability " + fix(mid, 2) +
        ", and negative " + dn + "% with probability " + fix(q, 2) + ". The standard deviation of the return is closest to:",
        [[pct(sd, 2), ""],
         [pct(2 * q * p.s, 2), "This is the probability-weighted absolute deviation rather than the square root of the weighted squared deviations."],
         [pct(Math.sqrt(2 * s2 / 3), 2), "This weights the three outcomes equally and ignores the probabilities: the square root of (" + s2 + " + 0 + " + s2 + ") / 3."],
         [pct(Math.sqrt(q * s2), 2), "This counts only one of the two tails, the square root of " + fix(q, 2) + " × " + s2 + "."],
         [pct(v, 2), "This is the variance, " + tr(v, 1) + ", and has not been square rooted."],
         [pct(q * p.s, 2), "This is the absolute deviation of one tail alone, " + fix(q, 2) + " × " + p.s + ", rather than the root of the weighted squared deviations."],
         [pct(Math.sqrt(v + p.m * p.m), 2), "This measures the squared deviations from zero rather than from the expected return."]],
        ["Expected return = sum of probability × return = " + fix(q, 2) + "(" + up + ") + " + fix(mid, 2) + "(" + p.m + ") + " + fix(q, 2) + "(-" + dn + ") = " +
           tr(q * up, 1) + " + " + tr(mid * p.m, 1) + " - " + tr(q * dn, 1) + " = " + tr(p.m, 1) + "%.",
         "Deviations from the mean: " + p.s + ", 0 and -" + p.s + ".",
         "Variance = " + fix(q, 2) + "(" + s2 + ") + " + fix(mid, 2) + "(0) + " + fix(q, 2) + "(" + s2 + ") = " + tr(v, 1) + ".",
         "Standard deviation = sqrt(" + tr(v, 1) + ") = " + pct(sd, 2) + ". The answer is " + pct(sd, 2) + "."]);
    });

  /* qm-012 normal distribution probability */
  function phi(z) {
    var x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
    var e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return z < 0 ? 0.5 * (1 - e) : 0.5 * (1 + e);
  }
  var ZW = { "-0.5": "0.5 standard deviations", "-1": "one standard deviation", "-1.5": "1.5 standard deviations" };
  reg("qm-012", { mean: 8, sd: 12, z: -1 },
    function (r) { return { mean: r.step(4, 12, 1), sd: r.step(6, 16, 2), z: r.pick([-0.5, -1, -1.5]), k: r.int(0, 2), j: r.int(0, 11) }; },
    function (p) {
      var x = Number((p.mean + p.z * p.sd).toFixed(1)), tail = pct(phi(p.z) * 100, 1);
      return build(
        "Annual returns on a portfolio are approximately normally distributed with a mean of " + pct(p.mean, 1) + " and a standard deviation of " + pct(p.sd, 1) +
        ". The probability of a return below negative " + fix(-x, 1) + "% in a given year is closest to:",
        [[tail, ""],
         [pct(phi(-2) * 100, 1), "This is the area beyond two standard deviations, which would correspond to a return below negative " + fix(2 * p.sd - p.mean, 0) + "%."],
         [pct((0.5 - phi(p.z)) * 100, 1), "This is the area between the mean and " + ZW[String(p.z)] + " below it, not the tail beyond it."],
         [pct((1 - phi(p.z)) * 100, 1), "This is the probability of a return above negative " + fix(-x, 1) + "%, the upper tail rather than the lower."],
         [pct(phi((x - p.mean) / p.mean) * 100, 1), "This standardises using the mean rather than the standard deviation as the divisor."],
         [pct(2 * phi(p.z) * 100, 1), "This doubles the lower tail probability to give a two-tailed area."]],
        ["Standardise the return: z = (x - mean) / standard deviation.",
         "z = (" + fix(x, 1) + " - " + fix(p.mean, 1) + ") / " + fix(p.sd, 1) + " = " + fix(p.z, 2) + ".",
         "The lower tail beyond z = " + fix(p.z, 2) + " under the normal distribution is about " + tail + ". The answer is " + tail + "."]);
    },
    function (p) { return p.mean + p.z * p.sd <= -1 && p.sd > p.mean; });

  /* qm-014 coefficient of determination */
  reg("qm-014", { r2: 0.36 },
    function (r) { return { r2: r.step(0.16, 0.49, 0.01), k: r.int(0, 2), j: r.int(0, 11) }; },
    function (p) {
      var rr = Math.sqrt(p.r2);
      return build(
        "A simple linear regression of a fund's returns on its benchmark's returns produces a coefficient of determination of " + fix(p.r2, 2) +
        " and a positive slope coefficient. The correlation between the two return series is closest to:",
        [[fix(rr, 2), ""],
         [fix(p.r2 * p.r2, 2), "This squares the coefficient of determination rather than taking its square root."],
         [fix(p.r2, 2), "This reports the coefficient of determination itself, which is the share of variation explained rather than the correlation."],
         [fix(Math.sqrt(1 - p.r2), 2), "This takes the square root of the unexplained share of variation, 1 - " + fix(p.r2, 2) + "."],
         [fix(-rr, 2), "This takes the negative square root, which has the wrong sign for a positive slope coefficient."],
         [fix(Math.sqrt(p.r2 / (1 - p.r2)), 2), "This takes the square root of explained over unexplained variation, " + fix(p.r2, 2) + " / " + fix(1 - p.r2, 2) + "."]],
        ["In a simple linear regression, R^2 = r^2, so the correlation is the square root of the coefficient of determination.",
         "sqrt(" + fix(p.r2, 2) + ") = " + fix(rr, 2) + ".",
         "The positive slope means the correlation is positive. The answer is " + fix(rr, 2) + "."]);
    });

  /* qm-015 Bayesian updating */
  reg("qm-015", { p: 40, a: 80, b: 30 },
    function (r) { return { p: r.step(20, 40, 10), a: r.step(60, 90, 5), b: r.step(10, 40, 5), k: r.int(0, 2), j: r.int(0, 11) }; },
    function (p) {
      var joint = p.p * p.a / 100, other = (100 - p.p) * p.b / 100, sig = joint + other, post = joint / sig * 100;
      return build(
        "An analyst assigns a " + p.p + "% prior probability that a fund will outperform its benchmark. A screening signal is positive for " + p.a +
          "% of funds that go on to outperform and for " + p.b + "% of funds that do not. The fund's signal is positive. The updated probability that it outperforms is closest to:",
        [[pct(post, 1), ""],
         [pct(joint, 1), "This is the joint probability of outperforming and a positive signal, before dividing by the probability of a positive signal."],
         [pct(sig, 1), "This is the unconditional probability of a positive signal, " + pct(sig, 1) + ", which is the denominator rather than the updated probability."],
         [pct(p.a, 1), "This is the probability of a positive signal given outperformance, " + p.a + "%, which is the reverse of the conditional probability required."],
         [pct(p.p, 1), "This is the prior probability, which has not been updated for the positive signal."],
         [pct(p.a / (p.a + p.b) * 100, 1), "This ignores the prior probability, treating outperformance and non-outperformance as equally likely."],
         [pct(100 - post, 1), "This is the probability that the fund does not outperform given a positive signal."],
         [pct(p.p + other, 1), "This is the probability of outperforming or a positive signal, a union rather than a conditional probability."]],
        ["Bayes' formula: P(outperform | positive) = P(positive | outperform) × P(outperform) / P(positive).",
         "P(positive) by total probability: " + p.a + "% × " + p.p + "% + " + p.b + "% × " + (100 - p.p) + "% = " + pct(joint, 1) + " + " + pct(other, 1) + " = " + pct(sig, 1) + ".",
         "P(outperform | positive) = " + pct(joint, 1) + " / " + pct(sig, 1) + " = " + pct(post, 1) + "."]);
    },
    function (p) { return p.a > p.b; });

  /* qm-019 estimating the CAPM by regression */
  reg("qm-019", { a: 0.2, b: 1.3, m: 2.0 },
    function (r) { return { a: r.step(0.1, 0.6, 0.1), b: r.step(0.5, 1.8, 0.1), m: r.step(0.5, 4, 0.5), k: r.int(0, 2), j: r.int(0, 11) }; },
    function (p) {
      var slope = rd(p.b * p.m, 4), ans = rd(p.a + slope, 4), naive = rd(p.a + p.m, 4);
      return build(
        "A regression of a share's monthly excess returns on the market's excess returns gives an intercept of " + fix(p.a, 1) + "% and a slope of " + fix(p.b, 2) +
          ". If the market's excess return next month is " + fix(p.m, 1) + "%, the predicted excess return on the share is closest to:",
        [[pct(ans, 2), ""],
         [pct(naive, 2), "This adds the intercept to the market's excess return without scaling it by the slope."],
         [pct(slope, 2), "This is the slope term alone, which leaves out the intercept."],
         [pct(rd(slope - p.a, 4), 2), "This subtracts the intercept rather than adding it."],
         [pct(rd(12 * p.a + slope, 4), 2), "This annualises the monthly intercept, 12 × " + fix(p.a, 1) + "%, but not the slope term."],
         [pct(rd((p.a + p.b) * p.m, 4), 2), "This multiplies the sum of the intercept and slope by the market's excess return."]],
        ["The fitted line is predicted excess return = intercept + slope × market excess return, and the slope is the estimate of beta.",
         "Slope term: " + fix(p.b, 2) + " × " + fix(p.m, 1) + "% = " + pct(slope, 2) + ".",
         "Add the intercept: " + fix(p.a, 1) + "% + " + pct(slope, 2) + " = " + pct(ans, 2) + "."]);
    });

  /* qm-020 price-weighted index return */
  reg("qm-020", { p1: 20, p2: 40, p3: 90, c: 10 },
    function (r) {
      var p1 = r.step(10, 40, 5), p2 = p1 + r.step(10, 40, 5);
      return { p1: p1, p2: p2, p3: p2 + r.step(20, 80, 10), c: r.step(4, 15, 1), k: r.int(0, 2), j: r.int(0, 11) };
    },
    function (p) {
      var sum = p.p1 + p.p2 + p.p3, up = p.p3 * p.c / 100, ret = up / sum * 100;
      return build(
        "A price-weighted index holds three shares priced at USD" + p.p1 + ", USD" + p.p2 + " and USD" + p.p3 + ". Over a day the USD" + p.p3 + " share rises by " +
          p.c + "% and the other two are unchanged. The return on the index is closest to:",
        [[pct(ret, 1), ""],
         [pct(p.c / 3, 1), "This is the equal-weighted return, averaging " + p.c + "%, 0% and 0%, rather than weighting by price."],
         [pct(up / (sum + up) * 100, 1), "This divides the rise by the closing sum of prices, " + fix(up, 1) + " / " + tr(sum + up, 0, 2) + ", rather than the opening sum."],
         [pct(p.c, 1), "This is the return on the USD" + p.p3 + " share itself rather than on the index."],
         [pct(3 * ret, 1), "This divides the rise by the average price, " + tr(sum / 3, 0, 2) + ", rather than the sum of the prices."],
         [pct(p.p1 * p.c / sum, 1), "This weights the rise by the price of the USD" + p.p1 + " share instead of the USD" + p.p3 + " share."]],
        ["A price-weighted index moves with the sum of the share prices, so each share's weight is its price over the total.",
         "Sum of prices: " + p.p1 + " + " + p.p2 + " + " + p.p3 + " = " + sum + ". The USD" + p.p3 + " share rises by " + fix(up, 1) + ", to " + fix(p.p3 + up, 1) + ".",
         "Index return = " + fix(up, 1) + " / " + sum + " = " + pct(ret, 1) + "."]);
    });
})();
