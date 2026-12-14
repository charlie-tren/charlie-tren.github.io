/* Alternative investments generators. */
(function () {
  var G = CFA_GEN, fix = G.fix;
  function val(c) { return Number((c.match(/-?[0-9,]*\.?[0-9]+/) || ["NaN"])[0].replace(/,/g, "")); }
  function asc(c) { return c[0] < c[1] && c[1] < c[2]; }
  function near(x, k) { return Math.abs(x * k - Math.round(x * k)) < 1e-7; }
  function build(stem, items, solution, k) {
    items = G.keep(items, k);
    var ch = items.map(function (i) { return i[0]; });
    var ds = items.map(function (i, k) { return k === 0 ? "" : i[1]; });
    var o = G.order(ch, ds, 0, function (i) { return val(ch[i]); });
    return { stem: stem, choices: o.choices, answer: o.answer, distractors: o.distractors, solution: solution };
  }
  function reg(id, base, gen, make, ok) {
    G.add(id, {
      base: base,
      draw: function (r) {
        var p, n = 0;
        do {
          p = gen(r); n++;
          if (n > 20000) throw new Error(id + ": no valid draw");
        } while (!((!ok || ok(p)) && asc(make(p).choices.map(val))));
        return p;
      },
      make: make
    });
  }
  function tr(x, min, max) {
    max = max == null ? 4 : max;
    var d = (String(Number(x.toFixed(max))).split(".")[1] || "").length;
    return fix(x, Math.max(min || 0, d));
  }
  function m1(x) { return fix(x, 1); }

  /* al-001 hedge fund fee structure */
  reg("al-001", { g: 20, mf: 2, inc: 20 },
    function (r) { return { g: r.step(10, 30, 1), mf: r.step(1, 2.5, 0.5), inc: r.pick([10, 15, 20, 25]), k: r.pick([2, 3, 0]) }; },
    function (p) {
      var G0 = p.g, mf = p.mf, net = G0 - mf, i = p.inc / 100, fee = i * net, tot = mf + fee, keep = G0 - tot;
      var mfe = mf * (100 + G0) / 100, ke = G0 - mfe - i * (G0 - mfe);
      return build(
        "A fund begins the year with USD100 million and earns a " + tr(G0, 0) + "% gross return. It charges a " + tr(mf, 0) + "% management fee on beginning-of-period assets and a " + p.inc +
        "% incentive fee calculated on the return net of the management fee. There is no hurdle rate. The investor's net return for the year is closest to:",
        [[fix(keep, 1) + "%", ""],
         [fix(G0 - mf - i * G0, 1) + "%", "This charges the incentive fee on the gross gain, " + p.inc + "% of " + fix(G0, 1) + " = " + fix(i * G0, 1) + ", giving total fees of " + fix(mf + i * G0, 1) + ". The question specifies the fee is net of the management fee."],
         [fix(G0 - i * G0, 1) + "%", "This omits the management fee, so the incentive fee is " + p.inc + "% of the full " + fix(G0, 1) + " gain: " + fix(G0, 1) + " - " + fix(i * G0, 1) + " = " + fix(G0 - i * G0, 1) + "."],
         [fix(G0 - mf, 1) + "%", "This deducts only the management fee, " + fix(G0, 1) + " - " + fix(mf, 1) + ", and omits the incentive fee."],
         [fix(ke, 1) + "%", "This charges the management fee on end-of-period assets, " + tr(mf, 0) + "% × " + fix(100 + G0, 1) + " = USD" + fix(mfe, 2) + "m, rather than on beginning-of-period assets."]],
        ["Management fee on beginning assets: " + tr(mf, 0) + "% × 100 = USD" + fix(mf, 1) + "m.",
         "Gross gain: " + tr(G0, 0) + "% × 100 = USD" + fix(G0, 1) + "m. Gain net of the management fee: " + fix(G0, 1) + " - " + fix(mf, 1) + " = USD" + fix(net, 1) + "m.",
         "Incentive fee is charged on the net gain, with no hurdle: " + p.inc + "% × " + fix(net, 1) + " = USD" + fix(fee, 1) + "m.",
         "Total fees = " + fix(mf, 1) + " + " + fix(fee, 1) + " = USD" + fix(tot, 1) + "m, so the investor keeps " + fix(G0, 1) + " - " + fix(tot, 1) + " = USD" + fix(keep, 1) + "m.",
         "Net return = " + fix(keep, 1) + " / 100 = " + fix(keep, 1) + "%."], p.k);
    },
    function (p) {
      var i = p.inc / 100;
      return [p.g * i, (p.g - p.mf) * i, (p.g - p.mf) * i + p.mf, p.g - p.mf - (p.g - p.mf) * i, p.g - p.mf - i * p.g, p.g - i * p.g].every(function (x) { return near(x, 10); }) && p.mf * p.g * (1 - i) / 100 >= 0.15;
    });

  /* al-002 direct capitalisation */
  reg("al-002", { noi: 1.80, cap: 6.5 },
    function (r) { return { noi: r.step(1.0, 4.0, 0.05), cap: r.step(4.5, 9, 0.5), k: r.pick([1, 4, 0]) }; },
    function (p) {
      var v = p.noi / (p.cap / 100), vr = Number(v.toFixed(1));
      return build(
        "An office building generates net operating income of USD" + fix(p.noi, 2) + " million a year. Comparable transactions imply a capitalisation rate of " + fix(p.cap, 1) +
        "%. Using direct capitalisation, the value of the building is closest to:",
        [["USD" + m1(vr) + " million", ""],
         ["USD" + m1(p.noi * p.cap) + " million", "This multiplies rather than divides, " + fix(p.noi, 2) + " × " + fix(p.cap, 1) + "."],
         ["USD" + m1(vr * 10) + " million", "This divides by " + tr(p.cap / 1000, 4) + " rather than " + tr(p.cap / 100, 3) + ", a decimal place error of one order of magnitude."],
         ["USD" + m1(p.noi / (1 + p.cap / 100)) + " million", "This divides by one plus the capitalisation rate, " + fix(p.noi, 2) + " / " + tr(1 + p.cap / 100, 3) + "."],
         ["USD" + m1(p.noi * (1 + p.cap / 100) / (p.cap / 100)) + " million", "This grows the income by the capitalisation rate first, as if it were a dividend growth rate: " + fix(p.noi, 2) + " × " + tr(1 + p.cap / 100, 3) + " / " + tr(p.cap / 100, 3) + "."]],
        ["Direct capitalisation values income-producing property as net operating income over the capitalisation rate: V = NOI / cap rate.",
         "Substitute: " + fix(p.noi, 2) + " / " + tr(p.cap / 100, 3) + " = USD" + m1(vr) + " million."], p.k);
    },
    function (p) { var v = p.noi / (p.cap / 100); return v >= 10 && v < 99.95 && p.noi * p.cap >= 10; });

  /* al-004 high water mark */
  reg("al-004", { peak: 100, drop: 20, rise: 5, inc: 20, mf: 2 },
    function (r) { return { peak: r.step(80, 150, 10), drop: r.step(10, 30, 5), rise: r.step(2, 12, 1), inc: r.pick([10, 20, 25]), mf: r.pick([1, 2]), k: r.pick([4, 1, 0]) }; },
    function (p) {
      var tro = p.peak - p.drop, fin = p.peak + p.rise, i = p.inc / 100, mg = p.mf * tro / 100, net = fin - mg - p.peak, fee = i * net;
      var gross = i * p.rise, rec = i * (fin - mg - tro);
      return build(
        "A fund has a high water mark of " + p.peak + " per unit. It charges a " + p.mf + "% management fee on beginning-of-year net asset value per unit and a " + p.inc +
        "% incentive fee, calculated on the gain above the high water mark net of the management fee. Net asset value per unit, before fees, falls from " + p.peak + " to " + tro +
        " in the first year, then rises to " + fin + " in the second. The total of management and incentive fees charged in the second year is closest to:",
        [[fix(mg + fee, 2) + " per unit", ""],
         [fix(fee, 2) + " per unit", "This is the incentive fee alone, " + p.inc + "% × " + fix(net, 2) + ", and leaves out the management fee."],
         [fix(mg + gross, 2) + " per unit", "This charges the incentive fee on the gain before the management fee, " + p.inc + "% × " + fix(p.rise, 2) + "."],
         [fix(mg, 2) + " per unit", "This is the management fee alone, " + p.mf + "% × " + tro + ", with no incentive fee."],
         [fix(mg + rec, 2) + " per unit", "This charges the incentive fee on the recovery from " + tro + ", " + p.inc + "% × (" + fin + " - " + fix(mg, 2) + " - " + tro + ")."]],
        ["The management fee is charged on beginning-of-year NAV per unit, " + tro + ": " + p.mf + "% × " + tro + " = " + fix(mg, 2) + " per unit.",
         "A high water mark means the incentive fee applies only to gains above the previous peak of " + p.peak + ". Net of the management fee, the gain is " + fin + " - " + fix(mg, 2) + " - " + p.peak + " = " + fix(net, 2) + ".",
         "Incentive fee = " + p.inc + "% × " + fix(net, 2) + " = " + fix(fee, 2) + " per unit.",
         "Total fees = " + fix(mg, 2) + " + " + fix(fee, 2) + " = " + fix(mg + fee, 2) + " per unit."], p.k);
    },
    function (p) {
      var tro = p.peak - p.drop, mg = p.mf * tro / 100, i = p.inc / 100, net = p.rise - mg;
      var v = [mg + i * net, i * net, mg + i * p.rise, mg, mg + i * (p.rise + p.drop - mg)];
      return net >= 1 && v.every(function (x) { return near(x, 100); }) && v.every(function (x, a) { return v.every(function (y, b) { return a === b || Math.abs(x - y) >= 0.05; }); });
    });

  /* al-008 committed and drawn capital */
  reg("al-008", { c: 20, called: 12, dist: 5 },
    function (r) { var c = r.step(10, 100, 5); return { c: c, called: r.int(Math.ceil(c * 0.3), Math.ceil(c * 0.5) - 1), dist: r.int(2, Math.floor(c * 0.4)), k: r.pick([1, 4, 0]) }; },
    function (p) {
      var un = p.c - p.called;
      return build(
        "An investor commits USD" + p.c + " million to a private equity fund. Three years in, the fund has called USD" + p.called + " million and distributed USD" + p.dist +
        " million. The investor's remaining unfunded commitment is closest to:",
        [["USD" + un + " million", ""],
         ["USD" + (un - p.dist) + " million", "This nets the distributions against the commitment, which confuses cash returned with capital still owed."],
         ["USD" + (un + p.dist) + " million", "This adds the distributions back to the unfunded amount."],
         ["USD" + p.called + " million", "This is the capital already called rather than the amount still to be called."],
         ["USD" + (p.c - p.dist) + " million", "This deducts only the distributions from the commitment, " + p.c + " - " + p.dist + ", and ignores the capital called."]],
        ["Unfunded commitment is the commitment less capital called to date, because only called capital has been paid in: " + p.c + " - " + p.called + " = USD" + un + " million.",
         "Distributions of USD" + p.dist + " million do not restore the commitment, so they are ignored.",
         "The investor must keep USD" + un + " million available for future capital calls."], p.k);
    },
    function (p) { return p.c - p.called - p.dist >= 2 && p.called > p.dist; });

  /* al-009 net operating income */
  reg("al-009", { gri: 3.0, vac: 0.2, opx: 0.9, int: 0.6, dep: 0.4 },
    function (r) { return { gri: r.step(2, 8, 0.5), vac: r.step(0.1, 0.5, 0.1), opx: r.step(0.5, 2, 0.1), int: r.step(0.2, 1, 0.1), dep: r.step(0.2, 0.8, 0.1), k: r.pick([0, 5, 1]) }; },
    function (p) {
      var egi = Number((p.gri - p.vac).toFixed(1)), noi = Number((egi - p.opx).toFixed(1));
      return build(
        "A property generates gross rental income of USD" + fix(p.gri, 1) + "m, with vacancy losses of USD" + fix(p.vac, 1) + "m, operating expenses of USD" + fix(p.opx, 1) +
        "m, interest on the mortgage of USD" + fix(p.int, 1) + "m and depreciation of USD" + fix(p.dep, 1) + "m. Net operating income is closest to:",
        [["USD" + fix(noi, 1) + "m", ""],
         ["USD" + fix(noi - p.int - p.dep, 1) + "m", "This deducts interest and depreciation as well, which is closer to a taxable income figure than to net operating income."],
         ["USD" + fix(noi - p.int, 1) + "m", "This deducts the interest but not depreciation."],
         ["USD" + fix(egi, 1) + "m", "This stops at effective gross income, " + fix(p.gri, 1) + " - " + fix(p.vac, 1) + ", and omits the operating expenses."],
         ["USD" + fix(p.gri - p.opx, 1) + "m", "This omits the vacancy loss, " + fix(p.gri, 1) + " - " + fix(p.opx, 1) + "."]],
        ["Net operating income is income after vacancy and operating expenses, before financing and depreciation, so interest and depreciation are excluded.",
         "Effective gross income = " + fix(p.gri, 1) + " - " + fix(p.vac, 1) + " = USD" + fix(egi, 1) + "m.",
         "NOI = " + fix(egi, 1) + " - " + fix(p.opx, 1) + " = USD" + fix(noi, 1) + "m."], p.k);
    },
    function (p) { return p.gri - p.vac - p.opx - p.int - p.dep >= 0.3 && p.vac !== p.opx; });
})();
