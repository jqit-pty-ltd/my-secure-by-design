kind: minor
task: T-3653

The local page has a new look. Its template, style, interface code, logic and build script are the architect's five reviewed files, copied byte for byte. The page is rebuilt from them.

The style carries three fonts as data inside the file: Inter, Space Grotesk and JetBrains Mono. The page still loads nothing from outside. A headless run in the light theme and in the dark theme logs no request but the page file itself. The first line of the style names each font's own copyright line and the SIL Open Font License, Version 1.1. <!-- language-ok -->

The content policy gains exactly one directive, font-src data:. Every other directive and source is unchanged. The default stays none. The script and the style stay pinned by hash. The connect source keeps its three provider addresses.

The page selftest changed in these ways:

- The row that banned any url() in the style now says that the only url() in the style is a data:font/woff2 font. It refuses any other url().
- A new row holds the policy to font-src data: and no other new source. It refuses a made-up policy that adds one.
- The row that lists the policy's directives now names font-src data:.
- Ten rows that pinned the old words of the page now read the words of the new page.

No row was deleted, and none was loosened. The visible copy of the rebuilt page passes the language checker in the executive register with 0 findings.

The one-road check, `check-nas-roads.ps1`, now skips only the base64 text inside an embedded woff2 font. It still reads the rest of the line, and it still reads any other data: type. The base64 text of a font can hold two slashes in front of letters, which the check took for a network path.
