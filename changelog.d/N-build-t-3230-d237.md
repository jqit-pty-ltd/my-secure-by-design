kind: patch
task: T-3230

The local page `page/mysbd.html` is rebuilt from the skill as it stands. It had gone stale when the skill text changed in T-3510, which added the Rating words section and changed the Run end wording. The pack the page copies then no longer matched `SKILL.md` byte for byte. The page selftest's two stale-page rows now pass again, with the browser rows run.
