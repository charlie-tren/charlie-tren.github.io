"""Run: python -m pytest crosscheck/test_build.py

The parsers get the most attention here, because both read a file another repository
publishes and neither controls its shape. A silent parse change is the failure this
page is most exposed to: it would still produce a page, just a wrong one.
"""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402


SHORTFALL_JS = 'window.SHORTFALL = ' + json.dumps({
    "disclosed": [{"ticker": "TRAP", "name": "Disclosed Only", "sector": "X",
                   "market": "M", "composite": 99.0, "applicable": 6}],
    "names": [
        {"ticker": "AMD", "name": "Advanced Micro Devices", "sector": "Technology",
         "market": "United States (NYSE & Nasdaq)", "composite": 100.0, "applicable": 6},
        {"ticker": "KO", "name": "Coca-Cola", "sector": "Consumer Defensive",
         "market": "United States (NYSE & Nasdaq)", "composite": 12.0, "applicable": 5},
        {"ticker": "SOLO", "name": "Not In Drift", "sector": "X",
         "market": "M", "composite": 50.0, "applicable": 4},
    ],
}) + ';\n'

DRIFT_HTML = (
    '<html><body><script id="rows" type="application/json">'
    + json.dumps([
        {"ticker": "AMD", "name": "AMD", "sector": "Technology", "market": "US",
         "gap": 15.8, "bandkey": "behind", "mcap": 800.0, "analysts": 52},
        {"ticker": "KO", "name": "Coca-Cola", "sector": "Consumer Defensive",
         "market": "US", "gap": -17.6, "bandkey": "ahead", "mcap": 380.0, "analysts": 27},
    ])
    + "</script></body></html>"
)


class TestParsers:
    def test_reads_the_full_names_list_not_the_disclosed_subset(self):
        # `disclosed` is 17 companies carrying an event and `names` is all 640. Both
        # parse, both are lists of the same shape, and reaching for the wrong one builds
        # a plausible-looking page with 3% of the data in it.
        names = build.parse_shortfall(SHORTFALL_JS)
        assert [n["ticker"] for n in names] == ["AMD", "KO", "SOLO"]
        assert "TRAP" not in {n["ticker"] for n in names}

    def test_survives_the_trailing_semicolon_and_the_assignment(self):
        assert len(build.parse_shortfall(SHORTFALL_JS)) == 3

    def test_reads_the_inlined_rows_block(self):
        assert [d["ticker"] for d in build.parse_drift(DRIFT_HTML)] == ["AMD", "KO"]

    def test_raises_rather_than_returning_nothing_when_the_block_is_gone(self):
        # An empty list here would join to zero rows and publish an empty page, which
        # reads as "no companies qualify" rather than as a broken build.
        with pytest.raises(ValueError):
            build.parse_drift("<html><body>redesigned</body></html>")


class TestJoin:
    def test_keeps_only_companies_present_in_both(self):
        rows = build.join(build.parse_shortfall(SHORTFALL_JS), build.parse_drift(DRIFT_HTML))
        assert [r["ticker"] for r in rows] == ["AMD", "KO"]

    def test_carries_the_strain_score_across_rather_than_recomputing_it(self):
        rows = build.join(build.parse_shortfall(SHORTFALL_JS), build.parse_drift(DRIFT_HTML))
        assert rows[0]["strain"] == 100.0
        assert rows[0]["applicable"] == 6

    def test_orders_by_the_three_measures_combined_rather_than_by_strain_alone(self):
        # Sorted by Shortfall's score alone until 10/09/2026, which quietly made one of
        # the three columns the page's default opinion - the opposite of what a
        # cross-tab is for.
        rows = build.join(build.parse_shortfall(SHORTFALL_JS), build.parse_drift(DRIFT_HTML))
        assert [r["rank"] for r in rows] == list(range(1, len(rows) + 1))
        assert [r["score"] for r in rows] == sorted(
            [r["score"] for r in rows], reverse=True
        )


class TestReading:
    def test_uses_consensus_drifts_own_ten_point_bands(self):
        # Not a new cut. Drawing these bands anywhere else would give the estate two
        # answers to one question.
        assert build.reading(15.8) == "behind"
        assert build.reading(-17.6) == "ahead"
        assert build.reading(0.0) == "inline"

    def test_the_boundaries_land_the_way_the_source_site_lands_them(self):
        # Measured against the live data 09/09/2026: behind runs 10.1 to 89.8, inline
        # -10.0 to 9.9, ahead -211.1 to -10.1. So the band edges are inclusive.
        assert build.reading(10.0) == "behind"
        assert build.reading(9.9) == "inline"
        assert build.reading(-10.0) == "ahead"
        assert build.reading(-9.9) == "inline"

    def test_positive_gap_means_the_price_is_behind_not_ahead(self):
        # The one thing a reader could get exactly backwards, so it is pinned.
        assert build.reading(50.0) == "behind"
        assert build.reading(-50.0) == "ahead"


class TestGuard:
    def test_refuses_to_write_when_a_source_has_collapsed(self, tmp_path, monkeypatch):
        monkeypatch.setattr(build, "COUNTS", tmp_path / "counts.json")
        build.check_universes(640, 1216, 609)
        with pytest.raises(SystemExit) as e:
            build.check_universes(40, 1216, 38)
        assert "REFUSING TO WRITE" in str(e.value)

    def test_allows_ordinary_drift_in_coverage(self, tmp_path, monkeypatch):
        # These universes move by tens every week as estimate history thins out. A guard
        # that fires on that gets turned off, and then it is not there for the real one.
        monkeypatch.setattr(build, "COUNTS", tmp_path / "counts.json")
        build.check_universes(640, 1216, 609)
        build.check_universes(620, 1150, 570)

    def test_a_first_run_has_nothing_to_compare_against_and_proceeds(self, tmp_path, monkeypatch):
        monkeypatch.setattr(build, "COUNTS", tmp_path / "counts.json")
        build.check_universes(640, 1216, 609)

    def test_records_the_counts_so_the_next_run_has_a_baseline(self, tmp_path, monkeypatch):
        counts = tmp_path / "counts.json"
        monkeypatch.setattr(build, "COUNTS", counts)
        build.check_universes(640, 1216, 609)
        assert json.loads(counts.read_text())["joined"] == 609

    def test_a_collapse_in_the_JOIN_alone_is_caught(self, tmp_path, monkeypatch):
        # Both sources can publish fully and still stop agreeing on the key. That is the
        # failure neither site can see from its own side.
        monkeypatch.setattr(build, "COUNTS", tmp_path / "counts.json")
        build.check_universes(640, 1216, 609)
        with pytest.raises(SystemExit):
            build.check_universes(640, 1216, 12)


class TestCorners:
    def test_counts_the_four_situations_against_the_top_quartile_of_strain(self):
        rows = [
            {"strain": 100, "reading": "behind"},
            {"strain": 90, "reading": "ahead"},
            {"strain": 50, "reading": "behind"},
            {"strain": 10, "reading": "ahead"},
        ]
        c = build.corners(rows)
        assert c["strained_behind"] + c["strained_ahead"] + c["clean_behind"] + c["clean_ahead"] == 4

    def test_does_not_divide_by_zero_on_a_short_list(self):
        assert build.corners([{"strain": 5, "reading": "inline"}])["cut"] == 5


DCF_JSON = json.dumps({
    "site": "DCF Studio",
    "as_of": "2026-09-09",
    "published": 4,
    "ratios": {"AMD": 0.30, "KO": 0.61, "MSFT": 1.20, "SOLO": 2.40},
})


class TestDcfBands:
    """DCF Studio's model runs systematically below market prices - median 0.61x
    across the 506 it can value - so the page shows where a company SITS in that
    distribution and never the implied price. A number that is uniformly 0.6x is a
    perfectly good ordering and a bad valuation, and only one of those can be printed
    honestly."""

    def test_reads_the_published_ratios(self):
        assert build.parse_dcf(DCF_JSON)["AMD"] == 0.30

    def test_cuts_the_distribution_into_thirds(self):
        lo, hi = build.dcf_cuts([0.1, 0.2, 0.3, 0.4, 0.5, 0.6])
        assert lo < hi
        bands = [build.dcf_band(r, (lo, hi)) for r in [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]]
        assert bands.count("dearer") == 2
        assert bands.count("middle") == 2
        assert bands.count("cheaper") == 2

    def test_a_higher_ratio_is_cheaper_not_dearer(self):
        # The one thing a reader could have exactly backwards. A high ratio means the
        # model puts the shares above the market price.
        cuts = build.dcf_cuts([0.2, 0.5, 1.0, 2.0])
        assert build.dcf_band(2.0, cuts) == "cheaper"
        assert build.dcf_band(0.2, cuts) == "dearer"

    def test_a_company_with_no_reading_gets_none_rather_than_a_middle_band(self):
        # 103 of the 609 are dropped as implausible. Landing them in the middle band
        # would state a finding the model explicitly refused to make.
        rows = build.join(
            build.parse_shortfall(SHORTFALL_JS), build.parse_drift(DRIFT_HTML),
            {"AMD": 0.30},
        )
        by = {r["ticker"]: r for r in rows}
        assert by["AMD"]["dcf"] == 0.30
        assert by["KO"]["dcf"] is None
        assert by["KO"]["dcfband"] is None

    def test_the_column_is_absent_entirely_when_dcf_is_unreachable(self):
        # Degrade to LESS, never to a column of blanks. A blank column reads as "the
        # model had no opinion on any of these", which is a claim; no column reads as
        # what it is.
        rows = build.join(
            build.parse_shortfall(SHORTFALL_JS), build.parse_drift(DRIFT_HTML), None,
        )
        assert all(r["dcf"] is None for r in rows)
        assert build.has_dcf(rows) is False

    def test_says_it_has_dcf_when_enough_rows_carry_one(self):
        rows = build.join(
            build.parse_shortfall(SHORTFALL_JS), build.parse_drift(DRIFT_HTML),
            {"AMD": 0.30, "KO": 0.61},
        )
        assert build.has_dcf(rows) is True

    def test_a_handful_of_readings_is_not_a_column(self):
        # One company in 609 with a reading is a curiosity, not a ranked column, and
        # ranking two names against each other says nothing at all.
        many = [{"dcf": None} for _ in range(600)] + [{"dcf": 0.5}, {"dcf": 0.6}]
        assert build.has_dcf(many) is False

    def test_survives_a_file_that_lost_its_ratios(self):
        assert build.parse_dcf('{"site": "DCF Studio"}') == {}


class TestCombinedRank:
    """One ordering across three measures that do not share a scale.

    Shortfall is 0-100 where high is bad, the gap is percentage points either side of
    zero, and DCF is a ratio with a median near 0.61. Averaging those raw would let the
    gap, which has by far the widest numeric range, decide everything. Each is turned
    into its own percentile first, so each contributes equally by construction.

    ORIENTED SO HIGHER IS MORE ATTRACTIVE, on all three: unstrained accounts, price
    behind analyst estimates, and a model value above the market price. That makes one
    coherent axis - at the top the three agree the shares look cheap and the numbers
    look clean, at the bottom they agree on the opposite.
    """

    def rows(self):
        return [
            # strain, gap, dcf
            {"ticker": "BEST", "strain": 0, "gap": 40.0, "dcf": 2.0},
            {"ticker": "MID", "strain": 50, "gap": 0.0, "dcf": 0.6},
            {"ticker": "WORST", "strain": 100, "gap": -40.0, "dcf": 0.2},
        ]

    def test_puts_the_name_all_three_agree_on_at_the_top(self):
        ranked = build.rank_rows(self.rows())
        assert [r["ticker"] for r in ranked] == ["BEST", "MID", "WORST"]
        assert ranked[0]["rank"] == 1
        assert ranked[-1]["rank"] == 3

    def test_low_strain_is_attractive_not_high(self):
        # Shortfall's own scale runs the other way: 100 is the MOST strained. Carrying
        # it through unflipped would put the worst accounts at the top of the page.
        a = build.rank_rows([
            {"ticker": "CLEAN", "strain": 5, "gap": 0.0, "dcf": 0.6},
            {"ticker": "STRAINED", "strain": 95, "gap": 0.0, "dcf": 0.6},
        ])
        assert a[0]["ticker"] == "CLEAN"

    def test_a_positive_gap_is_attractive_because_the_price_is_behind(self):
        a = build.rank_rows([
            {"ticker": "BEHIND", "strain": 50, "gap": 40.0, "dcf": 0.6},
            {"ticker": "AHEAD", "strain": 50, "gap": -40.0, "dcf": 0.6},
        ])
        assert a[0]["ticker"] == "BEHIND"

    def test_a_higher_dcf_ratio_is_attractive(self):
        a = build.rank_rows([
            {"ticker": "CHEAP", "strain": 50, "gap": 0.0, "dcf": 2.0},
            {"ticker": "DEAR", "strain": 50, "gap": 0.0, "dcf": 0.2},
        ])
        assert a[0]["ticker"] == "CHEAP"

    def test_a_missing_dcf_averages_the_two_that_are_there(self):
        # 103 of the 609 have no DCF reading. Scoring a missing component as zero would
        # push every one of them to the bottom of the page for having no opinion, which
        # is a ranking of data coverage rather than of companies.
        a = build.rank_rows([
            {"ticker": "NODCF", "strain": 0, "gap": 40.0, "dcf": None},
            {"ticker": "HASDCF", "strain": 100, "gap": -40.0, "dcf": 0.2},
        ])
        assert a[0]["ticker"] == "NODCF"

    def test_the_widest_raw_range_does_not_dominate(self):
        # The gap spans about 270 points and strain spans 100, so on raw numbers the gap
        # would outvote everything. On percentiles a name that is last on two measures
        # cannot be first overall on the strength of one.
        a = build.rank_rows([
            {"ticker": "ONEGOOD", "strain": 100, "gap": 200.0, "dcf": 0.1},
            {"ticker": "TWOGOOD", "strain": 0, "gap": -5.0, "dcf": 2.0},
        ])
        assert a[0]["ticker"] == "TWOGOOD"

    def test_falling_estimates_cannot_score_as_price_behind(self):
        # Both have the price 20 points behind the estimates. One got there because the
        # estimates rose; the other because the price fell faster than estimates that
        # were themselves falling. Only the first is what the page means by behind.
        a = build.rank_rows([
            {"ticker": "RISING", "strain": 50, "gap": 20.0, "rev": 15.0, "dcf": 0.6},
            {"ticker": "FALLING", "strain": 50, "gap": 20.0, "rev": -15.0, "dcf": 0.6},
        ])
        assert [r["ticker"] for r in a] == ["RISING", "FALLING"]

    def test_one_strong_leg_does_not_pay_for_a_weak_one(self):
        # Arithmetic mean: (1 + 1 + 0) / 3 = 0.67 beats (0.5 + 0.5 + 0.5) / 3 = 0.5.
        # Geometric: the name that is last on any measure sits below the one that is
        # middling on all three, which is what "all three agree" has to mean.
        a = build.rank_rows([
            {"ticker": "TWOBEST", "strain": 0, "gap": 40.0, "rev": 10.0, "dcf": 0.1},
            {"ticker": "MIDDLING", "strain": 50, "gap": 10.0, "rev": 5.0, "dcf": 1.0},
            {"ticker": "LOW", "strain": 100, "gap": -40.0, "rev": -10.0, "dcf": 0.5},
        ])
        assert a[0]["ticker"] == "MIDDLING"

    def test_every_row_gets_a_distinct_rank_from_one_upward(self):
        ranked = build.rank_rows(self.rows())
        assert sorted(r["rank"] for r in ranked) == [1, 2, 3]

    def test_handles_a_single_row_without_dividing_by_zero(self):
        assert build.rank_rows([{"ticker": "ONE", "strain": 50, "gap": 1.0, "dcf": 0.5}])[0]["rank"] == 1

    def test_one_extreme_outlier_does_not_flatten_the_rest(self):
        # The live gap runs from -211.1 to +56.7. Under min-max scaling that single
        # bottom name compresses everything else into the top of the range and the
        # measure stops separating the companies anyone is actually comparing.
        # On rank position the pack keeps its spread whatever the extremes do.
        pack = [{"ticker": f"T{i}", "strain": 50, "gap": float(i), "dcf": 0.6}
                for i in range(10)]
        without = build.rank_rows([dict(r) for r in pack])
        with_outlier = build.rank_rows(
            [dict(r) for r in pack] + [{"ticker": "CRASH", "strain": 50, "gap": -211.0, "dcf": 0.6}]
        )
        order_a = [r["ticker"] for r in without]
        order_b = [r["ticker"] for r in with_outlier if r["ticker"] != "CRASH"]
        assert order_a == order_b
        # And the pack still spans a wide range of scores rather than bunching.
        scores = [r["score"] for r in with_outlier if r["ticker"] != "CRASH"]
        assert max(scores) - min(scores) > 0.25

    def test_ties_share_a_position_rather_than_being_ordered_by_accident(self):
        a = build.rank_rows([
            {"ticker": "A", "strain": 50, "gap": 5.0, "dcf": 0.6},
            {"ticker": "B", "strain": 50, "gap": 5.0, "dcf": 0.6},
        ])
        assert a[0]["score"] == a[1]["score"]


class TestComponentPercentiles:
    """The client reweights the score live, so each row carries its three components
    already turned into percentiles. Recomputing them in the browser would mean
    shipping the whole distribution three times and doing it on every slider move."""

    def rows(self):
        return build.rank_rows([
            {"ticker": "A", "strain": 0, "gap": 40.0, "dcf": 2.0, "ret_1y": 0.30},
            {"ticker": "B", "strain": 50, "gap": 0.0, "dcf": 0.6, "ret_1y": 0.05},
            {"ticker": "C", "strain": 100, "gap": -40.0, "dcf": 0.2, "ret_1y": -0.20},
            {"ticker": "D", "strain": 25, "gap": 10.0, "dcf": None, "ret_1y": 0.10},
        ])

    def test_each_row_carries_its_three_component_percentiles(self):
        r = self.rows()[0]
        for k in ("pStrain", "pDrift", "pDcf"):
            assert k in r

    def test_all_three_are_oriented_so_higher_is_more_attractive(self):
        by = {r["ticker"]: r for r in self.rows()}
        assert by["A"]["pStrain"] > by["C"]["pStrain"]   # clean accounts
        assert by["A"]["pDrift"] > by["C"]["pDrift"]     # price behind estimates
        assert by["A"]["pDcf"] > by["C"]["pDcf"]         # model value above price

    def test_a_missing_component_is_none_not_zero(self):
        # Zero would read as "worst on this measure" rather than "no reading", and the
        # client averages over what is present.
        by = {r["ticker"]: r for r in self.rows()}
        assert by["D"]["pDcf"] is None
        assert by["D"]["pStrain"] is not None

    def test_the_shipped_score_is_the_geometric_mean_of_what_is_present(self):
        import math
        for r in self.rows():
            legs = [r["pStrain"], build.drift_leg(r["pDrift"], r.get("pRev")), r["pDcf"], r["pMom"]]
            parts = [max(p, build.P_FLOOR) for p in legs if p is not None]
            want = math.exp(sum(math.log(p) for p in parts) / len(parts))
            assert abs(r["score"] - want) < 1e-9

    def test_complete_says_whether_all_four_are_present(self):
        by = {r["ticker"]: r for r in self.rows()}
        assert by["A"]["complete"] is True
        assert by["D"]["complete"] is False


class TestMoves:
    """The move since first scored is read back out of the record, never recomputed
    from a source that may have changed its universe since."""

    def lines(self):
        return {
            "KO": [
                {"d": "2026-09-12", "t": "KO", "s": .9, "r": .5, "e": None, "v": .4, "p": 60.0, "c": "USD"},
                {"d": "2026-09-13", "t": "KO", "s": .9, "r": .5, "e": .6, "v": .4, "p": 63.0, "c": "USD"},
                {"d": "2026-09-14", "t": "KO", "s": .9, "r": .5, "e": .6, "v": .4, "p": 66.0, "c": "USD"},
            ],
            "NOPX": [{"d": "2026-09-12", "t": "NOPX", "s": .1, "r": .1, "e": None, "v": None, "p": None, "c": None}],
            "ONEDAY": [{"d": "2026-09-14", "t": "ONEDAY", "s": .5, "r": .5, "e": .5, "v": .5, "p": 10.0, "c": "USD"}],
            "SWAP": [
                {"d": "2026-09-12", "t": "SWAP", "s": .5, "r": .5, "e": None, "v": .5, "p": 10.0, "c": "AUD"},
                {"d": "2026-09-14", "t": "SWAP", "s": .5, "r": .5, "e": .5, "v": .5, "p": 7.0, "c": "USD"},
            ],
        }

    def test_move_is_first_price_to_latest_price_in_percent(self):
        moves, since, n = build.moves_since_first(self.lines())
        assert moves["KO"]["move"] == 10.0
        assert moves["KO"]["from"] == "2026-09-12"
        assert since == "2026-09-12" and n == 3

    def test_carries_the_components_from_the_first_day_not_the_latest(self):
        # Day one had no "e"; the chart must score that day the way it was scored.
        moves, _, _ = build.moves_since_first(self.lines())
        # Lines before 06/10/2026 carry no "m": the trend leg is absent, not zero.
        assert moves["KO"]["h0"] == [.9, .5, None, .4, None, 0, None, None]

    def test_no_move_without_two_priced_days_in_one_currency(self):
        moves, _, _ = build.moves_since_first(self.lines())
        assert "NOPX" not in moves
        assert "ONEDAY" not in moves
        assert "SWAP" not in moves   # a currency change is not a price move

    def test_reads_the_record_in_date_order_whatever_order_it_was_written(self, tmp_path):
        path = tmp_path / "h.jsonl"
        path.write_text(
            '{"d":"2026-09-14","t":"KO","s":0.9,"r":0.5,"e":0.6,"v":0.4,"p":66.0,"c":"USD"}\n'
            '{"d":"2026-09-12","t":"KO","s":0.9,"r":0.5,"e":null,"v":0.4,"p":60.0,"c":"USD"}\n',
            encoding="utf-8")
        h = build.read_history(path)
        assert [r["d"] for r in h["KO"]] == ["2026-09-12", "2026-09-14"]
        assert build.moves_since_first(h)[0]["KO"]["move"] == 10.0


class TestHistory:
    """One line per company per build, so that in a few months the page can plot what
    the score DID against what it said. Nothing in the data that exists today
    correlates strongly with a composite of three near-independent measures - scanned
    on 12/09/2026 across the page's own fields, Shortfall's underlying ratios and 25
    Yahoo fields on all 494, best non-arithmetic result rho -0.31 - and the one thing
    that should, forward return, cannot be measured without a history."""

    def rows(self):
        return [
            {"ticker": "AMD", "pStrain": 0.1, "pDrift": 0.9, "pDcf": None, "complete": False},
            {"ticker": "KO", "pStrain": 0.8, "pDrift": 0.4, "pDcf": 0.6, "complete": True},
        ]

    def test_appends_one_line_per_company_with_the_three_components_and_the_price(self, tmp_path):
        path = tmp_path / "history.jsonl"
        n = build.append_history(self.rows(), {"KO": [61.5, "USD"]}, "2026-09-12", path)
        lines = [json.loads(l) for l in path.read_text().splitlines()]
        assert n == 2 and len(lines) == 2
        ko = next(l for l in lines if l["t"] == "KO")
        assert ko["d"] == "2026-09-12"
        assert ko["s"] == 0.8 and ko["r"] == 0.4 and ko["v"] == 0.6
        assert ko["p"] == 61.5 and ko["c"] == "USD"

    def test_records_the_components_not_the_score(self):
        # The weights are user-adjustable. Recording the equal-weight score would fix
        # one weighting for ever; recording the three inputs lets any weighting be
        # tested against what happened afterwards.
        import tempfile
        from pathlib import Path
        p = Path(tempfile.mkdtemp()) / "h.jsonl"
        build.append_history(self.rows(), {}, "2026-09-12", p)
        line = json.loads(p.read_text().splitlines()[0])
        assert "score" not in line and "rank" not in line

    def test_a_company_with_no_price_is_still_recorded_with_none(self, tmp_path):
        # No price today does not mean no score today. The row is kept so the
        # component history is complete; the return simply cannot be computed from it.
        path = tmp_path / "h.jsonl"
        build.append_history(self.rows(), {}, "2026-09-12", path)
        amd = next(json.loads(l) for l in path.read_text().splitlines() if '"AMD"' in l)
        assert amd["p"] is None and amd["v"] is None

    def test_does_not_write_the_same_day_twice(self, tmp_path):
        # The build can run more than once a day - a manual dispatch after the cron, a
        # rebase that re-runs it. A second line for the same date would double-count
        # that day in every later average.
        path = tmp_path / "h.jsonl"
        build.append_history(self.rows(), {}, "2026-09-12", path)
        n = build.append_history(self.rows(), {}, "2026-09-12", path)
        assert n == 0
        assert len(path.read_text().splitlines()) == 2

    def test_appends_rather_than_overwrites_on_a_new_day(self, tmp_path):
        path = tmp_path / "h.jsonl"
        build.append_history(self.rows(), {}, "2026-09-12", path)
        build.append_history(self.rows(), {}, "2026-09-13", path)
        assert len(path.read_text().splitlines()) == 4


class TestBloombergIngest:
    """The quarterly cohorts are built by the same join and rank as the page, from an
    estimate history and a price history, one line per name per cohort date."""

    def _ingest(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("ingest", Path(__file__).parent / "bbg" / "ingest.py")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod

    def test_a_cohort_line_carries_three_legs_and_the_price_on_the_day(self):
        ing = self._ingest()
        t1, t2, t3 = ing.SAMPLE["tickers"][:3]
        q = ing.QUARTERS
        eps = {t1: {q[0]: 1.0, q[1]: 1.2}, t2: {q[0]: 1.0, q[1]: 0.9}, t3: {q[0]: 1.0, q[1]: 1.0}}
        prices = {t1: {q[0]: 10.0, q[1]: 10.0}, t2: {q[0]: 10.0, q[1]: 12.0}, t3: {q[0]: 10.0, q[1]: 10.0}}
        names = [{"ticker": t, "name": t, "sector": "Technology", "market": "US", "composite": c, "applicable": 6}
                 for t, c in ((t1, 10), (t2, 50), (t3, 90))]
        value = {t1: 20.0, t2: 6.0, t3: 10.0}
        lines = [json.loads(l) for l in ing.cohort_lines(eps, prices, names, value)]
        first = [l for l in lines if l["d"] == q[1]]
        assert len(first) == 3
        best = {l["t"]: l for l in first}[t1]
        # estimates up 20%, price flat, cleanest accounts, value twice the price: top on all
        assert best["s"] == 1.0 and best["r"] == 1.0 and best["e"] == 1.0 and best["v"] == 1.0
        assert best["p"] == 10.0 and best["c"] == "USD" and best["b"] == 1

    def test_a_name_missing_the_prior_quarter_gets_no_line_that_date(self):
        ing = self._ingest()
        t1, t2 = ing.SAMPLE["tickers"][:2]
        q = ing.QUARTERS
        eps = {t1: {q[0]: 1.0, q[1]: 1.1}, t2: {q[1]: 1.1}}
        prices = {t1: {q[0]: 10.0, q[1]: 11.0}, t2: {q[0]: 10.0, q[1]: 11.0}}
        names = [{"ticker": t, "name": t, "sector": "Technology", "market": "US", "composite": 50, "applicable": 6} for t in (t1, t2)]
        lines = [json.loads(l) for l in ing.cohort_lines(eps, prices, names, {})]
        assert [l["t"] for l in lines if l["d"] == q[1]] == [t1]


class TestEvents:
    def test_event_dates_are_the_reconstructed_ones_plus_the_first_observed(self):
        h = {"KO": [
            {"d": "2025-06-30", "t": "KO", "b": 1, "p": 1, "s": .5},
            {"d": "2026-08-09", "t": "KO", "b": 1, "p": 1, "s": .5},
            {"d": "2026-09-12", "t": "KO", "p": 1, "s": .5},
            {"d": "2026-09-13", "t": "KO", "p": 1, "s": .5},
        ]}
        assert build.event_dates(h) == ["2025-06-30", "2026-08-09", "2026-09-12"]

    def test_events_carry_the_components_on_each_event_date_the_name_has_a_price(self):
        dates = ["2025-06-30", "2026-08-09", "2026-09-12"]
        lines = [
            {"d": "2025-06-30", "t": "KO", "p": 10, "s": .1, "r": .2, "e": .3, "v": .4},
            {"d": "2026-08-09", "t": "KO", "p": None, "s": .5, "r": .5, "e": .5, "v": .5},
            {"d": "2026-09-12", "t": "KO", "p": 12, "s": .9, "r": .8, "e": None, "v": .7},
        ]
        assert build.events_for(lines, dates, dates) == [[0, .1, .2, .3, .4, None, 0, None, None, None, None], [2, .9, .8, None, .7, None, 0, None, None, None, None]]

    def test_a_reconstructed_day_is_flagged_so_the_page_can_drop_its_hindsight_legs(self):
        dates = ["2025-06-30", "2026-09-12"]
        lines = [
            {"d": "2025-06-30", "t": "KO", "b": 1, "p": 10, "s": .1, "r": .2, "e": .3, "v": .4},
            {"d": "2026-09-12", "t": "KO", "p": 12, "s": .9, "r": .8, "e": .7, "v": .6},
        ]
        ev = build.events_for(lines, dates, dates)
        assert [e[6] for e in ev] == [1, 0]


class TestReviewFindings0510:
    """From an external review on 03/10/2026, each one checked against live data
    before it was built. The cases are the ones that motivated each rule."""

    @staticmethod
    def _row(t, strain=50.0, gap=0.0, rev=0.0, dcf=None, sector=None, thin=False):
        return {"ticker": t, "strain": strain, "gap": gap, "rev": rev, "dcf": dcf,
                "sector": sector, "thin": thin}

    def test_a_thin_name_loses_its_drift_leg_and_scores_on_the_other_two(self):
        # CPT sat second on Consensus Drift on ONE analyst. Its drift leg must be
        # missing, not low: it is averaged over the legs that remain.
        rows = [self._row("CPT", gap=56.0, rev=40.0, dcf=1.0, thin=True),
                self._row("A", gap=10.0, rev=5.0, dcf=0.5),
                self._row("B", gap=-5.0, rev=-1.0, dcf=0.4)]
        by = {r["ticker"]: r for r in build.rank_rows(rows)}
        assert by["CPT"]["pDrift"] is None and by["CPT"]["pRev"] is None
        assert by["CPT"]["complete"] is False
        assert by["CPT"]["score"] > 0
        # and it is not in the distribution the others rank in: with it gone, A is top
        assert by["A"]["pDrift"] == 1.0

    def test_the_dcf_leg_ranks_within_sector_once_a_sector_is_big_enough(self):
        # Ten utilities all valued generously and ten tech names all valued low. Across
        # the universe every utility outranks every tech name; within sector each
        # group spans the full range, which is the point.
        rows = ([self._row(f"U{i}", dcf=1.5 + i / 100, sector="Utilities") for i in range(10)]
                + [self._row(f"T{i}", dcf=0.2 + i / 100, sector="Technology") for i in range(10)])
        by = {r["ticker"]: r for r in build.rank_rows([dict(r) for r in rows])}
        assert by["T9"]["pDcf"] == pytest.approx(1.0)
        assert by["U0"]["pDcf"] == pytest.approx(0.0)

    def test_a_small_sector_is_ranked_against_everyone(self):
        rows = ([self._row(f"U{i}", dcf=1.0 + i / 10, sector="Utilities") for i in range(10)]
                + [self._row("LONE", dcf=0.05, sector="Other")])
        by = {r["ticker"]: r for r in build.rank_rows([dict(r) for r in rows])}
        assert by["LONE"]["pDcf"] == pytest.approx(0.0)   # lowest of all eleven, not 0.5 of one

    def test_the_band_comes_from_the_same_cohort_as_the_score(self):
        # A cell's colour must never disagree with what the leg contributed.
        rows = ([self._row(f"U{i}", dcf=1.5 + i / 100, sector="Energy") for i in range(10)]
                + [self._row(f"T{i}", dcf=0.2 + i / 100, sector="Technology") for i in range(10)])
        names = [{"ticker": r["ticker"], "name": r["ticker"], "sector": r["sector"],
                  "market": "M", "composite": 50.0, "applicable": 6} for r in rows]
        drift = [{"ticker": r["ticker"], "gap": 0.0, "rev": 0.0} for r in rows]
        by = {r["ticker"]: r for r in build.join(names, drift, {r["ticker"]: r["dcf"] for r in rows})}
        assert by["T9"]["dcfband"] == "cheaper"     # the best of its own sector
        assert by["U0"]["dcfband"] == "dearer"      # the worst of its own sector

    def test_reads_each_sources_own_date(self):
        js = 'window.SHORTFALL = ' + json.dumps({"names": [], "as_of": "2026-09-29"}) + ';'
        assert build.shortfall_asof(js) == "2026-09-29"
        assert build.drift_asof('<span>updated <b>2026-10-04</b></span>') == "2026-10-04"
        assert build.drift_asof("<html>redesigned</html>") is None
        assert build.days_old("2026-09-20", "2026-10-05") == 15
        assert build.days_old(None, "2026-10-05") is None

    def test_leg_rho_measures_what_it_says(self):
        rows = [{"a": i, "b": i, "c": -i} for i in range(20)]
        assert build.leg_rho(rows, "a", "b") == pytest.approx(1.0)
        assert build.leg_rho(rows, "a", "c") == pytest.approx(-1.0)


class TestPriceTrend:
    """The fourth leg, 06/10/2026: Shortfall's 12-month return, ranked within market.
    Tested on 15 years of this universe's prices before it was added; see rank_rows."""

    def rows(self):
        return build.rank_rows([
            {"ticker": "U1", "market": "US", "strain": 50, "gap": 0.0, "dcf": 1.0, "ret_1y": 0.10},
            {"ticker": "U2", "market": "US", "strain": 50, "gap": 0.0, "dcf": 1.0, "ret_1y": 0.20},
            {"ticker": "A1", "market": "ASX", "strain": 50, "gap": 0.0, "dcf": 1.0, "ret_1y": 0.50},
            {"ticker": "A2", "market": "ASX", "strain": 50, "gap": 0.0, "dcf": 1.0, "ret_1y": 0.60},
        ])

    def test_a_higher_return_ranks_higher(self):
        by = {r["ticker"]: r for r in self.rows()}
        assert by["U2"]["pMom"] > by["U1"]["pMom"]

    def test_ranked_within_market_not_across(self):
        # Across both, the best US name would sit at a third, below both ASX names,
        # because the ASX had the stronger year. Within market it tops its own.
        by = {r["ticker"]: r for r in self.rows()}
        assert by["U2"]["pMom"] == pytest.approx(1.0)
        assert by["A1"]["pMom"] == pytest.approx(0.0)

    def test_no_return_is_no_reading(self):
        rows = build.rank_rows([
            {"ticker": "X", "market": "US", "strain": 50, "gap": 0.0, "dcf": 1.0, "ret_1y": None},
            {"ticker": "Y", "market": "US", "strain": 50, "gap": 0.0, "dcf": 1.0, "ret_1y": 0.1},
        ])
        by = {r["ticker"]: r for r in rows}
        assert by["X"]["pMom"] is None and by["X"]["complete"] is False

    def test_the_record_carries_it(self, tmp_path):
        path = tmp_path / "h.jsonl"
        build.append_history(self.rows(), {}, "2026-10-06", path)
        line = json.loads(path.read_text(encoding="utf-8").splitlines()[0])
        assert "m" in line and line["m"] is not None


class TestExtendedRecord:
    """The 2021-2024 cohorts ("b": 1, "x": 1): no strain leg, still events; the table's
    move ignores them."""

    def history(self):
        return {"KO": [
            {"d": "2021-06-30", "t": "KO", "p": 50.0, "s": None, "r": .3, "e": .4, "v": None, "m": .5, "b": 1, "x": 1},
            {"d": "2025-06-30", "t": "KO", "p": 60.0, "s": .9, "r": .5, "e": .2, "v": .4, "b": 1},
            {"d": "2026-09-12", "t": "KO", "p": 66.0, "s": .9, "r": .5, "e": None, "v": .4},
        ]}

    def test_an_extended_line_with_no_strain_is_still_an_event(self):
        h = self.history()
        dates = ["2021-06-30", "2025-06-30", "2026-09-12"]
        ev = build.events_for(h["KO"], dates, dates)
        assert ev[0][0] == 0 and ev[0][1] is None and ev[0][6] == 1

    def test_the_table_move_starts_outside_the_extended_record(self):
        moves, since, n = build.moves_since_first(self.history())
        assert moves["KO"]["from"] == "2025-06-30"
        assert moves["KO"]["move"] == 10.0          # 60 -> 66, not 50 -> 66
        assert since == "2025-06-30" and n == 2

    def test_the_path_still_runs_from_the_earliest_line(self):
        moves, _, _ = build.moves_since_first(self.history())
        assert moves["KO"]["i0"] == 0 and moves["KO"]["mvs"][0] == 0.0


class TestFixes1312:
    """Faults confirmed 13/12/2026."""

    @staticmethod
    def _name(t, sector="Technology", **kw):
        return {"ticker": t, "name": t, "sector": sector, "market": "M",
                "composite": 50.0, "applicable": 6, **kw}

    @staticmethod
    def _drift(t, sector="Technology"):
        return {"ticker": t, "sector": sector, "gap": 0.0, "rev": 0.0}

    def test_debt_heavy_names_get_no_dcf_ratio(self):
        text = json.dumps({"ratios": {"CHTR": 7.16, "AAPL": 0.5}, "debt_heavy": ["CHTR"]})
        assert build.parse_dcf(text) == {"AAPL": 0.5, "CHTR": None}

    def test_a_row_with_no_applicable_dcf_leg_is_complete_on_three(self):
        names = [self._name("HBAN", ret_1y=0.1), self._name("CHTR", ret_1y=0.2),
                 self._name("AAPL", ret_1y=0.3), self._name("NODCF", ret_1y=0.4)]
        drift = [self._drift("HBAN", "Financial Services"), self._drift("CHTR"),
                 self._drift("AAPL"), self._drift("NODCF")]
        dcf = build.parse_dcf(json.dumps({"ratios": {"HBAN": 1.56, "CHTR": 7.16, "AAPL": 0.5},
                                          "debt_heavy": ["CHTR"]}))
        by = {r["ticker"]: r for r in build.join(names, drift, dcf)}
        assert by["HBAN"]["pDcf"] is None and by["HBAN"]["complete"] is True
        assert by["CHTR"]["pDcf"] is None and by["CHTR"]["complete"] is True
        assert by["AAPL"]["complete"] is True
        assert by["NODCF"]["complete"] is False     # a missing reading still counts

    def test_banks_reits_and_utilities_have_no_dcf_leg(self):
        secs = ["Financial Services", "Real Estate", "Utilities", "Technology"]
        names = [self._name(f"N{i}") for i in range(4)]
        drift = [self._drift(f"N{i}", s) for i, s in enumerate(secs)]
        by = {r["ticker"]: r for r in build.join(names, drift, {f"N{i}": 1.5 for i in range(4)})}
        assert [by[f"N{i}"]["pDcf"] for i in range(3)] == [None, None, None]
        assert by["N3"]["pDcf"] is not None

    def test_sector_is_yahoos_from_drift_with_shortfalls_as_fallback(self):
        names = [self._name("UNH", "Financials", ranked_against="Financials"),
                 self._name("MQG.AX", "Financials")]
        drift = [self._drift("UNH", "Healthcare"), self._drift("MQG.AX", "Unclassified")]
        by = {r["ticker"]: r for r in build.join(names, drift)}
        assert by["UNH"]["sector"] == "Healthcare"
        assert by["UNH"]["strain_vs"] == "Financials"
        assert by["MQG.AX"]["sector"] == "Financial Services"

    def test_a_dual_listing_is_ranked_once_on_its_primary_line(self):
        names = [self._name("NEM"), self._name("NEM.AX"), self._name("RMD.AX")]
        drift = [self._drift("NEM"), self._drift("NEM.AX"), self._drift("RMD.AX")]
        assert sorted(r["ticker"] for r in build.join(names, drift)) == ["NEM", "RMD.AX"]

    def test_a_price_flat_for_five_trading_days_is_stale(self):
        # Ten names that move every day and one suspended at 5.12 from day 3.
        days = [f"2026-12-{d:02d}" for d in range(1, 10)]
        h = {f"L{k}": [{"d": d, "p": 10 + k + i, "c": "AUD"} for i, d in enumerate(days)]
             for k in range(10)}
        h["RWC.AX"] = [{"d": d, "p": 5.0 + (0.01 * i if i < 3 else 0.12), "c": "AUD"}
                       for i, d in enumerate(days)]
        prices = {t: [v[-1]["p"] + 1, "AUD"] for t, v in h.items() if t != "RWC.AX"}
        prices["RWC.AX"] = [5.12, "AUD"]
        assert build.stale_tickers(h, prices, "2026-12-10") == {"RWC.AX"}
        # Four flat trading days is not yet five.
        assert build.stale_tickers(h, {}, "2026-12-08") == set()

    def test_non_trading_days_do_not_count_toward_stale(self):
        # Every name flat on the same days is a weekend, not a suspension.
        days = [f"2026-12-{d:02d}" for d in range(1, 10)]
        h = {f"L{k}": [{"d": d, "p": 10 + k, "c": "USD"} for d in days] for k in range(10)}
        assert build.stale_tickers(h, {}, days[-1]) == set()

    def test_every_move_runs_from_one_common_date(self):
        h = {f"E{k}": [{"d": "2026-08-09", "t": f"E{k}", "p": 10.0, "c": "USD"},
                       {"d": "2026-08-16", "t": f"E{k}", "p": 20.0, "c": "USD"},
                       {"d": "2026-12-13", "t": f"E{k}", "p": 30.0, "c": "USD"}] for k in range(2)}
        h.update({f"L{k}": [{"d": "2026-08-16", "t": f"L{k}", "p": 20.0, "c": "USD"},
                            {"d": "2026-12-13", "t": f"L{k}", "p": 30.0, "c": "USD"}] for k in range(18)})
        moves, since, _ = build.moves_since_first(h)
        assert since == "2026-08-16"
        assert moves["E0"]["move"] == moves["L0"]["move"] == 50.0
        assert moves["E0"]["from"] == "2026-08-16"
        assert moves["E0"]["i0"] == 0        # the chart's path still starts at its first day


class TestOneMonthMove:
    def test_the_forward_move_rides_on_each_event(self):
        dates = ["2025-06-30", "2026-09-12"]
        lines = [
            {"d": "2025-06-30", "t": "KO", "b": 1, "p": 10, "s": None, "r": .2, "e": .3, "v": None, "m": .5, "f1": 0.031, "f6": 0.12},
            {"d": "2026-09-12", "t": "KO", "p": 12, "s": .9, "r": .8, "e": .7, "v": .6},
        ]
        ev = build.events_for(lines, dates, dates)
        assert ev[0][7] == 0.031 and ev[0][8] == 0.12 and ev[1][7] is None


def test_carried_dcf_prices_are_not_todays_price():
    # DCF Studio keeps a Yahoo-refused name's old price for up to 7 days, under "carried".
    # Recording it as today's price would date it wrongly and, after 5 flat days, drop
    # the name as delisted.
    text = json.dumps({"prices": {"AAA": [10.0, "USD"], "BBB": [20.0, "USD"]},
                       "carried": {"BBB": "2026-12-12"}})
    assert build.parse_dcf_prices(text) == {"AAA": [10.0, "USD"]}
