# SRK Execution Bridge

A small Node.js service that accepts authenticated execution requests from SRK Agent and runs user code inside a short-lived E2B sandbox.

## Architecture

`SRK Agent (Hatchable) -> HTTPS -> SRK Execution Bridge (Render) -> E2B Sandbox`

The bridge keeps both E2B credentials and the shared service token on the server. It never forwards environment secrets into the sandbox.

## Deploy on Render

1. Open the repository: https://github.com/rajkumarsurgeon34-droid/SRK-AgentHQ
2. Select branch `feature/srk-execution-bridge` (or merge the pull request into `main` first).
3. In Render, choose **New → Blueprint** and connect this repository.
4. Render detects the root `render.yaml`. Confirm the service name `srk-execution-bridge` and free plan.
5. Add the two prompted secret values:
   - `E2B_API_KEY`: the E2B key from your E2B dashboard.
   - `SRK_EXECUTION_TOKEN`: generate a long random secret (at least 32 bytes). Do not reuse the E2B key.
6. Deploy. Copy the service URL, for example `https://srk-execution-bridge.onrender.com`.

If Render does not offer Blueprint deployment, create a **Web Service** from the same repository and branch with:
- Root Directory: `execution-bridge`
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/health`
- Environment variables: `E2B_API_KEY`, `SRK_EXECUTION_TOKEN`, `NODE_VERSION=20`

## Health check

`GET /health` returns service status and whether the required secrets are configured. It never returns secret values.

## Execute code

`POST /execute` requires `Authorization: Bearer <SRK_EXECUTION_TOKEN>`.

Example JSON body:

```json
{
  "language": "python",
  "code": "print('Hello from SRK Agent')"
}
```

Supported languages: `python`, `javascript`.

Example response:

```json
{
  "ok": true,
  "requestId": "uuid",
  "language": "python",
  "stdout": "Hello from SRK Agent\n",
  "stderr": "",
  "exitCode": 0,
  "durationMs": 1234
}
```

## Safety limits in this initial bridge

- Bearer-token authentication with constant-time comparison.
- JSON request body limited to 64 KB; code limited to 48 KB.
- Maximum 3 concurrent executions per bridge instance.
- 20-second command timeout and 60-second sandbox lifetime.
- Output capped at 12,000 characters per stream.
- One new sandbox per request; sandbox is killed in a `finally` cleanup block.
- No SRK, E2B, or model-provider secrets are passed to executed code.

**Important:** E2B provides an isolated cloud sandbox, but code execution is still powerful. Treat all submitted code as untrusted. This first version does not provide package-install support, persistent workspaces, streaming output, or a per-user quota. E2B network access may be available inside the sandbox depending on the E2B template/account configuration; do not send sensitive data in code or files.

## Connect Hatchable

After Render deploys, add these secrets to the SRK Agent Hatchable project:

- `SRK_EXECUTION_URL`: the Render service base URL, without a trailing slash.
- `SRK_EXECUTION_TOKEN`: exactly the same random token configured in Render.

Keep `E2B_API_KEY` on Render only. Hatchable should call `POST {SRK_EXECUTION_URL}/execute` with the bearer token and JSON body. Do not expose the token in frontend code.

## Local development

Requires Node.js 20+.

```bash
cd execution-bridge
npm install
E2B_API_KEY=your_key SRK_EXECUTION_TOKEN=your_random_token npm start
```
