kind: minor
task: T-3663

The local page's run-time words are rewritten. Three files are the architect's own v0_5 files, copied byte for byte: the template, the interface code and the logic. The page is rebuilt from them.

The run-time copy now reads 0 findings in the executive register. Before this, it read 24.

The content policy keeps every directive and every source. Only the script hash moves, because the script changed.

The page selftest changed in one row. The row that reads the limit for one PDF now reads the line `Limit for one PDF: not established.` Its three checks stay. No row was deleted, and none was loosened.
