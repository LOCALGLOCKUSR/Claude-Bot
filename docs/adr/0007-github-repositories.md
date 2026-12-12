# ADR 0007: Public GitHub repositories
Status: accepted.
- The main process lists the tree (one API call) and downloads text files from raw.githubusercontent.com. No token, no git, no archive extraction, public repositories only.
- Only `owner/name` is accepted. Paths are checked before writing; links, hidden files, secret-looking names and dependency folders are skipped.
- The copy lives in the app data folder, is read-only for bots, and is deleted with the source or project.
- Unauthenticated limits apply (60 listings per hour). Repository text is untrusted, like any project file.
