CREATE TABLE IF NOT EXISTS matches (
 room TEXT PRIMARY KEY,
 rev INTEGER NOT NULL,
 changed INTEGER NOT NULL,
 data TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS matches_age ON matches(changed);
