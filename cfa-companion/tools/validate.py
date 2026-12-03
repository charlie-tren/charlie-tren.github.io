"""Check the question bank against the schema and the exam's own stem conventions.

Run from the cfa-companion directory:  python tools/validate.py
Exits 1 on any error. Warnings do not fail the build.
"""

import json
import pathlib
import re
import sys

DATA = pathlib.Path(__file__).resolve().parent.parent / "data"

QUALIFIERS = [
    "most likely", "least likely", "best described", "most appropriate",
    "most accurate", "least appropriate", "least accurate", "closest to",
    "most directly", "most consistent",
]

# Forms the Level I exam does not use. Each is a regex against the lower-cased stem.
BANNED = {
    r"\bexcept\b": "the exam does not use 'except'",
    r"all of the above": "the exam does not offer 'all of the above'",
    r"\ba and b\b": "the exam does not offer combination answers",
    r"\bnone of the above\b": "the exam does not offer 'none of the above'",
    r"which of the following is (true|false)": "the exam does not use true or false",
}

LONG_DASHES = (chr(0x2014), chr(0x2013))

# A choice that is just a number, with an optional currency and unit. The exam lists
# these in ascending order, so their order is fixed and the letter follows the value.
NUMERIC = re.compile(
    r"(?:[A-Z]{0,3}[$]|[A-Z]{3} ?)?\s*(-?[0-9,]*[.]?[0-9]+)\s*"
    r"(%|million|billion|m|years?|days|bps?|times|x)?[.]?"
)

# Giveaways a candidate learns without knowing the content. Chance is one in three,
# at either end: overcorrecting the longest answer made it the shortest in 89 of 115.
MAX_ANSWER_LONGEST = 0.40
FIGURE = re.compile(r"[0-9]")

errors: list[str] = []
warnings: list[str] = []


def main() -> int:
    index = json.loads((DATA / "index.json").read_text(encoding="utf-8"))
    seen_ids: dict[str, str] = {}
    counts = {}
    everything = []

    for topic in index["topics"]:
        key = topic["key"]
        path = DATA / f"{key}.json"
        if not path.exists():
            errors.append(f"{key}: no data file")
            continue
        try:
            questions = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"{key}.json: invalid JSON, {exc}")
            continue

        counts[key] = len(questions)
        for q in questions:
            check(q, key, seen_ids)
            for n, v in enumerate(q.get("variants", []), 1):
                alt = {**q, **v, "id": f"{q.get('id')}~{n}"}
                alt.pop("variants")
                if "exhibit" not in v:
                    alt.pop("exhibit", None)
                check(alt, key, seen_ids)
                if v["stem"] == q["stem"]:
                    errors.append(f"{key}/{alt['id']}: variant repeats the stem")
                everything.append(alt)
        everything.extend(q for q in questions if "choices" in q and "answer" in q)

    bank_checks(everything)

    total = sum(counts.values())
    target = sum(t["target"] for t in index["topics"])

    print(f"{'topic':<12}{'have':>6}{'target':>8}")
    for topic in index["topics"]:
        key = topic["key"]
        have = counts.get(key, 0)
        gap = "" if have >= topic["target"] else f"  need {topic['target'] - have} more"
        print(f"{key:<12}{have:>6}{topic['target']:>8}{gap}")
    print(f"{'TOTAL':<12}{total:>6}{target:>8}")

    for w in warnings:
        print(f"warning  {w}")
    for e in errors:
        print(f"ERROR    {e}")

    if errors:
        print(f"\n{len(errors)} error(s).")
        return 1
    print(f"\nNo errors. {len(warnings)} warning(s). {total} of {target} questions written.")
    return 0


def numeric_value(choice):
    m = NUMERIC.fullmatch(choice.strip())
    return float(m.group(1).replace(",", "")) if m else None


def bank_checks(questions) -> None:
    n = len(questions)
    if not n:
        return
    # Length is only a tell where the choices are words. A set of figures is
    # ordered by value and its lengths tie.
    worded = [q for q in questions if not all(FIGURE.search(c) for c in q["choices"])]
    for end, fn in (("longest", max), ("shortest", min)):
        hits = sum(
            1 for q in worded
            if len(q["choices"][q["answer"]]) == fn(len(c) for c in q["choices"])
        )
        if worded and hits / len(worded) > MAX_ANSWER_LONGEST:
            errors.append(
                f"the answer is the {end} choice in {hits} of {len(worded)} worded "
                f"questions ({hits / len(worded):.0%}); the cap is {MAX_ANSWER_LONGEST:.0%}"
            )


def check(q, key, seen_ids) -> None:
    qid = q.get("id", "<missing id>")
    where = f"{key}/{qid}"

    for field in ("id", "ref", "stem", "choices", "answer", "solution", "distractors"):
        if field not in q:
            errors.append(f"{where}: missing '{field}'")
            return

    if qid in seen_ids:
        errors.append(f"{where}: duplicate id, already used in {seen_ids[qid]}")
    seen_ids[qid] = key

    if len(q["choices"]) != 3:
        errors.append(f"{where}: {len(q['choices'])} choices, the exam always has 3")
    if not isinstance(q["answer"], int) or not 0 <= q["answer"] < len(q["choices"]):
        errors.append(f"{where}: answer {q['answer']!r} is not a valid choice index")
        return
    if len(q["distractors"]) != len(q["choices"]):
        errors.append(f"{where}: distractors must align with choices")
    else:
        blanks = [i for i, d in enumerate(q["distractors"]) if not d.strip()]
        if blanks != [q["answer"]]:
            errors.append(
                f"{where}: the blank distractor must be the answer. "
                f"answer={q['answer']}, blanks={blanks}"
            )
    sol = q["solution"]
    if isinstance(sol, list):
        if len(sol) < 2 or not all(isinstance(x, str) and x.strip() for x in sol):
            errors.append(f"{where}: a stepped solution needs two or more non-empty steps")
    elif not isinstance(sol, str) or not sol.strip():
        errors.append(f"{where}: empty solution")
    if q.get("calc") and not isinstance(sol, list):
        errors.append(f"{where}: a calculation's solution is a list of steps")
    values = [numeric_value(c) for c in q["choices"]]
    if None not in values and values != sorted(values):
        errors.append(f"{where}: numeric choices must be in ascending order")
    if not all(FIGURE.search(c) for c in q["choices"]) and not all(c.endswith(".") for c in q["choices"]):
        errors.append(f"{where}: a worded choice ends with a full stop")
    if len(set(c.strip().lower() for c in q["choices"])) != 3:
        errors.append(f"{where}: two choices are identical")

    stem = q["stem"].lower()
    for pattern, why in BANNED.items():
        if re.search(pattern, stem):
            errors.append(f"{where}: {why}")
    if not any(qual in stem for qual in QUALIFIERS):
        warnings.append(f"{where}: stem carries no qualifier")
    if not q["stem"].rstrip().endswith(":") and "?" not in q["stem"]:
        warnings.append(f"{where}: stem is neither a question nor a lead-in ending in a colon")

    cells = []
    if "exhibit" in q:
        rows = q["exhibit"].get("rows") if isinstance(q["exhibit"], dict) else None
        if not rows or len(rows) < 2 or len({len(r) for r in rows}) != 1 or len(rows[0]) < 2:
            errors.append(f"{where}: an exhibit needs a header row and data rows of equal width")
        else:
            cells = [c for r in rows for c in r] + [q["exhibit"].get("title", "")]
            if not all(isinstance(c, str) for c in cells):
                errors.append(f"{where}: exhibit cells must be strings")
                cells = []
            elif "exhibit" not in stem:
                errors.append(f"{where}: the stem never points to its exhibit")

    steps = q["solution"] if isinstance(q["solution"], list) else [q["solution"]]
    for text in [q["stem"], *steps, *q["choices"], *q["distractors"], *cells]:
        if any(d in text for d in LONG_DASHES):
            errors.append(f"{where}: contains an em or en dash")


if __name__ == "__main__":
    sys.exit(main())
