# mysbd - learnings (the why behind each rule) <!-- language-ok -->

One dated row for each learning: the symptom, the root cause, the smallest fix and the eval case that catches it. A learning adds a row here and one eval case under `cases/`. The version moves through one `changelog.d` fragment. A run never writes to this file. A row holds words and counts only, never a sentence or a name from a user's document.

## L1 - 2026-12-02 - the first risk matrix did not follow its own rule
**Symptom:** 4 of the 25 cells of the first hand-written risk matrix gave a rating that the stated product rule does not give.

**Root cause:** the matrix was typed by hand beside a rule written in words, and nothing compared the two.

**Smallest fix:** the selftest rebuilds every cell from the product rule and compares it with the pack.

**Eval case:** the selftest row "the risk matrix follows the product rule" in `scripts/check-output.selftest.mjs`.
