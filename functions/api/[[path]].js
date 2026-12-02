// Cloudflare Pages compatibility bridge for the existing Vercel-style API handlers.
// Keep this bridge on the migration branch until all endpoint and runtime tests pass.
import workersManage from "../../api/workers/manage.js";
import interventionExpenses from "../../api/intervention-expenses.js";
import priorityTasks from "../../api/priority-tasks.js";
import installations from "../../api/installations.js";
import directorNotices from "../../api/director-notices.js";
import gponReports from "../../api/gpon/reports.js";
import reports from "../../api/reports.js";
import pushSubscribe from "../../api/push/subscribe.js";
import sendReminders from "../../api/push/send-reminders.js";

const handlers = {
  "/api/workers/manage": workersManage,
  "/api/intervention-expenses": interventionExpenses,
  "/api/priority-tasks": priorityTasks,
  "/api/installations": installations,
  "/api/director-notices": directorNotices,
  "/api/gpon/reports": gponReports,
  "/api/reports": reports,
  "/api/push/subscribe": pushSubscribe,
  "/api/push/send-reminders": sendReminders
};

function createLegacyRequest(request, url) {
  const headers = Object.fromEntries(request.headers.entries());
  const query = Object.fromEntries(url.searchParams.entries());
  return {
    method: request.method,
    url: url.toString(),
    headers,
    query,
    body: undefined
  };
}

function createLegacyResponse() {
  const headers = new Headers();
  let statusCode = 200;
  let body;
  let finished = false;

  const response = {
    setHeader(name, value) {
      headers.set(name, String(value));
      return response;
    },
    getHeader(name) {
      return headers.get(name);
    },
    status(code) {
      statusCode = Number(code) || 200;
      return response;
    },
    json(value) {
      body = JSON.stringify(value);
      headers.set("Content-Type", "application/json; charset=utf-8");
      finished = true;
      return response;
    },
    send(value) {
      body = typeof value === "string" ? value : JSON.stringify(value);
      finished = true;
      return response;
    },
    end(value) {
      if (value !== undefined) body = String(value);
      finished = true;
      return response;
    },
    get result() {
      return { statusCode, headers, body, finished };
    }
  };
  return response;
}

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  let pathname = url.pathname;

  // Preserve the two legacy Vercel rewrite aliases.
  if (pathname === "/api/workers/list") {
    pathname = "/api/workers/manage";
    url.searchParams.set("legacy", "list");
  } else if (pathname === "/api/workers/invite") {
    pathname = "/api/workers/manage";
    url.searchParams.set("legacy", "invite");
  }

  const handler = handlers[pathname];
  if (!handler) {
    return new Response(JSON.stringify({ error: "API route not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  const req = createLegacyRequest(request, url);
  if (request.method !== "GET" && request.method !== "HEAD") {
    const raw = await request.text();
    if (raw) {
      try {
        req.body = JSON.parse(raw);
      } catch {
        return new Response(JSON.stringify({ error: "Kërkesa JSON nuk është e vlefshme." }), {
          status: 400,
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
        });
      }
    }
  }

  const res = createLegacyResponse();
  try {
    await handler(req, res);
    const result = res.result;
    if (!result.finished) {
      return new Response(JSON.stringify({ error: "API handler did not finish its response" }), {
        status: 500,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
      });
    }
    return new Response(result.body ?? null, {
      status: result.statusCode,
      headers: result.headers
    });
  } catch (error) {
    console.error("[EVO Pages API bridge]", pathname, error?.message || error);
    return new Response(JSON.stringify({ error: "Gabim i brendshëm i serverit." }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
}
