# ADR 0006: File changes without tools
Status: accepted. Replaces the read-only limit of ADR 0005.
- Bots still have no tools. They write whole files between markers in their reply; the app parses the saved reply and writes. No command is ever run.
- Per project: read, manual (default is read) or auto.
- Writes stay inside the chosen files and folders: no hidden or secret-looking names, no links, no dependency folders, no binaries. A file the bot did not receive in full is never overwritten.
- The interface sends only a message id, an index and a hash of what was shown. The previous content is stored for undo.
- Auto pauses on scripts and on removal of more than half of a file (above 10 lines). This is a heuristic, not a security boundary: prompt injection in project files remains possible.
