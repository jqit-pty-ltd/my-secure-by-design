kind: patch
task: T-3636

The skill text now says what a fallback library's reference line carries. A new short Reference lines section sits after the Rating words section, outside the fixed block. It says the line is the pack's name, edition and date, in that order, separated by commas. Each part is copied from the pack's own Name, Edition and Date lines.

Before this, the text asked only for a name and an edition. An answer that followed it was refused for a missing date. The risk line, written by its Name line alone, was refused as not named. The checker keeps every rule it had. Its two reference refusals, REF-NOT-NAMED and REF-DATE-MISSING, now also print the line the library must carry. The local page is rebuilt so its pack holds the new text.

New rows in the checker selftest hold four cases. The old answer is refused, and the new form passes. A missing date and a missing edition are still refused. The refusal wording is checked too.
