const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === "@supabase/supabase-js") return { createClient() { throw new Error("SDK must not be used for password login"); } };
  return originalLoad.call(this, request, parent, isMain);
};
process.env.VITE_SUPABASE_URL = "https://example.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "test-publishable-key";
const handler = require("../api/workers/manage.js");
Module._load = originalLoad;

function mockResponse() {
  return {
    statusCode: 200, headers: {}, body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { return this; }
  };
}
function loginRequest(email, password = "valid-test-password") {
  return { method: "POST", url: "/api/workers/manage", headers: {}, body: { action: "login", identity: email, password } };
}
function authSession(email) {
  return {
    access_token: "test-access-token:" + email,
    refresh_token: "test-refresh-token:" + email,
    token_type: "bearer", expires_in: 3600,
    user: { id: "user:" + email, email }
  };
}

test("independent workers authenticate concurrently through bounded Supabase Auth REST", async () => {
  const originalFetch = global.fetch;
  const requests = [];
  global.fetch = async (url, init) => {
    requests.push({ url: String(url), init });
    const body = JSON.parse(init.body);
    return new Response(JSON.stringify(authSession(body.email)), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const emails = Array.from({ length: 12 }, (_, index) => "worker" + (index + 1) + "@example.test");
    const responses = await Promise.all(emails.map(async email => {
      const res = mockResponse();
      await handler(loginRequest(email), res);
      return res;
    }));
    assert.deepEqual(responses.map(res => res.statusCode), emails.map(() => 200));
    assert.deepEqual(responses.map(res => res.body.session.access_token), emails.map(email => "test-access-token:" + email));
    assert.equal(new Set(responses.map(res => res.body.session.access_token)).size, emails.length);
    assert.equal(requests.length, emails.length);
    for (const request of requests) {
      assert.match(request.url, /\/auth\/v1\/token\?grant_type=password$/);
      assert.equal(request.init.cache, "no-store");
      assert.ok(request.init.signal instanceof AbortSignal);
    }
  } finally { global.fetch = originalFetch; }
});

test("invalid credentials are rejected without returning a session", async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => new Response(JSON.stringify({ error: "invalid_grant", error_description: "Invalid login credentials" }), { status: 400 });
  try {
    const res = mockResponse();
    await handler(loginRequest("worker-bad@example.test", "wrong-password"), res);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.session, undefined);
    assert.match(res.body.error, /nuk përputhet/i);
  } finally { global.fetch = originalFetch; }
});

test("Supabase Auth network failures return a bounded service error", async () => {
  const originalFetch = global.fetch;
  global.fetch = async (_url, init) => {
    const error = new Error("upstream unavailable");
    error.name = "TypeError";
    throw error;
  };
  try {
    const res = mockResponse();
    await handler(loginRequest("worker-network@example.test"), res);
    assert.equal(res.statusCode, 503);
    assert.match(res.body.error, /Supabase Auth/i);
  } finally { global.fetch = originalFetch; }
});
