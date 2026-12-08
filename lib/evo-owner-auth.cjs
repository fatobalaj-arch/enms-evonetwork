"use strict";

// Production's private owner identity is exposed only through the authenticated
// public.is_admin() RPC. Call this with the caller's anon-key client carrying
// their verified bearer JWT; never with a service-role client.
async function isEvoOwner(userClient) {
  if (!userClient || typeof userClient.rpc !== "function") return false;
  try {
    const { data, error } = await userClient.rpc("is_admin");
    return !error && data === true;
  } catch (_) {
    return false;
  }
}

module.exports = { isEvoOwner };
