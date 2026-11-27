// Builds desktop/server-bundle: the pinned server runtime plus the SRK AgentHQ dashboard.
// Run from desktop/ after building the UI (pnpm --filter @paperclipai/ui build).
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(here, "..");
const repoRoot = path.resolve(desktopDir, "..");
const bundleDir = path.join(desktopDir, "server-bundle");
const pkg = JSON.parse(fs.readFileSync(path.join(desktopDir, "package.json"), "utf8"));
const { package: serverPkg, version } = pkg.srkServer;

const uiDist = path.join(repoRoot, "ui", "dist");
if (!fs.existsSync(path.join(uiDist, "index.html"))) {
  console.error("UI build missing at ui/dist. Run: pnpm --filter @paperclipai/ui build");
  process.exit(1);
}

fs.rmSync(bundleDir, { recursive: true, force: true });
fs.mkdirSync(bundleDir, { recursive: true });
fs.writeFileSync(
  path.join(bundleDir, "package.json"),
  JSON.stringify({ name: "srk-agenthq-server", private: true, version: pkg.version, dependencies: { [serverPkg]: version } }, null, 2),
);

console.log(`Installing ${serverPkg}@${version} ...`);
execSync("npm install --omit=dev --no-audit --no-fund --loglevel=error", { cwd: bundleDir, stdio: "inherit" });

const serverUi = path.join(bundleDir, "node_modules", "@paperclipai", "server", "ui-dist");
fs.rmSync(serverUi, { recursive: true, force: true });
fs.cpSync(uiDist, serverUi, { recursive: true });
console.log("Installed SRK AgentHQ dashboard into the server.");

fs.copyFileSync(path.join(here, "run-cli.mjs"), path.join(bundleDir, "run-cli.mjs"));
fs.writeFileSync(path.join(bundleDir, "SRK-VERSION.txt"), `SRK AgentHQ ${pkg.version} (server ${serverPkg}@${version})\n`);
console.log("server-bundle ready.");

// Pack into one archive: avoids Windows' 260-character path limit inside the installer.
// The app unpacks it on first launch (Node handles long paths).
const { create } = await import("tar");
const outDir = path.join(desktopDir, "build-resources");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, "server.tgz");
const skip = /\.(d\.ts|d\.mts|d\.cts|js\.map|mjs\.map|cjs\.map)$/;
console.log("Packing server.tgz ...");
await create(
  { gzip: { level: 6 }, file: outFile, cwd: bundleDir, portable: true, filter: (p) => !skip.test(p) },
  fs.readdirSync(bundleDir),
);
console.log(`server.tgz: ${(fs.statSync(outFile).size / 1048576).toFixed(0)} MB`);
