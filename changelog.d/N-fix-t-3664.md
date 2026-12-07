kind: minor
task: T-3664

The answer checker now reads a number in front of a section name. A level-2 heading such as `## 7. Controls Table` or `## 7) Controls Table` passes the section rule, as `## Controls Table` does. Before this, the controls section was matched at the start of the heading with no number allowed. The numbered form was refused with SECTION-MISSING, and the new skill text asks for each section with its number and name.

The check is not loosened beyond the number. The number must sit at the very start of a level-2 heading. It is digits, optional spaces, one full stop or closing bracket, and optional spaces.

A heading with a wrong name and a number is still refused. `## 7 Controls Table` and `## Controls Table 7.` are not stripped. A numbered level-1 title is still refused as TITLE.

The vendor answer was refused the same way for its vendor and verdict headings, so it reads the number the same way.

One small function, stripSectionNumber, holds the rule, and both heading readers call it. The page carries the checker, so mysbd.html is rebuilt with the build script. Only the checker and the script hash move.

The checker selftest gains a section of rows on made-up answers. No existing row was changed, weakened or deleted.
