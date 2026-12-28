import { spawn } from "node:child_process";
import assert from "node:assert/strict";

const PORT = 3099;
const BASE = `http://127.0.0.1:${PORT}`;

async function waitForServer(timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/login`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Server failed to start within timeout");
}

function getCookieHeader(res) {
  const setCookie = res.headers.getSetCookie?.() ?? [];
  return setCookie.map((c) => c.split(";")[0]).join("; ");
}

async function login(email, password = "LeadTrack@2026") {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}: ${res.status}`);
  return { cookie: getCookieHeader(res), body: await res.json() };
}

async function main() {
  const server = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    shell: true,
    stdio: ["ignore", "pipe", "pipe"],
  });

  try {
    await waitForServer();
    console.log("Server live on", BASE);

    // 1. Unauthenticated checks
    const unauthLeads = await fetch(`${BASE}/api/leads`);
    assert.equal(unauthLeads.status, 401, "Unauthenticated /api/leads must return 401");

    const loginPageHtml = await (await fetch(`${BASE}/login`)).text();
    assert(loginPageHtml.includes("Sign in to LeadTrack"), "Login page renders title");
    assert(!/sign up|create account|register now/i.test(loginPageHtml), "No public signup text");
    console.log("PASS: /login renders cleanly with no public signup; /api/leads returns 401 unauthenticated");

    // 2. PWA assets
    const manifestRes = await fetch(`${BASE}/manifest.json`);
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json();
    assert.equal(manifest.short_name, "LeadTrack");
    const swRes = await fetch(`${BASE}/sw.js`);
    assert.equal(swRes.status, 200);
    console.log("PASS: PWA /manifest.json and /sw.js served cleanly");

    // 3. Master Admin login + all pages SSR + CSV export
    const admin = await login("admin@leadtrack.demo");
    for (const route of ["/dashboard", "/leads", "/meetings", "/targets", "/team"]) {
      const r = await fetch(`${BASE}${route}`, { headers: { Cookie: admin.cookie } });
      assert.equal(r.status, 200, `Admin route ${route} failed with ${r.status}`);
    }
    const adminLeadsData = await (
      await fetch(`${BASE}/api/leads`, { headers: { Cookie: admin.cookie } })
    ).json();
    assert.equal(adminLeadsData.leads.length, 18);

    const csvRes = await fetch(`${BASE}/api/leads/export`, {
      headers: { Cookie: admin.cookie },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert(csvText.includes("Lead Name") && csvText.includes("Rajeshwar Singh"));
    console.log("PASS: Master Admin pages (200), 18 leads, and CSV export");

    // 4. Cross-DO isolation via HTTP
    const doNorth = await login("priya.nair@leadtrack.demo");
    const doSouth = await login("rohan.kulkarni@leadtrack.demo");
    const northLeads = (
      await (await fetch(`${BASE}/api/leads`, { headers: { Cookie: doNorth.cookie } })).json()
    ).leads;
    const southLeads = (
      await (await fetch(`${BASE}/api/leads`, { headers: { Cookie: doSouth.cookie } })).json()
    ).leads;
    assert.equal(northLeads.length, 10);
    assert.equal(southLeads.length, 8);

    const crossRes = await fetch(`${BASE}/api/leads/${southLeads[0].id}`, {
      headers: { Cookie: doNorth.cookie },
    });
    assert.equal(crossRes.status, 403, "Cross-DO GET /api/leads/[id] must return 403");
    console.log("PASS: HTTP cross-DO isolation verified (DO North=10, DO South=8, cross-GET=403)");

    // 5. Agent unauthorized admin endpoint denial via HTTP
    const agent = await login("aarav.sharma@leadtrack.demo");
    const agentLeads = (
      await (await fetch(`${BASE}/api/leads`, { headers: { Cookie: agent.cookie } })).json()
    ).leads;
    assert.equal(agentLeads.length, 4);

    const agentTargetRes = await fetch(`${BASE}/api/targets`, {
      method: "POST",
      headers: { Cookie: agent.cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        team_id: "11111111-1111-4111-8111-111111111101",
        month: "2026-12",
        target_premium: 1,
        target_policies: 1,
      }),
    });
    assert.equal(agentTargetRes.status, 403, "Agent POST /api/targets must return 403");

    const agentCreateRes = await fetch(`${BASE}/api/agents`, {
      method: "POST",
      headers: { Cookie: agent.cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: "Hacker",
        email: "h@x.com",
        team_id: "11111111-1111-4111-8111-111111111101",
        password: "Password123!",
      }),
    });
    assert.equal(agentCreateRes.status, 403, "Agent POST /api/agents must return 403");
    console.log("PASS: HTTP unauthorized admin/DO endpoints return 403 for Agent");

    console.log("\nALL LIVE HTTP SMOKE TESTS PASSED!");
  } finally {
    server.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error("SMOKE TEST FAILED:", err);
  process.exit(1);
});
