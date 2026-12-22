const { app, BrowserWindow, Menu, shell, session } = require("electron");

const APP_URL = "https://school-app-2026.onrender.com";
const APP_ORIGIN = new URL(APP_URL).origin;
const APP_HOST = new URL(APP_URL).hostname;
const OAUTH_HOSTS = new Set([
  "accounts.google.com",
  "oauth2.googleapis.com",
  "openidconnect.googleapis.com",
]);

let mainWindow;

function isTrustedNavigation(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.origin === APP_ORIGIN && url.protocol === "https:") return true;
    if (url.protocol === "blob:" && url.href.startsWith(`blob:${APP_ORIGIN}/`)) return true;
    return url.protocol === "https:" && OAUTH_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: "Shree Saraswati Secondary School",
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#F4F7FB",
    webPreferences: {
      partition: "persist:shree-saraswati-school",
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    // Fit the desktop app to the actual monitor instead of opening at a
    // fixed 1440x920 size that can overflow smaller laptop displays.
    mainWindow?.maximize();
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isTrustedNavigation(url)) return { action: "allow" };
    if (/^(https?:|mailto:|tel:)/i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (isTrustedNavigation(url)) return;
    event.preventDefault();
    if (/^(https?:|mailto:|tel:)/i.test(url)) {
      void shell.openExternal(url);
    }
  });

  mainWindow.webContents.on("will-redirect", (event, url) => {
    if (isTrustedNavigation(url)) return;
    event.preventDefault();
    if (/^https?:/i.test(url)) void shell.openExternal(url);
  });

  mainWindow.webContents.on("did-fail-load", (_event, code, description, validatedURL, isMainFrame) => {
    if (isMainFrame && validatedURL.startsWith(APP_URL)) {
      console.error("School app failed to load:", code, description);
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  void mainWindow.loadURL(APP_URL);
}

app.whenReady().then(() => {
  app.setAppUserModelId("com.app.schoolclassadmin.desktop");

  const appSession = session.fromPartition("persist:shree-saraswati-school");
  appSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const origin = webContents.getURL();
    const allowed = origin.startsWith(APP_ORIGIN) && permission === "notifications";
    callback(allowed);
  });

  const menu = Menu.buildFromTemplate([
    {
      label: "School App",
      submenu: [
        { label: "Reload", accelerator: "CmdOrCtrl+R", click: () => mainWindow?.webContents.reload() },
        { label: "Force Reload", accelerator: "CmdOrCtrl+Shift+R", click: () => mainWindow?.webContents.reloadIgnoringCache() },
        { type: "separator" },
        { role: "togglefullscreen" },
        { type: "separator" },
        { role: "quit", label: "Exit" },
      ],
    },
    {
      label: "Help",
      submenu: [
        {
          label: "Open School App in browser",
          click: () => void shell.openExternal(APP_URL),
        },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
