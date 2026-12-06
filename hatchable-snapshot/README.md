# SRK Agent — Hatchable source snapshot

Exported from Hatchable project **SRK Agent** (slug `srk-agent`), project ID `proj_Fpqz8iFP6zI3`, version 7, on 2026-12-06.

This is a source snapshot, not yet a standalone replacement deployment.

- `api/agent/`: API endpoints for agent runs, sessions, history, artifacts, workspaces and workspace files.
- `public/`: web UI, login page and theme.
- `migrations/`: SQL schema migrations.
- `hatchable.toml`: Hatchable project manifest.
- `AGENTS.md`: generated Hatchable project instructions/manifest snapshot.

## Migration notes
- API files import Hatchable platform services (including `ai`, `db`, `browser`, and `config`); they need a compatibility layer or port before running outside Hatchable.
- Secret values are deliberately excluded. Configure credentials separately in the destination host.
- Database records are not exported; only SQL migrations are included.
- The live Hatchable app has not been modified.
