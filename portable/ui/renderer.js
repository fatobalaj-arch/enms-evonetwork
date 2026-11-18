"use strict";
const form = document.getElementById("login-form");
const message = document.getElementById("message");
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.textContent = "Duke verifikuar...";
  const identity = document.getElementById("identity").value;
  const password = document.getElementById("password").value;
  try {
    const result = await window.evoDesktop.login({ identity, password });
    message.textContent = "Hyrja lokale u verifikua. Modulet EVO do të aktivizohen pas sinkronizimit të parë.";
    message.style.color = "#8fe0a2";
    form.reset();
    document.dispatchEvent(new CustomEvent("evo:authenticated", { detail: result.user }));
  } catch (error) {
    message.textContent = error.message || "Hyrja dështoi.";
    message.style.color = "#ff9c9c";
  }
});
