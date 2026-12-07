kind: patch
task: T-3660

The skill text now says that each section of the assessment is a level-2 Markdown heading with its number and name, as listed. The new sentence sits in the fixed text, on the line after "Markdown, in this order:". The supplied copy of the text carries the same line, and the local page is rebuilt so its pack holds it.

Before this, the text said "Markdown, in this order" and never said that a section is a heading. A model that read it literally wrote the nine sections as bold lines. The checker found no heading for any of them and refused the answer with SECTION-MISSING nine times. The checker keeps every rule it had. It still needs a heading.

New rows in the checker selftest hold the cases. The bold-line answer is refused nine times. The same answer with level-2 headings passes the section rule. The sentence appears once in the fixed text and once in the supplied text, and not in the vendor mode text.
