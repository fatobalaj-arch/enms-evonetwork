"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("evoDesktop", Object.freeze({
  status: () => ipcRenderer.invoke("evo:status"),
  unlockStorage: (passphrase) => ipcRenderer.invoke("evo:unlock-storage", passphrase),
  login: (credentials) => ipcRenderer.invoke("evo:login", credentials),
  activationStatus: () => ipcRenderer.invoke("evo:activation-status"),
  importActivation: () => ipcRenderer.invoke("evo:import-activation"),
  listEntities: (token, entityType, options) => ipcRenderer.invoke("evo:list-entities", token, entityType, options),
  saveEntity: (token, input) => ipcRenderer.invoke("evo:save-entity", token, input),
  logout: (token) => ipcRenderer.invoke("evo:logout", token),
  backup: (token) => ipcRenderer.invoke("evo:backup", token)
}));
