(function () {
  var G = CFA_GEN, fix = G.fix, pct = G.pct;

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

  G.add("eq-001", {
    base: { d: 2.1, r: 9, g: 4 },
    draw: function (r) {
      for (;;) {
        var g = r.step(2, 5, 0.5), k = g + r.step(3, 6, 0.5);
        if (k / 100 > 2 * g / 100 + g * g / 10000) return { d: r.step(1, 4, 0.05), r: k, g: g, k: r.int(0, 2), j: r.int(0, 5) };
      }
    },
    make: function (p) {
      var sp = rd((p.r - p.g) / 100, 6), v = p.d / sp, grown = p.d * (1 + p.g / 100) / sp, nog = p.d / (p.g / 100), norg = p.d / (p.r / 100), plus = p.d / ((p.r + p.g) / 100);
      return done(
        "A share is expected to pay a dividend of USD" + fix(p.d, 2) + " one year from today. The required return on equity is " + fix(p.r, 1) +
          "% and dividends are expected to grow indefinitely at " + fix(p.g, 1) + "%. The intrinsic value of the share is closest to:",
        ["USD" + fix(v, 2), "USD" + fix(grown, 2), "USD" + fix(nog, 2), "USD" + fix(norg, 2), "USD" + fix(plus, 2)],
        ["", "This grows the dividend a second time, " + fix(p.d, 2) + " × " + tr(1 + p.g / 100, 2, 3) + " / " + tr(sp, 2, 3) +
           ", treating the stated figure as the dividend just paid rather than the one expected next year.",
         "This divides by the growth rate alone, " + fix(p.d, 2) + " / " + tr(p.g / 100, 2, 3) + ", omitting the required return.",
         "This divides by the required return alone, " + fix(p.d, 2) + " / " + tr(p.r / 100, 2, 3) + ", omitting growth from the denominator.",
         "This adds growth to the required return in the denominator, " + fix(p.d, 2) + " / " + tr((p.r + p.g) / 100, 2, 3) + ", instead of subtracting it."],
        0, [v, grown, nog, norg, plus],
        ["The constant growth model values a share at next year's dividend over the required return less growth: V = D1 / (r - g).",
         "The USD" + fix(p.d, 2) + " is already the dividend expected one year from today, so it is D1 and needs no further growth.",
         "The denominator is r - g = " + tr(p.r / 100, 2, 3) + " - " + tr(p.g / 100, 2, 3) + " = " + tr(sp, 2, 3) + ".",
         "V = " + fix(p.d, 2) + " / " + tr(sp, 2, 3) + " = USD" + fix(v, 2) + "."], p);
    }
  });

  G.add("eq-003", {
    base: { b: 60, r: 10, g: 5 },
    draw: function (r) { var k = r.step(8, 12, 0.5); return { b: r.step(55, 75, 5), r: k, g: k - r.step(3, 6, 0.5), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var pay = (100 - p.b) / 100, sp = rd((p.r - p.g) / 100, 6), num = pay * (1 + p.g / 100);
      var ans = num / sp, lead = pay / sp, wrong = num / (p.r / 100), ret = p.b / 100 * (1 + p.g / 100) / sp, nopay = (1 + p.g / 100) / sp;
      return done(
        "A company retains " + fix(p.b, 0) + "% of its earnings, has a required return on equity of " + fix(p.r, 1) +
          "%, and is expected to grow at " + fix(p.g, 1) + "% indefinitely. Its justified trailing price to earnings ratio is closest to:",
        [fix(lead, 2), fix(ans, 2), fix(wrong, 2), fix(ret, 2), fix(nopay, 2)],
        ["This is the justified leading multiple, " + tr(pay, 2, 2) + " / " + tr(sp, 2, 3) + ", which applies to next year's earnings rather than the trailing figure.", "",
         "This divides by the required return alone, " + tr(num, 2, 6) + " / " + tr(p.r / 100, 2, 3) + ", rather than by its spread over growth.",
         "This uses the retention ratio of " + tr(p.b / 100, 2, 2) + " in place of the payout ratio in the numerator.",
         "This leaves the payout ratio out of the numerator, " + tr(1 + p.g / 100, 2, 3) + " / " + tr(sp, 2, 3) + ", treating all earnings as paid out."],
        1, [lead, ans, wrong, ret, nopay],
        ["The payout ratio is one minus the retention ratio, because earnings are either retained or paid out: 1 - " + tr(p.b / 100, 2, 2) + " = " + tr(pay, 2, 2) + ".",
         "The justified trailing P/E is P0/E0 = payout × (1 + g) / (r - g), because the numerator is next year's dividend per unit of current earnings.",
         "Substitute: " + tr(pay, 2, 2) + " × " + tr(1 + p.g / 100, 2, 3) + " / (" + tr(p.r / 100, 2, 3) + " - " + tr(p.g / 100, 2, 3) + ") = " + tr(num, 2, 6) + " / " + tr(sp, 2, 3) + ".",
         "P0/E0 = " + fix(ans, 2) + "."], p);
    }
  });

  G.add("eq-004", {
    base: { ni: 60, div: 24, e0: 400 },
    draw: function (r) {
      for (;;) {
        var roe = r.int(8, 18), e0 = r.step(200, 1000, 100), ni = roe * e0 / 100, pay = r.pick([20, 30, 40]), div = ni * pay / 100;
        if (div === Math.round(div)) return { ni: ni, div: div, e0: e0, k: r.int(0, 2), j: r.int(0, 5) };
      }
    },
    make: function (p) {
      var e1 = p.e0 + p.ni - p.div, b = (p.ni - p.div) / p.ni, roe = p.ni / p.e0 * 100, g = b * roe;
      var low = p.div / p.ni * roe, high = roe / b, close = b * p.ni / e1 * 100, usd = function (x) { return "USD" + fix(x, 0) + "m"; };
      return done(
        "A company reports net income of " + usd(p.ni) + " and pays dividends of " + usd(p.div) + ". Its equity was " + usd(p.e0) + " at the start of the year and " + usd(e1) +
          " at the end. Assuming no change in leverage or margins, and measuring return on equity on opening equity, its sustainable growth rate is closest to:",
        [pct(low, 1), pct(g, 1), pct(high, 1), pct(roe, 1), pct(close, 1)],
        ["This uses the payout ratio of " + tr(1 - b, 2, 2) + " in place of the retention ratio of " + tr(b, 2, 2) + ".", "",
         "This divides return on equity by the retention ratio rather than multiplying.",
         "This takes return on equity as the growth rate, " + pct(roe, 1) + ", without scaling it by the retention ratio.",
         "This measures return on equity on closing equity, " + fix(p.ni, 0) + " / " + fix(e1, 0) + " = " + pct(p.ni / e1 * 100, 1) + ", rather than on opening equity."],
        1, [low, g, high, roe, close],
        ["The sustainable growth rate is the retention ratio times return on equity, because only retained earnings fund growth: g = b × ROE.",
         "Retention ratio = (" + fix(p.ni, 0) + " - " + fix(p.div, 0) + ") / " + fix(p.ni, 0) + " = " + tr(b, 2, 2) + ".",
         "Return on opening equity = " + fix(p.ni, 0) + " / " + fix(p.e0, 0) + " = " + pct(roe, 1) + ".",
         "g = " + tr(b, 2, 2) + " × " + pct(roe, 1) + " = " + pct(g, 1) + "."], p);
    }
  });

  G.add("eq-005", {
    base: { roe: 14, g: 5, r: 10 },
    draw: function (r) {
      for (;;) {
        var k = r.int(8, 12), g = r.int(2, Math.min(5, k - 3)), roe = k + r.int(2, 6);
        var a = Number(fix(roe / k, 1)), b = Number(fix((roe - g) / (k - g), 1)), c = Number(fix((roe - g) / k, 1));
        if (c < a && a < b) return { roe: roe, g: g, r: k, k: r.int(0, 2), j: r.int(0, 5) };
      }
    },
    make: function (p) {
      var ans = (p.roe - p.g) / (p.r - p.g), a = p.roe / p.r, c = (p.roe - p.g) / p.r, d = function (x) { return fix(x / 100, 2); }, nog = p.roe / (p.r - p.g), plus = (p.roe + p.g) / (p.r - p.g);
      return done(
        "A bank is expected to earn a sustainable return on equity of " + fix(p.roe, 1) + "%, grow at " + fix(p.g, 1) + "% indefinitely, and its investors require " +
          fix(p.r, 1) + "%. Its justified price to book ratio is closest to:",
        [fix(a, 1), fix(ans, 1), fix(c, 1), fix(nog, 1), fix(plus, 1)],
        ["This is return on equity divided by the required return, which ignores growth on both sides.", "",
         "This divides the growth-adjusted return, " + d(p.roe - p.g) + " / " + d(p.r) + ", by the required return alone rather than by its spread over growth.",
         "This leaves growth out of the numerator, " + d(p.roe) + " / " + d(p.r - p.g) + ", and uses return on equity rather than the growth-adjusted return.",
         "This adds growth to return on equity in the numerator, " + d(p.roe + p.g) + " / " + d(p.r - p.g) + ", instead of subtracting it."],
        1, [a, ans, c, nog, plus],
        ["The justified price to book is (ROE - g) / (r - g), because it is the present value of residual income per unit of book value.",
         "Numerator: " + d(p.roe) + " - " + d(p.g) + " = " + d(p.roe - p.g) + ". Denominator: " + d(p.r) + " - " + d(p.g) + " = " + d(p.r - p.g) + ".",
         "P/B = " + d(p.roe - p.g) + " / " + d(p.r - p.g) + " = " + fix(ans, 1) + ", which exceeds 1 because ROE of " + fix(p.roe, 1) +
           "% is above the " + fix(p.r, 1) + "% required return."], p);
    }
  });

  G.add("eq-023", {
    base: { s: 200, t: 10, f: 40, g: 30, i: 20 },
    draw: function (r) {
      for (;;) {
        var s = r.step(100, 500, 20);   // founders 10-25%, treasury 5-10%, state 5-10%: the non-float share stays under half
        var p = { s: s, t: s * r.step(5, 10, 5) / 100, f: s * r.step(10, 25, 5) / 100, g: s * r.step(5, 10, 5) / 100, i: s * r.step(5, 15, 5) / 100, k: r.int(0, 2), j: r.int(0, 5) };
        var ff = p.s - p.t - p.f - p.g;
        if (p.t !== p.g && ff - p.i !== p.f + p.g + p.t) return p;
      }
    },
    make: function (p) {
      var out = p.s - p.t, ex = out - p.f, ff = ex - p.g, held = p.f + p.g + p.t, m = function (x) { return fix(x, 0) + " million"; };
      var idx = ff - p.i, nogov = ex, notr = p.s - p.f - p.g;
      return done(
        "A company has issued " + m(p.s) + " shares, of which " + m(p.t) + " are held in treasury. Its founders hold " + m(p.f) + " shares under a lock-up, the government holds a strategic stake of " +
          m(p.g) + " shares, and a passive index fund holds " + m(p.i) + " shares. The free float is closest to:",
        [m(held), m(ff), m(nogov), m(idx), m(notr)],
        ["This is the shares that are not floating, the founders', government's and treasury holdings, " + p.f + " + " + p.g + " + " + p.t + ".", "",
         "This removes the treasury shares and the founders' locked-up shares but leaves in the government's strategic stake.",
         "This also removes the index fund's " + m(p.i) + ", " + fix(ff, 0) + " - " + fix(p.i, 0) + ".",
         "This leaves the treasury shares in the count, " + fix(p.s, 0) + " - " + fix(p.f, 0) + " - " + fix(p.g, 0) + "."],
        1, [held, ff, nogov, idx, notr],
        ["Free float is the shares available for public trading, so treasury shares and shares held by long-term strategic or restricted holders come out.",
         "Treasury shares are issued but not outstanding: " + fix(p.s, 0) + " - " + fix(p.t, 0) + " = " + m(out) + ".",
         "Locked-up founder shares are restricted: " + fix(out, 0) + " - " + fix(p.f, 0) + " = " + m(ex) + ".",
         "The government's strategic stake is not expected to trade either: " + fix(ex, 0) + " - " + fix(p.g, 0) + " = " + m(ff) + ".",
         "The index fund's shares trade freely, so they stay in the free float: " + m(ff) + "."], p);
    }
  });

  G.add("eq-019", {
    base: { o: 4000, c: 4240, d: 2.5 },
    draw: function (r) {
      var o = r.step(2000, 9000, 200);
      return { o: o, c: o * (1 + r.step(2, 12, 0.5) / 100), d: r.step(1.5, 4, 0.5), k: r.int(0, 2), j: r.int(0, 5) };
    },
    make: function (p) {
      var pr = rd((p.c - p.o) / p.o * 100, 4), tot = pr + p.d, low = pr - p.d, rel = 100 + tot, price = 100 + pr;
      return done(
        "An index rises from " + fix(p.o, 0) + " to " + fix(p.c, 0) + " over a year, and constituents paid dividends equal to " + fix(p.d, 1) +
          "% of the opening index level. The total return on the index is closest to:",
        [pct(low, 1), pct(pr, 1), pct(tot, 1), pct(rel, 1), pct(price, 1)],
        ["This subtracts the dividend yield from the price return rather than adding it.",
         "This is the price return alone, which omits the dividends.", "",
         "This adds the dividend yield to the closing level as a percentage of the opening level, " + pct(100 + pr, 1) + " + " + pct(p.d, 1) + ", without taking off the opening 100%.",
         "This is the closing level as a percentage of the opening level, " + pct(price, 1) + ", leaving in the opening 100% and omitting the dividends."],
        2, [low, pr, tot, rel, price],
        ["Price return is the index change over the opening level: (" + fix(p.c, 0) + " - " + fix(p.o, 0) + ") / " + fix(p.o, 0) + " = " + pct(pr, 1) + ".",
         "The dividend yield is given as " + fix(p.d, 1) + "% of the opening level.",
         "Total return is price return plus dividend yield, because dividends are income earned on top of the price change: " + pct(pr, 1) + " + " + pct(p.d, 1) + " = " + pct(tot, 1) + "."], p);
    }
  });

  G.add("eq-028", {
    base: { rv: 500, m: 12, g: 6, dm: 1 },
    draw: function (r) {
      var p, v;
      do {
        p = { rv: r.step(200, 2000, 50), m: r.step(5, 25, 0.5), g: r.step(2, 12, 0.5), dm: r.step(0.5, 3, 0.5), k: r.int(0, 2), j: r.int(0, 5) };
        var rev = p.rv * (1 + p.g / 100);
        v = [rev * p.m / 100, p.rv * (p.m + p.dm) / 100, rev * (p.m + p.dm) / 100, rev * p.m * (1 + p.dm / 100) / 100, rev * (p.m + p.g) / 100, rev * (p.m + p.dm + p.g) / 100].map(function (x) { return x.toFixed(1); });
      } while (new Set(v).size < 6 || p.g <= p.dm);
      return p;
    },
    make: function (p) {
      var rev = p.rv * (1 + p.g / 100), nm = p.m + p.dm, ans = rev * nm / 100, old = rev * p.m / 100, flat = p.rv * nm / 100, wrong = rev * (p.m + p.g) / 100, rel = rev * p.m * (1 + p.dm / 100) / 100, both = rev * (nm + p.g) / 100,
        u = function (x) { return "USD" + fix(x, 1) + " million"; };
      return done(
        "A company's revenue this year is USD" + fix(p.rv, 0) + " million and its operating margin is " + fix(p.m, 1) + "%. An analyst forecasts revenue growth of " +
          fix(p.g, 1) + "% next year and a " + fix(p.dm, 1) + " percentage point rise in the operating margin. Forecast operating profit next year is closest to:",
        [u(old), u(flat), u(ans), u(wrong), u(rel), u(both)],
        ["This applies this year's " + fix(p.m, 1) + "% margin to next year's revenue, leaving out the margin expansion.",
         "This applies the new " + fix(nm, 1) + "% margin to this year's revenue, leaving out the revenue growth.", "",
         "This uses the " + fix(p.g, 1) + "% revenue growth rate as the margin rise, applying a " + fix(p.m + p.g, 1) + "% margin to next year's revenue.",
         "This takes the " + fix(p.dm, 1) + " percentage point rise as a " + fix(p.dm, 1) + "% increase in the margin, applying " + fix(p.m * (1 + p.dm / 100), 2) + "% to next year's revenue.",
         "This adds the revenue growth to the new margin as well, applying a " + fix(nm + p.g, 1) + "% margin to next year's revenue."],
        2, [old, flat, ans, wrong, rel, both],
        ["Forecast revenue = " + fix(p.rv, 0) + " × " + fix(1 + p.g / 100, 3) + " = USD" + fix(rev, 1) + " million.",
         "Forecast operating margin = " + fix(p.m, 1) + "% + " + fix(p.dm, 1) + "% = " + fix(nm, 1) + "%.",
         "Forecast operating profit = " + fix(rev, 1) + " × " + fix(nm, 1) + "% = USD" + fix(ans, 1) + " million."], p);
    }
  });
})();
