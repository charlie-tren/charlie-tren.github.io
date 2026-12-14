/* Checks every generator in gens/*.js.

     node tools/test_gens.js            all generators
     node tools/test_gens.js fi-004     one

   make(base) must rebuild the bank question exactly, and 3,000 draws must give
   three distinct ascending figures, the right shape and no NaN or undefined. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const ctx = { Math, Number, String, JSON };
ctx.window = ctx;   // in a browser the global is window, so a bare CFA_GEN works
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "bank.js"), "utf8"), ctx);
const dir = path.join(ROOT, "gens");
const files = fs.readdirSync(dir).filter(f => f.endsWith(".js")).sort();
for (const f of files) vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), ctx, { filename: f });

const bank = {};
for (const qs of Object.values(ctx.window.BANK.topics)) for (const q of qs) bank[q.id] = q;
const gens = ctx.window.CFA_GEN.all;
const only = process.argv[2];
const FIELDS = ["stem", "choices", "answer", "distractors", "solution"];
const DASHES = [String.fromCharCode(0x2013), String.fromCharCode(0x2014)];
const BAD = ["NaN", "Infinity", "undefined", "null"].concat(DASHES);
const NUM = /-?[0-9,]*\.?[0-9]+/;

function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const value = c => (/^negative/.test(c) ? -1 : 1) * Number((c.match(NUM) || ["NaN"])[0].replace(/,/g, ""));

let fails = 0;
const total = [0, 0, 0];
function fail(id, msg) { fails += 1; console.log("FAIL  " + id + ": " + msg); }

for (const id of Object.keys(gens).sort()) {
  if (only && id !== only) continue;
  const g = gens[id], q = bank[id];
  if (!q) { fail(id, "no such question in the bank"); continue; }
  if (!q.calc) { fail(id, "question is not a calculation"); continue; }
  const b = g.make(g.base);
  for (const k of FIELDS) {
    if (JSON.stringify(b[k]) !== JSON.stringify(q[k])) {
      fail(id, "make(base)." + k + " differs\n   bank: " + JSON.stringify(q[k]) + "\n   gen:  " + JSON.stringify(b[k]));
    }
  }
  const r = ctx.window.CFA_GEN.rng(mulberry(7));
  const stems = new Set();
  const slot = [0, 0, 0];
  let bad = 0;
  for (let i = 0; i < 3000 && bad < 3; i++) {
    const p = g.draw(r);
    const v = g.make(p);
    const why = [];
    const text = JSON.stringify(v);
    const hit = BAD.find(t => text.includes(t));
    if (hit) why.push("bad token " + JSON.stringify(hit));
    if (!Array.isArray(v.choices) || v.choices.length !== 3) why.push("not three choices");
    else {
      if (new Set(v.choices).size !== 3) why.push("duplicate choices " + JSON.stringify(v.choices));
      const vals = v.choices.map(value);
      if (vals.some(Number.isNaN)) why.push("a choice with no figure");
      else if (!(vals[0] < vals[1] && vals[1] < vals[2])) why.push("not strictly ascending " + JSON.stringify(v.choices));
    }
    if (![0, 1, 2].includes(v.answer)) why.push("answer " + v.answer);
    else if (v.distractors[v.answer] !== "" || v.distractors.filter(d => d).length !== 2) why.push("distractors misaligned");
    if (!Array.isArray(v.solution) || v.solution.length < 2) why.push("solution is not a list of steps");
    if (why.length) { bad += 1; fail(id, "draw " + JSON.stringify(p) + ": " + why.join("; ")); }
    stems.add(v.stem);
    slot[v.answer] += 1;
  }
  if (stems.size < 20) fail(id, "only " + stems.size + " distinct stems in 3,000 draws");
  // A repeat must not give the answer away by its position.
  if (Math.max(...slot) > 0.45 * 3000) fail(id, "answer slots A/B/C over 3,000 draws " + JSON.stringify(slot));
  slot.forEach((n, i) => { total[i] += n; });
}

// Across the whole bank, no slot may be the safe guess on a repeat.
const all = total[0] + total[1] + total[2];
if (!only && all && Math.max(...total) > 0.38 * all) fail("all", "answer slots A/B/C across generators " + JSON.stringify(total));

const calc = Object.values(bank).filter(q => q.calc).map(q => q.id);
const missing = calc.filter(id => !gens[id]);
console.log(`${Object.keys(gens).length} generators, ${calc.length} calculations, ${missing.length} without one` +
            (missing.length ? ": " + missing.join(" ") : ""));
console.log(fails ? fails + " failure(s)." : "All generators pass.");
process.exit(fails ? 1 : 0);
