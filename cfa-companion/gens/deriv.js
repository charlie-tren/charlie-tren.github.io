(function () {
  var G = CFA_GEN, fix = G.fix;

  function tr(x, min, max) {
    var p = x.toFixed(max).split("."), f = (p[1] || "").replace(/0+$/, "");
    while (f.length < min) f += "0";
    return f.length ? p[0] + "." + f : p[0];
  }
  function rd(x, dp) { return Number(x.toFixed(dp)); }
  function usd(x, dp) { return (x < 0 ? "negative USD" : "USD") + fix(Math.abs(x), dp == null ? 2 : dp); }
  function done(stem, ch, di, ai, vals, sol, k) {
    if (ch.length > 3) {
      var ix = G.keep([ai].concat(ch.map(function (c, i) { return i; }).filter(function (i) { return i !== ai; })), k);
      ch = ix.map(function (i) { return ch[i]; }); di = ix.map(function (i) { return di[i]; });
      vals = ix.map(function (i) { return vals[i]; }); ai = 0;
    }
    var o = G.order(ch, di, ai, function (i) { return vals[i]; });
    return { stem: stem, choices: o.choices, answer: o.answer, distractors: o.distractors, solution: sol };
  }

  G.add("dv-001", {
    base: { c: 8, x: 100, r: 4 },
    draw: function (r) {
      for (;;) {
        var x = r.pick([50, 60, 80, 100, 120]), k = r.step(2, 6, 0.5), c = r.step(0.5, x * 0.12, 0.25);
        if (c - x + rd(x / (1 + k / 100), 2) >= 0.5) return { c: c, x: x, r: k, k: r.pick([0, 5, 1]) };
      }
    },
    make: function (p) {
      var pv = rd(p.x / (1 + p.r / 100), 2), ans = p.c - p.x + pv, up = p.c + p.x - pv, neg = p.c - p.x - pv, nopv = p.c - p.x, f = tr(1 + p.r / 100, 2, 3);
      return done(
        "A European call on a non-dividend-paying share with a strike of USD" + p.x + " and one year to expiry trades at USD" + fix(p.c, 2) +
          ". The share trades at USD" + p.x + " and the one-year risk-free rate is " + fix(p.r, 1) + "%. The price of the European put with the same strike and expiry is closest to:",
        [usd(ans), usd(p.c), usd(up), usd(neg), usd(nopv)],
        ["", "This assumes the put and call must be equal at the money. They are equal only when the strike carries no time value of money, that is at a zero interest rate.",
         "This adds the present value discount rather than subtracting it, " + fix(p.c, 2) + " + " + fix(p.x, 2) + " - " + fix(pv, 2) + ".",
         "This deducts the present value of the strike rather than adding it, " + fix(p.c, 2) + " - " + fix(p.x, 2) + " - " + fix(pv, 2) + ".",
         "This omits the present value of the strike, " + fix(p.c, 2) + " - " + fix(p.x, 2) + "."],
        0, [ans, p.c, up, neg, nopv],
        ["Put-call parity: C - P = S - X / (1 + r)^T, so P = C - S + X / (1 + r)^T.",
         "Present value of the strike: " + p.x + " / " + f + " = " + fix(pv, 2) + ".",
         "P = " + fix(p.c, 2) + " - " + fix(p.x, 2) + " + " + fix(pv, 2) + " = " + fix(ans, 2) + ". The answer is " + usd(ans) + "."], p.k);
    }
  });

  G.add("dv-002", {
    base: { s: 1500, r: 5 },
    draw: function (r) {
      for (;;) {
        var s = r.step(400, 3000, 200), k = r.step(2, 6, 0.5);
        if (s * k * k / (1e4 - 100 * k) >= 1.5) return { s: s, r: k, k: r.pick([0, 5, 1]) };
      }
    },
    make: function (p) {
      var f = tr(1 + p.r / 100, 2, 3), ans = p.s * (1 + p.r / 100), low = p.s / (1 + p.r / 100), two = p.s * Math.pow(1 + p.r / 100, 2), up = p.s / (1 - p.r / 100), g = tr(1 - p.r / 100, 2, 3);
      return done(
        "An asset with no storage cost, no convenience yield and no cash flows trades at USD" + fix(p.s, 0) + ". The one-year risk-free rate is " + fix(p.r, 1) +
          "%. The no-arbitrage one-year forward price is closest to:",
        [usd(low, 0), usd(p.s, 0), usd(ans, 0), usd(two, 0), usd(up, 0)],
        ["This discounts the spot, " + fix(p.s, 0) + " / " + f + ", rather than compounding it.",
         "The forward equals the spot only at a zero interest rate, or where a convenience yield exactly offsets the financing cost.", "",
         "This compounds the spot over two years, " + fix(p.s, 0) + " × " + f + "^2.",
         "This divides the spot by one minus the rate, " + fix(p.s, 0) + " / " + g + "."],
        2, [low, p.s, ans, two, up],
        ["With no carry costs or benefits, the no-arbitrage forward price = spot × (1 + r)^T.",
         "Substitute: " + fix(p.s, 0) + " × " + f + ".",
         fix(p.s, 0) + " × " + f + " = " + fix(ans, 0) + ". The answer is " + usd(ans, 0) + "."], p.k);
    }
  });

  G.add("dv-004", {
    base: { k: 50, s: 56, prem: 8 },
    draw: function (r) {
      var k = r.step(20, 100, 5), iv = r.int(2, 12);
      return { k: k, s: k + iv, prem: iv + r.step(0.5, iv - 0.5, 0.25), z: r.pick([0, 5, 1]) };
    },
    make: function (p) {
      var iv = p.s - p.k, tv = p.prem - iv, nk = p.prem - p.s;
      return done(
        "A call option with a strike of USD" + p.k + " trades at a premium of USD" + fix(p.prem, 2) + " when the underlying share is at USD" + p.s +
          ". The time value of the option is closest to:",
        ["USD" + fix(tv, 2), "USD" + fix(iv, 2), "USD" + fix(p.prem, 2), "negative USD" + fix(tv, 2), usd(nk)],
        ["", "This is the intrinsic value rather than the time value.",
         "This is the whole premium, which would be time value only for an option with no intrinsic value.",
         "This has the sign reversed, intrinsic value less premium, " + fix(iv, 2) + " - " + fix(p.prem, 2) + ".",
         "This deducts the share price from the premium, " + fix(p.prem, 2) + " - " + p.s + ", rather than the intrinsic value."],
        0, [tv, iv, p.prem, -tv, nk],
        ["Intrinsic value of a call = max(spot - strike, 0) = " + p.s + " - " + p.k + " = " + fix(iv, 2) + ".",
         "Time value = premium - intrinsic value, because the premium has only those two components.",
         fix(p.prem, 2) + " - " + fix(iv, 2) + " = " + fix(tv, 2) + ". The answer is USD" + fix(tv, 2) + "."], p.z);
    }
  });

  G.add("dv-005", {
    base: { k: 40, prem: 3 },
    draw: function (r) {
      var k = r.step(20, 100, 5);
      return { k: k, prem: r.step(1, Math.floor(k * 0.12 * 2) / 2, 0.5), z: r.pick([0, 5, 1]) };
    },
    make: function (p) {
      var be = p.k - p.prem, up = p.k + p.prem, twice = p.prem;
      return done(
        "An investor buys a put with a strike of USD" + p.k + " for a premium of USD" + fix(p.prem, 2) +
          ". Ignoring transaction costs, the share price at expiry at which the position breaks even is closest to:",
        ["USD" + fix(be, 2), "USD" + fix(p.k, 2), "USD" + fix(up, 2), "USD" + fix(twice, 2), usd(-be)],
        ["", "At the strike the put expires worthless and the investor has lost the full premium.",
         "This adds the premium to the strike, which is the breakeven on a long call rather than a long put.",
         "This is the premium, the maximum loss on the position, rather than a share price.",
         "This has the sign reversed, premium less strike, " + fix(p.prem, 2) + " - " + p.k + "."],
        0, [be, p.k, up, twice, -be],
        ["A long put pays max(strike - spot at expiry, 0) and costs the premium, so profit = " + p.k + " - S - " + fix(p.prem, 2) + ".",
         "Set profit to zero: " + p.k + " - S - " + fix(p.prem, 2) + " = 0.",
         "S = " + p.k + " - " + fix(p.prem, 2) + " = " + fix(be, 2) + ". The answer is USD" + fix(be, 2) + "."], p.z);
    }
  });
})();
