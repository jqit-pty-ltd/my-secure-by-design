# Word and PDF

## Word: The Skill's Own Writer

The skill makes the Word file itself, with `scripts/build-docx.mjs`. It takes the same options as the HTML builder and writes one `mysbd-report.docx` into the folder the user names.

Add `-plain` for the same file without the JQiT branding.

The writer checks the assessment first. The file holds the assessment text only: no macro, no script, no link and no picture.

`scripts/check-docx.mjs` checks the file.

If the chat cannot run the writer, reply with the assessment in Markdown and say so in one line. For example: "I could not make the Word file here, so this is the Markdown."

## PDF: The Chat's Own Route

The skill never builds a PDF file itself. It calls no converter, library or network service to make one.

When the user asks for a PDF file, the chat makes it with its own tools.

1. Read the format sheet by its path: `plugins/jqit-skills/skills/mysbd/references/mysbd-format.md`. Read it only. Change nothing in it.

2. Make the `.pdf` with the chat's own tools.

3. Follow the sheet's sections in its order, and use the table columns it gives for each section.

4. Put the assessment text only into the file. Add nothing from a library, and nothing that is only for the maker's own team.

5. If the chat cannot make the file, reply with the assessment in Markdown and say so in one line. For example: "I could not make the PDF file here, so this is the Markdown."

The HTML report is not the fallback for this route. A chat with no code tools cannot run the builder that makes it.
