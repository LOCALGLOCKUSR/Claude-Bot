# Claude Bot (working name)

A Windows desktop app to create pixel-avatar bots and chat with them, using your own Claude plan or API key.
Independent project, not made or endorsed by Anthropic. [Français](README.fr.md)

**Status: early V1.** Chat only: bots have no tools and cannot touch your files.

## Install
Download `ClaudeBot-Setup-*.exe` from the build artifacts (Actions tab) and run it.
The installer is unsigned, so Windows SmartScreen will warn you ("More info" then "Run anyway").

## Connect
- **Claude plan:** install [Claude Code](https://code.claude.com/docs/en/setup) with the native installer, run `claude`, then `/login`. The app drives your own unmodified `claude` binary and never reads your credentials. For your personal use only.
- **API key:** paste it in Settings. It is encrypted with the OS keystore.

## Develop
`npm ci`, then `npm run dev`, `npm test`, `npm run dist`. Node 22.13+.

## Roadmap
1. Bots and chat (this version)
2. Projects, repositories and tools with approvals
3. Teams and managers
4. Connectors and scheduled tasks
