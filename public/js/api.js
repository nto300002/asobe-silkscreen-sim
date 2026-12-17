/**
 * API client for Cloudflare Worker (/api/auth/*, /api/me, /api/scores, /api/stats)
 * Falls back gracefully to localStorage if Worker DB is unavailable.
 */

const LOCAL_KEY = "silkscreen_studio_scores_v1";

function loadLocalScores() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalScore(record) {
  const list = loadLocalScores();
  list.unshift({ ...record, created_at: new Date().toISOString() });
  list.sort((a, b) => b.total_score - a.total_score);
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchAuthMe() {
  if (typeof fetch !== "function") {
    return { ok: false, authenticated: false, authMode: "google", mockAllowed: false, user: null };
  }
  try {
    const res = await fetch("/api/auth/me", { credentials: "same-origin" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    return { ok: false, authenticated: false, authMode: "google", mockAllowed: false, user: null };
  }
}

export async function devLogin(preset = "user_a") {
  const res = await fetch("/api/auth/dev-login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preset }),
  });
  const data = await res.json().catch(() => ({ ok: false }));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export async function logoutAuth() {
  const res = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "same-origin",
  });
  return await res.json().catch(() => ({ ok: res.ok }));
}

export async function patchMe(payload) {
  const res = await fetch("/api/me", {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({ ok: false }));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export async function fetchLeaderboard(limit = 12, scope = "global") {
  const normalizedScope = scope === "mine" ? "mine" : "global";
  try {
    const res = await fetch(
      `/api/scores?limit=${encodeURIComponent(limit)}&scope=${encodeURIComponent(normalizedScope)}`,
      { credentials: "same-origin" }
    );
    if (res.status === 401 && normalizedScope === "mine") {
      return { source: "cloudflare", scope: "mine", requiresAuth: true, leaderboard: [], recent: [] };
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.ok) {
      return {
        source: "cloudflare",
        scope: normalizedScope,
        requiresAuth: false,
        leaderboard: data.leaderboard || [],
        recent: data.recent || [],
      };
    }
  } catch {
    // Fall back to local cache for global view
  }
  if (normalizedScope === "mine") {
    return { source: "local", scope: "mine", requiresAuth: true, leaderboard: [], recent: [] };
  }
  const local = loadLocalScores();
  return { source: "local", scope: "global", requiresAuth: false, leaderboard: local.slice(0, limit), recent: local.slice(0, 8) };
}

export async function submitScore(payload) {
  const fallbackRecord = {
    studio_name: payload.studioName || "名もなき工房",
    order_id: payload.orderId,
    order_title: payload.orderTitle,
    total_score: Math.round(
      payload.quoteScore * 0.2 +
        payload.vectorScore * 0.15 +
        payload.plateScore * 0.25 +
        payload.printScore * 0.25 +
        payload.cleanupScore * 0.15
    ),
    stars: 4,
    profit: payload.profit,
    quote_score: payload.quoteScore,
    vector_score: payload.vectorScore,
    plate_score: payload.plateScore,
    print_score: payload.printScore,
    cleanup_score: payload.cleanupScore,
  };
  fallbackRecord.stars =
    fallbackRecord.total_score >= 90
      ? 5
      : fallbackRecord.total_score >= 78
        ? 4
        : fallbackRecord.total_score >= 64
          ? 3
          : fallbackRecord.total_score >= 48
            ? 2
            : 1;

  try {
    const res = await fetch("/api/scores", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.ok && data.record) {
      if (!data.authenticated) {
        saveLocalScore(data.record);
      }
      return { ok: true, source: "cloudflare", authenticated: Boolean(data.authenticated), record: data.record };
    }
  } catch {
    // Fall back to localStorage
  }

  saveLocalScore(fallbackRecord);
  return { ok: true, source: "local", record: fallbackRecord };
}
