const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("srk", {
  onLog: (fn) => ipcRenderer.on("srk:log", (_e, line) => fn(line)),
  onStatus: (fn) => ipcRenderer.on("srk:status", (_e, s) => fn(s)),
  retry: () => ipcRenderer.invoke("srk:retry"),
  openLogs: () => ipcRenderer.invoke("srk:openLogs"),
});
