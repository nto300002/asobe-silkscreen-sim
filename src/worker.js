/**
 * Silkscreen Studio 3D - Cloudflare Worker
 * Serves static Three.js + Vanilla JS frontend assets and persists scores/history in D1.
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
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

async function ensureSchema(db) {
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
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
}

async function handleGetScores(request, env) {
  if (!env.DB) {
    return jsonResponse({ ok: false, error: "D1 database binding (DB) not configured", leaderboard: [], recent: [] }, 503);
  }

  const url = new URL(request.url);
  const limit = clampInt(url.searchParams.get("limit"), 1, 50, 15);
  const orderId = url.searchParams.get("order_id");

  await ensureSchema(env.DB);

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
    leaderboard: leaderboardResult.results || [],
    recent: recentResult.results || [],
  });
}

async function handlePostScore(request, env) {
  if (!env.DB) {
    return jsonResponse({ ok: false, error: "D1 database binding (DB) not configured" }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  const studioName = sanitizeText(body.studioName, 32, "名もなき工房");
  const orderId = sanitizeText(body.orderId, 32, "order-1");
  const orderTitle = sanitizeText(body.orderTitle, 64, "カスタム案件");
  const quoteScore = clampInt(body.quoteScore, 0, 100);
  const vectorScore = clampInt(body.vectorScore, 0, 100);
  const plateScore = clampInt(body.plateScore, 0, 100);
  const printScore = clampInt(body.printScore, 0, 100);
  const cleanupScore = clampInt(body.cleanupScore, 0, 100);

  // Recompute weighted total on the server so scores stay consistent (80% craft, 20% quote/client)
  const totalScore = Math.round(
    quoteScore * 0.20 +
    vectorScore * 0.15 +
    plateScore * 0.25 +
    printScore * 0.25 +
    cleanupScore * 0.15
  );
  const stars = totalScore >= 90 ? 5 : totalScore >= 78 ? 4 : totalScore >= 64 ? 3 : totalScore >= 48 ? 2 : 1;
  const profit = clampInt(body.profit, -50000, 500000, 0);

  await ensureSchema(env.DB);

  const insert = await env.DB.prepare(
    `INSERT INTO scores (
      studio_name, order_id, order_title, total_score, stars, profit,
      quote_score, vector_score, plate_score, print_score, cleanup_score
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      cleanupScore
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
    })
  );

  return jsonResponse(
    {
      ok: true,
      id: insert.meta?.last_row_id ?? null,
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
    const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";

    // Block dev/test routes in production
    if (!isLocal && (url.pathname === "/test" || url.pathname === "/test.html")) {
      return new Response("Not found", { status: 404 });
    }

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    try {
      if (url.pathname === "/api/health" && request.method === "GET") {
        return jsonResponse({ ok: true, service: "asobe-silkscreen-sim", db: Boolean(env.DB) });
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
      return env.ASSETS.fetch(request);
    }
    return new Response("Not found", { status: 404 });
  },
};
