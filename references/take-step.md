# Take Step

**Take step** (the data-flywheel library, read only). When this skill runs, run `pwsh -NoProfile -File <the data-flywheel skill's folder>/scripts/take-library.ps1 -Skill sbd -Library <the board store's library folder> -Job "<the job in a few words>"`. Apply the `entry:` lines it prints as house rules after this skill's own fixed rules. A fixed rule wins a clash (name the loser with `-Lost <id>=<fixed rule>` and the script prints `clash: <id> lost to fixed rule <name>`). This skill copies no entry. The run's output carries the last line (`take-library: sbd applied <ids>`), which reads `applied none` with no library folder or no entry.

**When this skill writes a report, a deck or a register,** it also takes the library's language, layout and diagram rules. Make one call per mark, with the same script and the same `-Library`. Use `-Skill language`, then `-Skill ppt`, then `-Skill diagram`, in that order after the sbd call, so the order across all four calls is sbd, language, ppt, diagram. Apply each call's entries in that order, after this skill's own sbd method rules and after its fixed rules. The skill has no switch for this, so the three calls follow what the run writes (a report, a deck or a register). A run that writes none of them makes the sbd call only.

A fixed rule wins a clash on every call (name the loser with `-Lost` as above). This skill copies no entry of any mark.

**The job and the mode.** The `-Job` words are a short description of the job, in plain ASCII and at most 300 characters. Each of the four calls carries the same words. The script keeps the entries that fit them, strongest first, and stops at its budget (its ok line prints `bytes` and `cut`). The step runs at the start of each mode this skill enters, so a session whose context was compacted takes its house rules again.

A diagrams entry carries two marks (diagram and ppt), so the two calls print it twice. Apply a repeated id once, at its first place in the order.

Print the applied line of each call. A run that writes a report, a deck or a register then ends with four lines: `take-library: sbd applied <ids>`, `take-library: language applied <ids>`, `take-library: ppt applied <ids>` and `take-library: diagram applied <ids>`. A call with no library folder or no entry says `applied none`.
