kind: minor
task: T-3651

The three pages of My Secure by Design now link to each other, and a check proves it. The landing page, the GitHub home page and the GitHub Pages site each carry a link to the other two. The link sits in a place a reader finds without scrolling to the end. It appears again in the foot.

A new product map, references/product-map.json, holds the three addresses in one row. It is the one source. The check, the -github recipe and the landing page build all read it. A copy of it kept in another repository is refused when it differs.

The new check, scripts/check-three-page-links.mjs, reads one page and the map and says which link is missing or misplaced. It reads files only, makes no network call and prints the same lines every time. The -github recipe now writes both links into a README near the top and in the foot, and one new eval assertion holds it. The public README changes through the next run of the mode, not here.
