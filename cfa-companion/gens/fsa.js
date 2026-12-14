/* Financial statement analysis generators. */
(function () {
  var G = CFA_GEN, fix = G.fix;
  function tr(x, min, max) {
    max = max == null ? 4 : max;
    var d = (String(Number(x.toFixed(max))).split(".")[1] || "").length;
    return fix(x, Math.max(min || 0, d));
  }
  function val(c) { return Number((c.match(/-?[0-9,]*\.?[0-9]+/) || ["NaN"])[0].replace(/,/g, "")); }
  function asc(c) { return c[0] < c[1] && c[1] < c[2]; }
  function build(stem, items, solution, sk) {
    if (sk == null) items = G.keep(items, 0);
    else {
      var a = val(items[0][0]), c = [], t = sk % 3, j = Math.floor(sk / 3), x, y, vx, vy;
      for (x = 1; x < items.length; x++) for (y = x + 1; y < items.length; y++) {
        vx = val(items[x][0]); vy = val(items[y][0]);
        if (vx === a || vy === a || vx === vy) continue;
        if ((vx > a ? 1 : 0) + (vy > a ? 1 : 0) === 2 - t) c.push([items[0], items[x], items[y]]);
      }
      if (!c.length) return { stem: stem, choices: ["", "", ""], answer: 0, distractors: ["", "", ""], solution: solution };
      items = c[j % c.length];
    }
    var ch = items.map(function (i) { return i[0]; });
    var ds = items.map(function (i, k) { return k === 0 ? "" : i[1]; });
    var o = G.order(ch, ds, 0, function (i) { return val(ch[i]); });
    return { stem: stem, choices: o.choices, answer: o.answer, distractors: o.distractors, solution: solution };
  }
  function reg(id, base, gen, make, ok, kw) {
    G.add(id, {
      base: base,
      draw: function (r) {
        var p, n = 0, sk = kw ? r.int(0, 29) : undefined;
        do {
          p = gen(r); n++;
          if (kw) p.sk = sk;
          if (n > 20000) throw new Error(id + ": no valid draw");
        } while (!((!ok || ok(p)) && asc(make(p).choices.map(val))));
        return p;
      },
      make: make
    });
  }
  function usd(x) { return "USD" + fix(x, 0); }

  /* fs-004 straight-line depreciation */
  var YW = { 4: "four", 5: "five", 8: "eight", 10: "ten", 20: "twenty" };
  reg("fs-004", { cost: 500000, life: 10, res: 50000 },
    function (r) { return { cost: r.step(200000, 900000, 50000), life: r.pick([4, 5, 8, 10, 20]), res: r.step(10000, 100000, 10000) }; },
    function (p) {
      var base = p.cost - p.res, dep = base / p.life;
      return build(
        "A company buys equipment for " + usd(p.cost) + ", expects to use it for " + YW[p.life] + " years, and estimates a residual value of " + usd(p.res) +
        ". Annual depreciation under the straight-line method is closest to:",
        [[usd(dep), ""],
         [usd(p.cost / p.life), "This depreciates the full cost, ignoring the residual value that will not be consumed."],
         [usd((p.cost + p.res) / p.life), "This adds the residual value to cost rather than deducting it."],
         [usd((p.cost - p.res) / (p.life + 1)), "This spreads the depreciable base over " + (p.life + 1) + " years, counting the year of purchase as an extra period."],
         [usd(dep / 12), "This is the monthly charge, " + fix(base, 0) + " / " + p.life + " / 12, rather than the annual one."]],
        ["Straight-line depreciation spreads the depreciable base evenly over the life, and the base is cost less residual value: " + fix(p.cost, 0) + " - " + fix(p.res, 0) + " = " + usd(base) + ".",
         "Divide the base by the useful life of " + YW[p.life] + " years: " + fix(base, 0) + " / " + p.life + " = " + usd(dep) + " a year."], p.sk);
    }, null, true);

  /* fs-006 quick ratio */
  reg("fs-006", { cash: 40, rec: 60, inv: 100, pre: 10, cl: 140 },
    function (r) { return { cash: r.step(20, 80, 5), rec: r.step(40, 120, 5), inv: r.step(60, 160, 10), pre: r.step(5, 20, 5), cl: r.step(100, 220, 10) }; },
    function (p) {
      var q = p.cash + p.rec, ca = q + p.inv + p.pre;
      return build(
        "A company reports cash of USD" + p.cash + "m, receivables of USD" + p.rec + "m, inventory of USD" + p.inv + "m, prepaid expenses of USD" + p.pre +
        "m and current liabilities of USD" + p.cl + "m. Its quick ratio is closest to:",
        [[fix(q / p.cl, 2), ""],
         [fix((q + p.inv) / p.cl, 2), "This includes inventory but not prepayments, which is neither the quick ratio nor the current ratio."],
         [fix(ca / p.cl, 2), "This is the current ratio, " + ca + " / " + p.cl + ", which counts every current asset."],
         [fix(p.cash / p.cl, 2), "This is the cash ratio, " + p.cash + " / " + p.cl + ", which counts cash alone and omits receivables."],
         [fix(p.rec / p.cl, 2), "This counts receivables alone, " + p.rec + " / " + p.cl + ", and omits cash."]],
        ["The quick ratio counts only the most liquid current assets, so inventory and prepaid expenses are excluded: quick assets = cash + receivables = " + p.cash + " + " + p.rec + " = USD" + q + "m.",
         "Divide by current liabilities: " + q + " / " + p.cl + " = " + fix(q / p.cl, 2) + "."], p.sk);
    },
    function (p) { var x = (p.cash + p.rec) / p.cl; return x >= 0.5 && x <= 1.3; }, true);

  /* fs-007 days of inventory on hand */
  reg("fs-007", { rev: 1200, cogs: 900, o: 130, c: 170 },
    function (r) {
      var t = r.step(3, 9, 0.5), o = r.step(40, 240, 10), c = o + r.step(20, 100, 20), cogs = Number((t * (o + c) / 2).toFixed(0)), gp = r.step(50, 500, 10);
      return { rev: cogs + gp, cogs: cogs, o: o, c: c };
    },
    function (p) {
      var inv = (p.o + p.c) / 2, t = p.cogs / inv, gp = p.rev - p.cogs, dio = 365 / t;
      return build(
        "A company reports revenue of USD" + fix(p.rev, 0) + "m and cost of goods sold of USD" + fix(p.cogs, 0) + "m. Inventory was USD" + fix(p.o, 0) + "m at the start of the year and USD" + fix(p.c, 0) +
        "m at the end. Its days of inventory on hand, using average inventory, is closest to:",
        [[Math.round(dio) + " days", ""],
         [Math.round(365 * inv / p.rev) + " days", "This uses revenue rather than cost of goods sold in the turnover, 365 × " + fix(inv, 0) + " / " + fix(p.rev, 0) + "."],
         [Math.round(365 * inv / gp) + " days", "This uses gross profit of " + fix(gp, 0) + " in place of cost of goods sold, 365 × " + fix(inv, 0) + " / " + fix(gp, 0) + "."],
         [Math.round(365 * p.o / p.cogs) + " days", "This uses opening inventory of " + fix(p.o, 0) + " rather than the average, 365 × " + fix(p.o, 0) + " / " + fix(p.cogs, 0) + "."],
         [Math.round(365 * p.c / p.cogs) + " days", "This uses closing inventory of " + fix(p.c, 0) + " rather than the average, 365 × " + fix(p.c, 0) + " / " + fix(p.cogs, 0) + "."]],
        ["Average inventory = (" + fix(p.o, 0) + " + " + fix(p.c, 0) + ") / 2 = USD" + fix(inv, 0) + "m.",
         "Inventory turnover uses cost of goods sold, because inventory is carried at cost and not at selling price: " + fix(p.cogs, 0) + " / " + fix(inv, 0) + " = " + fix(t, 1) + " times.",
         "Days of inventory on hand is the days in the year divided by turnover: 365 / " + fix(t, 1) + " = " + fix(dio, 1) + ", or about " + Math.round(dio) + " days."], p.sk);
    },
    function (p) {
      var inv = (p.o + p.c) / 2, v = [365 * inv / p.cogs, 365 * inv / p.rev, 365 * inv / (p.rev - p.cogs), 365 * p.o / p.cogs, 365 * p.c / p.cogs].map(Math.round);
      return p.rev - p.cogs < p.cogs * 0.9 && p.cogs / inv <= 9 && v.every(function (x, a) { return v.every(function (y, b) { return a === b || Math.abs(x - y) >= 3; }); });
    }, true);

  /* fs-008 DuPont decomposition */
  function near10(x) { return Math.abs(x * 10 - Math.round(x * 10)) < 1e-9; }
  reg("fs-008", { mar: 8.0, t: 1.25, lev: 2.0 },
    function (r) { return { mar: r.step(4, 16, 0.5), t: r.pick([1.2, 1.25, 1.4, 1.5, 1.6, 1.8]), lev: r.pick([2.0, 2.2, 2.5, 3.0]) }; },
    function (p) {
      var roa = p.mar * p.t, roe = roa * p.lev;
      return build(
        "A company has a net profit margin of " + fix(p.mar, 1) + "%, an asset turnover of " + fix(p.t, 2) + " times and a financial leverage ratio of " + fix(p.lev, 1) +
        ". Its return on equity is closest to:",
        [[fix(roe, 1) + "%", ""],
         [fix(roa, 1) + "%", "This is return on assets, margin times turnover, before the leverage multiplier."],
         [fix(p.mar * p.lev, 1) + "%", "This multiplies the margin by leverage alone and omits asset turnover."],
         [fix(roa * (1 + p.lev), 1) + "%", "This treats the leverage ratio as debt to equity, multiplying return on assets by 1 + " + fix(p.lev, 1) + "."],
         [fix(p.mar * (1 + p.lev), 1) + "%", "This omits asset turnover and treats the leverage ratio as debt to equity, " + fix(p.mar, 1) + "% × (1 + " + fix(p.lev, 1) + ")."]],
        ["The DuPont decomposition multiplies margin, asset turnover and leverage: ROE = " + fix(p.mar, 1) + "% × " + fix(p.t, 2) + " × " + fix(p.lev, 1) + ".",
         "Margin times turnover gives return on assets: " + fix(p.mar, 1) + "% × " + fix(p.t, 2) + " = " + fix(roa, 1) + "%.",
         "Leverage scales return on assets up to return on equity: " + fix(roa, 1) + "% × " + fix(p.lev, 1) + " = " + fix(roe, 1) + "%."], p.sk);
    },
    function (p) { return near10(p.mar * p.t) && near10(p.mar * p.t * p.lev); }, true);

  /* fs-009 cash flow from operations, indirect method */
  reg("fs-009", { ni: 500, dep: 100, ar: 80, ap: 30 },
    function (r) { return { ni: r.step(200, 900, 50), dep: r.step(40, 200, 10), ar: r.step(30, 120, 10), ap: r.step(10, 60, 10) }; },
    function (p) {
      var s1 = p.ni + p.dep, s2 = s1 - p.ar, s3 = s2 + p.ap;
      return build(
        "A company reports net income of USD" + p.ni + "m, depreciation of USD" + p.dep + "m, an increase in receivables of USD" + p.ar +
        "m and an increase in payables of USD" + p.ap + "m. Using the indirect method, cash flow from operations is closest to:",
        [["USD" + s3 + "m", ""],
         ["USD" + (s1 - p.ar - p.ap) + "m", "This subtracts the payables increase as well as the receivables increase, " + s1 + " - " + p.ar + " - " + p.ap + "."],
         ["USD" + (p.ni - p.ar + p.ap) + "m", "This omits the depreciation add-back, " + p.ni + " - " + p.ar + " + " + p.ap + "."],
         ["USD" + (s1 + p.ar + p.ap) + "m", "This adds the receivables increase instead of deducting it, " + s1 + " + " + p.ar + " + " + p.ap + "."],
         ["USD" + (s1 + p.ap) + "m", "This leaves the receivables increase out, " + s1 + " + " + p.ap + "."]],
        ["Start from net income and add back the non-cash depreciation charge, because it reduced income without using cash: " + p.ni + " + " + p.dep + " = USD" + s1 + "m.",
         "An increase in receivables means sales not yet collected, so cash is lower: " + s1 + " - " + p.ar + " = USD" + s2 + "m.",
         "An increase in payables means costs not yet paid, so cash is higher: " + s2 + " + " + p.ap + " = USD" + s3 + "m."], p.sk);
    }, null, true);

  /* fs-014 weighted average shares */
  var ISSUE = { 3: ["1 October", "one quarter", "three quarters", "nine"], 4: ["1 September", "one third", "two thirds", "eight"], 5: ["1 August", "five twelfths", "seven twelfths", "seven"] };
  reg("fs-014", { open: 1000000, add: 300000, k: 3 },
    function (r) { return { open: r.step(500000, 3000000, 100000), add: r.step(100000, 900000, 100000), k: r.pick([3, 4, 5]) }; },
    function (p) {
      var I = ISSUE[p.k], part = p.add * p.k / 12, wa = p.open + part;
      return build(
        "A company begins the year with " + fix(p.open, 0) + " shares outstanding and issues a further " + fix(p.add, 0) + " shares on " + I[0] +
        ". Its weighted average number of shares outstanding for the year is closest to:",
        [[fix(wa, 0), ""],
         [fix(p.open + p.add * (12 - p.k) / 12, 0), "This weights the new shares by " + I[2] + " of the year rather than " + I[1] + "."],
         [fix(p.open + p.add, 0), "This is the closing share count, which ignores that the new shares were absent for " + I[3] + " months."],
         [fix(p.open, 0), "This is the opening share count, which ignores the new shares."],
         [fix(p.open + p.add / 2, 0), "This averages the opening and closing share counts, giving the new shares a weight of one half."],
         [fix(p.open + p.add * (p.k - 1) / 12, 0), "This counts the new shares for " + (p.k - 1) + " months, leaving out the month of issue."]],
        ["The " + fix(p.open, 0) + " opening shares are outstanding all year, so they carry a weight of 1.",
         "The " + fix(p.add, 0) + " new shares issued on " + I[0] + " are outstanding for " + p.k + " of 12 months, so they carry a weight of " + p.k + "/12: " + fix(p.add, 0) + " × " + p.k + "/12 = " + fix(part, 0) + ".",
         "Weighted average shares = " + fix(p.open, 0) + " + " + fix(part, 0) + " = " + fix(wa, 0) + "."], p.sk);
    }, null, true);

  /* fs-015 diluted EPS */
  reg("fs-015", { ni: 10.0, pref: 1.0, sh: 4000000, opt: 400000, x: 30, avg: 40, end: 60 },
    function (r) {
      var avg = r.pick([40, 50]);
      return { ni: r.step(8, 20, 0.5), pref: r.step(0.5, 2.5, 0.5), sh: r.step(2000000, 6000000, 500000), opt: r.step(200000, 600000, 100000), x: avg - r.pick([10, 20]), avg: avg, end: r.pick([60, 80, 100]) };
    },
    function (p) {
      var ear = Number((p.ni - p.pref).toFixed(1)), mm = function (x) { return tr(x / 1e6, 1); };
      var bought = p.opt * p.x / p.avg, net = p.opt - bought, dsh = p.sh + net, endNet = p.opt * (1 - p.x / p.end);
      return build(
        "A company reports net income of USD" + fix(p.ni, 1) + "m, pays preferred dividends of USD" + fix(p.pref, 1) + "m, and has " + fix(p.sh, 0) +
        " weighted average ordinary shares outstanding. It has " + fix(p.opt, 0) + " options outstanding with an exercise price of USD" + p.x + ". The average share price for the year was USD" + p.avg +
        " and the year-end price was USD" + p.end + ". Diluted earnings per share is closest to:",
        [["USD" + fix(ear * 1e6 / dsh, 2), ""],
         ["USD" + fix(ear * 1e6 / p.sh, 2), "This is basic earnings per share, " + fix(ear, 1) + "m / " + mm(p.sh) + "m, before the options are counted."],
         ["USD" + fix(p.ni * 1e6 / dsh, 2), "This omits the preferred dividend, dividing " + fix(p.ni, 1) + "m by " + mm(dsh) + "m."],
         ["USD" + fix(ear * 1e6 / (p.sh + p.opt), 2), "This adds all " + fix(p.opt, 0) + " options to the share count, " + fix(p.sh, 0) + " + " + fix(p.opt, 0) + ", without the buyback from the exercise proceeds."],
         ["USD" + fix(ear * 1e6 / (p.sh + endNet), 2), "This values the buyback at the year-end price of USD" + p.end + " rather than the average price, adding " + fix(endNet, 0) + " shares."]],
        ["Preferred dividends are not available to ordinary shareholders, so deduct them from net income: " + fix(p.ni, 1) + " - " + fix(p.pref, 1) + " = USD" + fix(ear, 1) + "m.",
         "Under the treasury stock method the exercise proceeds buy back shares at the average price: " + fix(p.opt, 0) + " × USD" + p.x + " / USD" + p.avg + " = " + fix(bought, 0) + " shares.",
         "The options add " + fix(p.opt, 0) + " - " + fix(bought, 0) + " = " + fix(net, 0) + " shares, so diluted shares are " + fix(p.sh, 0) + " + " + fix(net, 0) + " = " + fix(dsh, 0) + ".",
         "Diluted EPS = " + fix(ear, 1) + "m / " + mm(dsh) + "m = USD" + fix(ear * 1e6 / dsh, 2) + "."], p.sk);
    }, function (p) {
      var ear = p.ni - p.pref, bought = p.opt * p.x / p.avg, endNet = p.opt * (1 - p.x / p.end), d = p.sh + p.opt - bought;
      var v = [ear / d, ear / p.sh, p.ni / d, ear / (p.sh + p.opt), ear / (p.sh + endNet)].map(function (x) { return x * 1e6; });
      return ear > 0 && bought === Math.round(bought) && endNet === Math.round(endNet) &&
        v.every(function (x, a) { return v.every(function (y, b) { return a === b || Math.abs(x - y) >= 0.03; }); });
    }, true);

  /* fs-021 retained earnings roll-forward */
  reg("fs-021", { open: 420, ni: 85, div: 30 },
    function (r) { var ni = r.step(40, 200, 5); return { open: r.step(200, 900, 10), ni: ni, div: r.step(10, ni - 5, 5) }; },
    function (p) {
      return build(
        "A company opens the year with retained earnings of USD" + p.open + "m, reports net income of USD" + p.ni + "m and pays dividends of USD" + p.div +
        "m. Closing retained earnings is closest to:",
        [["USD" + (p.open + p.ni - p.div) + "m", ""],
         ["USD" + (p.open + p.ni) + "m", "This omits the dividend, which is a distribution out of retained earnings."],
         ["USD" + (p.open + p.ni + p.div) + "m", "This adds the dividend rather than deducting it."],
         ["USD" + (p.open - p.div) + "m", "This leaves net income out, deducting the dividend from the opening balance only."],
         ["USD" + (p.ni - p.div) + "m", "This leaves the opening balance out, reporting the year's net income less dividends."]],
        ["Closing retained earnings = opening + net income - dividends, because profit adds to retained earnings and dividends distribute part of it away.",
         "Substitute: " + p.open + " + " + p.ni + " - " + p.div + " = USD" + (p.open + p.ni - p.div) + "m."], p.sk);
    }, null, true);

  /* fs-024 inventory from days on hand */
  reg("fs-024", { rv: 1000, c: 60, d: 73 },
    function (r) { return { rv: r.step(200, 5000, 100), c: r.step(30, 85, 5), d: r.step(20, 120, 1) }; },
    function (p) {
      var cs = p.rv * p.c / 100, gp = p.rv - cs, u = function (x) { return "USD" + fix(x, 1) + " million"; };
      return build(
        "An analyst forecasts revenue of USD" + fix(p.rv, 0) + " million next year and cost of sales at " + p.c + "% of revenue. The analyst assumes days of inventory on hand of " +
          p.d + ", measured on cost of sales, using a 365-day year. Forecast inventory at year end is closest to:",
        [[u(cs * p.d / 365), ""],
         [u(gp * p.d / 365), "This applies the days to gross profit, " + fix(gp, 1) + " × " + p.d + " / 365, rather than to cost of sales."],
         [u(p.rv * p.d / 365), "This applies the days to revenue, " + fix(p.rv, 0) + " × " + p.d + " / 365, though the days are measured on cost of sales."],
         [u(p.rv / (p.c / 100) * p.d / 365), "This divides revenue by the cost percentage instead of multiplying, " + fix(p.rv, 0) + " / " + p.c + "%."],
         [u(gp * p.c / 100 * p.d / 365), "This takes the cost percentage of gross profit rather than of revenue."]],
        ["Inventory = cost of sales × days of inventory on hand / 365, because the days are measured on cost of sales.",
         "Cost of sales = " + p.c + "% × " + fix(p.rv, 0) + " = USD" + fix(cs, 1) + " million.",
         "Inventory = " + fix(cs, 1) + " × " + p.d + " / 365 = " + u(cs * p.d / 365) + "."], p.sk);
    },
    function (p) { return p.c !== 50; }, true);
})();
