import express from "express";
import helmet from "helmet";
import { timingSafeEqual, randomUUID } from "node:crypto";
import { Sandbox } from "e2b";

const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(express.json({ limit: "64kb", strict: true }));

const PORT = Number(process.env.PORT || 10000);
const EXECUTION_TOKEN = process.env.SRK_EXECUTION_TOKEN || "";
const E2B_API_KEY = process.env.E2B_API_KEY || "";
const MAX_CODE_BYTES = 48 * 1024;
const MAX_CONCURRENT = 3;
const EXECUTION_TIMEOUT_MS = 20_000;
const SANDBOX_TIMEOUT_MS = 60_000;
const OUTPUT_LIMIT = 12_000;
let activeExecutions = 0;

function authorized(req) {
  const header = req.get("authorization") || "";
  const supplied = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!EXECUTION_TOKEN || !supplied) return false;
  const a = Buffer.from(supplied);
  const b = Buffer.from(EXECUTION_TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

function trimOutput(value) {
  const text = String(value ?? "");
  return text.length > OUTPUT_LIMIT
    ? text.slice(0, OUTPUT_LIMIT) + "\n… output truncated …"
    : text;
}

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "srk-execution-bridge",
    version: "1.0.0",
    configured: Boolean(EXECUTION_TOKEN && E2B_API_KEY),
    activeExecutions
  });
});

app.post("/execute", async (req, res) => {
  if (!authorized(req)) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }

  const { language, code } = req.body || {};
  if (!["python", "javascript"].includes(language)) {
    return res.status(400).json({
      ok: false,
      error: "Unsupported language. Use python or javascript."
    });
  }
  if (typeof code !== "string" || !code.trim()) {
    return res.status(400).json({ ok: false, error: "code must be a non-empty string" });
  }
  if (Buffer.byteLength(code, "utf8") > MAX_CODE_BYTES) {
    return res.status(413).json({ ok: false, error: "Code exceeds the 48 KB limit" });
  }
  if (!E2B_API_KEY) {
    return res.status(503).json({ ok: false, error: "E2B is not configured on the bridge" });
  }
  if (activeExecutions >= MAX_CONCURRENT) {
    return res.status(429).json({ ok: false, error: "Execution capacity is busy; retry shortly" });
  }

  activeExecutions += 1;
  const requestId = randomUUID();
  let sandbox;
  const startedAt = Date.now();

  try {
    sandbox = await Sandbox.create({ timeoutMs: SANDBOX_TIMEOUT_MS });
    const extension = language === "python" ? "py" : "js";
    const filename = `/tmp/srk-${requestId}.${extension}`;
    await sandbox.files.write(filename, code);
    const command = language === "python"
      ? `python3 ${filename}`
      : `node ${filename}`;

    const result = await sandbox.commands.run(command, {
      timeoutMs: EXECUTION_TIMEOUT_MS
    });

    return res.json({
      ok: true,
      requestId,
      language,
      stdout: trimOutput(result.stdout),
      stderr: trimOutput(result.stderr),
      exitCode: result.exitCode ?? 0,
      durationMs: Date.now() - startedAt
    });
  } catch (error) {
    const message = String(error?.message || "Execution failed");
    const timedOut = /timeout|timed out/i.test(message);
    return res.status(timedOut ? 408 : 500).json({
      ok: false,
      requestId,
      error: timedOut ? "Execution timed out" : "Sandbox execution failed",
      details: trimOutput(message),
      durationMs: Date.now() - startedAt
    });
  } finally {
    if (sandbox) {
      try {
        await sandbox.kill();
      } catch (cleanupError) {
        console.error("Sandbox cleanup failed", requestId, cleanupError?.message);
      }
    }
    activeExecutions = Math.max(0, activeExecutions - 1);
  }
});

app.use((error, _req, res, _next) => {
  console.error("Unhandled request error", error);
  res.status(400).json({ ok: false, error: "Invalid request" });
});

if (!EXECUTION_TOKEN) {
  console.warn("SRK_EXECUTION_TOKEN is missing; /execute will reject all requests.");
}
if (!E2B_API_KEY) {
  console.warn("E2B_API_KEY is missing; execution is disabled.");
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`SRK Execution Bridge listening on port ${PORT}`);
});
