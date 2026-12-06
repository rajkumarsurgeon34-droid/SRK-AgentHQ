# Hatchable SRK Agent source import

Source snapshot of the Hatchable project **SRK Agent** (slug: `srk-agent`, project version 7), copied on 2026-12-06.

## Included
- `public/`: browser UI, login page and theme
- `api/agent/`: agent run, sessions, history, artifacts and coding-workspace API handlers
- `migrations/`: database schema migrations
- `hatchable.toml`: Hatchable project configuration and required secret declarations

## Portability status
This is a preservation/import copy, not a completed migration or a deployable replacement for SRK AgentHQ.

The API handlers currently import the Hatchable runtime package (`hatchable`) and depend on Hatchable-provided `ai`, `db`, `browser`, `config`, authentication and request/response conventions. Those services must be replaced with adapters for the target Node.js/server stack before these handlers can run outside Hatchable.

The migrations describe the Hatchable app's database schema and ownership conventions. They have been copied as source only. No live database records, user accounts, sessions, messages, artifacts, workspace files or other user data have been exported.

No API keys, environment secret values, authentication tokens or other credentials are included. Configure secrets separately in the destination hosting environment. The Hatchable manifest only declares required secret names and configuration.

The original Hatchable project remains unchanged and live at https://srk-agent.hatchable.site. All imported files are isolated under `hatchable-srk-agent/` so they do not overwrite existing SRK AgentHQ files.
