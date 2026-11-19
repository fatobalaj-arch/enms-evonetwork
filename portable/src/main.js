"use strict";
const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { openDatabase, closeDatabase } = require("./db");
const { authenticateLocal } = require("./auth");
const { importActivationBundle } = require("./activation");
const { createLocalRepository } = require("./repository");
const { createSyncQueue } = require("./sync-queue");
const crypto = require("node:crypto");
const { getWindowsDeviceId } = require("./device-identity");
let trustedDeviceId;

let mainWindow;
let database;
let isQuitting = false;
let repository;
let storagePaths;
const sessions = new Map();
function requireSession(token) {
  const session = sessions.get(String(token || ""));
  if (!session || session.expiresAt <= Date.now()) { sessions.delete(String(token || "")); throw new Error("Sesioni ka skaduar. Hyr përsëri."); }
  const user = database.prepare("SELECT user_id, display_name, role, active FROM evo_local_users WHERE user_id=?").get(session.userId);
  if (!user || !user.active) { sessions.delete(String(token)); throw new Error("Llogaria është joaktive."); }
  return user;
}

function userDataPaths() {
  const root = process.env.PORTABLE_EXECUTABLE_DIR || app.getPath("userData");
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
    encryptedStorageAvailable: true,
    unlocked: Boolean(database),
    portableStorage: Boolean(process.env.PORTABLE_EXECUTABLE_DIR)
  }));
  ipcMain.handle("evo:unlock-storage", async (_event, passphrase) => {
    if (database) return { unlocked: true };
    if (typeof passphrase !== "string" || passphrase.length < 12) throw new Error("Përdor një fjalëkalim databaze me së paku 12 karaktere.");
    database = await openDatabase(storagePaths.db, passphrase);
    createSyncQueue(database).recoverInterrupted();
    repository = createLocalRepository(database, { deviceId: trustedDeviceId });
    return { unlocked: true };
  });
  ipcMain.handle("evo:activation-status", () => ({
    deviceId: trustedDeviceId,
    activation: database ? (database.prepare("SELECT device_id, activation_id, expires_at, revoked_at FROM evo_device_activation LIMIT 1").get() || null) : null
  }));
  ipcMain.handle("evo:import-activation", async () => {
    if (!database) throw new Error("Zhblloko fillimisht databazën lokale.");
    const result = await dialog.showOpenDialog(mainWindow, { title: "Zgjidh paketën e aktivizimit EVO", properties: ["openFile"], filters: [{ name: "EVO activation", extensions: ["evoactivation", "json"] }] });
    if (result.canceled || !result.filePaths[0]) return { canceled: true };
    const stat = fs.statSync(result.filePaths[0]);
    if (stat.size > 1024 * 1024) throw new Error("Paketa e aktivizimit është tepër e madhe.");
    const bundle = JSON.parse(fs.readFileSync(result.filePaths[0], "utf8"));
    const publicKeyPath = path.join(process.resourcesPath || __dirname, "activation-public.pem");
    const publicKey = fs.existsSync(publicKeyPath) ? fs.readFileSync(publicKeyPath, "utf8") : process.env.EVO_ACTIVATION_PUBLIC_KEY;
    if (bundle?.payload?.device_id !== trustedDeviceId) {
      throw new Error("Kjo paketë nuk i përket këtij kompjuteri. Përdor ID-në e pajisjes që shfaqet në ekran.");
    }
    const imported = importActivationBundle(database, bundle, publicKey);
    const deviceId = database.prepare("SELECT device_id FROM evo_device_activation LIMIT 1").get().device_id;
    repository = createLocalRepository(database, { deviceId: trustedDeviceId });
    return { canceled: false, ...imported };
  });
  ipcMain.handle("evo:login", async (_event, credentials) => {
    if (!database) throw new Error("Databaza lokale nuk është gati.");
    const activation = database.prepare("SELECT expires_at, revoked_at FROM evo_device_activation LIMIT 1").get();
    if (!activation || activation.revoked_at || (activation.expires_at && Date.parse(activation.expires_at) <= Date.now())) throw new Error("Pajisja nuk është e aktivizuar ose aktivizimi ka skaduar.");
    const result = await authenticateLocal(database, credentials);
    const token = crypto.randomBytes(32).toString("base64url");
    sessions.set(token, { userId: result.user.id, expiresAt: Date.now() + 8 * 60 * 60 * 1000 });
    return { ...result, token };
  });
  ipcMain.handle("evo:list-entities", (_event, token, entityType, options) => {
    const user = requireSession(token);
    return repository.list(user.user_id, entityType, options);
  });
  ipcMain.handle("evo:save-entity", (_event, token, input) => {
    const user = requireSession(token);
    return repository.save(user.user_id, input?.entityType, input?.entityId, input?.payload, input?.operation, input?.projectId || null);
  });
  ipcMain.handle("evo:logout", (_event, token) => { sessions.delete(String(token || "")); return { loggedOut: true }; });
  ipcMain.handle("evo:backup", async (_event, token) => {
    requireSession(token);
    throw new Error("Backup-i i paketuar dhe rikthimi ende nuk janë implementuar. Nuk krijohet kopje rezervë që nuk mund të rikthehet.");
  });
}

app.whenReady().then(async () => {
  if (process.platform !== "win32") {
    dialog.showErrorBox("EVO Portable", "Ky version është për Windows 10/11.");
    app.quit();
    return;
  }
  try {
    trustedDeviceId = getWindowsDeviceId();
  } catch (error) {
    dialog.showErrorBox("Identiteti i pajisjes nuk u verifikua", error.message);
    app.quit();
    return;
  }
  storagePaths = userDataPaths();
  fs.mkdirSync(path.dirname(storagePaths.db), { recursive: true });
  try {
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
