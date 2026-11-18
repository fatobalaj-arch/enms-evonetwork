"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("evoDesktop", Object.freeze({
  status: () => ipcRenderer.invoke("evo:status"),
  login: (credentials) => ipcRenderer.invoke("evo:login", credentials),
  activationStatus: () => ipcRenderer.invoke("evo:activation-status"),
  importActivation: () => ipcRenderer.invoke("evo:import-activation"),
  backup: () => ipcRenderer.invoke("evo:backup")
}));
