CREATE TABLE IF NOT EXISTS recaps (
  id         TEXT PRIMARY KEY,
  pet_name   TEXT NOT NULL,
  species    TEXT NOT NULL,
  owner      TEXT,
  zoomies    INTEGER NOT NULL,
  nap_hours  REAL NOT NULL,
  nap_spot   TEXT,
  enemy      TEXT,
  snack      TEXT,
  photo      TEXT,
  vs_id      TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_recaps_vs ON recaps(vs_id);
