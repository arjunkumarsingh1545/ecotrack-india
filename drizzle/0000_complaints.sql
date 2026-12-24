CREATE TABLE complaints (
 id TEXT PRIMARY KEY, resident TEXT NOT NULL, created INTEGER NOT NULL,
 district TEXT NOT NULL, authority TEXT NOT NULL, agency TEXT NOT NULL,
 kind TEXT NOT NULL, category TEXT NOT NULL, address TEXT NOT NULL, details TEXT NOT NULL,
 status TEXT NOT NULL, assignee TEXT NOT NULL DEFAULT '', feedback TEXT NOT NULL DEFAULT '',
 photo TEXT NOT NULL DEFAULT '', proof TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX by_office ON complaints(authority,created);
--> statement-breakpoint
CREATE INDEX by_resident ON complaints(resident,created);
