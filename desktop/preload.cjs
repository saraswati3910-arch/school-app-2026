const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("schoolDesktop", {
  goBack: () => ipcRenderer.send("navigation:back"),
  reload: () => ipcRenderer.send("navigation:reload"),
  checkForUpdates: () => ipcRenderer.send("updates:check"),
  installUpdate: () => ipcRenderer.send("updates:install"),
  onUpdateStatus: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("updates:status", listener);
    return () => ipcRenderer.removeListener("updates:status", listener);
  },
});
