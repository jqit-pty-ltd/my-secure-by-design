# Word and PDF: The Chat's Own Route

The skill never builds a Word or PDF file itself. It calls no converter, library or network service to make one. When the user asks for a Word or PDF file, the chat makes it with its own tools.

1. Read the format sheet by its path: `plugins/jqit-skills/skills/mysbd/references/mysbd-format.md`. Read it only. Change nothing in it.

2. Make the `.docx` or `.pdf` with the chat's own tools.

3. Follow the sheet's sections in its order, and use the table columns it gives for each section.

4. Put the assessment text only into the file. Add nothing from a library, and nothing that is only for the maker's own team.

5. If the chat cannot make the file, reply with the assessment in Markdown and say so in one line. For example: "I could not make the Word file here, so this is the Markdown."

The HTML report is not the fallback for this route. A chat with no code tools cannot run the builder that makes it.
