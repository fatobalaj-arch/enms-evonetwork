"use strict";
const form = document.getElementById("login-form");
const storageForm = document.getElementById("storage-form");
const applicationLogin = document.getElementById("application-login");
let activeSessionToken = null;
const message = document.getElementById("message");
const activationButton = document.getElementById("activation-button");
const activationStatus = document.getElementById("activation-status");

async function refreshActivation() {
  try {
    const status = await window.evoDesktop.activationStatus();
    const activation = status.activation;
    document.getElementById("device-id").textContent = status.deviceId || "ID e pajisjes nuk u lexua";
    activationStatus.textContent = activation ? (activation.expires_at ? `Aktivizuar deri më ${new Date(activation.expires_at).toLocaleDateString("sq-AL")}` : "Pajisja është e aktivizuar") : "Pajisja nuk është aktivizuar.";
    form.querySelector("button[type=submit]").disabled = !activation || activation.device_id !== status.deviceId || Boolean(activation.revoked_at) || Boolean(activation.expires_at && Date.parse(activation.expires_at) <= Date.now());
  } catch { activationStatus.textContent = "Nuk u verifikua aktivizimi."; }
}

storageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = storageForm.querySelector("button");
  button.disabled = true;
  message.textContent = "Duke zhbllokuar databazën e enkriptuar…";
  try {
    await window.evoDesktop.unlockStorage(document.getElementById("storage-passphrase").value);
    document.getElementById("storage-passphrase").value = "";
    storageForm.hidden = true;
    applicationLogin.hidden = false;
    message.textContent = "Databaza u zhbllokua.";
    message.style.color = "#8fe0a2";
    await refreshActivation();
  } catch (error) {
    message.textContent = error.message || "Zhbllokimi dështoi.";
    message.style.color = "#ff9c9c";
  } finally { button.disabled = false; }
});

activationButton.addEventListener("click", async () => {
  activationButton.disabled = true;
  try {
    const result = await window.evoDesktop.importActivation();
    if (!result.canceled) {
      message.textContent = `Aktivizimi u verifikua. ${result.usersImported} llogari u importuan.`;
      message.style.color = "#8fe0a2";
      await refreshActivation();
    }
  } catch (error) {
    message.textContent = error.message || "Aktivizimi dështoi.";
    message.style.color = "#ff9c9c";
  } finally { activationButton.disabled = false; }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.textContent = "Duke verifikuar...";
  const identity = document.getElementById("identity").value;
  const password = document.getElementById("password").value;
  try {
    const result = await window.evoDesktop.login({ identity, password });
    activeSessionToken = result.token;
    message.textContent = "Hyrja lokale u verifikua. Sesioni është aktiv.";
    message.style.color = "#8fe0a2";
    form.reset();
    document.dispatchEvent(new CustomEvent("evo:authenticated", { detail: result.user }));
  } catch (error) {
    message.textContent = error.message || "Hyrja dështoi.";
    message.style.color = "#ff9c9c";
  }
});
