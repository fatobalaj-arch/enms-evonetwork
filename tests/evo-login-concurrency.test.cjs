const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

const originalLoad = Module._load;
const clientOptions = [];
Module._load = function(request, parent, isMain) {
  if (request === "@supabase/supabase-js") {
    return {
      createClient(_url, _key, options = {}) {
        clientOptions.push(options);
        return {
          auth: {
            async signInWithPassword({ email, password }) {
              await new Promise(resolve => setTimeout(resolve, 5));
              if (password !== "valid-test-password") {
                return { data: { session: null }, error: { code: "invalid_credentials", message: "Invalid login credentials" } };
              }
              return {
                data: {
                  session: {
                    access_token: "test-access-token:" + email,
                    refresh_token: "test-refresh-token:" + email,
                    token_type: "bearer",
                    expires_in: 3600,
                    user: { id: "user:" + email, email }
                  }
                },
                error: null
              };
            }
          }
        };
      }
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

process.env.VITE_SUPABASE_URL = "https://example.supabase.co";
process.env.VITE_SUPABASE_ANON_KEY = "test-publishable-key";
const handler = require("../api/workers/manage.js");
Module._load = originalLoad;

function mockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { return this; }
  };
}

function loginRequest(email, password = "valid-test-password") {
  return {
    method: "POST",
    url: "/api/workers/manage",
    headers: {},
    body: { action: "login", identity: email, password }
  };
}

test("independent workers can authenticate concurrently without sharing sessions", async () => {
  const emails = Array.from({ length: 12 }, (_, index) => "worker" + (index + 1) + "@example.test");
  const responses = await Promise.all(emails.map(async email => {
    const res = mockResponse();
    await handler(loginRequest(email), res);
    return res;
  }));

  assert.deepEqual(responses.map(res => res.statusCode), emails.map(() => 200));
  assert.deepEqual(responses.map(res => res.body.session.access_token), emails.map(email => "test-access-token:" + email));
  assert.equal(new Set(responses.map(res => res.body.session.access_token)).size, emails.length);
  assert.ok(clientOptions.length >= emails.length);
  for (const options of clientOptions) {
    assert.equal(options.auth?.persistSession, false, "server-side login clients must not persist a shared session");
    assert.equal(options.auth?.autoRefreshToken, false, "server-side login clients must not run shared refresh timers");
  }
});

test("invalid worker credentials are rejected without returning another session", async () => {
  const res = mockResponse();
  await handler(loginRequest("worker-bad@example.test", "wrong-password"), res);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.session, undefined);
  assert.match(res.body.error, /nuk përputhet/i);
});
