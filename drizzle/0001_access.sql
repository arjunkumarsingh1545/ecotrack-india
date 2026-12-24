CREATE TABLE admin_login (id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, verifier TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE offices (code TEXT PRIMARY KEY, name TEXT NOT NULL, district TEXT NOT NULL, kind TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE desk_sessions (digest TEXT PRIMARY KEY, scope TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE desk_attempts (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, until_ms INTEGER NOT NULL);
