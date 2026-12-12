# Contributing

Thanks for helping. Claude Bot is an unofficial project, not affiliated with Anthropic.

## Report a bug or suggest something
Open an [issue](https://github.com/LOCALGLOCKUSR/Claude-Bot/issues). Say what you did, what you expected and what happened. Never paste an API key, a token or your account e-mail.

## Run it locally
Node 22.13 or later.

```bash
npm ci
npm run dev        # app with hot reload
npm run typecheck
npm test
```

## Where things are
| Folder | Content |
| --- | --- |
| `src/main` | Electron main process: database, Claude providers, updates |
| `src/preload` | The only bridge between the app and its interface |
| `src/renderer` | React interface |
| `src/shared` | Types, validation and pixel avatars |
| `tests` | Vitest tests |
| `config` | Build configuration and icon |
| `docs/adr` | Design decisions |

## Pull requests
Keep them small, make sure `typecheck` and `test` pass, and follow the [security rules](SECURITY.md). Creatures must be original: no mascots or characters that belong to someone else.

## Publishing a version (maintainer)
Raise `version` in `package.json` and merge into `main`. CI builds the installer and publishes the release, and installed apps offer the update.
