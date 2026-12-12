<p align="center"><img src="docs/images/banner.svg" alt="Claude Bot, an unofficial project not affiliated with Anthropic" width="100%"></p>

<p align="center">
  <a href="https://github.com/LOCALGLOCKUSR/Claude-Bot/actions/workflows/build.yml"><img src="https://github.com/LOCALGLOCKUSR/Claude-Bot/actions/workflows/build.yml/badge.svg" alt="build"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4ADE80" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/platform-Windows-67D8EF" alt="Windows">
  <img src="https://img.shields.io/badge/status-beta-FFB066" alt="beta">
</p>

<p align="center"><b>English</b> · <a href="docs/README.fr.md">Français</a></p>

<p align="center">
  <a href="https://github.com/LOCALGLOCKUSR/Claude-Bot/releases/latest/download/ClaudeBot-Setup.exe"><img src="docs/images/download.svg" alt="Download for Windows" width="280"></a>
</p>

> [!IMPORTANT]
> **Unofficial project.** Claude Bot is not made, endorsed or supported by Anthropic, and has no affiliation with it. "Claude" and "Claude Code" are trademarks of Anthropic.

A Windows desktop app to create little pixel bots, each with its own face, role and instructions, and chat with them using your own Claude plan or API key.

![Home screen](docs/images/home.png)

| Build your bot | Chat (dark theme, demo reply) |
| --- | --- |
| ![Bot editor](docs/images/create.png) | ![Chat](docs/images/chat-dark.png) |

## Teams
Pick a manager and up to 6 members, then give the team a mission. The manager splits the work, members answer (two at a time), and the manager writes the final answer. A mission costs one call per member involved, plus two for the manager.

![A team mission (demo replies)](docs/images/team.png)

## Projects
Give a bot or a team a folder or some files to read, plus notes about the project. Files that look like secrets (`.env`, keys, tokens), binaries, `node_modules` and links are left out, and the app lists what will be read. What is read is sent to Claude, so do not add confidential material.

You can also import a **public GitHub repository** (`owner/name`): the app keeps a local read-only copy, refreshed on request, up to about 600 kB of text.

**Projects from your Claude account:** there is no direct access, so the app imports them from your claude.ai data export (Settings → Privacy → Export data). Only project files in the ZIP are opened. The copies are read-only; export again to refresh.

Each project has a mode:
- **Read only**: bots read.
- **Manual**: bots propose files, you see the difference and click Apply.
- **Auto**: proposals are written directly, except scripts and large deletions, which wait for you. In a team, only the manager's final answer is applied.

Every applied change can be undone. Bots never run commands. In Auto mode, text inside your files could steer what a bot writes, so use it on folders you trust and keep them under version control.

![Proposed changes (demo)](docs/images/changes.png)

## Features
- Avatar editor: 9 original creatures (yes, there is a crab), eyes, mouths, accessories, colors, or random
- Per-bot name, role, instructions and model
- Streaming chat, stop button, conversation history
- Import and export bots as JSON (no secrets inside)
- Light and dark themes. The interface is in French for now.
- Projects: local folders and files, with read-only, manual or auto changes
- Public GitHub repositories in projects; delete conversations; copy replies and code
- Model (Sonnet, Haiku, Opus, Fable) and effort per bot
- Change the app logo: a creature or your own image
- Teams with a manager, live progress and mission history
- Chat only: bots have no tools and cannot touch your files

## Install
1. [Download the installer](https://github.com/LOCALGLOCKUSR/Claude-Bot/releases/latest/download/ClaudeBot-Setup.exe) and run it. You choose the folder.
2. It is unsigned, so SmartScreen warns you: **More info**, then **Run anyway**.

After that, the app tells you when a new version is out and installs it for you.

## Connect
- **Your Claude plan:** click **Installer Claude Code** in the app, pick a disk or folder (about 300 MB), then **Me connecter**. The app downloads Anthropic's official binary and checks it; an existing install is detected. Sign-in happens in Claude Code and the app never reads your credentials. Settings and sessions of Claude Code stay in your user profile. One person per install; do not share a plan.
- **API key:** paste it in Settings. It is encrypted with the OS keystore and usage is billed by Anthropic.

**Privacy:** on a plan connection, Claude Code adds your account e-mail to what the model sees. Bots are told never to repeat it, which is an instruction and not a guarantee.

You are responsible for following [Anthropic's terms](https://code.claude.com/docs/en/legal-and-compliance) with your own account.

## Develop
Node 22.13+. `npm ci`, then `npm run dev`, `npm test`, `npm run dist`.
Design decisions are in [`docs/adr`](docs/adr). See the [contributing guide](.github/CONTRIBUTING.md) and [security policy](.github/SECURITY.md).

## Roadmap
- [x] Bots and chat
- [x] Projects with local folders (read-only)
- [x] File changes, with approval or automatic
- [ ] Running commands, with approvals
- [x] Teams and managers
- [ ] Connectors and scheduled tasks

## License
[MIT](LICENSE)
