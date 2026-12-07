kind: minor
task: T-3673

The assessment moves to a new structure of thirteen sections, numbered 0 to 12. Sections 0 to 6 are Summary, Solution overview, Scope, Data classification, Architecture, Architecture alignment and Threat model - standard. The rest are Threat model - AI, Security controls, Deviations, Residual risks, Assurance and References. The AI threat model, section 7, is present only when the solution has an AI component.

One chain of IDs runs through the document. A threat names the component or flow it targets. A control names the threats it answers. A deviation names what it departs from. A residual risk names the deviation or threat it comes from.

The skill's format text and its last task step change to match. Gaps are now raised inline, in the section they affect, in place of a list of open questions. The threat model method is chosen once for the assessment. STRIDE is the default and is the only method this release ships a fallback for, so MITRE ATT&CK and ATLAS are not offered yet.

The checker reads the new sections by name. It refuses an answer in the old numbering and names each section it lacks. It also checks the new columns and the ID chain. The page carries the same structure, because it carries the skill text and the checker whole. A section moved on one side only is refused by the page's parity rows.

The skill file stays under 13,000 bytes, the Skills Standard cap. The full layout of the thirteen sections, with its table columns, moved to references/mysbd-format.md. SKILL.md keeps the section list and one link to that file. The page build and its selftest read the layout from that file. The checker keeps the section names in its own code.
