# charlietrenorden.com, open items

Site-level work on the hub itself. Anything about a project belongs in that
project's own repo, since most directories here are deploy targets.

- [ ] **Employer exposure on the hub (external review, 11/11/2026).** **Charlie-only
  decision.** The homepage names him and links LinkedIn, which data brokers tie to
  Rochford. On the same site:
  1. Internal-tool cards: kept, with the two client-process phrases cut (11/11/2026).
     Mention them to his director.
  2. `research/` publishes Buy and Hold calls with price targets. Open question for
     Rochford compliance under its personal-dealing and outside-activity policies.
     Default: no change until compliance answers.
  The personal FX trades came off the position record and out of this repo's history
  on 11/11/2026. GitHub still serves the old commits by ID until Support purges them:
  add this repo to the "Remove cached views" request in the item below.

- [ ] **Point the Position Record trigger alert at an inbox that is read.**
  **07/10/2026: nothing to alert on for now.** Brent/WTI and Mastercard/Visa came
  off Watching after failing their re-tests, and the one row left (WTI/Diesel) is
  event-triggered, which `alert.py` skips (line 58). This only matters again when
  a priced watch goes back on the page.
  **Charlie-only.** `position-record/alert.py` opens a GitHub issue assigned to
  `charlie-tren` when a watched pair crosses its trigger, and GitHub emails the
  assignee. That account's notification address is [second Gmail account],
  so a trigger fires into an inbox he does not read. charlie.tren@gmail.com cannot
  be added: GitHub answers "email is already in use", because the dormant
  `charlietren` account holds it. The fix is about two minutes, all on his side:
  sign into `charlietren` (GitHub's account switcher keeps `charlie-tren` signed
  in), remove the address there, add and verify it on `charlie-tren`, and set it
  as the default under Settings, Notifications. A session can then re-fire the
  test with `gh workflow run "Refresh position record" -f alert_test=true` and
  confirm the mail lands. Left mid-flow 23/09/2026; nothing has fired since.

- [ ] **Finish removing the old email addresses from GitHub.** **Charlie-only**, about
  ten minutes. On 06/11/2026 history was rewritten on 9 public repos (this one,
  chronoscape, consensus-drift, photocopy, woop-woop, vantage-releases, the profile
  repo, and the One Story and Aftertimes sites) so no commit carries the work address
  or the second Gmail account, and no file carries three subscribers' emails. Two
  steps only the account owner can take:
  1. GitHub Support, "Remove cached views": ask them to purge the dereferenced commits
     in those 9 repos. Until they do, an old commit is still served by its exact ID
     (checked: `commits/49949ae` in this repo still returned the work address).
  2. Settings, Emails: tick "Block command line pushes that expose my email", so a
     machine set to a real address is refused rather than published.

- [ ] **Delete or keep the old Vercel projects, from about 14/12/2026.** **Charlie-only.**
  DCF Studio and Crowdwise moved to Cloudflare Workers on 16/11/2026. The Vercel
  projects `dcf-studio` and `crowdwise-live` (team `charlierochfordgroups-projects`,
  paused 14/11) are the rollback until the pause clears.

- [ ] **A chatbot on the hub that answers from every project, with links (asked 22/11/2026).**
  Ask it things like "which ASX dividend payers look cheap and have clean accounts?" and get an
  answer pulled from Portfolio Outlook, Shortfall, Consensus Drift, Crosscheck, DCF Studio, Crowdwise,
  the Bitcoin forecast and Property Atlas, each claim linked to the page (and row) it came from.
  - Model: Claude through the API, called from a small server (Cloudflare Worker, like DCF Studio and
    Crowdwise), never from the static page; the key never reaches the browser.
  - Data: each project's published JSON (`portfolio-outlook/data.json` etc.), indexed by ticker and
    topic, handed to the model as tool calls rather than pasted whole.
  - Before building: a per-day spend cap and rate limit on the Worker, and a cost per question at the
    chosen model. Ties to `drawdown-odds/TODO.md` row 7 (per-ticker cross-links), which builds the
    same ticker-to-page map.

- [ ] **New project: a fully working Korg minilogue synth in the browser (06/12/2026).**
  Web Audio, playable from the computer keyboard and Web MIDI, with the minilogue's
  real panel: 2 VCOs plus noise, 4-voice modes, 2-pole/4-pole filter, two envelopes,
  LFO, delay, 16-step sequencer and the 200 preset slots.

- [ ] **The Aftertimes: retired 06/12/2026, revive when improved.** Code kept in
  `the-aftertimes/the-aftertimes.github.io`, made private, which took the site to 404
  (Pages settings and the DNS record are untouched). To bring it back: make the repo
  public, re-enable its workflows, restore the homepage card, its Fraktur wordmark CSS and
  the `the-aftertimes/` redirect from git history (commit "Retire The Aftertimes"), the
  `tools/test_estate_head.mjs` entry, and its site-stats jobs.json and probes.json entries.

- [x] **Hearabouts: refresh its Messenger preview.** DECLINED 21/12/2026: "not going to sign into facebook". The old way: open
  https://developers.facebook.com/tools/debug/?q=https%3A%2F%2Fcharlietrenorden.com%2Fhearabouts%2F, press "Scrape Again",
  then paste the link into a new message. The deleted card files went back up on 21/12/2026; that they were the cause is
  not confirmed. If it still shows nothing, the debugger's error text is the next lead.

- [ ] **Hearabouts: play one game on a real iPhone and a real Android.** **Charlie-only** (a phone in hand). Simulated on 15
  screens on 21/12/2026 and all pass; sound starting, unmuting between stations and turning the phone sideways are what a
  simulation can miss. Default: leave it until someone reports a problem.

## Shipped

- ~~Link the podcast from the homepage~~ - the Elsewhere row links the Thinkerings
  show on Spotify and the Substack beside it (`index.html`, "Thinkerings, the
  podcast"). Row closed 06/11/2026.
