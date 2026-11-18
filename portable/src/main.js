"use strict";
const { app, BrowserWindow, ipcMain, safeStorage, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { openDatabase, closeDatabase } = require("./db");
const { authenticateLocal } = require("./auth");

let mainWindow;
let database;
let isQuitting = false;

function userDataPaths() {
  const root = app.getPath("userData");
  return { root, db: path.join(root, "data", "evo-local.db") };
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1050,
    minHeight: 700,
    backgroundColor: "#111111",
    title: "EVO Portable",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file://")) event.preventDefault();
  });
  await mainWindow.loadFile(path.join(__dirname, "..", "ui", "index.html"));
}

function registerIpc() {
  ipcMain.handle("evo:status", () => ({
    appVersion: app.getVersion(),
    platform: process.platform,
    dbReady: Boolean(database),
    encryptedStorageAvailable: safeStorage.isEncryptionAvailable()
  }));
  ipcMain.handle("evo:login", async (_event, credentials) => {
    if (!database) throw new Error("Databaza lokale nuk është gati.");
    return authenticateLocal(database, credentials);
  });
  ipcMain.handle("evo:backup", async () => {
    if (!database) throw new Error("Databaza lokale nuk është gati.");
    const result = await dialog.showSaveDialog(mainWindow, {
      title: "Ruaj kopjen rezervë të EVO",
      defaultPath: "EVO-backup.encrypted",
      filters: [{ name: "EVO encrypted backup", extensions: ["encrypted"] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    database.backup(result.filePath);
    return { canceled: false };
  });
}

app.whenReady().then(async () => {
  if (process.platform !== "win32") {
    dialog.showErrorBox("EVO Portable", "Ky version është për Windows 10/11.");
    app.quit();
    return;
  }
  const paths = userDataPaths();
  fs.mkdirSync(path.dirname(paths.db), { recursive: true });
  if (!safeStorage.isEncryptionAvailable()) {
    dialog.showErrorBox("Siguria e Windows", "Windows secure storage nuk është i disponueshëm. EVO nuk do të hapë databazë të pambrojtur.");
    app.quit();
    return;
  }
  try {
    database = openDatabase(paths.db, safeStorage);
    registerIpc();
    await createWindow();
  } catch (error) {
    dialog.showErrorBox("EVO nuk mund të niset në mënyrë të sigurt", error.message);
    app.quit();
  }
});

app.on("before-quit", () => {
  isQuitting = true;
  if (database) closeDatabase(database);
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0 && !isQuitting) createWindow(); });
