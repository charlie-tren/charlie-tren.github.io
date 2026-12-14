"""End to end checks against a locally served copy of the page.

    python tools/test_app.py            run the checks
    python tools/test_app.py --shots    also write screenshots to tools/shots/

Every check prints PASS or FAIL and the run exits 1 if any failed.
"""

import functools
import http.server
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tools" / "shots"
PORT = 0          # an ephemeral port: another session may hold a fixed one

results = []

# Every visible text element's size and weight, outside the masthead. The page is held
# to one scale of five sizes and two weights (personal-site-style, type audit).
TYPE_JS = """() => [...document.querySelectorAll('body *')]
  .filter(e => !e.closest('h1, .topline, .home, .standfirst, sup') && e.getClientRects().length
    && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
  .map(e => { const c = getComputedStyle(e); return [c.fontSize, c.fontWeight]; })"""
type_seen = set()


def check(name, condition, detail=""):
    results.append((name, bool(condition), detail))
    print(("PASS  " if condition else "FAIL  ") + name + (f"   {detail}" if detail else ""))


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    httpd.allow_reuse_address = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main() -> int:
    shots = "--shots" in sys.argv
    if shots:
        SHOTS.mkdir(parents=True, exist_ok=True)
    httpd = serve()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/"

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1100, "height": 900})
        errors = []

        # The two analytics beacons cannot load from a 127.0.0.1 origin: the
        # Cloudflare one fails CORS because it checks the referring origin, and both
        # fail DNS on a runner with no egress. Neither says anything about the page,
        # and counting them made this suite permanently red, which is a large part of
        # why nothing was running it. That the beacons are actually present is
        # checked against the LIVE page by tools/test_estate_head.mjs, which is the
        # only place the check can mean anything.
        BEACON_HOSTS = ("cloudflareinsights.com", "beacon.charlietrenorden.com",
                        "static.cloudflareinsights.com")
        def page_error(text):
            return not any(h in text for h in BEACON_HOSTS)

        page.on("pageerror", lambda e: errors.append(str(e)) if page_error(str(e)) else None)

        # A console "Failed to load resource" carries no URL, so it cannot be told
        # apart from a beacon failure by its text. requestfailed does carry one, so
        # resource failures are collected from there instead and the console handler
        # keeps only real script errors. A genuinely broken asset still fails this,
        # and names itself.
        page.on("console", lambda m: errors.append(m.text)
                if m.type == "error"
                and not m.text.startswith("Failed to load resource")
                and page_error(m.text) else None)
        page.on("requestfailed", lambda r: errors.append(f"request failed: {r.url}")
                if page_error(r.url) else None)

        # --- the study plan ----------------------------------------------------
        # Seed a known state and check the arithmetic, rather than trusting it.
        import datetime
        exam = (datetime.date.today() + datetime.timedelta(days=60)).isoformat()
        stamp = datetime.date.today().isoformat()
        page.goto(url, wait_until="networkidle")
        page.evaluate("""(a) => {
            const s = JSON.parse(localStorage.getItem('cfa-companion.v1') || '{}');
            s.attempts = s.attempts || []; s.sr = s.sr || {};
            s.device = "seed";
            s.time = { days: { "2026-01-01": { seed: 38.5*3600 },
                               [a.stamp]: { seed: 1.5*3600 } } };
            s.plan = { exam: a.exam, target: 300, extraMin: 0 };
            localStorage.setItem('cfa-companion.v1', JSON.stringify(s));
        }""", {"exam": exam, "stamp": stamp})
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(400)
        check("days to go counts correctly", page.inner_text("#pl-days") == "60",
              page.inner_text("#pl-days"))
        check("hours logged read back", page.inner_text("#pl-done") == "40h 0m",
              page.inner_text("#pl-done"))
        # 300 - 40 = 260 over 60 days.
        check("hours a day needed is right", page.inner_text("#pl-need") == "4.3",
              page.inner_text("#pl-need"))
        check("today is shown separately", page.inner_text("#pl-today") == "1h 30m",
              page.inner_text("#pl-today"))
        # The calendar runs from the first recorded day to the exam, capped so the
        # squares stay legible, with exactly one square marked as today.
        check("the calendar is drawn", page.locator("#calwrap").is_visible())
        cells = page.evaluate("() => document.querySelectorAll('#cal i').length")
        check("the calendar is capped at 180 days", cells == 180, str(cells))
        check("exactly one square is today",
              page.evaluate("() => document.querySelectorAll('#cal i.now').length") == 1)
        check("past days are marked either practised or missed",
              page.evaluate("() => document.querySelectorAll('#cal i.done, #cal i.miss').length") > 0)
        # Browser forced-dark modes turn translucent white fills dark, and the grid vanishes.
        see_through = page.evaluate("""() => Array.from(document.querySelectorAll('#cal i'))
          .map(i => getComputedStyle(i).backgroundColor).filter(c => c.startsWith('rgba'))""")
        check("calendar squares are opaque", not see_through, str(see_through[:2]))
        # text_content, not inner_text: the label is uppercased in CSS.
        check("the count reads back", "practised" in page.text_content("#cal-count"),
              page.text_content("#cal-count"))

        # The controls live behind Settings now, so the figures on home have to be
        # read there and the inputs driven here.
        type_seen.update(map(tuple, page.evaluate(TYPE_JS)))
        page.click("#to-settings")
        page.wait_for_selector("#settings:not([hidden])")
        check("settings holds the controls", page.locator("#pl-exam").is_visible())
        type_seen.update(map(tuple, page.evaluate(TYPE_JS)))
        check("home is put away while settings is open", page.locator("#home").is_hidden())
        page.fill("#pl-extra", "10")
        page.click("#pl-addbtn")
        page.wait_for_timeout(200)
        page.click("#from-settings")
        page.wait_for_selector("#home:not([hidden])")
        check("off-site hours count toward the total",
              page.inner_text("#pl-done") == "50h 0m", page.inner_text("#pl-done"))
        check("off-site hours reduce the daily requirement",
              page.inner_text("#pl-need") == "4.2", page.inner_text("#pl-need"))
        # 50 of 300 hours is a sixth of the ring: 616 x (1 - 0.1667) = 513.
        off = page.evaluate("() => document.getElementById('ring-hours').style.strokeDashoffset")
        check("the hours ring tracks the target", off in ("513", "513px"), off)
        check("the day ring moves too",
              page.evaluate("() => document.getElementById('ring-days').style.strokeDashoffset") != "452",
              page.evaluate("() => document.getElementById('ring-days').style.strokeDashoffset"))

        # The clock must actually advance, and must stop when left untouched.
        before = page.evaluate("() => window.CFA_COMPANION.clock()")
        page.wait_for_timeout(11000)
        after = page.evaluate("() => window.CFA_COMPANION.clock()")
        check("the clock advances while the page is in use",
              after["sec"] >= before["sec"] + 5,
              f"{before['sec']} then {after['sec']}")
        page.evaluate("() => window.CFA_COMPANION.goIdle()")
        page.wait_for_timeout(500)
        check("the clock reports itself paused when untouched",
              page.evaluate("() => window.CFA_COMPANION.clock().counting") is False)
        idle_a = page.evaluate("() => window.CFA_COMPANION.clock().sec")
        page.wait_for_timeout(11000)
        idle_b = page.evaluate("() => window.CFA_COMPANION.clock().sec")
        check("an untouched page logs no time", idle_b == idle_a,
              f"{idle_a} then {idle_b}")
        check("the paused state is visible to the reader",
              "paused" in (page.get_attribute("#pl-today", "class") or ""),
              page.get_attribute("#pl-today", "class"))

        page.evaluate("() => localStorage.removeItem('cfa-companion.v1')")

        # --- a transient failure must heal itself ------------------------------
        # A load caught mid-deploy fails for a second or two. One silent retry
        # turns that into a non-event, so the reader never sees a panel.
        first = {"n": 0}

        def once(route):
            first["n"] += 1
            route.abort() if first["n"] == 1 else route.continue_()

        # bank.js has to be blocked too, or there is nothing to fail: with it
        # present the page makes no requests at all. This exercises the fallback.
        page.route("**/bank.js", lambda r: r.abort())
        page.route("**/data/*.json", once)
        page.goto(url, wait_until="load")
        page.wait_for_selector("#banksize:not(:empty)", timeout=15000)
        check("a transient load failure heals itself", page.locator("#modes").is_visible())
        check("a transient failure shows the reader nothing",
              page.locator("#loaderr").is_hidden())
        page.unroute("**/data/*.json")
        errors.clear()

        # --- what happens when the bank cannot be read -------------------------
        # A blocked fetch must say so and offer a way back, not leave a dead page.
        blocked = {"on": True}
        page.route("**/data/*.json",
                   lambda route: route.abort() if blocked["on"] else route.continue_())
        # bank.js stays blocked throughout this block, so the fetch path is used.
        page.goto(url, wait_until="load")
        page.wait_for_selector("#loaderr:not([hidden])")
        msg = page.inner_text("#loaderr")
        check("a failed load explains itself", "did not load" in msg, msg[:60])
        check("a failed load offers a retry",
              page.locator("#loaderr button").is_visible())
        check("a failed load hides the modes it cannot run",
              page.locator("#modes").is_hidden())
        blocked["on"] = False
        page.click("#loaderr button")
        page.wait_for_selector("#banksize:not(:empty)", timeout=15000)
        check("the retry recovers", page.locator("#modes").is_visible())
        check("the retry does not duplicate the topic pickers",
              page.evaluate("() => document.querySelectorAll('#b-topics .grid').length") == 1,
              str(page.evaluate("() => document.querySelectorAll('#b-topics .grid').length")))
        page.unroute("**/data/*.json")
        page.unroute("**/bank.js")
        errors.clear()      # the aborted requests above were deliberate

        page.goto(url, wait_until="networkidle")

        # --- the bank loads and the home screen sets itself up ------------------
        total = page.evaluate("() => document.querySelectorAll('#f-topics label').length")
        check("topic pickers built", total == 11, f"{total} labels, expected 11")
        check("no console errors on load", not errors, "; ".join(errors[:3]))

        bank_total = page.evaluate(
            "() => Array.from(document.querySelectorAll('#f-topics .n'))"
            ".slice(1).reduce((a, e) => a + Number(e.textContent), 0)"
        )
        check("bank counts render", bank_total > 0, f"{bank_total} questions")
        # Also the thumbnail job's readiness signal, so it has to be VISIBLE.
        size = page.inner_text("#banksize")
        check("the bank size is stated and visible",
              page.locator("#banksize").is_visible() and str(bank_total) in size, size)

        # A 30-question bank cannot supply a 180-question mock, and the button
        # must say so rather than starting a short one.
        mock_disabled = page.evaluate("() => document.querySelector(\"[data-mode='mock']\").disabled")
        mock_copy = page.inner_text("[data-mode='mock'] span")
        if bank_total < 180:
            check("mock disabled while the bank is thin", mock_disabled)
            check("mock copy names the shortfall", str(bank_total) in mock_copy, mock_copy)
        else:
            check("mock enabled with a full bank", not mock_disabled)

        # --- practice mode: feedback is immediate -------------------------------
        page.click("[data-mode='free']")
        page.click("#f-start")
        page.wait_for_selector("#t-choices .choice")
        check("practice hides the clock", page.locator("#t-clock").is_hidden())
        check("practice hides the flag", page.locator("#t-flag").is_hidden())
        check("feedback hidden before answering", page.locator("#t-feedback").is_hidden())

        page.click("#t-choices .choice >> nth=0")
        page.wait_for_selector("#t-feedback:visible")
        check("feedback appears on answering", page.locator("#t-feedback").is_visible())
        cls = page.get_attribute("#t-feedback", "class")
        check("feedback is marked right or wrong", "ok" in cls or "no" in cls, cls)
        check("solution is shown", len(page.inner_text("#t-feedback")) > 60)
        marked = page.evaluate("() => document.querySelectorAll('.choice.right').length")
        check("the correct choice is marked", marked == 1, f"{marked} marked")
        disabled = page.evaluate("() => document.querySelectorAll('.choice[disabled]').length")
        check("choices lock after answering", disabled == 3, f"{disabled} locked")

        after_one = page.evaluate("() => window.CFA_COMPANION.peek().attempts")
        check("the attempt was recorded", after_one == 1, f"{after_one} attempts")
        pos = page.inner_text("#t-pos")
        want = ("1" if "ok" in cls else "0") + " of 1 right"
        check("practice keeps a running score in the header", want.upper() in pos.upper(), pos)

        type_seen.update(map(tuple, page.evaluate(TYPE_JS)))
        page.click("#t-next")
        page.wait_for_selector("#t-feedback", state="hidden")
        check("feedback clears on the next question", page.locator("#t-feedback").is_hidden())

        # Answer two more, then end and read the report.
        page.click("#t-choices .choice >> nth=1")
        page.click("#t-next")
        page.click("#t-choices .choice >> nth=2")
        page.on("dialog", lambda d: d.accept())
        page.click("#t-end")
        page.wait_for_selector("#report:not([hidden])")
        check("report renders", page.locator("#report").is_visible())
        what = page.text_content("#r-what")
        check("the report says what was sat", what == "Free Run, 3 questions", what)
        counts = page.evaluate("() => Array.from(document.querySelectorAll('#r-topic .nq')).map(e => e.textContent)")
        check("each topic bar carries its question count", len(counts) >= 1 and all(counts), str(counts))
        bars = page.evaluate("() => document.querySelectorAll('#r-topic .bar').length")
        check("report draws topic bars", bars >= 1, f"{bars} bars")
        pcts = page.evaluate("() => Array.from(document.querySelectorAll('#r-topic .val')).map(e => parseInt(e.textContent))")
        check("topic bars run weakest first", pcts == sorted(pcts), str(pcts))
        lines = page.evaluate("() => document.querySelectorAll('#r-topic .bar:first-child .refline').length")
        check("topic bars carry the 70% line only", lines == 1, f"{lines} lines")
        type_seen.update(map(tuple, page.evaluate(TYPE_JS)))
        hard = page.evaluate(
            "() => document.querySelector('#r-topic .bar:first-child .refline.hard').style.left"
        )
        check("the 70% line sits at 70%", hard == "70%", hard)
        pace = page.evaluate("() => document.querySelectorAll('#r-pace .bar').length")
        check("pace chart draws", pace >= 1, f"{pace} bars")
        reviewed = page.evaluate("() => document.querySelectorAll('#r-review .rq').length")
        check("only delivered questions are reviewable", reviewed == 3, f"{reviewed} rows, expected 3")
        gap = page.evaluate("""() => {
          const p = document.querySelector('#r-review details p.lettered');
          if (!p) return null;
          p.closest('details').open = true;
          const r = document.createRange(); r.selectNodeContents(p.lastChild);
          return r.getBoundingClientRect().left - p.firstChild.getBoundingClientRect().left;
        }""")
        check("a lead letter sits clear of its text", gap is not None and gap >= 20, f"{gap}px from letter to text")

        # The wrong filter must actually hide rows, not just restyle them.
        wrong_total = page.evaluate("() => document.querySelectorAll(\"#r-review .rq[data-wrong='1']\").length")
        page.click("[data-rfilter='wrong']")
        visible = page.evaluate("() => Array.from(document.querySelectorAll('#r-review .rq')).filter(r => !r.hidden).length")
        check("the wrong filter hides the rest", visible == wrong_total, f"{visible} shown, {wrong_total} wrong")
        page.click("[data-rfilter='all']")

        if shots:
            page.screenshot(path=str(SHOTS / "report-desktop.png"), full_page=True)

        page.click("#r-done")
        page.wait_for_selector("#home:not([hidden])")
        check("progress strip appears once there is history", page.locator("#progress").is_visible())
        check("history charts appear", page.locator("#history").is_visible())
        check("home has no pace chart", page.locator("#h-pace").count() == 0)
        type_seen.update(map(tuple, page.evaluate(TYPE_JS)))
        drills = page.evaluate(
            "() => [...document.querySelectorAll('#h-topic .bar')].map(r =>"
            " [parseInt(r.querySelector('.val').textContent), !!r.querySelector('.pill')])"
        )
        check("drill sits only on the weakest three under 70%",
              all(not d or (i < 3 and v < 70) for i, (v, d) in enumerate(drills))
              and all(d for i, (v, d) in enumerate(drills) if i < 3 and v < 70), str(drills))
        if any(d for v, d in drills):
            saved = page.evaluate("() => localStorage.getItem('cfa-companion.v1')")
            dp = browser.new_page(viewport={"width": 1100, "height": 900})
            dp.goto(url, wait_until="networkidle")
            dp.evaluate("(v) => localStorage.setItem('cfa-companion.v1', v)", saved)
            dp.reload(wait_until="networkidle")
            topic = dp.evaluate("() => document.querySelector('#h-topic .pill').dataset.topic")
            dp.click("#h-topic .pill >> nth=0")
            dp.wait_for_selector("#test:not([hidden])")
            off = dp.evaluate("(t) => window.CFA_COMPANION.peek().ids.filter(id =>"
                              " !(window.BANK.topics[t] || []).some(q => q.id === id)).length", topic)
            check("drill starts a run on that topic alone", off == 0, f"{off} off-topic")
            dp.close()
        answered = page.inner_text("#p-answered")
        check("answered count is right", answered == "3", answered)

        # --- history survives a reload -----------------------------------------
        page.reload(wait_until="networkidle")
        check("history survives a reload", page.inner_text("#p-answered") == "3",
              page.inner_text("#p-answered"))

        # --- weak spots: misses first, then the weakest topic up to ten ---------
        wrong_ids = page.evaluate(
            "() => { const s = JSON.parse(localStorage.getItem('cfa-companion.v1'));"
            " const last = {}; s.attempts.forEach(a => last[a.q] = a.ok);"
            " return Object.keys(last).filter(k => last[k] === false); }"
        )
        weak_copy = page.inner_text("[data-mode='weak'] span")
        want = f"{len(wrong_ids)} missed, then your weakest topic." if wrong_ids else "Misses first"
        check("weak spots counts the misses", weak_copy.startswith(want), weak_copy)
        check("weak spots says nothing is due on the same day", "due" not in weak_copy or not wrong_ids, weak_copy)
        wp = browser.new_page()
        wp.goto(url, wait_until="networkidle")
        fresh_off = wp.evaluate("() => document.querySelector(\"[data-mode='weak']\").disabled")
        check("weak spots is off before any answers", fresh_off)
        wp.close()
        page.click("[data-mode='weak']")
        page.wait_for_selector("#test:not([hidden])")
        ids = page.evaluate("() => window.CFA_COMPANION.peek().ids")
        check("weak spots puts the misses first", sorted(ids[:len(wrong_ids)]) == sorted(wrong_ids), f"{ids[:5]} vs {wrong_ids}")
        check("weak spots fills to ten", len(ids) == max(10, len(wrong_ids)), str(len(ids)))
        check("weak spots has no repeats", len(set(ids)) == len(ids))
        page.click("#t-end")
        page.wait_for_selector("#report:not([hidden])")
        page.click("#r-done")
        page.wait_for_selector("#home:not([hidden])")

        # --- strict mode --------------------------------------------------------
        page.click("[data-mode='custom']")
        page.check("#b-strict")
        page.check("#b-timed")
        page.fill("#b-count", "6")
        page.click("#builder button[type=submit]")
        page.wait_for_selector("#t-choices .choice")

        check("strict shows the clock", page.locator("#t-clock").is_visible())
        check("strict shows the flag", page.locator("#t-flag").is_visible())
        check("strict shows the overview", page.locator("#t-overview").is_visible())
        check("strict shows strike-out buttons",
              page.evaluate("() => document.querySelectorAll('.strike').length") == 3)
        clock = page.inner_text("#t-clock")
        check("the clock is counting a 9 minute section", clock.startswith("0:0"), clock)

        page.click("#t-choices .choice >> nth=0")
        check("strict gives no feedback", page.locator("#t-feedback").is_hidden())
        check("strict marks nothing right or wrong",
              page.evaluate("() => document.querySelectorAll('.choice.right, .choice.wrong').length") == 0)
        check("strict shows the pick",
              page.evaluate("() => document.querySelectorAll('.choice.picked').length") == 1)
        check("strict records nothing yet",
              page.evaluate("() => window.CFA_COMPANION.peek().attempts") == 3)

        # An answer can be changed under exam conditions.
        page.click("#t-choices .choice >> nth=2")
        picked = page.evaluate(
            "() => Array.from(document.querySelectorAll('.choice')).findIndex(c => c.classList.contains('picked'))"
        )
        check("strict lets an answer be changed", picked == 2, f"picked index {picked}")

        page.click(".strike >> nth=0")
        check("strike-out marks a choice",
              page.evaluate("() => document.querySelectorAll('.choice.struck').length") == 1)

        page.click("#t-flag")
        check("flag button reflects state", page.inner_text("#t-flag") == "Flagged")

        page.click("#t-overview")
        page.wait_for_selector("#t-ovpanel:not([hidden])")
        cells = page.evaluate("() => document.querySelectorAll('#ov-grid button').length")
        check("overview lists the whole section", cells == 6, f"{cells} cells")
        done = page.evaluate("() => document.querySelectorAll('#ov-grid button.done').length")
        check("overview marks the attempted one", done == 1, f"{done} done")
        page.click("[data-filter='flagged']")
        flagged_cells = page.evaluate("() => document.querySelectorAll('#ov-grid button').length")
        check("the flagged filter narrows to one", flagged_cells == 1, f"{flagged_cells} cells")
        page.click("[data-filter='unattempted']")
        un = page.evaluate("() => document.querySelectorAll('#ov-grid button').length")
        check("the unattempted filter shows five", un == 5, f"{un} cells")
        page.click("#ov-close")

        # Highlighting must survive moving away and coming back.
        page.evaluate(
            "() => { const stem = document.getElementById('t-stem');"
            " const r = document.createRange();"
            " r.setStart(stem.firstChild, 0); r.setEnd(stem.firstChild, 12);"
            " const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); }"
        )
        page.click("#t-hl")
        check("highlighting wraps the selection",
              page.evaluate("() => document.querySelectorAll('#t-stem mark').length") == 1)
        page.click("#t-next")
        page.click("#t-prev")
        check("the highlight survives navigation",
              page.evaluate("() => document.querySelectorAll('#t-stem mark').length") == 1)

        # Fill the rest wrongly and check the section commits all at once.
        page.evaluate("() => window.CFA_COMPANION.fill(false)")
        page.wait_for_selector("#report:not([hidden])")
        pct = page.inner_text("#r-pct")
        check("a wholly wrong section scores 0%", pct == "0%", pct)
        check("the section commits every answer at the end",
              page.evaluate("() => window.CFA_COMPANION.peek().attempts") == 9,
              str(page.evaluate("() => window.CFA_COMPANION.peek().attempts")))
        band = page.evaluate("() => document.querySelector('#r-topic .fill').className")
        check("a zero score is banded red", "b-bad" in band, band)

        page.click("#r-done")

        # --- weighting ----------------------------------------------------------
        # A weighted pick must not simply take the first n: ethics carries the
        # largest target, so it should be the most represented topic in a big set.
        spread = page.evaluate(
            "() => { const b = document.querySelector(\"[data-mode='custom']\"); return true; }"
        )
        page.click("[data-mode='custom']")
        page.fill("#b-count", "20")
        page.uncheck("#b-strict")
        page.uncheck("#b-timed")
        page.click("#builder button[type=submit]")
        page.wait_for_selector("#t-choices .choice")
        topics = page.evaluate("() => window.CFA_COMPANION.peek().topics")
        counts = {t: topics.count(t) for t in set(topics)}
        check("a weighted set spans topics", len(counts) >= 5, str(counts))
        check("ethics is the most represented topic",
              counts.get("ethics", 0) == max(counts.values()), str(counts))
        page.click("#t-end")
        page.wait_for_selector("#report:not([hidden])")
        page.click("#r-done")

        # --- the full mock, which only exists once the bank reaches 180 ---------
        page.evaluate("() => localStorage.removeItem('cfa-companion.v1')")
        page.reload(wait_until="networkidle")
        page.click("[data-mode='mock']")
        page.wait_for_selector("#t-choices .choice")
        peek = page.evaluate("() => window.CFA_COMPANION.peek()")
        check("the mock draws 180 questions", peek["length"] == 180, str(peek["length"]))
        check("the mock opens in session 1", peek["session"] == 0)
        check("the mock is strict", peek["strict"] is True)
        pos = page.inner_text("#t-pos")
        check("the mock counts within the session, not the whole paper",
              "1 OF 90" in pos.upper() and "SESSION 1 OF 2" in pos.upper(), pos)
        check("the mock shows no running score", "RIGHT" not in pos.upper(), pos)
        clock = page.inner_text("#t-clock")
        check("the session clock starts at 2h15", clock.startswith("2:1"), clock)

        # A weighted 180 must reproduce the exam's own split exactly, since the
        # bank was authored to those targets.
        topics = page.evaluate("() => window.CFA_COMPANION.peek().topics")
        counts = {t: topics.count(t) for t in set(topics)}
        targets = page.evaluate(
            "() => fetch('data/index.json').then(r => r.json())"
            ".then(d => Object.fromEntries(d.topics.map(t => [t.key, t.target])))"
        )
        check("the mock matches the exam topic weights exactly", counts == targets,
              f"got {counts}")

        page.evaluate("() => window.CFA_COMPANION.fill(true)")
        page.wait_for_selector("#break:not([hidden])")
        check("session 1 ends at the break screen", page.locator("#break").is_visible())
        check("the break reports the session count",
              page.inner_text("#br-count") == "90 of 90", page.inner_text("#br-count"))
        check("session 1 is recorded at the break",
              page.evaluate("() => window.CFA_COMPANION.peek().attempts") == 90,
              str(page.evaluate("() => window.CFA_COMPANION.peek().attempts")))

        page.click("#br-go")
        page.wait_for_selector("#t-choices .choice")
        peek = page.evaluate("() => window.CFA_COMPANION.peek()")
        check("session 2 starts at question 91", peek["idx"] == 90, str(peek["idx"]))
        check("session 2 is flagged as the second session", peek["session"] == 1)
        page.evaluate("() => window.CFA_COMPANION.fill(true)")
        page.wait_for_selector("#report:not([hidden])")
        check("an all-correct mock scores 100%", page.inner_text("#r-pct") == "100%",
              page.inner_text("#r-pct"))
        check("the mock report covers the whole paper",
              page.evaluate("() => document.querySelectorAll('#r-review .rq').length") == 180,
              str(page.evaluate("() => document.querySelectorAll('#r-review .rq').length")))
        check("all ten topics appear in the mock report",
              page.evaluate("() => document.querySelectorAll('#r-topic .bar').length") == 10,
              str(page.evaluate("() => document.querySelectorAll('#r-topic .bar').length")))
        check("both sessions are recorded",
              page.evaluate("() => window.CFA_COMPANION.peek().attempts") == 180,
              str(page.evaluate("() => window.CFA_COMPANION.peek().attempts")))
        page.click("#r-done")
        page.wait_for_selector("#home:not([hidden])")
        # A perfect mock leaves every topic at 100%, so naming one of them the
        # weakest would invent a weakness the answers do not show.
        check("no weakest topic is named when every topic is level",
              page.inner_text("#p-weak") == "All level", page.inner_text("#p-weak"))

        check("still no console errors", not errors, "; ".join(errors[:3]))

        if shots:
            page.screenshot(path=str(SHOTS / "home-desktop.png"), full_page=True)
            mob = browser.new_page(viewport={"width": 390, "height": 844})
            mob.goto(url, wait_until="networkidle")
            mob.screenshot(path=str(SHOTS / "home-mobile.png"), full_page=True)
            mob.click("[data-mode='free']")
            mob.click("#f-start")
            mob.wait_for_selector("#t-choices .choice")
            mob.screenshot(path=str(SHOTS / "question-mobile.png"), full_page=True)
            dark = browser.new_page(viewport={"width": 1100, "height": 900}, color_scheme="dark")
            dark.goto(url, wait_until="networkidle")
            dark.click("[data-mode='free']")
            dark.click("#f-start")
            dark.wait_for_selector("#t-choices .choice")
            dark.click("#t-choices .choice >> nth=0")
            dark.screenshot(path=str(SHOTS / "question-dark.png"), full_page=True)

        # --- practice: misses come back, Lucky Guess, Hide For Now, steps -------
        rp = browser.new_context().new_page()
        rp.goto(url, wait_until="networkidle")
        rp.click("[data-mode='free']")
        rp.click("#f-start")
        rp.wait_for_selector("#t-choices .choice")

        def peek():
            return rp.evaluate("() => window.CFA_COMPANION.peek()")

        def answer(right):
            cur = peek()["current"]
            choice = cur["answer"] if right else (cur["answer"] + 1) % 3
            rp.click(f"#t-choices .choice >> nth={choice}")
            return cur

        check("Hide For Now shows in practice", rp.locator("#t-hide").is_visible())
        check("Lucky Guess hidden before answering", rp.locator("#t-lucky").is_hidden())

        missed = answer(False)
        check("Lucky Guess hidden after a miss", rp.locator("#t-lucky").is_hidden())
        rp.click("#t-next")
        pk = peek()
        check("a miss is owed a repeat eleven slots on",
              pk["ids"][11] == missed["id"] and pk["again"][11], str(pk["ids"][:13]))
        for _ in range(10):
            answer(True)
            rp.click("#t-next")
        pk = peek()
        check("the repeat comes back after ten others", pk["current"]["id"] == missed["id"],
              f"{pk['current']['id']} at {pk['idx']}")
        check("the repeat starts unanswered", rp.locator("#t-feedback").is_hidden())
        before = pk["attempts"]
        answer(True)
        rp.click("#t-next")
        pk = peek()
        check("a repeat is not recorded as an attempt", pk["attempts"] == before,
              f"{before} -> {pk['attempts']}")
        check("a miss is shown three times in all", pk["ids"].count(missed["id"]) == 3,
              str(pk["ids"].count(missed["id"])))

        lucky = answer(True)
        check("Lucky Guess shows after a right answer", rp.locator("#t-lucky").is_visible())
        rp.click("#t-lucky")
        pk = peek()
        check("Lucky Guess moves on", pk["current"]["id"] != lucky["id"])
        check("Lucky Guess records a miss", pk["last"]["q"] == lucky["id"] and not pk["last"]["ok"],
              str(pk["last"]))
        check("a Lucky Guess is owed a repeat", lucky["id"] in pk["ids"][pk["idx"]:])

        hid = peek()["current"]["id"]
        rp.click("#t-hide")
        pk = peek()
        check("Hide For Now snoozes for 40 answers", pk["snooze"].get(hid) == pk["attempts"] + 40,
              f"{pk['snooze'].get(hid)} vs {pk['attempts']}")
        check("a hidden question leaves the rest of the run", hid not in pk["ids"][pk["idx"]:])

        for _ in range(60):
            if peek()["current"]["steps"]:
                break
            answer(True)
            rp.click("#t-next")
        answer(True)
        steps = rp.evaluate("() => document.querySelectorAll('#t-feedback ol.steps li').length")
        check("a calculation's solution renders as numbered steps", steps >= 2, f"{steps} steps")

        merged = rp.evaluate("""() => {
            const m = window.CFA_COMPANION.merge;
            const yes = {attempts: [{q: 'x', at: 1, ok: true}], snooze: {x: 10}};
            const no = {attempts: [{q: 'x', at: 1, ok: false, g: 1}], snooze: {x: 50}};
            const a = m(JSON.parse(JSON.stringify(yes)), JSON.parse(JSON.stringify(no)));
            const b = m(JSON.parse(JSON.stringify(no)), JSON.parse(JSON.stringify(yes)));
            return [a.attempts[0].ok, b.attempts[0].ok, a.snooze.x, b.snooze.x];
        }""")
        check("a Lucky Guess survives a merge in either order", merged == [False, False, 50, 50],
              str(merged))
        rp.close()

        # --- a question answered today waits for its review date -------------
        wp = browser.new_context().new_page()
        wp.goto(url, wait_until="networkidle")
        waiting = wp.evaluate("""() => {
            const qs = Object.entries(window.BANK.topics).flatMap(([t, l]) => l.map(q => [q.id, t]));
            const old = qs.map(([q, t], i) => ({q, t, ok: true, ms: 60000, at: i + 1, m: 'free'}));
            const now = Date.now();
            const today = qs.slice(0, 11).map(([q, t], i) => ({q, t, ok: true, ms: 60000, at: now - 60000 + i, m: 'free'}));
            localStorage.setItem('cfa-companion.v1', JSON.stringify({attempts: old.concat(today)}));
            return qs.slice(0, 11).map(([q]) => q);
        }""")
        wp.reload(wait_until="networkidle")
        wp.click("[data-mode='free']")
        wp.click("#f-start")
        wp.wait_for_selector("#t-choices .choice")
        ids = wp.evaluate("() => window.CFA_COMPANION.peek().ids")
        check("questions answered today go behind everything due",
              set(ids[-11:]) == set(waiting), f"{len(set(ids[-11:]) & set(waiting))} of 11 at the back")
        wp.close()

        # --- shuffled choices, fresh numbers on a calculation met before ------
        sp = browser.new_context().new_page()
        sp.goto(url, wait_until="networkidle")
        sp.evaluate("""() => {
            const qs = Object.entries(window.BANK.topics).flatMap(([t, l]) => l.map(q => [q.id, t]));
            const s = {attempts: qs.map(([q, t], i) => ({q, t, ok: true, ms: 60000, at: i + 1, m: 'free'}))};
            localStorage.setItem('cfa-companion.v1', JSON.stringify(s));
        }""")
        sp.reload(wait_until="networkidle")
        sp.click("[data-mode='free']")
        sp.click("#f-start")
        sp.wait_for_selector("#t-choices .choice")
        bank = sp.evaluate("() => Object.fromEntries(Object.values(window.BANK.topics).flat().map(q => [q.id, q]))")
        gens = set(sp.evaluate("() => Object.keys(window.CFA_GEN.all)"))
        moved = kept = fresh = other = tables = 0
        wrong, bad_tables, stale_tables = [], [], []
        for _ in range(120):
            cur = sp.evaluate("() => window.CFA_COMPANION.peek().current")
            q = bank[cur["id"]]
            if q.get("variants"):
                shown = [v for v in [q, *q["variants"]] if v["stem"] == cur["stem"]]
                other += cur["stem"] != q["stem"]
                q = {**q, **shown[0]} if shown else q
            if cur.get("exhibit"):
                cells = sp.locator("#t-exhibit table tr").count()
                tables += 1
                if cells != len(cur["exhibit"]["rows"]):
                    bad_tables.append(cur["id"])
            elif sp.locator("#t-exhibit").is_visible():
                stale_tables.append(cur["id"])
            if cur["id"] in gens:
                fresh += cur["stem"] != q["stem"]
            elif not all(any(ch.isdigit() for ch in c) for c in q["choices"]):
                if cur["choices"][cur["answer"]] != q["choices"][q["answer"]]:
                    wrong.append(cur["id"])
                if cur["choices"] == q["choices"]:
                    kept += 1
                else:
                    moved += 1
            sp.click(f"#t-choices .choice >> nth={cur['answer']}")
            sp.click("#t-next")
        check("a shuffle keeps the right answer right", not wrong, str(wrong))
        check("worded choices are shuffled", moved > kept, f"{moved} moved, {kept} in bank order")
        check("a calculation met before shows fresh numbers", fresh > 0 or not gens, f"{fresh} fresh")
        has_variants = any(q.get("variants") for q in bank.values())
        check("a question met before can show another situation", other > 0 or not has_variants, f"{other} shown")
        check("a case prints its exhibit as a table", tables > 0 and not bad_tables, f"{tables} shown, wrong: {bad_tables}")
        check("a question without an exhibit shows no table", not stale_tables, str(stale_tables))
        sp.close()

        # Desktop: question pane left, solution pane right, all on one screen.
        # Phone: the same answered question keeps Next pinned to the bottom.
        lp = browser.new_page(viewport={"width": 1280, "height": 800})
        lp.goto(url, wait_until="networkidle")
        lp.click("[data-mode='free']")
        lp.click("#f-start")
        lp.click("#t-choices .choice >> nth=0")
        lp.wait_for_selector("#t-feedback:visible")
        q, fb = (lp.locator(s).bounding_box() for s in (".qgrid > .q", "#t-feedback"))
        check("the solution sits beside the question on a desktop", fb["x"] > q["x"] + q["width"] - 1, f"{q} {fb}")
        radius = lp.evaluate("() => getComputedStyle(document.getElementById('t-feedback')).borderTopRightRadius")
        check("the solution keeps its pane once marked", radius == "18px", radius)
        rows = lp.evaluate("() => new Set([...document.querySelectorAll('.qnav button')].filter(b => b.offsetParent)"
                           ".map(b => Math.round(b.getBoundingClientRect().height))).size")
        check("no nav button wraps onto two lines", rows == 1, str(rows))
        bottom = lp.evaluate("() => Math.max(...[...document.querySelectorAll('.qgrid > .q, .qside > *')]"
                             ".filter(e => e.offsetParent).map(e => e.getBoundingClientRect().bottom))")
        check("an answered question fits one 1280x800 screen", bottom <= 800, str(round(bottom)))
        lp.set_viewport_size({"width": 390, "height": 700})
        lp.evaluate("() => window.scrollTo(0, 0)")
        tall = lp.evaluate("() => document.documentElement.scrollHeight > innerHeight + 50")
        nav = lp.locator(".qnav").bounding_box()
        check("Next stays pinned to the bottom on a phone", not tall or 600 < nav["y"] + nav["height"] <= 701, str(nav))
        lp.close()

        # Every block sits in the same column. A margin shorthand on the footer
        # once reset .wrap's auto side margins and pushed it flush left, which no
        # DOM assertion elsewhere would have noticed.
        page.set_viewport_size({"width": 1100, "height": 900})
        lefts = page.evaluate(
            "() => ['header.wrap', 'main.wrap', 'footer.wrap']"
            ".map(s => Math.round(document.querySelector(s).getBoundingClientRect().left))"
        )
        check("header, main and footer share one column", len(set(lefts)) == 1, str(lefts))

        # The page must never scroll sideways.
        for w in (390, 768, 1100):
            page.set_viewport_size({"width": w, "height": 800})
            over = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 1")
            check(f"no horizontal scroll at {w}px", not over)

        sizes = sorted({sz for sz, _ in type_seen}, key=lambda x: float(x[:-2]))
        weights = sorted({w for _, w in type_seen})
        check("one type scale: five sizes or fewer", len(sizes) <= 5, str(sizes))
        check("two weights or fewer", len(weights) <= 2, str(weights))
        browser.close()

    httpd.shutdown()

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)} of {len(results)} checks passed.")
    if failed:
        for name, _, detail in failed:
            print(f"  FAILED  {name}   {detail}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
