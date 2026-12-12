# ADR 0001: Electron desktop app with built-in SQLite
Status: accepted.
Decision: Electron (Windows first), React UI, `node:sqlite` in the main process, typed IPC, no HTTP server.
Why: one-click install, no open port, no native module to rebuild.
Cost: large installer; nothing runs while the PC is off.
