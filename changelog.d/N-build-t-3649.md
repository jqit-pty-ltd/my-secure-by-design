kind: minor
task: T-3649

The skill gains the `-html` option. It opens the page that is installed with the skill in your default browser.

It does nothing else. It drafts no assessment, asks no question, makes no network call and writes no file. The page works with no network, so the skill opens the file on disk and never a web address.

The built page now ships in every install. The release zip and the installers carry `page/mysbd.html`. The page build sources stay in the source repository.

The ANZSIC source line of the page is registered in the promotion registry with the SHA-256 of its exact text. A test compares that hash with the text the page shows.

The page is rebuilt because the skill text is part of its pack.
