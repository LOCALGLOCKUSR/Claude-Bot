# ADR 0002: Two providers, no tools in V1
Status: accepted.
- Plan: the user's own `claude` binary with `--tools "" --strict-mcp-config --setting-sources ""`; the reply is blocked if any tool is advertised.
- API key: plain Messages API through `@anthropic-ai/sdk` with no `tools` field.

Deviation from the original plan: the Agent SDK is not used yet. It bundles Claude Code, whose redistribution terms need checking, and chat does not need it. Revisit at step 2.
Open point before a public release: confirm with Anthropic that driving Claude Code from this app is allowed, and review the project name (trademark).
