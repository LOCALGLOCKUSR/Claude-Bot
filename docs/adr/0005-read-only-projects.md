# ADR 0005: Read-only projects
Status: accepted.
- The app reads the files and puts them in front of the request. No tool is enabled, so nothing can be written or run.
- Paths come only from system dialogs. Links are not followed; secret-looking files are skipped by name and content (a filter, not a guarantee); size is capped at 200,000 characters.
- With projects attached, the Claude Code session is not resumed, so the files are not accumulated at each turn.
- Writing to files needs a design for approvals first.
