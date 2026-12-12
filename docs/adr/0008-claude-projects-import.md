# ADR 0008: Importing claude.ai projects
Status: accepted.
- There is no public API to list a subscriber's claude.ai projects, and the app never reads Claude credentials or browser sessions. The source is the account's data export.
- Only `projects.json` or `projects/*.json` entries are decompressed. Conversations, memory and account files are not opened.
- The export format is not documented and can change. Documents are written as read-only copies under safe file names.
