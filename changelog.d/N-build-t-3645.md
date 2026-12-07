kind: minor
task: T-3645

The local page can now hand over the pack as one Markdown file. A new button, Download the pack as a file, sits beside Copy the pack. The file holds the same bytes as the copy action offers. The page makes it in the browser, so there is no network call and nothing is stored. The page also shows one short line to paste with the file, which asks the assistant to follow the attached file. Plain words beside the button say to use the file when the assistant refuses a long message.

The size warning now names its limit and says what it is. The figure of 60,000 characters is this page's own line. It is not the limit of any assistant. Chat assistants differ, and a pack under the figure can still be refused. The page names no assistant limit, because none has been read from a vendor's own page.

The page note no longer says the page writes no file. It writes one only when you press the download button.

The content policy keeps its directives. Only the hashes of the inline parts follow the rebuild. One static row of the page selftest moved. The rule that bans a url() in style now ignores a call whose name ends in URL, because the file action calls URL.createObjectURL. A new row proves the rule still catches a CSS url(). The page is rebuilt from the changed parts.
