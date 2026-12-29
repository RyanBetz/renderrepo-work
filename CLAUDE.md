# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Product

**RenderRepo** is headless project management for humans and AI agents. The local work service lives under `repo-map/work/`:

1. Create a workspace, then create projects and dependent tasks.
2. Humans use the console. Agents use MCP, HTTP or JSON lines.
3. Workers claim ready work, record context and submit results. Reviewers reject or approve.
4. The core workflow needs Node 22.23.4 and SQLite. Slack, GitHub, Stripe and models are not required.

Primary docs: `README.md` and `repo-map/work/docs/`  
Release status: `repo-map/work/docs/RELEASE_CHECKLIST.md`

## Layout

| Path | Role |
| --- | --- |
| `repo-map/work/src/` | Work service, validation, storage and transports |
| `repo-map/work/web/` | Landing page, console and shared styles |
| `repo-map/work/docs/` | Markdown source for the generated docs site |

## Common commands (`repo-map/work/`)

```bash
npm ci --ignore-scripts --no-audit
npm run check
npm run build
npm test
npm run test:tcp
npm run test:docs
npm run setup
npm run http
```

Use Node 22.23.4. The default system Node may be older.

## Do not

- Commit secrets, `.env`, keys, databases or `.local/`
- Invent product claims without evidence
- Expose HTTP beyond loopback in this release
- Rewrite Git history
