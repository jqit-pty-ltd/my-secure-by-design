<!-- language-ok: the licence texts below are quoted word for word from their owners -->
# Notice for the baked deck engine

This folder holds the files that make the PowerPoint deck of My Secure by Design. Two kinds of file live here.

## The deck engine (JQiT's own)

`deckcore.mjs`, `diagram-layout.mjs` and `diagram-router-ortho.mjs` are the code of the jqit:ppt skill's deck engine. They are written by `../bake-deckcore.mjs`, which asks that skill's own `scripts/emit-deckcore.mjs` for the files, copies the router file the emitter does not write yet (the layout file imports it), and removes every comment, because the skill is public and the comments name things that are not. Each file starts with one line saying so. They are never edited by hand, and the type files are not baked. `../deckcore.check.selftest.mjs` fails when any of the three differs from what the bake writes now.

## pptxgenjs 4.0.1, and the `jszip` inside it (third-party, MIT)

`pptxgen.bundle.js` is the file `dist/pptxgen.bundle.js` of the npm package pptxgenjs 4.0.1, unchanged. pptxgenjs is released under the MIT licence. Its own banner reads `PptxGenJS 4.0.1`.

- Taken from: the npm tarball of pptxgenjs 4.0.1. The integrity of the tarball matched the value npm publishes: `sha512-TeJISr8wouAuXw4C1F/mC33xbZs/FuEG6nH9FG1Zj+nuPcGMP5YRHl6X+j3HSUnS1f3at6k75ZZXPMZlA5Lj9A==`.
- Size: 460889 bytes.
- In the offline page: the file is carried in a reversible form (`../safe-form.mjs`: a line continuation after each run of slashes inside a string, and an empty group at the opening of a regular expression). The form means what the file means, and reversing it gives the file byte for byte; the page build and the selftest check that against the hash.
- SHA-256 of `pptxgen.bundle.js`: `4fb9eac5cfefb213e2d8743c2b7151025f31bfb3f834c73c12062916daa0f3f8`. The same value is in `pptxgen.bundle.js.sha256`, and the page build and the selftest refuse any other file.

The bundle also carries `jszip`, which pptxgenjs uses to write the zip of a .pptx. `jszip` has a dual licence: its owners let a user take it under the MIT licence or under the GPL version 3. JQiT takes it under the MIT licence, and the text for both packages is below.

### pptxgenjs: the MIT licence

The MIT License (MIT) <!-- language-ok: licence text quoted word for word -->

Copyright (c) 2015-2022 Brent Ely

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell <!-- language-ok: licence text quoted word for word -->
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

### `jszip` 3.10.1: the MIT licence

The MIT License <!-- language-ok: licence text quoted word for word -->

Copyright (c) 2009-2016 Stuart Knightley, David Duponchel, Franz Buchinger, António Afonso

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell <!-- language-ok: licence text quoted word for word -->
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
