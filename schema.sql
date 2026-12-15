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
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  public     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_recaps_vs ON recaps(vs_id);
CREATE INDEX IF NOT EXISTS idx_recaps_public ON recaps(public, created_at);
CREATE TABLE IF NOT EXISTS posts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL UNIQUE,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  cover      TEXT,
  published  INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS picks (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  url        TEXT NOT NULL,
  image      TEXT,
  note       TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS stats (
  day  TEXT NOT NULL,
  name TEXT NOT NULL,
  n    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, name)
);

CREATE TABLE IF NOT EXISTS images (
  id         TEXT PRIMARY KEY,
  data       TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
