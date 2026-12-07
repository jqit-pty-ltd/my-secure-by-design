kind: minor
task: T-3650

The release step now carries the built page and a NOTICE as release assets, beside the two installers and the zip. Each is listed in the `SHA256SUMS` list with its SHA-256, and the release notes list the same hashes. This is the assets side only. The step deploys nothing, and the public repository's own workflow (a later row) publishes the page from the release.

The registry entry of My Secure by Design gains two keys, `pageAssets` and `notice`. `pageAssets` names the page file in the inside repository (`page/mysbd.html` today). The page folder does not cross to the public repository. So the release reads the page from the inside source and copies it byte for byte. `notice` names the NOTICE file that the public repository keeps by hand. The release reads it from the public folder where the release is cut, and the promotion never writes it.

Three new refusals, all before the release tool is called:

- A release whose assets hold the page and no NOTICE is refused by gate `notice`. So is a NOTICE that is missing from `SHA256SUMS`, and a page whose line in the list is missing or holds another hash.
- A NOTICE is refused by gate `notice` unless it carries the three font copyright lines word for word (Inter, Space Grotesk and JetBrains Mono, with their own years and holders), says the fonts are used under the SIL Open Font License, Version 1.1, and carries the full text of that licence. <!-- language-ok --> The licence text is checked by a hash of the text as the fonts' own licence files publish it. The check reads one file and makes no network call.
- The release plan accepts only the fields of a release. A field that asks for a deployment (a ref, a branch, a Pages option) is refused by gate `deploy-route`. The release ref must be the release's own tag, `v` and the version, on the public folder's HEAD. A tag that already sits on another commit is refused.

No web address goes into the page. The page in the assets is the built file, byte for byte.

The mode's reference gains the words of the README section that tells a reader how to compare the page's hash with the list.
