BEGIN;
CREATE SCHEMA IF NOT EXISTS ecotrack;
REVOKE ALL ON SCHEMA ecotrack FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS ecotrack.complaints (
 id TEXT PRIMARY KEY, resident TEXT NOT NULL, created BIGINT NOT NULL,
 district TEXT NOT NULL, authority TEXT NOT NULL, agency TEXT NOT NULL,
 kind TEXT NOT NULL, category TEXT NOT NULL, address TEXT NOT NULL, details TEXT NOT NULL,
 status TEXT NOT NULL, assignee TEXT NOT NULL DEFAULT '', feedback TEXT NOT NULL DEFAULT '',
 photo TEXT NOT NULL DEFAULT '', proof TEXT NOT NULL DEFAULT '', updated BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS by_office ON ecotrack.complaints(authority,created);

CREATE INDEX IF NOT EXISTS by_resident ON ecotrack.complaints(resident,created);

CREATE TABLE IF NOT EXISTS ecotrack.admin_login (id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, verifier TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS ecotrack.offices (code TEXT PRIMARY KEY, name TEXT NOT NULL, district TEXT NOT NULL, kind TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS ecotrack.desk_sessions (digest TEXT PRIMARY KEY, scope TEXT NOT NULL, expires BIGINT NOT NULL);

CREATE TABLE IF NOT EXISTS ecotrack.desk_attempts (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, until_ms BIGINT NOT NULL);
ALTER TABLE ecotrack.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE ecotrack.admin_login ENABLE ROW LEVEL SECURITY;
ALTER TABLE ecotrack.offices ENABLE ROW LEVEL SECURITY;
ALTER TABLE ecotrack.desk_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ecotrack.desk_attempts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA ecotrack FROM PUBLIC, anon, authenticated;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('ecotrack-photos', 'ecotrack-photos', false, 1500000, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public=false, file_size_limit=1500000, allowed_mime_types=ARRAY['image/jpeg'];
COMMIT;
