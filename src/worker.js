/**
 * Silkscreen Studio 3D - Cloudflare Worker
 * Serves static Three.js + Vanilla JS frontend assets, persists scores/history in D1,
 * and handles Google OAuth 2.0 (PKCE) / local mock auth with account-scoped data isolation.
 */

import { computeFinalAssessment } from "../public/js/scoring.js";
import { sanitizeStudioEconomy } from "../public/js/economy.js";

const SESSION_COOKIE_NAME = "ss_session";
const OAUTH_TX_COOKIE_NAME = "ss_oauth_tx";
const SESSION_MAX_AGE_SEC = 14 * 24 * 60 * 60; // 14 days
const OAUTH_TX_MAX_AGE_SEC = 10 * 60; // 10 minutes
const MAX_PREFERENCES_JSON_LEN = 4000;
const MAX_PREFERENCES_KEYS = 30;
const FORBIDDEN_OBJECT_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const MOCK_PRESETS = {
  user_a: {
    google_sub: "mock:user_a",
    email: "test-a@local.dev",
    display_name: "アソベ印刷工房（テストA）",
    studio_name: "アソベ印刷工房（テストA）",
    avatar_url: "",
  },
  user_b: {
    google_sub: "mock:user_b",
    email: "test-b@local.dev",
    display_name: "シモキタ版画室（テストB）",
    studio_name: "シモキタ版画室（テストB）",
    avatar_url: "",
  },
};

function jsonResponse(data, status = 200, extraCookies = [], { cacheControl = "no-store" } = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cacheControl,
    Vary: "Cookie",
  });
  for (const cookie of extraCookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function redirectResponse(location, extraCookies = []) {
  const headers = new Headers({
    Location: location,
    "Cache-Control": "no-store",
  });
  for (const cookie of extraCookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response(null, { status: 302, headers });
}

function sanitizeHttpsUrl(value, maxLen = 500) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return "";
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString().slice(0, maxLen) : "";
  } catch {
    return "";
  }
}

function clampInt(value, min, max, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeText(value, maxLen = 40, fallback = "名もなき工房") {
  if (typeof value !== "string") return fallback;
  const cleaned = value.trim().replace(/[\u0000-\u001F\u007F<>]/g, "").slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

/* ---------------- CRYPTO / COOKIE / AUTH HELPERS ---------------- */

function bytesToBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function generateRandomToken(byteLen = 32) {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

async function sha256Hex(input) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return bytesToHex(new Uint8Array(digest));
}

async function sha256Base64Url(input) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return bytesToBase64Url(new Uint8Array(digest));
}

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

function parseCookies(request) {
  const header = request.headers.get("Cookie") || "";
  const map = {};
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) {
      try {
        map[k] = decodeURIComponent(v);
      } catch {
        map[k] = v;
      }
    }
  }
  return map;
}

function isHttpsRequest(request) {
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return true;
  }
}

function buildCookie(name, value, { maxAge, path = "/", secure = true } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, "HttpOnly", "SameSite=Lax"];
  if (typeof maxAge === "number") parts.push(`Max-Age=${maxAge}`);
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function isLocalHostname(request) {
  const host = new URL(request.url).hostname;
  return host === "localhost" || host === "127.0.0.1";
}

function getAuthMode(env) {
  return env?.AUTH_MODE === "mock" ? "mock" : "google";
}

function isMockAuthAllowed(request, env) {
  return isLocalHostname(request) && env?.AUTH_MODE === "mock";
}

function getAppOrigin(request, env) {
  if (env?.APP_ORIGIN) return String(env.APP_ORIGIN).replace(/\/+$/g, "");
  return new URL(request.url).origin;
}

function verifySameOrigin(request, env) {
  const secFetchSite = request.headers.get("Sec-Fetch-Site");
  if (secFetchSite && secFetchSite.toLowerCase() === "cross-site") {
    return false;
  }
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  const reqOrigin = new URL(request.url).origin;
  const appOrigin = getAppOrigin(request, env);
  return origin === reqOrigin || origin === appOrigin;
}

/* ---------------- RATE LIMITING & D1 SCHEMA ---------------- */

const readyDbs = new WeakSet();
const postRateBuckets = new Map();
const patchMeRateBuckets = new Map();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_POSTS = 15;
const RATE_MAX_PATCH_ME = 30;

function isRateLimited(request, buckets = postRateBuckets, maxRequests = RATE_MAX_POSTS) {
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "local";
  const now = Date.now();
  const bucket = buckets.get(ip) || [];
  const recent = bucket.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= maxRequests) {
    buckets.set(ip, recent);
    return true;
  }
  recent.push(now);
  buckets.set(ip, recent);
  if (buckets.size > 500) {
    for (const [k, arr] of buckets) {
      if (!arr.some((ts) => now - ts < RATE_WINDOW_MS)) buckets.delete(k);
    }
  }
  return false;
}

async function ensureSchema(db) {
  if (readyDbs.has(db)) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS scores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        studio_name TEXT NOT NULL,
        order_id TEXT NOT NULL,
        order_title TEXT NOT NULL,
        total_score INTEGER NOT NULL,
        stars INTEGER NOT NULL,
        profit INTEGER NOT NULL,
        quote_score INTEGER NOT NULL,
        vector_score INTEGER NOT NULL,
        plate_score INTEGER NOT NULL,
        print_score INTEGER NOT NULL,
        cleanup_score INTEGER NOT NULL,
        user_id TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        google_sub TEXT NOT NULL UNIQUE,
        email TEXT,
        display_name TEXT NOT NULL,
        avatar_url TEXT,
        studio_name TEXT NOT NULL DEFAULT 'アソベ印刷工房',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`
    )
    .run();
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS user_settings (
        user_id TEXT PRIMARY KEY,
        tutorial_completed INTEGER NOT NULL DEFAULT 0,
        preferences_json TEXT NOT NULL DEFAULT '{}',
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`
    )
    .run();
  try {
    await db.prepare(`ALTER TABLE scores ADD COLUMN user_id TEXT`).run();
  } catch {
    // Column already exists
  }
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_scores_total ON scores (total_score DESC, created_at DESC)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_scores_created ON scores (created_at DESC)`)
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS idx_scores_user_created ON scores (user_id, created_at DESC)`)
    .run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)`).run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions (expires_at)`).run();
  readyDbs.add(db);
}

/* ---------------- SESSION & USER PERSISTENCE ---------------- */

async function resolveSessionUser(request, env) {
  if (!env?.DB) return null;
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  await ensureSchema(env.DB);
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();

  const row = await env.DB.prepare(
    `SELECT u.id, u.display_name, u.avatar_url, u.studio_name, u.email,
            COALESCE(us.tutorial_completed, 0) AS tutorial_completed,
            COALESCE(us.preferences_json, '{}') AS preferences_json,
            s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN user_settings us ON us.user_id = u.id
     WHERE s.token_hash = ? AND s.expires_at > ?`
  )
    .bind(tokenHash, nowIso)
    .first();

  if (!row || !row.id) return null;

  let preferences = {};
  try {
    preferences = JSON.parse(row.preferences_json || "{}");
  } catch {
    preferences = {};
  }

  return {
    id: row.id,
    display_name: row.display_name,
    avatar_url: row.avatar_url || "",
    studio_name: row.studio_name || "アソベ印刷工房",
    email: row.email || "",
    tutorial_completed: Boolean(row.tutorial_completed),
    preferences,
  };
}

async function upsertUserAndCreateSession(db, profile, request) {
  await ensureSchema(db);
  const existing = await db
    .prepare(`SELECT id, studio_name FROM users WHERE google_sub = ?`)
    .bind(profile.google_sub)
    .first();

  let userId;
  if (existing && existing.id) {
    userId = existing.id;
    await db
      .prepare(
        `UPDATE users
         SET email = ?, display_name = ?, avatar_url = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
      .bind(profile.email || "", profile.display_name, profile.avatar_url || "", userId)
      .run();
  } else {
    userId = crypto.randomUUID();
    const initialStudio = sanitizeText(profile.studio_name || profile.display_name, 32, "アソベ印刷工房");
    await db
      .prepare(
        `INSERT INTO users (id, google_sub, email, display_name, avatar_url, studio_name)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(userId, profile.google_sub, profile.email || "", profile.display_name, profile.avatar_url || "", initialStudio)
      .run();
    await db
      .prepare(`INSERT OR IGNORE INTO user_settings (user_id, tutorial_completed, preferences_json) VALUES (?, 0, '{}')`)
      .bind(userId)
      .run();
  }

  const rawToken = generateRandomToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SEC * 1000).toISOString();

  // Prune expired sessions so stale rows do not accumulate in D1
  await db.prepare(`DELETE FROM sessions WHERE expires_at <= ?`).bind(nowIso).run();

  await db
    .prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`)
    .bind(tokenHash, userId, expiresAt)
    .run();

  const user = await db
    .prepare(
      `SELECT u.id, u.display_name, u.avatar_url, u.studio_name, u.email,
              COALESCE(us.tutorial_completed, 0) AS tutorial_completed,
              COALESCE(us.preferences_json, '{}') AS preferences_json
       FROM users u
       LEFT JOIN user_settings us ON us.user_id = u.id
       WHERE u.id = ?`
    )
    .bind(userId)
    .first();

  const sessionCookie = buildCookie(SESSION_COOKIE_NAME, rawToken, {
    maxAge: SESSION_MAX_AGE_SEC,
    path: "/",
    secure: isHttpsRequest(request),
  });

  return {
    sessionCookie,
    user: {
      id: user?.id || userId,
      display_name: user?.display_name || profile.display_name,
      avatar_url: user?.avatar_url || profile.avatar_url || "",
      studio_name: user?.studio_name || profile.studio_name || "アソベ印刷工房",
      email: user?.email || profile.email || "",
      tutorial_completed: Boolean(user?.tutorial_completed),
    },
  };
}

/* ---------------- AUTH ENDPOINT HANDLERS ---------------- */

async function handleAuthMe(request, env) {
  const authMode = getAuthMode(env);
  const mockAllowed = isMockAuthAllowed(request, env);
  const user = await resolveSessionUser(request, env);
  return jsonResponse({
    ok: true,
    authenticated: Boolean(user),
    authMode,
    mockAllowed,
    user: user
      ? {
          id: user.id,
          display_name: user.display_name,
          avatar_url: user.avatar_url,
          studio_name: user.studio_name,
          tutorial_completed: user.tutorial_completed,
          preferences: user.preferences,
        }
      : null,
  });
}

async function handleAuthLogin(request, env) {
  if (getAuthMode(env) !== "google") {
    return jsonResponse(
      { ok: false, error: "Google OAuth login is disabled when AUTH_MODE=mock. Use /api/auth/dev-login on localhost." },
      400
    );
  }
  if (!env?.GOOGLE_CLIENT_ID || !env?.GOOGLE_CLIENT_SECRET) {
    return jsonResponse({ ok: false, error: "Google OAuth credentials are not configured on this Worker." }, 503);
  }

  const state = generateRandomToken(32);
  const codeVerifier = generateRandomToken(32);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const redirectUri = `${getAppOrigin(request, env)}/api/auth/callback`;

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  const txPayload = JSON.stringify({ state, codeVerifier });
  const txCookie = buildCookie(OAUTH_TX_COOKIE_NAME, txPayload, {
    maxAge: OAUTH_TX_MAX_AGE_SEC,
    path: "/api/auth",
    secure: isHttpsRequest(request),
  });

  return redirectResponse(authUrl.toString(), [txCookie]);
}

async function handleAuthCallback(request, env) {
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: "D1 database binding (DB) not configured" }, 503);
  }
  if (getAuthMode(env) !== "google" || !env?.GOOGLE_CLIENT_ID || !env?.GOOGLE_CLIENT_SECRET) {
    return jsonResponse({ ok: false, error: "Google OAuth is not configured" }, 400);
  }

  const url = new URL(request.url);
  const clearTxCookie = buildCookie(OAUTH_TX_COOKIE_NAME, "", {
    maxAge: 0,
    path: "/api/auth",
    secure: isHttpsRequest(request),
  });

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectResponse(`/?auth_error=${encodeURIComponent(oauthError)}`, [clearTxCookie]);
  }

  const code = url.searchParams.get("code") || "";
  const returnedState = url.searchParams.get("state") || "";
  const cookies = parseCookies(request);
  const rawTx = cookies[OAUTH_TX_COOKIE_NAME];

  if (!code || !returnedState || !rawTx) {
    return jsonResponse({ ok: false, error: "Missing OAuth code, state, or transaction cookie" }, 400, [clearTxCookie]);
  }

  let tx;
  try {
    tx = JSON.parse(rawTx);
  } catch {
    return jsonResponse({ ok: false, error: "Invalid OAuth transaction cookie" }, 400, [clearTxCookie]);
  }

  if (!timingSafeEqual(returnedState, tx.state || "") || !tx.codeVerifier) {
    return jsonResponse({ ok: false, error: "OAuth state mismatch (CSRF verification failed)" }, 400, [clearTxCookie]);
  }

  const redirectUri = `${getAppOrigin(request, env)}/api/auth/callback`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      code,
      code_verifier: tx.codeVerifier,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    }),
  });

  if (!tokenRes.ok) {
    return jsonResponse({ ok: false, error: "Failed to exchange Google OAuth token" }, 502, [clearTxCookie]);
  }

  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) {
    return jsonResponse({ ok: false, error: "Google OAuth token response missing access_token" }, 502, [clearTxCookie]);
  }

  const userinfoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userinfoRes.ok) {
    return jsonResponse({ ok: false, error: "Failed to fetch Google userinfo" }, 502, [clearTxCookie]);
  }

  const profile = await userinfoRes.json();
  if (!profile.sub) {
    return jsonResponse({ ok: false, error: "Google userinfo missing sub" }, 502, [clearTxCookie]);
  }

  const verifiedEmail =
    profile.email_verified === true && typeof profile.email === "string"
      ? profile.email.slice(0, 120)
      : "";
  const displayName = sanitizeText(profile.name || verifiedEmail.split("@")[0] || "Googleユーザー", 40, "Googleユーザー");
  const { sessionCookie } = await upsertUserAndCreateSession(
    env.DB,
    {
      google_sub: String(profile.sub),
      email: verifiedEmail,
      display_name: displayName,
      studio_name: displayName,
      avatar_url: sanitizeHttpsUrl(profile.picture, 500),
    },
    request
  );

  return redirectResponse("/", [clearTxCookie, sessionCookie]);
}

async function handleDevLogin(request, env) {
  // Strict double guard: ONLY localhost/127.0.0.1 AND AUTH_MODE === "mock"
  if (!isMockAuthAllowed(request, env)) {
    return new Response("Not found", { status: 404 });
  }
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: "D1 database binding (DB) not configured" }, 503);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  const presetKey = body.preset === "user_b" ? "user_b" : "user_a";
  const preset = MOCK_PRESETS[presetKey];
  const { sessionCookie, user } = await upsertUserAndCreateSession(env.DB, preset, request);

  return jsonResponse({ ok: true, authenticated: true, preset: presetKey, user }, 200, [sessionCookie]);
}

async function handleLogout(request, env) {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (rawToken && env?.DB) {
    await ensureSchema(env.DB);
    const tokenHash = await sha256Hex(rawToken);
    await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
  }
  const clearCookie = buildCookie(SESSION_COOKIE_NAME, "", {
    maxAge: 0,
    path: "/",
    secure: isHttpsRequest(request),
  });
  return jsonResponse({ ok: true, authenticated: false }, 200, [clearCookie]);
}

async function handleGetMe(request, env) {
  const user = await resolveSessionUser(request, env);
  if (!user) {
    return jsonResponse({ ok: false, error: "Authentication required" }, 401);
  }
  return jsonResponse({
    ok: true,
    user: {
      id: user.id,
      display_name: user.display_name,
      avatar_url: user.avatar_url,
      studio_name: user.studio_name,
      tutorial_completed: user.tutorial_completed,
      preferences: user.preferences,
    },
  });
}

async function handlePatchMe(request, env) {
  if (!env?.DB) {
    return jsonResponse({ ok: false, error: "D1 database binding (DB) not configured" }, 503);
  }
  if (isRateLimited(request, patchMeRateBuckets, RATE_MAX_PATCH_ME)) {
    return jsonResponse({ ok: false, error: "Too many profile updates. Please wait a moment." }, 429);
  }
  const user = await resolveSessionUser(request, env);
  if (!user) {
    return jsonResponse({ ok: false, error: "Authentication required" }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  let nextStudio = user.studio_name;
  if (typeof body.studio_name === "string") {
    nextStudio = sanitizeText(body.studio_name, 32, user.studio_name || "アソベ印刷工房");
    await env.DB.prepare(`UPDATE users SET studio_name = ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(nextStudio, user.id)
      .run();
  }

  let nextTutorial = user.tutorial_completed;
  let nextPrefs = { ...(user.preferences || {}) };
  const hasPrefsUpdate = body.preferences !== undefined;
  if (hasPrefsUpdate) {
    if (!body.preferences || typeof body.preferences !== "object" || Array.isArray(body.preferences)) {
      return jsonResponse({ ok: false, error: "preferences must be a plain object" }, 400);
    }
    for (const [rawKey, rawVal] of Object.entries(body.preferences)) {
      const key = String(rawKey).trim();
      if (!key || key.length > 40 || FORBIDDEN_OBJECT_KEYS.has(key)) continue;
      if (typeof rawVal === "boolean") {
        nextPrefs[key] = rawVal;
      } else if (typeof rawVal === "number" && Number.isFinite(rawVal)) {
        nextPrefs[key] = key === "reputation" ? clampInt(rawVal, 0, 1000, 50) : rawVal;
      } else if (typeof rawVal === "string") {
        nextPrefs[key] = rawVal.slice(0, 200);
      } else if (key === "studioEconomy" && rawVal && typeof rawVal === "object" && !Array.isArray(rawVal)) {
        nextPrefs.studioEconomy = sanitizeStudioEconomy(rawVal);
      } else if (rawVal === null) {
        delete nextPrefs[key];
      }
    }
    if (Object.keys(nextPrefs).length > MAX_PREFERENCES_KEYS) {
      return jsonResponse({ ok: false, error: "Too many preference keys" }, 400);
    }
  }

  if (typeof body.tutorial_completed === "boolean" || hasPrefsUpdate) {
    if (typeof body.tutorial_completed === "boolean") nextTutorial = body.tutorial_completed;
    const prefsStr = JSON.stringify(nextPrefs);
    if (prefsStr.length > MAX_PREFERENCES_JSON_LEN) {
      return jsonResponse({ ok: false, error: "Preferences payload exceeds maximum size" }, 400);
    }
    await env.DB.prepare(
      `INSERT INTO user_settings (user_id, tutorial_completed, preferences_json, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         tutorial_completed = excluded.tutorial_completed,
         preferences_json = excluded.preferences_json,
         updated_at = datetime('now')`
    )
      .bind(user.id, nextTutorial ? 1 : 0, prefsStr)
      .run();
  }

  return jsonResponse({
    ok: true,
    user: {
      id: user.id,
      display_name: user.display_name,
      avatar_url: user.avatar_url,
      studio_name: nextStudio,
      tutorial_completed: nextTutorial,
      preferences: nextPrefs,
    },
  });
}

/* ---------------- SCORE & STATS HANDLERS ---------------- */

async function handleGetScores(request, env) {
  if (!env.DB) {
    return jsonResponse({ ok: false, error: "D1 database binding (DB) not configured", leaderboard: [], recent: [] }, 503);
  }

  const url = new URL(request.url);
  const limit = clampInt(url.searchParams.get("limit"), 1, 50, 15);
  const orderId = url.searchParams.get("order_id");
  const scope = url.searchParams.get("scope") === "mine" ? "mine" : "global";

  await ensureSchema(env.DB);

  if (scope === "mine") {
    const authUser = await resolveSessionUser(request, env);
    if (!authUser) {
      return jsonResponse({ ok: false, error: "Authentication required for personal scores", leaderboard: [], recent: [] }, 401);
    }

    let mineResult;
    if (orderId) {
      mineResult = await env.DB.prepare(
        `SELECT id, studio_name, order_id, order_title, total_score, stars, profit,
                quote_score, vector_score, plate_score, print_score, cleanup_score, created_at
         FROM scores
         WHERE user_id = ? AND order_id = ?
         ORDER BY total_score DESC, profit DESC, created_at DESC
         LIMIT ?`
      )
        .bind(authUser.id, sanitizeText(orderId, 40, ""), limit)
        .all();
    } else {
      mineResult = await env.DB.prepare(
        `SELECT id, studio_name, order_id, order_title, total_score, stars, profit,
                quote_score, vector_score, plate_score, print_score, cleanup_score, created_at
         FROM scores
         WHERE user_id = ?
         ORDER BY total_score DESC, profit DESC, created_at DESC
         LIMIT ?`
      )
        .bind(authUser.id, limit)
        .all();
    }

    const mineRecent = await env.DB.prepare(
      `SELECT id, studio_name, order_id, order_title, total_score, stars, profit, created_at
       FROM scores
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 10`
    )
      .bind(authUser.id)
      .all();

    return jsonResponse({
      ok: true,
      scope: "mine",
      leaderboard: mineResult.results || [],
      recent: mineRecent.results || [],
    });
  }

  let leaderboardResult;
  if (orderId) {
    leaderboardResult = await env.DB.prepare(
      `SELECT id, studio_name, order_id, order_title, total_score, stars, profit,
              quote_score, vector_score, plate_score, print_score, cleanup_score, created_at
       FROM scores
       WHERE order_id = ?
       ORDER BY total_score DESC, profit DESC, created_at DESC
       LIMIT ?`
    )
      .bind(sanitizeText(orderId, 40, ""), limit)
      .all();
  } else {
    leaderboardResult = await env.DB.prepare(
      `SELECT id, studio_name, order_id, order_title, total_score, stars, profit,
              quote_score, vector_score, plate_score, print_score, cleanup_score, created_at
       FROM scores
       ORDER BY total_score DESC, profit DESC, created_at DESC
       LIMIT ?`
    )
      .bind(limit)
      .all();
  }

  const recentResult = await env.DB.prepare(
    `SELECT id, studio_name, order_id, order_title, total_score, stars, profit, created_at
     FROM scores
     ORDER BY created_at DESC, id DESC
     LIMIT 10`
  ).all();

  return jsonResponse({
    ok: true,
    scope: "global",
    leaderboard: leaderboardResult.results || [],
    recent: recentResult.results || [],
  });
}

async function handlePostScore(request, env) {
  if (!env.DB) {
    return jsonResponse({ ok: false, error: "D1 database binding (DB) not configured" }, 503);
  }
  if (isRateLimited(request)) {
    return jsonResponse({ ok: false, error: "Too many score submissions. Please wait a moment." }, 429);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  // Server-side session resolution is the ONLY source of truth for user_id
  const authUser = await resolveSessionUser(request, env);
  const resolvedUserId = authUser ? authUser.id : null;

  const studioName = sanitizeText(body.studioName || authUser?.studio_name, 32, "名もなき工房");
  const orderId = sanitizeText(body.orderId, 32, "order-1");
  const orderTitle = sanitizeText(body.orderTitle, 64, "カスタム案件");
  const quoteScore = clampInt(body.quoteScore, 0, 100);
  const vectorScore = clampInt(body.vectorScore, 0, 100);
  const plateScore = clampInt(body.plateScore, 0, 100);
  const printScore = clampInt(body.printScore, 0, 100);
  const cleanupScore = clampInt(body.cleanupScore, 0, 100);

  // Recompute weighted total & strictness penalty using the shared scoring module
  const { totalScore, stars } = computeFinalAssessment({
    quoteScore,
    vectorScore,
    plateScore,
    printScore,
    cleanupScore,
    quoteStrictness: body.quoteStrictness,
  });
  const profit = clampInt(body.profit, -50000, 500000, 0);

  await ensureSchema(env.DB);

  const insert = await env.DB.prepare(
    `INSERT INTO scores (
      studio_name, order_id, order_title, total_score, stars, profit,
      quote_score, vector_score, plate_score, print_score, cleanup_score, user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      studioName,
      orderId,
      orderTitle,
      totalScore,
      stars,
      profit,
      quoteScore,
      vectorScore,
      plateScore,
      printScore,
      cleanupScore,
      resolvedUserId
    )
    .run();

  console.log(
    JSON.stringify({
      event: "score_saved",
      studioName,
      orderId,
      totalScore,
      stars,
      profit,
      authenticated: Boolean(resolvedUserId),
    })
  );

  return jsonResponse(
    {
      ok: true,
      id: insert.meta?.last_row_id ?? null,
      authenticated: Boolean(resolvedUserId),
      record: {
        studio_name: studioName,
        order_id: orderId,
        order_title: orderTitle,
        total_score: totalScore,
        stars,
        profit,
        quote_score: quoteScore,
        vector_score: vectorScore,
        plate_score: plateScore,
        print_score: printScore,
        cleanup_score: cleanupScore,
      },
    },
    201
  );
}

async function handleGetStats(env) {
  if (!env.DB) {
    return jsonResponse({ ok: false, stats: null }, 503);
  }
  await ensureSchema(env.DB);

  const row = await env.DB.prepare(
    `SELECT
       COUNT(*) AS total_runs,
       COALESCE(ROUND(AVG(total_score), 1), 0) AS avg_score,
       COALESCE(MAX(total_score), 0) AS high_score,
       COALESCE(SUM(profit), 0) AS total_profit
     FROM scores`
  ).first();

  return jsonResponse({ ok: true, stats: row });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isLocal = isLocalHostname(request);

    // Block dev/test routes in production
    if (!isLocal && (url.pathname === "/test" || url.pathname === "/test.html")) {
      return new Response("Not found", { status: 404 });
    }

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return new Response(null, {
        status: 204,
        headers: { Allow: "GET, POST, PATCH, OPTIONS" },
      });
    }

    // CSRF defense-in-depth for all state-changing API routes
    if (
      url.pathname.startsWith("/api/") &&
      (request.method === "POST" || request.method === "PATCH" || request.method === "PUT" || request.method === "DELETE") &&
      !verifySameOrigin(request, env)
    ) {
      return jsonResponse({ ok: false, error: "Cross-site request blocked" }, 403);
    }

    try {
      if (url.pathname === "/api/health" && request.method === "GET") {
        return jsonResponse({
          ok: true,
          service: "asobe-silkscreen-sim",
          db: Boolean(env.DB),
          authMode: getAuthMode(env),
        });
      }
      if (url.pathname === "/api/auth/me" && request.method === "GET") {
        return await handleAuthMe(request, env);
      }
      if (url.pathname === "/api/auth/login" && request.method === "GET") {
        return await handleAuthLogin(request, env);
      }
      if (url.pathname === "/api/auth/callback" && request.method === "GET") {
        return await handleAuthCallback(request, env);
      }
      if (url.pathname === "/api/auth/dev-login" && request.method === "POST") {
        return await handleDevLogin(request, env);
      }
      if (url.pathname === "/api/auth/logout" && request.method === "POST") {
        return await handleLogout(request, env);
      }
      if (url.pathname === "/api/me" && request.method === "GET") {
        return await handleGetMe(request, env);
      }
      if (url.pathname === "/api/me" && request.method === "PATCH") {
        return await handlePatchMe(request, env);
      }
      if (url.pathname === "/api/scores" && request.method === "GET") {
        return await handleGetScores(request, env);
      }
      if (url.pathname === "/api/scores" && request.method === "POST") {
        return await handlePostScore(request, env);
      }
      if (url.pathname === "/api/stats" && request.method === "GET") {
        return await handleGetStats(env);
      }
      if (url.pathname.startsWith("/api/")) {
        return jsonResponse({ ok: false, error: "Not found" }, 404);
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          event: "api_error",
          path: url.pathname,
          message: err instanceof Error ? err.message : String(err),
        })
      );
      return jsonResponse({ ok: false, error: "Internal server error" }, 500);
    }

    if (env.ASSETS) {
      const assetResp = await env.ASSETS.fetch(request);
      if (
        request.method === "GET" &&
        assetResp.status === 200 &&
        (url.pathname.startsWith("/js/") || url.pathname.startsWith("/assets/") || url.pathname === "/styles.css")
      ) {
        const cachedHeaders = new Headers(assetResp.headers);
        cachedHeaders.set("Cache-Control", "public, max-age=300, stale-while-revalidate=86400");
        return new Response(assetResp.body, {
          status: assetResp.status,
          statusText: assetResp.statusText,
          headers: cachedHeaders,
        });
      }
      return assetResp;
    }
    return new Response("Not found", { status: 404 });
  },
};
