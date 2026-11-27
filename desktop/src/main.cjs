// SRK AgentHQ — Windows desktop app
// Starts the bundled AgentHQ server with Electron's own Node runtime and shows the dashboard.
const { app, BrowserWindow, Tray, Menu, shell, dialog, ipcMain, nativeImage, Notification } = require("electron");
const { spawn, execFile } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");

const APP_NAME = "SRK AgentHQ";
app.setName(APP_NAME);
if (process.platform === "win32") app.setAppUserModelId("com.shazverse.srkagenthq");

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const userData = app.getPath("userData");
const dataDir = path.join(userData, "data");
const logsDir = path.join(userData, "logs");
const binDir = path.join(userData, "bin");
const settingsFile = path.join(userData, "settings.json");
const instanceConfig = path.join(dataDir, "instances", "default", "config.json");
const serverArchive = path.join(process.resourcesPath, "server.tgz");
const serverRoot = path.join(userData, "server");
const serverDir = app.isPackaged ? path.join(serverRoot, app.getVersion()) : path.join(__dirname, "..", "server-bundle");
const iconPath = path.join(__dirname, "icon.png");

for (const dir of [dataDir, logsDir, binDir]) fs.mkdirSync(dir, { recursive: true });

let settings = { phoneAccess: false, port: 3100, closeToTray: true, trayHintShown: false };
try { settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsFile, "utf8")) }; } catch {}
const saveSettings = () => fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2));

let mainWindow = null;
let tray = null;
let serverProc = null;
let serverState = "stopped"; // stopped | starting | running | error
let quitting = false;
let restarting = false;
const recentLog = [];
const logStream = fs.createWriteStream(path.join(logsDir, "server.log"), { flags: "a" });

const baseUrl = () => `http://127.0.0.1:${settings.port}`;

function log(line) {
  const clean = String(line).replace(/\x1b\[[0-9;]*m/g, "");
  for (const l of clean.split(/\r?\n/)) {
    if (!l.trim()) continue;
    recentLog.push(l);
    if (recentLog.length > 200) recentLog.shift();
    logStream.write(`[${new Date().toISOString()}] ${l}\n`);
    if (mainWindow && !mainWindow.isDestroyed() && serverState !== "running") {
      mainWindow.webContents.send("srk:log", l);
    }
  }
}

function setStatus(state, message) {
  serverState = state;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("srk:status", { state, message });
  updateTray();
}

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === "IPv4" && !a.internal) out.push(a.address);
  }
  return out;
}

function checkHealth(timeoutMs = 1500) {
  return new Promise((resolve) => {
    const req = http.get(`${baseUrl()}/api/health`, { timeout: timeoutMs }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => {
        try { resolve(res.statusCode === 200 ? JSON.parse(body) : null); } catch { resolve(null); }
      });
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
  });
}

// Lets tools the server launches find `node` even when Node.js isn't installed (added at the END of PATH).
function writeNodeShim() {
  if (process.platform !== "win32") return;
  const cmd = `@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"${process.execPath}" %*\r\n`;
  try { fs.writeFileSync(path.join(binDir, "node.cmd"), cmd); } catch {}
}

// Phone access = listen on the local network with sign-in required.
function applyPhoneAccessToConfig() {
  if (!fs.existsSync(instanceConfig)) return false;
  try {
    const cfg = JSON.parse(fs.readFileSync(instanceConfig, "utf8"));
    cfg.server = cfg.server || {};
    if (settings.phoneAccess) {
      Object.assign(cfg.server, { bind: "lan", host: "0.0.0.0", deploymentMode: "authenticated", exposure: "private" });
      const hosts = new Set([...(cfg.server.allowedHostnames || []), ...lanAddresses(), os.hostname().toLowerCase()]);
      cfg.server.allowedHostnames = [...hosts];
    } else {
      Object.assign(cfg.server, { bind: "loopback", host: "127.0.0.1", deploymentMode: "local_trusted", exposure: "private" });
    }
    delete cfg.server.customBindHost;
    cfg.server.port = settings.port;
    cfg.auth = { baseUrlMode: "auto", disableSignUp: false, ...(cfg.auth || {}) };
    cfg.telemetry = { ...(cfg.telemetry || {}), enabled: false };
    fs.writeFileSync(instanceConfig, JSON.stringify(cfg, null, 2));
    return true;
  } catch (err) {
    log(`Could not update network settings: ${err.message}`);
    return false;
  }
}

// Unpacks resources/server.tgz into the user's app-data folder once per app version.
async function ensureServerUnpacked() {
  if (!app.isPackaged) return true;
  const marker = path.join(serverDir, ".srk-complete");
  if (fs.existsSync(marker)) return true;
  if (!fs.existsSync(serverArchive)) return false;
  setStatus("starting", "Setting up SRK AgentHQ for the first time (1–3 minutes)…");
  log("Unpacking server files…");
  const tmp = `${serverDir}.partial`;
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const { extract } = require("tar");
  let count = 0;
  await extract({
    file: serverArchive,
    cwd: tmp,
    onentry: () => { if (++count % 5000 === 0) log(`  …${count} files`); },
  });
  fs.rmSync(serverDir, { recursive: true, force: true });
  fs.renameSync(tmp, serverDir);
  fs.writeFileSync(marker, new Date().toISOString());
  log(`Unpacked ${count} files.`);
  // Remove server files from older app versions.
  for (const name of fs.readdirSync(serverRoot)) {
    if (name !== app.getVersion()) fs.rmSync(path.join(serverRoot, name), { recursive: true, force: true });
  }
  return true;
}

async function startServer() {
  if (serverProc) return;
  setStatus("starting", "Starting SRK AgentHQ…");

  try {
    if (!(await ensureServerUnpacked())) {
      setStatus("error", "The AgentHQ server files are missing. Please reinstall SRK AgentHQ.");
      return;
    }
  } catch (err) {
    log(`Unpacking failed: ${err.message}`);
    setStatus("error", "Couldn't unpack the server files (is the disk full?). Use Retry, or reinstall.");
    return;
  }
  setStatus("starting", "Starting SRK AgentHQ…");

  if (await checkHealth()) {
    log(`An AgentHQ server is already running on port ${settings.port}; connecting to it.`);
    return onServerReady();
  }

  const entry = path.join(serverDir, "run-cli.mjs");
  if (!fs.existsSync(entry)) {
    setStatus("error", "The AgentHQ server files are missing. Please reinstall SRK AgentHQ.");
    return;
  }

  writeNodeShim();
  const firstRun = !fs.existsSync(instanceConfig);
  if (!firstRun) applyPhoneAccessToConfig();

  // First launch: onboard with defaults (creates config + database, then starts). Later: run.
  const args = firstRun
    ? [entry, "onboard", "--yes", "--no-install-service", "--data-dir", dataDir, "--bind", settings.phoneAccess ? "lan" : "loopback"]
    : [entry, "run", "--data-dir", dataDir];

  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: "1",
    PORT: String(settings.port),
    NO_COLOR: "1",
    FORCE_COLOR: "0",
    PAPERCLIP_NO_BROWSER: "1",
    PAPERCLIP_TELEMETRY_DISABLED: "1",
    DO_NOT_TRACK: "1",
    BROWSER: "none",
    PATH: `${process.env.PATH || ""}${path.delimiter}${binDir}`,
  };

  log(`Starting server (data: ${dataDir})`);
  serverProc = spawn(process.execPath, args, { cwd: serverDir, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  serverProc.stdout.on("data", (d) => log(d));
  serverProc.stderr.on("data", (d) => log(d));
  serverProc.on("exit", (code) => {
    log(`Server stopped (code ${code}).`);
    serverProc = null;
    if (quitting || restarting) return;
    setStatus("error", "SRK AgentHQ server stopped unexpectedly. Use Retry, or open the logs.");
    showLoading();
  });

  const started = Date.now();
  while (serverProc && Date.now() - started < 5 * 60 * 1000) {
    if (await checkHealth()) {
      if (firstRun && settings.phoneAccess) applyPhoneAccessToConfig();
      return onServerReady();
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  if (serverProc) setStatus("error", "SRK AgentHQ is taking too long to start. Open the logs for details.");
}

function onServerReady() {
  setStatus("running", "Running");
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(baseUrl());
}

function killTree(pid, force) {
  return new Promise((resolve) => {
    if (process.platform === "win32") {
      execFile("taskkill", ["/pid", String(pid), "/T", ...(force ? ["/F"] : [])], { windowsHide: true }, () => resolve());
    } else {
      try { process.kill(pid, force ? "SIGKILL" : "SIGTERM"); } catch {}
      resolve();
    }
  });
}

async function stopServer() {
  const proc = serverProc;
  if (!proc) return;
  const exited = new Promise((r) => proc.once("exit", r));
  await killTree(proc.pid, false);
  const timedOut = await Promise.race([exited.then(() => false), new Promise((r) => setTimeout(() => r(true), 8000))]);
  if (timedOut) await killTree(proc.pid, true);
  serverProc = null;
}

async function restartServer() {
  restarting = true;
  showLoading();
  await stopServer();
  restarting = false;
  startServer();
}

function showLoading() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.loadFile(path.join(__dirname, "loading.html")).then(() => {
    mainWindow.webContents.send("srk:status", { state: serverState, message: serverState === "error" ? "Something went wrong." : "Starting SRK AgentHQ…" });
    for (const l of recentLog.slice(-40)) mainWindow.webContents.send("srk:log", l);
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    icon: iconPath,
    backgroundColor: "#18181b",
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true },
  });
  mainWindow.on("page-title-updated", (e, title) => {
    e.preventDefault();
    mainWindow.setTitle(title && !/^(paperclip|srk agenthq)$/i.test(title.trim()) ? `${title.replace(/Paperclip/g, APP_NAME)}` : APP_NAME);
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(baseUrl())) { shell.openExternal(url); return { action: "deny" }; }
    return { action: "allow" };
  });
  mainWindow.webContents.on("will-navigate", (e, url) => {
    if (url.startsWith("file:") || url.startsWith(baseUrl())) return;
    e.preventDefault();
    shell.openExternal(url);
  });
  mainWindow.on("close", (e) => {
    if (quitting || !settings.closeToTray) return;
    e.preventDefault();
    mainWindow.hide();
    if (!settings.trayHintShown && Notification.isSupported()) {
      new Notification({ title: APP_NAME, body: "Still running in the background so your agents keep working. Right-click the tray icon to quit.", icon: iconPath }).show();
      settings.trayHintShown = true;
      saveSettings();
    }
  });
  showLoading();
}

function showWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) createWindow();
  if (serverState === "running") mainWindow.loadURL(mainWindow.webContents.getURL().startsWith(baseUrl()) ? mainWindow.webContents.getURL() : baseUrl());
  mainWindow.show();
  mainWindow.focus();
}

async function showPhoneAccess() {
  const ips = lanAddresses();
  const urls = ips.map((ip) => `http://${ip}:${settings.port}`);
  if (settings.phoneAccess) {
    const { response } = await dialog.showMessageBox({
      type: "info",
      title: "Phone access",
      message: "Phone access is ON",
      detail:
        `In the SRK AgentHQ Android app, enter this address (phone and laptop on the same Wi-Fi):\n\n${urls.join("\n") || "(no network found)"}\n\n` +
        "Sign in with your SRK AgentHQ account. If Windows Firewall asks, allow access on Private networks.",
      buttons: ["Copy address", "Turn off phone access", "Close"],
      defaultId: 0,
      icon: iconPath,
    });
    if (response === 0 && urls[0]) require("electron").clipboard.writeText(urls[0]);
    if (response === 1) { settings.phoneAccess = false; saveSettings(); restartServer(); }
  } else {
    const { response } = await dialog.showMessageBox({
      type: "question",
      title: "Phone access",
      message: "Use SRK AgentHQ from your phone?",
      detail:
        "This lets the SRK AgentHQ Android app connect over your Wi-Fi. Sign-in becomes required: on first launch you'll create an account (email + password) that you'll use on both laptop and phone.\n\nThe server will restart.",
      buttons: ["Turn on phone access", "Cancel"],
      defaultId: 0,
      cancelId: 1,
      icon: iconPath,
    });
    if (response === 0) { settings.phoneAccess = true; saveSettings(); await restartServer(); showPhoneAccess(); }
  }
}

function updateTray() {
  if (!tray) return;
  const label = { running: "Running", starting: "Starting…", error: "Stopped (error)", stopped: "Stopped" }[serverState];
  tray.setToolTip(`${APP_NAME} — ${label}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `${APP_NAME}: ${label}`, enabled: false },
    { type: "separator" },
    { label: "Open SRK AgentHQ", click: showWindow },
    { label: "Open in web browser", enabled: serverState === "running", click: () => shell.openExternal(baseUrl()) },
    { label: settings.phoneAccess ? "Phone access: ON…" : "Phone access: OFF…", click: showPhoneAccess },
    { type: "separator" },
    { label: "Restart server", click: restartServer },
    { label: "Open logs folder", click: () => shell.openPath(logsDir) },
    { label: "Open data folder", click: () => shell.openPath(dataDir) },
    { label: "Keep running when window is closed", type: "checkbox", checked: settings.closeToTray, click: (m) => { settings.closeToTray = m.checked; saveSettings(); } },
    { type: "separator" },
    { label: "About", click: () => dialog.showMessageBox({ title: APP_NAME, message: `${APP_NAME} ${app.getVersion()}`, detail: "By Dr. M. Rajkumar — ShazVerse Technologies\nshazverse.com\n\nBased on the open-source Paperclip project (MIT licence).", icon: iconPath }) },
    { label: "Quit SRK AgentHQ", click: () => { quitting = true; app.quit(); } },
  ]));
}

ipcMain.handle("srk:retry", () => restartServer());
ipcMain.handle("srk:openLogs", () => shell.openPath(logsDir));

app.on("second-instance", showWindow);

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  tray = new Tray(nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 }));
  tray.on("double-click", showWindow);
  tray.on("click", showWindow);
  updateTray();
  createWindow();
  startServer();
});

app.on("window-all-closed", (e) => {
  if (!quitting && settings.closeToTray) return; // keep running in tray
  app.quit();
});

let cleanedUp = false;
app.on("before-quit", async (e) => {
  quitting = true;
  if (cleanedUp || !serverProc) return;
  e.preventDefault();
  setStatus("stopped", "Stopping…");
  await stopServer();
  cleanedUp = true;
  app.quit();
});
