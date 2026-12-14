(function () {
  var G = CFA_GEN, fix = G.fix, pct = G.pct;

  function tr(x, min, max) {
    var p = x.toFixed(max).split("."), f = (p[1] || "").replace(/0+$/, "");
    while (f.length < min) f += "0";
    return f.length ? p[0] + "." + f : p[0];
  }
  function rd(x, dp) { return Number(x.toFixed(dp)); }
  function done(stem, ch, di, ai, vals, sol, k, j) {
    if (ch.length > 3) {
      var oth = ch.map(function (_, i) { return i; }).filter(function (i) { return i !== ai; }), ix;
      if (k === undefined) ix = G.keep([ai].concat(oth), k);
      else {
        var up = oth.filter(function (i) { return vals[i] > vals[ai]; }), dn = oth.filter(function (i) { return vals[i] < vals[ai]; });
        var want = function (t) {
          var c = [];
          if (t === 1) up.forEach(function (u) { dn.forEach(function (d) { c.push([u, d]); }); });
          else (t === 0 ? up : dn).forEach(function (a, x, l) { l.slice(x + 1).forEach(function (b) { c.push([a, b]); }); });
          return c;
        };
        var cand = [k, 1, 0, 2].reduce(function (c, t) { return c.length ? c : want(t); }, []);
        var pr = cand[(j || 0) % cand.length];
        ix = [ai, pr[0], pr[1]];
      }
      ch = ix.map(function (i) { return ch[i]; }); di = ix.map(function (i) { return di[i]; });
      vals = ix.map(function (i) { return vals[i]; }); ai = 0;
    }
    var o = G.order(ch, di, ai, function (i) { return vals[i]; });
    return { stem: stem, choices: o.choices, answer: o.answer, distractors: o.distractors, solution: sol };
  }

  G.add("fi-001", {
    base: { d: 7.2, bp: 25 },
    draw: function (r) { return { d: r.step(4, 12, 0.2), bp: r.pick([15, 20, 25, 30, 35, 40, 50]), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var dec = p.bp / 10000, fall = p.d * p.bp / 100, div = p.d / p.bp, pp = p.d * p.bp / 10, raw = p.d * p.bp;
      return done(
        "A bond has a modified duration of " + fix(p.d, 2) + ". Its yield to maturity rises by " + p.bp +
          " basis points. Ignoring convexity, the percentage change in the bond's price is closest to:",
        [pct(-fall, 2), pct(-div, 2), "+" + pct(fall, 2), pct(-pp, 2), pct(-raw, 2)],
        ["",
         "This divides the duration by the " + p.bp + " bp move, " + fix(p.d, 2) + " / " + p.bp + ", rather than multiplying.",
         "This has the sign the wrong way round. A rise in yield lowers price.",
         "This converts " + p.bp + " bp to " + fix(p.bp / 1000, 3) + " rather than " + fix(dec, 4) + ", dividing by 1,000 instead of 10,000.",
         "This enters the " + p.bp + " bp move as " + p.bp + "%, " + fix(p.d, 2) + " × " + p.bp + "."],
        0, [-fall, -div, fall, -pp, -raw],
        ["Duration estimate: %change in price = -modified duration × change in yield.",
         "Convert the yield rise to decimal: " + p.bp + " bp = " + fix(dec, 4) + ".",
         "Substitute: -" + fix(p.d, 2) + " × " + fix(dec, 4) + " = " + fix(-p.d * dec, 4) + ".",
         "A fall of " + pct(fall, 2) + " when convexity is ignored. The answer is " + pct(-fall, 2) + "."], p.k, p.j);
    }
  });

  G.add("fi-002", {
    base: { m: 6.5, y: 4 },
    draw: function (r) { return { m: r.step(4, 12, 0.25), y: r.step(2, 8, 0.5), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var f = tr(1 + p.y / 200, 2, 4), ans = p.m / (1 + p.y / 200), up = p.m * (1 + p.y / 200), ann = p.m / (1 + p.y / 100), pcs = p.m / (1 + p.y / 2);
      return done(
        "A semiannual-pay bond has a Macaulay duration of " + fix(p.m, 2) + " years and a yield to maturity of " +
          fix(p.y, 1) + "%, quoted as an annual rate. Its modified duration is closest to:",
        [fix(ans, 2), fix(p.m, 2), fix(up, 2), fix(ann, 2), fix(pcs, 2)],
        ["", "This is the Macaulay duration, not converted to modified.",
         "This multiplies by " + f + " instead of dividing.",
         "This divides by " + tr(1 + p.y / 100, 2, 3) + ", using the annual yield rather than the semiannual yield of " + fix(p.y / 2, 2) + "%.",
         "This divides by " + fix(1 + p.y / 2, 2) + ", entering the semiannual yield as " + fix(p.y / 2, 2) + " rather than " + tr(p.y / 200, 3, 4) + "."],
        0, [ans, p.m, up, ann, pcs],
        ["Modified duration = Macaulay duration / (1 + yield per period), because the bond pays semiannually and the yield per period is half the annual yield.",
         "Yield per period = " + fix(p.y, 1) + "% / 2 = " + fix(p.y / 2, 2) + "%. Substitute: " + fix(p.m, 2) + " / " + f + ".",
         fix(p.m, 2) + " / " + f + " = " + fix(ans, 2) + ". The answer is " + fix(ans, 2) + "."], p.k, p.j);
    }
  });

  G.add("fi-003", {
    base: { s1: 3, s2: 4 },
    draw: function (r) { var s1 = r.step(1, 5, 0.25); return { s1: s1, s2: s1 + r.step(0.5, 2, 0.25), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var a = 1 + p.s1 / 100, b = 1 + p.s2 / 100, sq = b * b, ratio = sq / a, f = (ratio - 1) * 100;
      var avg = (p.s1 + p.s2) / 2, over = (sq - a) * 100, cum = (sq - 1) * 100;
      return done(
        "The one-year spot rate is " + fix(p.s1, 2) + "% and the two-year spot rate is " + fix(p.s2, 2) +
          "%, both annually compounded. The one-year rate implied one year forward is closest to:",
        [pct(avg, 2), pct(p.s2, 2), pct(f, 2), pct(over, 2), pct(cum, 2)],
        ["This averages the two spot rates, which ignores compounding.",
         "This takes the forward to equal the two-year spot. On an upward sloping curve the forward must exceed it.", "",
         "This subtracts the one-year growth factor from the squared two-year factor, " + tr(sq, 4, 8) + " - " + tr(a, 2, 4) + ", rather than dividing by it.",
         "This is the two-year cumulative return, " + tr(sq, 4, 8) + " - 1, not a rate for the second year."],
        2, [avg, p.s2, f, over, cum],
        ["No arbitrage: two years at the two-year spot must equal one year at the one-year spot then one year at the forward, so (1 + s2)^2 = (1 + s1)(1 + f).",
         "Rearrange for the forward: f = (" + tr(b, 2, 4) + ")^2 / " + tr(a, 2, 4) + " - 1.",
         "(" + tr(b, 2, 4) + ")^2 = " + tr(sq, 4, 8) + ".",
         tr(sq, 4, 8) + " / " + tr(a, 2, 4) + " = " + fix(ratio, 5) + ", so f = " + pct(f, 2) + ". The answer is " + pct(f, 2) + "."], p.k, p.j);
    }
  });

  G.add("fi-004", {
    base: { c: 5, y: 6 },
    draw: function (r) { var c = r.step(3, 7, 0.5); return { c: c, y: c + r.step(0.5, 2, 0.5), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var d = 1 + p.y / 100, d2 = d * d, d3 = d2 * d, c = tr(p.c, 0, 2), cf = tr(100 + p.c, 0, 2);
      var t1 = rd(p.c / d, 3), t2 = rd(p.c / d2, 3), t3 = rd((100 + p.c) / d3, 3);
      var ans = t1 + t2 + t3, m = 2 * p.c - p.y, dm = 1 + m / 100;
      var wrong = p.c / dm + p.c / (dm * dm) + (100 + p.c) / (dm * dm * dm), nop = t1 + t2 + rd(p.c / d3, 3), noc = t1 + t2 + rd(100 / d3, 3);
      return done(
        "A bond with three years to maturity pays an annual coupon of " + fix(p.c, 1) +
          "% on a face value of 100 and is priced to yield " + fix(p.y, 1) + "%. Its price is closest to:",
        [fix(ans, 2), "100.00", fix(wrong, 2), fix(nop, 2), fix(noc, 2)],
        ["", "A bond prices at par only when its coupon equals its yield.",
         "This discounts at " + fix(m, 1) + "%, moving the yield the wrong way from the coupon, which gives a premium price.",
         "This omits the repayment of principal in year 3 and discounts the coupons alone.",
         "This omits the coupon in year 3 and discounts only the principal at maturity."],
        0, [ans, 100, wrong, nop, noc],
        ["Price is the present value of the cash flows at the yield: coupons of " + c + " in years 1 and 2, and " + cf +
           " in year 3, discounted at " + fix(p.y, 1) + "%.",
         "Year 1: " + c + " / " + tr(d, 2, 3) + " = " + fix(t1, 3) + ".",
         "Year 2: " + c + " / " + tr(d, 2, 3) + "^2 = " + c + " / " + fix(d2, 4) + " = " + fix(t2, 3) + ".",
         "Year 3: " + cf + " / " + tr(d, 2, 3) + "^3 = " + cf + " / " + fix(d3, 4) + " = " + fix(t3, 3) + ".",
         "Sum: " + fix(t1, 3) + " + " + fix(t2, 3) + " + " + fix(t3, 3) + " = " + fix(ans, 2) + ". The answer is " + fix(ans, 2) + "."], p.k, p.j);
    }
  });

  G.add("fi-006", {
    base: { y: 6 },
    draw: function (r) { return { y: r.step(3, 9, 0.25), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var a = tr(1 + p.y / 100, 2, 4), root = rd(Math.sqrt(1 + p.y / 100), 5), per = rd(root - 1, 5);
      var ans = 2 * per * 100, wrong = (Math.pow(1 + p.y / 200, 2) - 1) * 100, cc = Math.log(1 + p.y / 100) * 100;
      return done(
        "A bond's yield to maturity is quoted as " + fix(p.y, 2) + "% on an annual-pay basis. Stated on a semiannual bond basis, the yield is closest to:",
        [pct(ans, 2), pct(p.y, 2), pct(wrong, 2), pct(per * 100, 2), pct(cc, 2)],
        ["", "This treats the two conventions as interchangeable, which they are not.",
         "This compounds in the wrong direction, treating " + fix(p.y, 0) + "% as the semiannual bond basis figure and converting it to an annual effective rate.",
         "This is the semiannual periodic rate, not yet doubled to a bond basis yield.",
         "This is the continuously compounded rate, ln(1 + " + tr(p.y / 100, 2, 4) + ")."],
        0, [ans, p.y, wrong, per * 100, cc],
        ["The " + fix(p.y, 2) + "% is an effective annual rate, so find the semiannual periodic rate that compounds to it: (1 + r)^2 = " + a + ".",
         "r = (" + a + ")^0.5 - 1 = " + fix(root, 5) + " - 1 = " + fix(per, 5) + ".",
         "A semiannual bond basis yield is twice the periodic rate: 2 × " + fix(per, 5) + " = " + pct(ans, 2) + ". The answer is " + pct(ans, 2) + "."], p.k, p.j);
    }
  });

  G.add("fi-007", {
    base: { d: 7, c: 60, bp: 100 },
    draw: function (r) { return { d: r.step(4, 10, 0.1), c: r.step(20, 100, 10), bp: r.pick([100, 200]), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var dy = p.bp / 10000, dur = rd(p.d * dy * 100, 2), cv = rd(0.5 * p.c * dy * dy * 100, 2), tot = -dur + cv, nh = -dur + 2 * cv;
      return done(
        "A bond has a modified duration of " + fix(p.d, 1) + " and an annual convexity of " + p.c + ". If its yield rises by " + p.bp +
          " basis points, the estimated percentage change in price, including the convexity adjustment, is closest to:",
        [pct(-dur - cv, 2), pct(-dur, 2), pct(tot, 2), pct(dur + cv, 2), pct(nh, 2)],
        ["This subtracts the convexity adjustment. For a positively convex bond the adjustment is added whichever way yields move.",
         "This is the duration-only estimate, before any convexity adjustment.", "",
         "This is the estimate for a " + p.bp + " bp fall in yield rather than a rise.",
         "This leaves the 0.5 out of the convexity term."],
        2, [-dur - cv, -dur, tot, dur + cv, nh],
        ["Estimate = duration term + convexity term, where duration term = -ModDur × dy and convexity term = 0.5 × Convexity × dy^2.",
         "Convert the yield rise: " + p.bp + " bp = " + tr(dy, 2, 4) + ".",
         "Duration term: -" + fix(p.d, 1) + " × " + tr(dy, 2, 4) + " = " + pct(-dur, 2) + ".",
         "Convexity term: 0.5 × " + p.c + " × (" + tr(dy, 2, 4) + ")^2 = 0.5 × " + p.c + " × " + tr(dy * dy, 4, 8) + " = +" + pct(cv, 2) +
           ", added because convexity helps the holder.",
         "Total: " + pct(-dur, 2) + " + " + pct(cv, 2) + " = " + pct(tot, 2) + ". The answer is " + pct(tot, 2) + "."], p.k, p.j);
    }
  });

  G.add("fi-008", {
    base: { d: 6, mv: 9800000 },
    draw: function (r) { return { d: r.step(3, 9, 0.5), mv: r.step(5000000, 20000000, 200000), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var md = Math.round(p.d * p.mv), ans = md * 0.0001, nd = p.mv * 0.0001;
      return done(
        "A portfolio holds a bond position with a full market value of USD" + fix(p.mv, 0) + " and a modified duration of " + fix(p.d, 1) +
          ". The price value of a basis point for the position is closest to:",
        ["USD" + fix(ans / 10, 0), "USD" + fix(ans, 0), "USD" + fix(ans * 10, 0), "USD" + fix(ans * 100, 0), "USD" + fix(nd, 0)],
        ["This is the effect of a tenth of a basis point, or the money duration scaled by 0.00001.", "",
         "This is the money duration times 0.001, which is the effect of ten basis points rather than one.",
         "This is the money duration times 0.01, which is the effect of a 1% change in yield rather than one basis point.",
         "This applies one basis point to the market value and leaves out the modified duration."],
        1, [ans / 10, ans, ans * 10, ans * 100, nd],
        ["Money duration = modified duration × full market value, because it converts a percentage sensitivity into currency: " +
           fix(p.d, 1) + " × " + fix(p.mv, 0) + " = " + fix(md, 0) + ".",
         "Scale to one basis point, 0.0001: " + fix(md, 0) + " × 0.0001 = " + fix(ans, 0) + ".",
         "The price value of a basis point is USD" + fix(ans, 0) + "."], p.k, p.j);
    }
  });

  G.add("fi-009", {
    base: { s1: 3, c: 4 },
    draw: function (r) { var s1 = r.step(2, 5, 0.25); return { s1: s1, c: s1 + r.step(0.5, 1.5, 0.25), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var a = 1 + p.s1 / 100, c = tr(p.c, 0, 2), fv = tr(100 + p.c, 0, 2);
      var c1 = rd(p.c / a, 3), rem = rd(100 - c1, 3), sq = rd((100 + p.c) / rem, 4), root = rd(Math.sqrt(sq), 4), s2 = (root - 1) * 100;
      var mid = (p.s1 + p.c) / 2, nr = (sq - 1) * 100, sq2 = (100 + p.c) / (100 - p.c), und = (Math.sqrt(sq2) - 1) * 100;
      return done(
        "The one-year spot rate is " + fix(p.s1, 2) + "%. A two-year bond paying an annual coupon of " + fix(p.c, 2) +
          "% trades at par. The two-year spot rate is closest to:",
        [pct(mid, 2), pct(p.c, 2), pct(s2, 2), pct(nr, 2), pct(und, 2)],
        ["This interpolates between the one-year spot and the par rate rather than solving for the spot.",
         "This is the par rate, which equals the spot rate only for a single-cash-flow instrument.", "",
         "This stops at (1 + s2)^2 = " + fix(sq, 4) + " and subtracts 1 without taking the square root.",
         "This leaves the first coupon undiscounted, so the remaining value is 100 - " + c + " rather than 100 - " + fix(c1, 3) + "."],
        2, [mid, p.c, s2, nr, und],
        ["Price the par bond off spot rates: 100 = " + c + " / (1 + s1) + " + fv + " / (1 + s2)^2, with s1 = " + fix(p.s1, 2) + "%.",
         "First coupon: " + c + " / " + tr(a, 2, 4) + " = " + fix(c1, 3) + ".",
         "Remaining value to be explained by the final cash flow: 100 - " + fix(c1, 3) + " = " + fix(rem, 3) + ".",
         "(1 + s2)^2 = " + fv + " / " + fix(rem, 3) + " = " + fix(sq, 4) + ".",
         "1 + s2 = sqrt(" + fix(sq, 4) + ") = " + fix(root, 4) + ", so s2 = " + pct(s2, 2) + ". The answer is " + pct(s2, 2) + "."], p.k, p.j);
    }
  });

  G.add("fi-013", {
    base: { pd: 2, lgd: 40, e: 10 },
    draw: function (r) { return { pd: r.step(1, 5, 0.5), lgd: r.step(55, 70, 5), e: r.step(5, 50, 5), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var pd = p.pd / 100, lgd = p.lgd / 100, E = p.e * 1000000, ans = Math.round(pd * lgd * E), a = Math.round(pd * E), b = Math.round(lgd * E), tw = Math.round(pd * (1 - lgd) * E), dp = Math.round(ans / 10);
      return done(
        "An analyst estimates a " + fix(p.pd, 1) + "% probability of default over the next year on a USD" + p.e + "m exposure, with an expected loss given default of " +
          fix(p.lgd, 0) + "%. The expected credit loss for the year is closest to:",
        ["USD" + fix(ans, 0), "USD" + fix(a, 0), "USD" + fix(b, 0), "USD" + fix(tw, 0), "USD" + fix(dp, 0)],
        ["", "This applies the probability of default to the full exposure and ignores recovery.",
         "This applies loss given default to the exposure without weighting by the probability of default.",
         "This treats the " + fix(p.lgd, 0) + "% as the recovery rate, applying a loss of " + fix(100 - p.lgd, 0) + "%.",
         "This converts the " + fix(p.pd, 1) + "% probability of default to " + tr(pd / 10, 3, 5) + " rather than " + tr(pd, 2, 4) + "."],
        0, [ans, a, b, tw, dp],
        ["Expected credit loss = probability of default × loss given default × exposure.",
         "Substitute: " + tr(pd, 2, 4) + " × " + tr(lgd, 2, 4) + " × " + fix(E, 0) + ".",
         tr(pd, 2, 4) + " × " + tr(lgd, 2, 4) + " = " + tr(pd * lgd, 3, 8) + ", and " + tr(pd * lgd, 3, 8) + " × " + fix(E, 0) + " = " + fix(ans, 0) +
           ". The answer is USD" + fix(ans, 0) + "."], p.k, p.j);
    }
  });

  G.add("fi-018", {
    base: { c: 1.5, i: 3 },
    draw: function (r) { return { c: r.step(1, 3, 0.5), i: r.int(1, 6), k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var P = 1000 + 10 * p.i, ans = P * p.c / 100, un = 1000 * p.c / 100, sum = (p.c + p.i) * 10, cmp = ((1 + p.c / 100) * (1 + p.i / 100) - 1) * 1000, dfl = 1000 / (1 + p.i / 100) * p.c / 100;
      return done(
        "An inflation-linked bond has a par value of 1,000, indexed to a price index, and pays a real coupon of " + fix(p.c, 1) +
          "% a year. Over the first year the index rises " + fix(p.i, 1) + "%. The coupon paid at the end of that year is closest to:",
        [fix(un, 2), fix(ans, 2), fix(sum, 2), fix(cmp, 2), fix(dfl, 2)],
        ["This applies the coupon to the unindexed par value, which is what a conventional bond would pay.", "",
         "This adds the " + fix(p.i, 1) + "% inflation rate to the " + fix(p.c, 1) + "% real coupon rate and applies the sum to unindexed par, " +
           fix(p.c + p.i, 1) + "% × 1,000.",
         "This compounds the coupon rate and the inflation rate, (1 + " + tr(p.c / 100, 3, 4) + ") × (1 + " + tr(p.i / 100, 2, 3) + ") - 1, and applies it to unindexed par.",
         "This divides par by the index ratio, 1,000 / " + tr(1 + p.i / 100, 2, 3) + ", rather than multiplying."],
        1, [un, ans, sum, cmp, dfl],
        ["Index the principal first, because the real coupon rate applies to the inflation-adjusted principal: 1,000 × " + tr(1 + p.i / 100, 2, 3) + " = " + fix(P, 0) + ".",
         "Apply the real coupon rate: " + fix(P, 0) + " × " + tr(p.c / 100, 3, 4) + " = " + fix(ans, 2) + ". The answer is " + fix(ans, 2) + "."], p.k, p.j);
    }
  });

  G.add("fi-021", {
    base: { r: 4, days: 90 },
    draw: function (r) { var q, dd; do { q = r.step(2, 6, 0.25); dd = r.pick([30, 60, 90, 120, 180]); } while (q * dd < 360); return { r: q, days: dd, k: r.int(0, 2), j: r.int(0, 5) }; },
    make: function (p) {
      var disc = rd(p.r * p.days / 360, 2), ans = 100 - disc, full = 100 - p.r, up = 100 + disc, yr = 100 / (1 + p.r / 100), ao = 100 / (1 + p.r / 100 * p.days / 360);
      return done(
        "A " + p.days + "-day Treasury bill with a face value of 100 is quoted at a discount rate of " + fix(p.r, 2) + "% on a 360-day basis. Its purchase price is closest to:",
        [fix(full, 2), fix(ans, 2), fix(up, 2), fix(yr, 2), fix(ao, 2)],
        ["This applies the " + fix(p.r, 2) + "% for a full year rather than for the " + p.days + " days the bill runs.", "",
         "This adds the discount to face rather than deducting it.",
         "This divides face by 1 plus the " + fix(p.r, 2) + "% for a full year, ignoring the " + p.days + " days.",
         "This treats the " + fix(p.r, 2) + "% as an add-on yield, 100 / (1 + " + tr(p.r / 100, 2, 4) + " × " + p.days + "/360), rather than a discount rate."],
        1, [full, ans, up, yr, ao],
        ["Bank discount basis: discount = face × discount rate × days / 360.",
         "Substitute: 100 × " + tr(p.r / 100, 2, 4) + " × " + p.days + "/360 = " + fix(disc, 2) + ".",
         "Price = face - discount = 100 - " + fix(disc, 2) + " = " + fix(ans, 2) + ". The answer is " + fix(ans, 2) + "."], p.k, p.j);
    }
  });

  function dist(v) { return v.map(function (x) { return x.toFixed(1); }).filter(function (s, i, a) { return a.indexOf(s) === i; }).length === v.length; }

  G.add("fi-026", {
    base: { e: 90, da: 30, i: 15, ii: 3, pr: 15 },
    draw: function (r) {
      var p;
      do {
        var i = r.step(5, 60, 1);
        p = { e: r.step(40, 400, 5), da: r.step(10, 120, 5), i: i, ii: r.int(1, Math.max(1, Math.floor(i * 0.4))), pr: r.step(5, 80, 5) };
      } while (!(p.da < p.e * 0.6 && p.e / p.i >= 2 && p.e / p.i <= 15 && dist([p.e / (p.i + p.pr), (p.e - p.da) / p.i, p.e / p.i, (p.e + p.da) / p.i, p.e / (p.i - p.ii)])));
      p.k = r.int(0, 2); p.j = r.int(0, 5);
      return p;
    },
    make: function (p) {
      var ans = p.e / p.i, ebit = p.e - p.da, eb = ebit / p.i, ds = p.e / (p.i + p.pr), ad = (p.e + p.da) / p.i, net = p.e / (p.i - p.ii), x = function (v) { return fix(v, 1) + "x"; };
      return done(
        "An issuer reports EBITDA of USD" + p.e + " million, depreciation and amortisation of USD" + p.da + " million, interest expense of USD" + p.i +
          " million, interest income of USD" + p.ii + " million and scheduled principal repayments of USD" + p.pr + " million. Its EBITDA interest coverage ratio is closest to:",
        [x(ds), x(eb), x(ans), x(net), x(ad)],
        ["This divides EBITDA by interest plus principal, " + p.e + " / (" + p.i + " + " + p.pr + ").",
         "This uses EBIT, " + p.e + " - " + p.da + " = " + ebit + ", so " + ebit + " / " + p.i + " = " + x(eb) + ".", "",
         "This divides EBITDA by interest expense net of interest income, " + p.e + " / (" + p.i + " - " + p.ii + ").",
         "This adds depreciation and amortisation to EBITDA, " + p.e + " + " + p.da + ", before dividing by interest."],
        2, [ds, eb, ans, net, ad],
        ["EBITDA interest coverage = EBITDA / interest expense.",
         p.e + " / " + p.i + " = " + x(ans) + "."], p.k, p.j);
    }
  });

  G.add("fi-027", {
    base: { s: 70, m: 20, b: 10, l: 15 },
    draw: function (r) {
      var p;
      do {
        var m = r.step(10, 30, 5), b = r.step(4, 15, 1);
        p = { s: r.step(50, 85, 5), m: m, b: b, l: b + r.step(1, m, 1) };
      } while (!(p.l < p.m && dist([p.l / (p.s + p.m + p.b) * 100, (p.l - p.b) / p.m * 100, (p.l - p.b) / (p.s + p.m + p.b) * 100, p.l / p.m * 100, (p.l - p.b) / (p.m + p.b) * 100, (p.l - p.b) / p.l * 100])));
      p.k = r.int(0, 2); p.j = r.int(0, 5);
      return p;
    },
    make: function (p) {
      var t = p.s + p.m + p.b, hit = p.l - p.b, ans = hit / p.m * 100, pro = p.l / t * 100, all = hit / t * 100, ig = p.l / p.m * 100, sh = hit / p.l * 100, cb = hit / (p.m + p.b) * 100;
      return done(
        "An asset-backed security has a senior tranche of USD" + p.s + " million, a mezzanine tranche of USD" + p.m + " million and a subordinated tranche of USD" + p.b +
          " million. The collateral pool suffers losses of USD" + p.l + " million. The loss to the mezzanine tranche as a percentage of its par value is closest to:",
        [pct(pro, 1), pct(ans, 1), pct(all, 1), pct(ig, 1), pct(cb, 1), pct(sh, 1)],
        ["This shares the losses pro rata across all tranches, " + p.l + " / " + t + ", which ignores subordination.", "",
         "This measures the USD" + hit + " million mezzanine loss against the whole deal, " + hit + " / " + t + ", rather than against the mezzanine tranche.",
         "This charges the whole USD" + p.l + " million to the mezzanine tranche, " + p.l + " / " + p.m + ", ignoring the first loss taken by the subordinated tranche.",
         "This measures the USD" + hit + " million mezzanine loss against the mezzanine and subordinated tranches together, " + hit + " / " + (p.m + p.b) + ".",
         "This expresses the USD" + hit + " million mezzanine loss as a share of the USD" + p.l + " million pool loss, " + hit + " / " + p.l + "."],
        1, [pro, ans, all, ig, cb, sh],
        ["Losses are absorbed from the bottom of the structure up, so the subordinated tranche takes the first USD" + p.b + " million.",
         "The remaining " + p.l + " - " + p.b + " = USD" + hit + " million falls on the mezzanine tranche.",
         "Loss to the mezzanine tranche = " + hit + " / " + p.m + " = " + pct(ans, 1) + "."], p.k, p.j);
    }
  });
})();
