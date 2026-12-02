export default {
  async scheduled(controller, env, ctx) {
    const endpoint = env.EVO_REMINDERS_URL;
    const secret = env.CRON_SECRET;
    if (!endpoint || !secret) {
      throw new Error("EVO reminders cron requires EVO_REMINDERS_URL and CRON_SECRET secrets/vars.");
    }

    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        Authorization: "Bearer " + secret,
        "Cache-Control": "no-store"
      }
    });

    if (!response.ok) {
      const safeBody = (await response.text()).slice(0, 500);
      console.error("EVO reminder endpoint returned HTTP", response.status, safeBody);
      throw new Error("EVO reminder dispatch failed with HTTP " + response.status);
    }

    console.log("EVO reminder dispatch accepted; HTTP", response.status);
  }
};
