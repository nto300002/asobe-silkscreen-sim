-- Silkscreen Studio 3D: Scores & Craft History Schema
CREATE TABLE IF NOT EXISTS scores (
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
);

CREATE INDEX IF NOT EXISTS idx_scores_total ON scores (total_score DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scores_created ON scores (created_at DESC);
