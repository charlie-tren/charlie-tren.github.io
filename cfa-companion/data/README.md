# Authoring conventions

Every question is written from scratch. No curriculum text, no provider question is
reproduced. Follow the exam's own stem rules, because they are most of what makes a
question feel like a real one:

- Three choices, exactly. Never "all of the above" or "A and B only".
- One qualifier per stem where a judgement is involved: most likely, least likely,
  best described, most appropriate, most accurate, least appropriate, least accurate.
- Never "except", never "true" or "false", and avoid "not".
- Distractors are the common calculation slip and the common reasoning error, not
  noise. Say which slip produces each one in `distractors`.
- A question should be answerable in about 90 seconds.
- Length must not point at the answer, at either end. Keep the three worded choices
  within about 1.3 times of each other; across the bank the answer is longest, middle
  and shortest about a third each. Making the wrong choices fuller to stop the answer
  being longest made it the shortest in 89 of 115, which is the same tell.
- Choices that are figures go in ascending order, as the exam lists them.
- A calculation's `solution` is a list of steps, one move each with its reason,
  ending on the figure in the right choice.
- Multiplication is written ×, never x.
- The page shuffles worded choices on every showing, so their stored order is free.
- A calculation has a generator in `gens/<topic>.js` (see `gens/README.md`), so a
  repeat shows fresh numbers.

`python tools/validate.py` enforces all of these.

## Schema

    {
      "id": "fi-004",                     unique, topic prefix
      "ref": "Modified duration",         what it tests, shown in review
      "calc": true,                       needs arithmetic
      "stem": "...",
      "choices": ["...", "...", "..."],
      "answer": 1,                        index into choices
      "solution": ["Step one.", "Step two."],    a string when calc is false
      "distractors": ["why this is tempting", "", "why this is tempting"]
    }

`distractors` is index-aligned with `choices`; the correct one is an empty string.
