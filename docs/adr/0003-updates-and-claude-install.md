# ADR 0003: In-app updates and Claude Code install
Status: accepted.
- Updates: `electron-updater` with GitHub releases, downloaded only after a click. The installer is unsigned, so trust rests on this repository: protect the account with two-factor authentication.
- Claude Code: downloaded from Anthropic's release server into a folder the user picks, checked against the published SHA-256 and the Windows signature. It does not update itself there (`DISABLE_AUTOUPDATER`).
- Account e-mail: Claude Code injects it on plan connections and no setting was found to stop it (tested with a fake account against a local server). The system prompt forbids repeating it.
