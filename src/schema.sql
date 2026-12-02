PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS comparisons (
 id INTEGER PRIMARY KEY, label TEXT NOT NULL CHECK(length(label) BETWEEN 1 AND 100),
 before_json TEXT NOT NULL CHECK(json_valid(before_json)), after_json TEXT NOT NULL CHECK(json_valid(after_json)),
 before_hash TEXT NOT NULL, after_hash TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('BREAKING','REVIEW','NO_BREAKING_IN_SUPPORTED_SCOPE')),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS findings (
 id INTEGER PRIMARY KEY, comparison_id INTEGER NOT NULL REFERENCES comparisons(id), ordinal INTEGER NOT NULL,
 rule TEXT NOT NULL, severity TEXT NOT NULL CHECK(severity IN ('breaking','review','info')), pointer TEXT NOT NULL,
 before_json TEXT NOT NULL CHECK(json_valid(before_json)), after_json TEXT NOT NULL CHECK(json_valid(after_json)), message TEXT NOT NULL,
 UNIQUE(comparison_id,ordinal)
);
CREATE TABLE IF NOT EXISTS answers (
 id INTEGER PRIMARY KEY, finding_id INTEGER NOT NULL REFERENCES findings(id), question TEXT NOT NULL,
 mode TEXT NOT NULL CHECK(mode IN ('generated','source-only','abstained')), result_json TEXT NOT NULL CHECK(json_valid(result_json)),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_answers_finding ON answers(finding_id);
