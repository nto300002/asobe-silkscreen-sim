import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

function createMockDB() {
  const executedSql = [];
  const scores = [];
  const users = new Map(); // id -> user
  const usersBySub = new Map(); // google_sub -> user
  const sessions = new Map(); // token_hash -> { token_hash, user_id, expires_at }
  const settings = new Map(); // user_id -> { tutorial_completed, preferences_json }

  return {
    executedSql,
    rows: scores,
    users,
    sessions,
    prepare(sql) {
      executedSql.push(sql);
      return {
        _args: [],
        bind(...args) {
          this._args = args;
          return this;
        },
        async run() {
          if (sql.includes("INSERT INTO scores")) {
            const [
              studio_name,
              order_id,
              order_title,
              total_score,
              stars,
              profit,
              quote_score,
              vector_score,
              plate_score,
              print_score,
              cleanup_score,
              user_id,
            ] = this._args;
            scores.push({
              id: scores.length + 1,
              studio_name,
              order_id,
              order_title,
              total_score,
              stars,
              profit,
              quote_score,
              vector_score,
              plate_score,
              print_score,
              cleanup_score,
              user_id: user_id ?? null,
              created_at: new Date().toISOString(),
            });
            return { meta: { last_row_id: scores.length } };
          }
          if (sql.includes("INSERT INTO users")) {
            const [id, google_sub, email, display_name, avatar_url, studio_name] = this._args;
            const u = { id, google_sub, email, display_name, avatar_url, studio_name };
            users.set(id, u);
            usersBySub.set(google_sub, u);
            return { meta: {} };
          }
          if (sql.includes("UPDATE users") && sql.includes("SET email =")) {
            const [email, display_name, avatar_url, id] = this._args;
            const u = users.get(id);
            if (u) {
              u.email = email;
              u.display_name = display_name;
              u.avatar_url = avatar_url;
            }
            return { meta: {} };
          }
          if (sql.includes("UPDATE users SET studio_name =")) {
            const [studio_name, id] = this._args;
            const u = users.get(id);
            if (u) u.studio_name = studio_name;
            return { meta: {} };
          }
          if (sql.includes("INSERT OR IGNORE INTO user_settings")) {
            const [user_id] = this._args;
            if (!settings.has(user_id)) {
              settings.set(user_id, { tutorial_completed: 0, preferences_json: "{}" });
            }
            return { meta: {} };
          }
          if (sql.includes("INSERT INTO user_settings")) {
            const [user_id, tutorial_completed, preferences_json] = this._args;
            settings.set(user_id, { tutorial_completed, preferences_json });
            return { meta: {} };
          }
          if (sql.includes("INSERT INTO sessions")) {
            const [token_hash, user_id, expires_at] = this._args;
            sessions.set(token_hash, { token_hash, user_id, expires_at });
            return { meta: {} };
          }
          if (sql.includes("DELETE FROM sessions WHERE token_hash =")) {
            const [token_hash] = this._args;
            sessions.delete(token_hash);
            return { meta: {} };
          }
          if (sql.includes("DELETE FROM sessions WHERE expires_at <=")) {
            const [nowIso] = this._args;
            for (const [k, s] of sessions) {
              if (s.expires_at <= nowIso) sessions.delete(k);
            }
            return { meta: {} };
          }
          return { meta: {} };
        },
        async all() {
          if (sql.includes("FROM scores") && sql.includes("WHERE user_id = ?")) {
            const uid = this._args[0];
            return { results: scores.filter((r) => r.user_id === uid) };
          }
          return { results: scores };
        },
        async first() {
          if (sql.includes("FROM users WHERE google_sub = ?")) {
            return usersBySub.get(this._args[0]) || null;
          }
          if (sql.includes("FROM sessions s") && sql.includes("WHERE s.token_hash = ?")) {
            const [tokenHash, nowIso] = this._args;
            const s = sessions.get(tokenHash);
            if (!s || s.expires_at <= nowIso) return null;
            const u = users.get(s.user_id);
            if (!u) return null;
            const st = settings.get(u.id) || { tutorial_completed: 0, preferences_json: "{}" };
            return { ...u, ...st, expires_at: s.expires_at };
          }
          if (sql.includes("FROM users u") && sql.includes("WHERE u.id = ?")) {
            const u = users.get(this._args[0]);
            if (!u) return null;
            const st = settings.get(u.id) || { tutorial_completed: 0, preferences_json: "{}" };
            return { ...u, ...st };
          }
          return { total_runs: scores.length, avg_score: 90, high_score: 95, total_profit: 20000 };
        },
      };
    },
  };
}

function extractCookiePair(res, cookieName) {
  const raw = res.headers.get("set-cookie") || "";
  const match = raw.match(new RegExp(`${cookieName}=([^;]+)`));
  return match ? `${cookieName}=${match[1]}` : "";
}

test("GET /api/health returns service status", async () => {
  const req = new Request("https://asobe-silkscreen-sim.workers.dev/api/health");
  const res = await worker.fetch(req, { DB: createMockDB() });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.db, true);
});

test("Production hostname blocks /test and /test.html with 404", async () => {
  const res1 = await worker.fetch(new Request("https://asobe-silkscreen-sim.workers.dev/test"), {});
  const res2 = await worker.fetch(new Request("https://asobe-silkscreen-sim.workers.dev/test.html"), {});
  assert.equal(res1.status, 404);
  assert.equal(res2.status, 404);
});

test("POST /api/scores recomputes weighted total, sanitizes XSS, and creates D1 indexes", async () => {
  const db = createMockDB();
  const req = new Request("https://asobe-silkscreen-sim.workers.dev/api/scores", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.10" },
    body: JSON.stringify({
      studioName: "<script>alert(1)</script>アソベ",
      orderId: "order-coffee",
      orderTitle: "<b>カフェトート</b>",
      quoteScore: 50,
      vectorScore: 80,
      plateScore: 90,
      printScore: 80,
      cleanupScore: 100,
      profit: 18500,
    }),
  });
  const res = await worker.fetch(req, { DB: db });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.ok, true);
  // Quote is excluded from total score (craft-only 100%: 80*0.20 + 90*0.30 + 80*0.35 + 100*0.15 = 86)
  assert.equal(data.record.total_score, 86);
  assert.equal(data.record.stars, 4);
  assert.ok(!data.record.studio_name.includes("<") && !data.record.studio_name.includes(">"));
  assert.ok(!data.record.order_title.includes("<") && !data.record.order_title.includes(">"));
  assert.ok(db.executedSql.some((s) => s.includes("idx_scores_total")));
  assert.ok(db.executedSql.some((s) => s.includes("idx_scores_created")));
});

test("POST /api/scores returns 400 on invalid JSON and 503 when DB binding is missing", async () => {
  const resNoDb = await worker.fetch(
    new Request("https://asobe-silkscreen-sim.workers.dev/api/scores", {
      method: "POST",
      headers: { "CF-Connecting-IP": "198.51.100.11" },
      body: "{}",
    }),
    {}
  );
  assert.equal(resNoDb.status, 503);

  const resBadJson = await worker.fetch(
    new Request("https://asobe-silkscreen-sim.workers.dev/api/scores", {
      method: "POST",
      headers: { "CF-Connecting-IP": "198.51.100.12" },
      body: "{bad-json",
    }),
    { DB: createMockDB() }
  );
  assert.equal(resBadJson.status, 400);
});

test("POST /api/scores enforces per-IP rate limiting (429 after 15 requests/min)", async () => {
  const db = createMockDB();
  let lastStatus = 201;
  for (let i = 0; i < 16; i++) {
    const req = new Request("https://asobe-silkscreen-sim.workers.dev/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.99" },
      body: JSON.stringify({
        studioName: "テスト工房",
        orderId: "order-coffee",
        orderTitle: "テスト",
        quoteScore: 80,
        vectorScore: 80,
        plateScore: 80,
        printScore: 80,
        cleanupScore: 80,
        profit: 10000,
      }),
    });
    const res = await worker.fetch(req, { DB: db });
    lastStatus = res.status;
  }
  assert.equal(lastStatus, 429);
});

test("POST /api/auth/dev-login is blocked (404) on production hostname and when AUTH_MODE=google", async () => {
  const db = createMockDB();
  const prodRes = await worker.fetch(
    new Request("https://asobe-silkscreen-sim.asobe.workers.dev/api/auth/dev-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preset: "user_a" }),
    }),
    { DB: db, AUTH_MODE: "mock" }
  );
  assert.equal(prodRes.status, 404);

  const googleModeRes = await worker.fetch(
    new Request("http://localhost:8787/api/auth/dev-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preset: "user_a" }),
    }),
    { DB: db, AUTH_MODE: "google" }
  );
  assert.equal(googleModeRes.status, 404);
});

test("Local mock auth isolates scores and studio profile strictly between user_a and user_b", async () => {
  const db = createMockDB();
  const env = { DB: db, AUTH_MODE: "mock", APP_ORIGIN: "http://localhost:8787" };

  // Guest cannot read personal scores or PATCH /api/me
  const guestMine = await worker.fetch(new Request("http://localhost:8787/api/scores?scope=mine"), env);
  assert.equal(guestMine.status, 401);
  const guestPatch = await worker.fetch(
    new Request("http://localhost:8787/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studio_name: "無断変更" }),
    }),
    env
  );
  assert.equal(guestPatch.status, 401);

  // Login user_a
  const loginA = await worker.fetch(
    new Request("http://localhost:8787/api/auth/dev-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preset: "user_a" }),
    }),
    env
  );
  assert.equal(loginA.status, 200);
  const cookieA = extractCookiePair(loginA, "ss_session");
  assert.ok(cookieA.startsWith("ss_session="));

  // user_a submits a score (even with spoofed user_id in body, server uses session user)
  const postA = await worker.fetch(
    new Request("http://localhost:8787/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieA, "CF-Connecting-IP": "198.51.100.201" },
      body: JSON.stringify({
        user_id: "spoofed-id",
        studioName: "工房A",
        orderId: "order-coffee",
        orderTitle: "Aの案件",
        quoteScore: 95,
        vectorScore: 95,
        plateScore: 95,
        printScore: 95,
        cleanupScore: 95,
        profit: 22000,
      }),
    }),
    env
  );
  assert.equal(postA.status, 201);

  // Login user_b
  const loginB = await worker.fetch(
    new Request("http://localhost:8787/api/auth/dev-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preset: "user_b" }),
    }),
    env
  );
  assert.equal(loginB.status, 200);
  const cookieB = extractCookiePair(loginB, "ss_session");

  // user_a sees 1 record; user_b sees 0 records
  const mineA = await (
    await worker.fetch(new Request("http://localhost:8787/api/scores?scope=mine", { headers: { Cookie: cookieA } }), env)
  ).json();
  const mineB = await (
    await worker.fetch(new Request("http://localhost:8787/api/scores?scope=mine", { headers: { Cookie: cookieB } }), env)
  ).json();
  assert.equal(mineA.leaderboard.length, 1);
  assert.equal(mineA.leaderboard[0].order_title, "Aの案件");
  assert.equal(mineB.leaderboard.length, 0);

  // user_b updates studio_name via PATCH /api/me
  const patchB = await worker.fetch(
    new Request("http://localhost:8787/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieB },
      body: JSON.stringify({ studio_name: "下北沢プリント工房" }),
    }),
    env
  );
  assert.equal(patchB.status, 200);
  const meB = await (
    await worker.fetch(new Request("http://localhost:8787/api/auth/me", { headers: { Cookie: cookieB } }), env)
  ).json();
  assert.equal(meB.authenticated, true);
  assert.equal(meB.user.studio_name, "下北沢プリント工房");

  // Logout user_b invalidates session
  const logoutB = await worker.fetch(
    new Request("http://localhost:8787/api/auth/logout", { method: "POST", headers: { Cookie: cookieB } }),
    env
  );
  assert.equal(logoutB.status, 200);
  const meBAfter = await (
    await worker.fetch(new Request("http://localhost:8787/api/auth/me", { headers: { Cookie: cookieB } }), env)
  ).json();
  assert.equal(meBAfter.authenticated, false);
});

test("GET /api/auth/login redirects to Google OAuth with PKCE S256 and HttpOnly tx cookie", async () => {
  const env = {
    DB: createMockDB(),
    AUTH_MODE: "google",
    APP_ORIGIN: "https://asobe-silkscreen-sim.asobe.workers.dev",
    GOOGLE_CLIENT_ID: "test-client-id.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "test-client-secret",
  };
  const res = await worker.fetch(
    new Request("https://asobe-silkscreen-sim.asobe.workers.dev/api/auth/login"),
    env
  );
  assert.equal(res.status, 302);
  const loc = new URL(res.headers.get("location"));
  assert.equal(loc.origin, "https://accounts.google.com");
  assert.equal(loc.searchParams.get("client_id"), "test-client-id.apps.googleusercontent.com");
  assert.equal(loc.searchParams.get("code_challenge_method"), "S256");
  assert.ok(loc.searchParams.get("state"));
  assert.ok(loc.searchParams.get("code_challenge"));
  assert.equal(
    loc.searchParams.get("redirect_uri"),
    "https://asobe-silkscreen-sim.asobe.workers.dev/api/auth/callback"
  );
  const setCookie = res.headers.get("set-cookie") || "";
  assert.ok(setCookie.includes("ss_oauth_tx="));
  assert.ok(setCookie.includes("HttpOnly"));
  assert.ok(setCookie.includes("Secure"));
  assert.equal(res.headers.get("cache-control"), "no-store");
});

test("SEC-1: Auth/API responses set Cache-Control: no-store and do not emit wildcard CORS", async () => {
  const res = await worker.fetch(
    new Request("https://asobe-silkscreen-sim.asobe.workers.dev/api/auth/me"),
    { DB: createMockDB(), AUTH_MODE: "google" }
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("vary"), "Cookie");
  assert.equal(res.headers.get("access-control-allow-origin"), null);
});

test("SEC-2: Cross-site Origin or Sec-Fetch-Site blocks state-changing API requests with 403", async () => {
  const db = createMockDB();
  const env = { DB: db, AUTH_MODE: "google", APP_ORIGIN: "https://asobe-silkscreen-sim.asobe.workers.dev" };

  const badOriginRes = await worker.fetch(
    new Request("https://asobe-silkscreen-sim.asobe.workers.dev/api/scores", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
        "CF-Connecting-IP": "198.51.100.220",
      },
      body: JSON.stringify({ orderId: "order-coffee" }),
    }),
    env
  );
  assert.equal(badOriginRes.status, 403);

  const crossSiteLogout = await worker.fetch(
    new Request("https://asobe-silkscreen-sim.asobe.workers.dev/api/auth/logout", {
      method: "POST",
      headers: { "Sec-Fetch-Site": "cross-site" },
    }),
    env
  );
  assert.equal(crossSiteLogout.status, 403);

  const crossSitePatch = await worker.fetch(
    new Request("https://asobe-silkscreen-sim.asobe.workers.dev/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
      body: JSON.stringify({ studio_name: "乗っ取り" }),
    }),
    env
  );
  assert.equal(crossSitePatch.status, 403);
});

test("SEC-3: OAuth callback error path clears ss_oauth_tx cookie", async () => {
  const env = {
    DB: createMockDB(),
    AUTH_MODE: "google",
    APP_ORIGIN: "https://asobe-silkscreen-sim.asobe.workers.dev",
    GOOGLE_CLIENT_ID: "test-client-id.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "test-client-secret",
  };
  const res = await worker.fetch(
    new Request("https://asobe-silkscreen-sim.asobe.workers.dev/api/auth/callback?error=access_denied"),
    env
  );
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), "/?auth_error=access_denied");
  const setCookie = res.headers.get("set-cookie") || "";
  assert.ok(setCookie.includes("ss_oauth_tx="));
  assert.ok(setCookie.includes("Max-Age=0"));
});

test("SEC-4 & SEC-5: PATCH /api/me rejects oversized/invalid preferences and login prunes expired sessions", async () => {
  const db = createMockDB();
  db.sessions.set("expired-token-hash", {
    token_hash: "expired-token-hash",
    user_id: "old-user",
    expires_at: "2020-01-01T00:00:00.000Z",
  });
  const env = { DB: db, AUTH_MODE: "mock", APP_ORIGIN: "http://localhost:8787" };

  const loginRes = await worker.fetch(
    new Request("http://localhost:8787/api/auth/dev-login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:8787" },
      body: JSON.stringify({ preset: "user_a" }),
    }),
    env
  );
  assert.equal(loginRes.status, 200);
  // SEC-5: expired session should be pruned
  assert.equal(db.sessions.has("expired-token-hash"), false);
  const cookieA = extractCookiePair(loginRes, "ss_session");

  // Non-object preferences -> 400
  const arrRes = await worker.fetch(
    new Request("http://localhost:8787/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieA, Origin: "http://localhost:8787" },
      body: JSON.stringify({ preferences: ["not-an-object"] }),
    }),
    env
  );
  assert.equal(arrRes.status, 400);

  // Oversized preferences (> 4000 chars) -> 400 instead of truncating JSON
  const bigPrefs = {};
  for (let i = 0; i < 25; i++) {
    bigPrefs[`pref_${i}`] = "x".repeat(200);
  }
  const bigRes = await worker.fetch(
    new Request("http://localhost:8787/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieA, Origin: "http://localhost:8787" },
      body: JSON.stringify({ preferences: bigPrefs }),
    }),
    env
  );
  assert.equal(bigRes.status, 400);

  // Valid preferences -> 200
  const okRes = await worker.fetch(
    new Request("http://localhost:8787/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieA, Origin: "http://localhost:8787" },
      body: JSON.stringify({ preferences: { soundEnabled: true, theme: "dark" } }),
    }),
    env
  );
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.deepEqual(okBody.user.preferences, { soundEnabled: true, theme: "dark" });
});

test("POST /api/scores applies quoteStrictness (>=1.0) consistently and blocks inflation (<1.0)", async () => {
  const db = createMockDB();
  const env = { DB: db, AUTH_MODE: "mock" };

  // Raw weighted total = 84 (quote 84, vector 84, plate 84, print 84, cleanup 84)
  // strictness = 1.6 -> 100 - (100 - 84) * 1.6 = 74.4 -> 74 (stars = 3)
  const strictRes = await worker.fetch(
    new Request("http://localhost:8787/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.41" },
      body: JSON.stringify({
        studioName: "厳格査定工房",
        orderId: "order-coffee",
        orderTitle: "テスト案件",
        profit: 20000,
        quoteScore: 84,
        vectorScore: 84,
        plateScore: 84,
        printScore: 84,
        cleanupScore: 84,
        quoteStrictness: 1.6,
      }),
    }),
    env
  );
  assert.equal(strictRes.status, 201);
  const strictBody = await strictRes.json();
  assert.equal(strictBody.record.total_score, 74);
  assert.equal(strictBody.record.stars, 3);

  // Attempting to inflate score with quoteStrictness < 1.0 must clamp to 1.0 (stays 84)
  const cheatRes = await worker.fetch(
    new Request("http://localhost:8787/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.42" },
      body: JSON.stringify({
        studioName: "水増し検証",
        orderId: "order-coffee",
        orderTitle: "テスト案件",
        profit: 20000,
        quoteScore: 84,
        vectorScore: 84,
        plateScore: 84,
        printScore: 84,
        cleanupScore: 84,
        quoteStrictness: 0.2,
      }),
    }),
    env
  );
  assert.equal(cheatRes.status, 201);
  const cheatBody = await cheatRes.json();
  assert.equal(cheatBody.record.total_score, 84);
  assert.equal(cheatBody.record.stars, 4);
});

test("PATCH /api/me clamps preferences.reputation to [0, 1000] and isolates per user", async () => {
  const db = createMockDB();
  const env = { DB: db, AUTH_MODE: "mock" };

  const loginA = await worker.fetch(
    new Request("http://localhost:8787/api/auth/dev-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preset: "user_a" }),
    }),
    env
  );
  const cookieA = extractCookiePair(loginA, "ss_session");

  const loginB = await worker.fetch(
    new Request("http://localhost:8787/api/auth/dev-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preset: "user_b" }),
    }),
    env
  );
  const cookieB = extractCookiePair(loginB, "ss_session");

  // user_a sets reputation = 1350 -> clamped to 1000
  const patchA = await worker.fetch(
    new Request("http://localhost:8787/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieA },
      body: JSON.stringify({ preferences: { reputation: 1350 } }),
    }),
    env
  );
  assert.equal(patchA.status, 200);
  assert.equal((await patchA.json()).user.preferences.reputation, 1000);

  // user_b sets reputation = -20 -> clamped to 0
  const patchB = await worker.fetch(
    new Request("http://localhost:8787/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieB },
      body: JSON.stringify({ preferences: { reputation: -20 } }),
    }),
    env
  );
  assert.equal(patchB.status, 200);
  assert.equal((await patchB.json()).user.preferences.reputation, 0);

  // Verify user_a still has 100 and user_b has 0
  const meA = await (
    await worker.fetch(new Request("http://localhost:8787/api/auth/me", { headers: { Cookie: cookieA } }), env)
  ).json();
  const meB = await (
    await worker.fetch(new Request("http://localhost:8787/api/auth/me", { headers: { Cookie: cookieB } }), env)
  ).json();
  assert.equal(meA.user.preferences.reputation, 1000);
  assert.equal(meB.user.preferences.reputation, 0);
});

test("PATCH /api/me persists and sanitizes preferences.studioEconomy", async () => {
  const db = createMockDB();
  const env = { DB: db, AUTH_MODE: "mock" };

  const loginRes = await worker.fetch(
    new Request("http://localhost:8787/api/auth/dev-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preset: "user_a" }),
    }),
    env
  );
  const cookie = extractCookiePair(loginRes, "ss_session");

  const patchRes = await worker.fetch(
    new Request("http://localhost:8787/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        preferences: {
          studioEconomy: {
            budget: -5000,
            lifetimeProfit: 120000,
            scaleLevel: 99,
            activeTheme: "brick",
            ownedThemes: ["garage", "brick", "invalid_theme"],
            ownedDecor: ["plants", "hack_prop"],
            enabledDecor: ["plants", "neon_sign"],
          },
        },
      }),
    }),
    env
  );
  assert.equal(patchRes.status, 200);
  const patched = await patchRes.json();
  const eco = patched.user.preferences.studioEconomy;
  assert.equal(eco.budget, 0);
  assert.equal(eco.lifetimeProfit, 120000);
  assert.equal(eco.scaleLevel, 5);
  assert.equal(eco.activeTheme, "brick");
  assert.deepEqual(eco.ownedThemes, ["garage", "brick"]);
  assert.deepEqual(eco.ownedDecor, ["plants"]);
  assert.deepEqual(eco.enabledDecor, ["plants"]);
});
