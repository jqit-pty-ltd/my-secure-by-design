# Contributing to mysbd <!-- language-ok -->

## Made-Up Examples Only

Made-up examples only. A real design, a real client name, a real address or a real identifier is never a test case, an example or a learning. Every case in `cases/` is invented, and every change is scanned for secrets, names and identifier shapes (`node scripts/check-output.mjs scan-folder --folder cases --terms <term file kept outside the repository>`).

## The Local Page

The page (`page/mysbd.html`) is written by `node page/build-page.mjs` and never edited by hand. Its cases are the cases in `cases/`, so the same rule holds for it. The rule is made-up examples only, and a design or library of ours is never loaded into the page for a test. The page has two modes (the design mode's questions and the vendor mode) and warns about the vendor's confidentiality agreement before the copy.

The paste way makes no network call and the page stores nothing. Its one network call is the key way's single request to a provider the user picks. The request carries the pack and the files the user chose, as made-up PDFs in `cases/modes/files/` or built in the selftest. A change that adds any other network call is refused by `node page/page.selftest.mjs`.

A provider's limits are data rows in `page/provider-limits.mjs`, read from the provider's own documentation pages. Each row has its figure or "not established", the pages it came from and the date. Where two pages disagree the lower figure wins and both pages are named. A figure is never typed from memory or taken from a search summary. The selftest checks the shape of the rows and fetches nothing.

The cases for the two modes and the key way live in `cases/modes/`. They follow one rule: made-up answers, made-up vendors, made-up reports and fake provider replies only. They never hold a real key, a real design of ours or a real vendor report. Run it as `node page/page.selftest.mjs > <log> 2>&1` (the browser rows need the playwright package: set `MYSBD_PLAYWRIGHT` to its folder) and put the last line in the pull request.

## A Change to the Skill Text

The text in `SKILL.md` is fixed by a recorded decision. A change is a new decision first, then a pull request that moves the supplied text in `cases/skill-text.supplied.md` and the body of `SKILL.md` together.

## A Learning

A learning is a rule about method, never a fact about a design. It is written in general words with a made-up example, and it is proposed in chat first. It reaches `LEARNINGS.md` only through a reviewed pull request on a learning the user approved. Each learning adds one dated row with four parts (symptom, root cause, smallest fix, the eval case that catches it). It also adds that eval case under `cases/`. The version moves through one fragment in `changelog.d/`, never by hand.

## Before You Open a Pull Request

Run `node scripts/check-output.selftest.mjs > <log> 2>&1`, read the last line and put it in the pull request. A change to the -github mode also runs `scripts/scan.selftest.ps1`, `scripts/check-register-sync.selftest.ps1` and `scripts/mysbd-move.selftest.ps1` (pwsh 7).
