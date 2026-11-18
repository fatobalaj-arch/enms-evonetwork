"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("evoDesktop", Object.freeze({
  status: () => ipcRenderer.invoke("evo:status"),
  login: (credentials) => ipcRenderer.invoke("evo:login", credentials),
  backup: () => ipcRenderer.invoke("evo:backup")
}));
