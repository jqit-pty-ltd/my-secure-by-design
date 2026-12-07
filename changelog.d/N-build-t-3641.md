kind: patch
task: T-3641

The wording of five files that cross to the public copy now passes the language gate in the enterprise register. Four changelog fragments, one reference file and `SKILL.md` were reworded, and no meaning changed. Long sentences were split, one semicolon became two sentences, and one long fragment became two paragraphs.

Two headings in `SKILL.md`, Rating words and Reference lines, keep their words. The checker selftest finds each section by its heading. They are listed as exempt headings in the promotion registry, the same way Run end is.

The Reference lines section now also asks for the library's name from the context list, then a colon, in front of each reference line. Two live runs had written the lines without it, and the checker refused them with REF-LINE-MISSING. The checker is unchanged.

The local page no longer sends one fixed output cap of 16000 tokens to Anthropic. The cap now comes from data kept beside the other provider limits. Each model the provider's models page names carries its own maximum, and any other model gets a stated 64000. A live run on claude-sonnet-5-5 had been cut off at 16000, and the page rightly used nothing. A reply that stops at the cap is still refused, and a send still makes one request. The page is rebuilt from the changed text.
