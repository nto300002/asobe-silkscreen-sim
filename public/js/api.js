/**
 * API client for Cloudflare Worker (/api/scores, /api/stats)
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

export async function fetchLeaderboard(limit = 12) {
  try {
    const res = await fetch(`/api/scores?limit=${encodeURIComponent(limit)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.ok) {
      return { source: "cloudflare", leaderboard: data.leaderboard || [], recent: data.recent || [] };
    }
  } catch {
    // Fall back to local cache
  }
  const local = loadLocalScores();
  return { source: "local", leaderboard: local.slice(0, limit), recent: local.slice(0, 8) };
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
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.ok && data.record) {
      saveLocalScore(data.record);
      return { ok: true, source: "cloudflare", record: data.record };
    }
  } catch {
    // Fall back to localStorage
  }

  saveLocalScore(fallbackRecord);
  return { ok: true, source: "local", record: fallbackRecord };
}
