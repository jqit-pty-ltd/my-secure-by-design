kind: minor
task: T-3486

The take step now also takes the library's language, layout and diagram rules whenever the skill writes a report, a deck or a register. It makes one call per mark, in the order sbd, language, ppt, diagram, after the skill's own sbd method rules and after its fixed rules. A fixed rule still wins a clash, a repeated id is applied once and nothing is copied into the skill. The run now prints four applied lines.
