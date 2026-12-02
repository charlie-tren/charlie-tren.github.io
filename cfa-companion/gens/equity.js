(function () {
  var G = CFA_GEN, fix = G.fix, pct = G.pct;

  function tr(x, min, max) {
    var p = x.toFixed(max).split("."), f = (p[1] || "").replace(/0+$/, "");
    while (f.length < min) f += "0";
    return f.length ? p[0] + "." + f : p[0];
  }
  function rd(x, dp) { return Number(x.toFixed(dp)); }
  function done(stem, ch, di, ai, vals, sol) {
    var o = G.order(ch, di, ai, function (i) { return vals[i]; });
    return { stem: stem, choices: o.choices, answer: o.answer, distractors: o.distractors, solution: sol };
  }

  G.add("eq-001", {
    base: { d: 2.1, r: 9, g: 4 },
    draw: function (r) {
      for (;;) {
        var g = r.step(2, 5, 0.5), k = g + r.step(3, 6, 0.5);
        if (k / 100 > 2 * g / 100 + g * g / 10000) return { d: r.step(1, 4, 0.05), r: k, g: g };
      }
    },
    make: function (p) {
      var sp = rd((p.r - p.g) / 100, 6), v = p.d / sp, grown = p.d * (1 + p.g / 100) / sp, nog = p.d / (p.g / 100);
      return done(
        "A share is expected to pay a dividend of USD" + fix(p.d, 2) + " one year from today. The required return on equity is " + fix(p.r, 1) +
          "% and dividends are expected to grow indefinitely at " + fix(p.g, 1) + "%. The intrinsic value of the share is closest to:",
        [fix(v, 2), fix(grown, 2), fix(nog, 2)],
        ["", "This grows the dividend a second time, " + fix(p.d, 2) + " × " + tr(1 + p.g / 100, 2, 3) + " / " + tr(sp, 2, 3) +
           ", treating the stated figure as the dividend just paid rather than the one expected next year.",
         "This divides by the growth rate alone, " + fix(p.d, 2) + " / " + tr(p.g / 100, 2, 3) + ", omitting the required return."],
        0, [v, grown, nog],
        ["The constant growth model values a share at next year's dividend over the required return less growth: V = D1 / (r - g).",
         "The USD" + fix(p.d, 2) + " is already the dividend expected one year from today, so it is D1 and needs no further growth.",
         "The denominator is r - g = " + tr(p.r / 100, 2, 3) + " - " + tr(p.g / 100, 2, 3) + " = " + tr(sp, 2, 3) + ".",
         "V = " + fix(p.d, 2) + " / " + tr(sp, 2, 3) + " = USD" + fix(v, 2) + "."]);
    }
  });

  G.add("eq-003", {
    base: { b: 60, r: 10, g: 5 },
    draw: function (r) { var k = r.step(8, 12, 0.5); return { b: r.step(55, 75, 5), r: k, g: k - r.step(3, 6, 0.5) }; },
    make: function (p) {
      var pay = (100 - p.b) / 100, sp = rd((p.r - p.g) / 100, 6), num = pay * (1 + p.g / 100);
      var ans = num / sp, lead = pay / sp, wrong = p.b / 100 * (1 + p.g / 100) / sp;
      return done(
        "A company retains " + fix(p.b, 0) + "% of its earnings, has a required return on equity of " + fix(p.r, 1) +
          "%, and is expected to grow at " + fix(p.g, 1) + "% indefinitely. Its justified trailing price to earnings ratio is closest to:",
        [fix(lead, 2), fix(ans, 2), fix(wrong, 2)],
        ["This is the justified leading multiple, " + tr(pay, 2, 2) + " / " + tr(sp, 2, 3) + ", which applies to next year's earnings rather than the trailing figure.", "",
         "This uses the retention ratio of " + tr(p.b / 100, 2, 2) + " in place of the payout ratio, " + tr(p.b / 100, 2, 2) + " × " + tr(1 + p.g / 100, 2, 3) + " / " + tr(sp, 2, 3) + "."],
        1, [lead, ans, wrong],
        ["The payout ratio is one minus the retention ratio, because earnings are either retained or paid out: 1 - " + tr(p.b / 100, 2, 2) + " = " + tr(pay, 2, 2) + ".",
         "The justified trailing P/E is P0/E0 = payout × (1 + g) / (r - g), because the numerator is next year's dividend per unit of current earnings.",
         "Substitute: " + tr(pay, 2, 2) + " × " + tr(1 + p.g / 100, 2, 3) + " / (" + tr(p.r / 100, 2, 3) + " - " + tr(p.g / 100, 2, 3) + ") = " + tr(num, 2, 6) + " / " + tr(sp, 2, 3) + ".",
         "P0/E0 = " + fix(ans, 2) + "."]);
    }
  });

  G.add("eq-004", {
    base: { b: 60, roe: 15 },
    draw: function (r) { return { b: r.pick([60, 70, 80]), roe: r.int(8, 24) }; },
    make: function (p) {
      var g = p.b * p.roe / 100, low = (100 - p.b) * p.roe / 100, high = p.roe / (p.b / 100);
      return done(
        "A company earns a return on equity of " + fix(p.roe, 1) + "% and retains " + fix(p.b, 0) +
          "% of its earnings. Assuming no change in leverage or margins, its sustainable growth rate is closest to:",
        [pct(low, 1), pct(g, 1), pct(high, 1)],
        ["This uses the payout ratio of " + fix(100 - p.b, 0) + "% rather than the retention ratio. Growth comes from the earnings kept, not the earnings paid out.", "",
         "This divides return on equity by the retention ratio rather than multiplying."],
        1, [low, g, high],
        ["The sustainable growth rate is the retention ratio times return on equity, because only retained earnings fund growth: g = b × ROE.",
         "Substitute: " + tr(p.b / 100, 2, 2) + " × " + fix(p.roe, 1) + "% = " + pct(g, 1) + "."]);
    }
  });

  G.add("eq-005", {
    base: { roe: 14, g: 5, r: 10 },
    draw: function (r) {
      for (;;) {
        var k = r.int(8, 12), g = r.int(2, Math.min(5, k - 3)), roe = k + r.int(2, 6);
        var a = Number(fix(roe / k, 1)), b = Number(fix((roe - g) / (k - g), 1)), c = Number(fix(roe / (k - g), 1));
        if (a < b && b < c) return { roe: roe, g: g, r: k };
      }
    },
    make: function (p) {
      var ans = (p.roe - p.g) / (p.r - p.g), a = p.roe / p.r, c = p.roe / (p.r - p.g), d = function (x) { return fix(x / 100, 2); };
      return done(
        "A bank is expected to earn a sustainable return on equity of " + fix(p.roe, 1) + "%, grow at " + fix(p.g, 1) + "% indefinitely, and its investors require " +
          fix(p.r, 1) + "%. Its justified price to book ratio is closest to:",
        [fix(a, 1), fix(ans, 1), fix(c, 1)],
        ["This is return on equity divided by the required return, which ignores growth on both sides.", "",
         "This divides return on equity by the spread between the required return and growth, mixing the two formulations."],
        1, [a, ans, c],
        ["The justified price to book is (ROE - g) / (r - g), because it is the present value of residual income per unit of book value.",
         "Numerator: " + d(p.roe) + " - " + d(p.g) + " = " + d(p.roe - p.g) + ". Denominator: " + d(p.r) + " - " + d(p.g) + " = " + d(p.r - p.g) + ".",
         "P/B = " + d(p.roe - p.g) + " / " + d(p.r - p.g) + " = " + fix(ans, 1) + ", which exceeds 1 because ROE of " + fix(p.roe, 1) +
           "% is above the " + fix(p.r, 1) + "% required return."]);
    }
  });

  G.add("eq-023", {
    base: { s: 200, f: 50, g: 30 },
    draw: function (r) {
      var s = r.step(100, 500, 20);   // founders 10-30%, state 5-15%: the non-float share stays under half
      return { s: s, f: s * r.step(10, 30, 5) / 100, g: s * r.step(5, 15, 5) / 100 };
    },
    make: function (p) {
      var ff = p.s - p.f - p.g, held = p.f + p.g, part = p.s - p.f, m = function (x) { return fix(x, 0) + " million"; };
      return done(
        "A company has " + m(p.s) + " shares outstanding. Its founders hold " + m(p.f) + " shares under a lock-up and the government holds a strategic stake of " +
          m(p.g) + " shares. The free float is closest to:",
        [m(held), m(ff), m(part)],
        ["This is the restricted and strategic holdings, which is the part of the share count that is not floating.", "",
         "This removes the founders' locked-up shares but leaves in the government's strategic stake, which is not expected to trade."],
        1, [held, ff, part],
        ["Free float is the shares available for public trading, so shares held by long-term strategic or restricted holders come out.",
         "Locked-up founder shares are restricted: " + fix(p.s, 0) + " - " + fix(p.f, 0) + " = " + m(part) + ".",
         "The government's strategic stake is not expected to trade either: " + fix(part, 0) + " - " + fix(p.g, 0) + " = " + m(ff) + "."]);
    }
  });

  G.add("eq-019", {
    base: { o: 4000, c: 4240, d: 2.5 },
    draw: function (r) {
      var o = r.step(2000, 9000, 200);
      return { o: o, c: o * (1 + r.step(2, 12, 0.5) / 100), d: r.step(1.5, 4, 0.5) };
    },
    make: function (p) {
      var pr = rd((p.c - p.o) / p.o * 100, 4), tot = pr + p.d, low = pr - p.d;
      return done(
        "An index rises from " + fix(p.o, 0) + " to " + fix(p.c, 0) + " over a year, and constituents paid dividends equal to " + fix(p.d, 1) +
          "% of the opening index level. The total return on the index is closest to:",
        [pct(low, 1), pct(pr, 1), pct(tot, 1)],
        ["This subtracts the dividend yield from the price return rather than adding it.",
         "This is the price return alone, which omits the dividends.", ""],
        2, [low, pr, tot],
        ["Price return is the index change over the opening level: (" + fix(p.c, 0) + " - " + fix(p.o, 0) + ") / " + fix(p.o, 0) + " = " + pct(pr, 1) + ".",
         "The dividend yield is given as " + fix(p.d, 1) + "% of the opening level.",
         "Total return is price return plus dividend yield, because dividends are income earned on top of the price change: " + pct(pr, 1) + " + " + pct(p.d, 1) + " = " + pct(tot, 1) + "."]);
    }
  });
})();
