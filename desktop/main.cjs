const { app, BrowserWindow, Menu, shell, session, ipcMain } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs/promises");
const path = require("node:path");

const APP_URL = "https://school-app-2026.onrender.com";
const APP_ORIGIN = new URL(APP_URL).origin;
const OAUTH_HOSTS = new Set([
  "accounts.google.com",
  "oauth2.googleapis.com",
  "openidconnect.googleapis.com",
]);

let mainWindow;
let updateDownloaded = false;

function sendUpdateStatus(status) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("updates:status", status);
  }
}

function isAppOrigin(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === "https:" && url.origin === APP_ORIGIN;
  } catch {
    return false;
  }
}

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

// Inject a small native-feeling toolbar into the hosted app so Back and Update
// remain available on every screen without changing the school web application.
function installDesktopToolbar() {
  if (window.__schoolDesktopToolbarInstalled || !document.body || !window.schoolDesktop) return;
  window.__schoolDesktopToolbarInstalled = true;

  const style = document.createElement("style");
  style.id = "school-desktop-toolbar-style";
  style.textContent = [
    "body { padding-top: 46px !important; }",
    "#school-desktop-toolbar { position: fixed; inset: 0 0 auto 0; height: 46px; z-index: 2147483647; display: flex; align-items: center; gap: 8px; padding: 0 12px; box-sizing: border-box; background: #102b50; color: #fff; border-bottom: 1px solid #29496f; box-shadow: 0 2px 8px rgba(0,0,0,.16); font: 13px Segoe UI, Arial, sans-serif; }",
    "#school-desktop-toolbar .school-brand { font-weight: 700; white-space: nowrap; margin-right: 8px; }",
    "#school-desktop-toolbar .school-spacer { flex: 1; }",
    "#school-desktop-toolbar button { border: 1px solid rgba(255,255,255,.32); border-radius: 7px; background: rgba(255,255,255,.10); color: #fff; padding: 7px 11px; font: 600 12px Segoe UI, Arial, sans-serif; cursor: pointer; white-space: nowrap; }",
    "#school-desktop-toolbar button:hover:not(:disabled) { background: rgba(255,255,255,.22); }",
    "#school-desktop-toolbar button:disabled { opacity: .62; cursor: default; }",
    "@media (max-width: 860px) { #school-desktop-toolbar .school-brand { display: none; } #school-desktop-toolbar { gap: 5px; padding: 0 7px; } #school-desktop-toolbar button { padding: 7px 8px; } }",
  ].join("\n");
  document.head.appendChild(style);

  const toolbar = document.createElement("div");
  toolbar.id = "school-desktop-toolbar";
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", "School app desktop controls");

  const brand = document.createElement("span");
  brand.className = "school-brand";
  brand.textContent = "Shree Saraswati School";
  toolbar.appendChild(brand);

  function addButton(label, title, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.title = title;
    button.addEventListener("click", onClick);
    toolbar.appendChild(button);
    return button;
  }

  addButton("← Back", "Go to the previous page (Alt + Left)", () => window.schoolDesktop.goBack());
  addButton("⟳ Refresh", "Refresh this page", () => window.schoolDesktop.reload());

  const spacer = document.createElement("span");
  spacer.className = "school-spacer";
  toolbar.appendChild(spacer);

  const updateButton = addButton("Check Update", "Check for a Windows app update", () => {
    if (updateButton.dataset.action === "install") {
      window.schoolDesktop.installUpdate();
    } else {
      window.schoolDesktop.checkForUpdates();
    }
  });

  window.schoolDesktop.onUpdateStatus((status) => {
    updateButton.dataset.action = status.state === "downloaded" ? "install" : "check";
    updateButton.disabled = ["checking", "available", "downloading"].includes(status.state);
    updateButton.textContent = status.text || "Check Update";
    updateButton.title = status.detail || "Check for a Windows app update";

    if (status.state === "not-available") {
      window.setTimeout(() => {
        if (updateButton.isConnected && updateButton.dataset.action !== "install") {
          updateButton.disabled = false;
          updateButton.textContent = "Check Update";
          updateButton.title = "Check for a Windows app update";
        }
      }, 4000);
    }

    if (status.state === "error") {
      window.setTimeout(() => {
        if (updateButton.isConnected && updateButton.dataset.action !== "install") {
          updateButton.disabled = false;
          updateButton.textContent = "Retry Update";
        }
      }, 5000);
    }
  });

  document.body.prepend(toolbar);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: "Shree Saraswati Secondary School",
    width: 1440,
    height: 920,
    minWidth: 800,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#F4F7FB",
    icon: path.join(__dirname, "assets", "school-app-icon.ico"),
    webPreferences: {
      partition: "persist:shree-saraswati-school",
      preload: require("path").join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.maximize();
    mainWindow?.show();
  });

  mainWindow.webContents.on("did-finish-load", () => {
    mainWindow?.webContents
      .executeJavaScript("(" + installDesktopToolbar.toString() + ")()")
      .catch((error) => console.error("Could not install desktop toolbar:", error));
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    // Fee receipts first reserve a blank popup synchronously, then navigate it
    // to a same-origin blob PDF after the Nepali fonts have loaded.
    if (url === "about:blank") return { action: "allow" };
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

  // Standard Windows navigation shortcut: Alt + Left goes back.
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    if (input.alt && input.key === "ArrowLeft") {
      event.preventDefault();
      if (mainWindow?.webContents.canGoBack()) mainWindow.webContents.goBack();
    } else if (input.alt && input.key === "ArrowRight") {
      event.preventDefault();
      if (mainWindow?.webContents.canGoForward()) mainWindow.webContents.goForward();
    }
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

autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.on("checking-for-update", () => {
  sendUpdateStatus({ state: "checking", text: "Checking..." });
});
autoUpdater.on("update-available", (info) => {
  sendUpdateStatus({
    state: "available",
    text: "Update found — starting download",
    detail: `Downloading version ${info.version}`,
  });
});
autoUpdater.on("download-progress", (progress) => {
  sendUpdateStatus({
    state: "downloading",
    text: `Downloading ${Math.round(progress.percent)}%`,
    detail: `Downloaded ${Math.round(progress.transferred / 1024 / 1024)} MB of ${Math.round(progress.total / 1024 / 1024)} MB`,
    percent: progress.percent,
  });
});
autoUpdater.on("update-downloaded", (info) => {
  updateDownloaded = true;
  sendUpdateStatus({
    state: "downloaded",
    text: "Restart to Update",
    detail: `Version ${info.version} is ready. Click to install and restart.`,
  });
});
autoUpdater.on("update-not-available", () => {
  sendUpdateStatus({
    state: "not-available",
    text: "App is up to date",
    detail: `Current version: ${app.getVersion()}`,
  });
});
autoUpdater.on("error", (error) => {
  console.error("Windows app update error:", error);
  sendUpdateStatus({
    state: "error",
    text: "Update check failed",
    detail: error?.message || "Please check your internet connection and try again.",
  });
});

ipcMain.handle("pdf:open", async (event, payload) => {
  if (event.sender !== mainWindow?.webContents) {
    throw new Error("This window is not allowed to open school documents.");
  }
  if (!payload || typeof payload.pdfBase64 !== "string" || typeof payload.fileName !== "string") {
    throw new Error("The generated PDF data is invalid.");
  }
  if (payload.pdfBase64.length < 8 || payload.pdfBase64.length > 20 * 1024 * 1024) {
    throw new Error("The generated PDF is empty or too large to open.");
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(payload.pdfBase64) || payload.pdfBase64.length % 4 !== 0) {
    throw new Error("The generated PDF data is not valid base64.");
  }

  const pdfBytes = Buffer.from(payload.pdfBase64, "base64");
  if (pdfBytes.length < 5 || pdfBytes.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new Error("The generated document is not a valid PDF.");
  }

  const safeName = payload.fileName.replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 80);
  const fileName = safeName.toLowerCase().endsWith(".pdf") ? safeName : `${safeName}.pdf`;
  const outputDirectory = path.join(app.getPath("temp"), "Shree Saraswati School", "Bills");
  await fs.mkdir(outputDirectory, { recursive: true });
  const outputPath = path.join(outputDirectory, `${Date.now()}-${fileName}`);
  await fs.writeFile(outputPath, pdfBytes, { flag: "wx" });

  const openError = await shell.openPath(outputPath);
  if (openError) {
    await fs.unlink(outputPath).catch(() => undefined);
    throw new Error(`Windows could not open the PDF: ${openError}`);
  }
  return { success: true };
});

ipcMain.on("navigation:back", (event) => {
  if (event.sender !== mainWindow?.webContents) return;
  if (mainWindow.webContents.canGoBack()) mainWindow.webContents.goBack();
});
ipcMain.on("navigation:reload", (event) => {
  if (event.sender !== mainWindow?.webContents) return;
  mainWindow.webContents.reload();
});
ipcMain.on("updates:check", async (event) => {
  if (event.sender !== mainWindow?.webContents) return;
  if (!app.isPackaged) {
    sendUpdateStatus({ state: "error", text: "Use the installed app", detail: "Update checks are available in the installed Windows app." });
    return;
  }
  updateDownloaded = false;
  try {
    await autoUpdater.checkForUpdates();
  } catch (error) {
    sendUpdateStatus({ state: "error", text: "Update check failed", detail: error?.message || "Please try again." });
  }
});
ipcMain.on("updates:install", (event) => {
  if (event.sender !== mainWindow?.webContents || !updateDownloaded) return;
  // Silent NSIS update reuses the registered installation directory instead of reopening setup.
  autoUpdater.quitAndInstall(true, true);
});

app.whenReady().then(() => {
  app.setAppUserModelId("com.app.schoolclassadmin.desktop");

  const appSession = session.fromPartition("persist:shree-saraswati-school");
  appSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const allowed = isAppOrigin(webContents.getURL()) && permission === "notifications";
    callback(allowed);
  });

  const menu = Menu.buildFromTemplate([
    {
      label: "School App",
      submenu: [
        { label: "Back", accelerator: "Alt+Left", click: () => {
          if (mainWindow?.webContents.canGoBack()) mainWindow.webContents.goBack();
        } },
        { label: "Forward", accelerator: "Alt+Right", click: () => {
          if (mainWindow?.webContents.canGoForward()) mainWindow.webContents.goForward();
        } },
        { label: "Reload", accelerator: "CmdOrCtrl+R", click: () => mainWindow?.webContents.reload() },
        { label: "Check for updates", accelerator: "CmdOrCtrl+Shift+U", click: () => {
          if (mainWindow && app.isPackaged) void autoUpdater.checkForUpdates();
        } },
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

  // Check for a published Windows update automatically after the school app opens.
  // Downloads happen in the background; the toolbar then offers Restart to Update.
  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch((error) => {
        console.error("Automatic Windows update check failed:", error);
      });
    }, 8000);
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
