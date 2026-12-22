CREATE TABLE IF NOT EXISTS races (
 room TEXT PRIMARY KEY,
 rev INTEGER NOT NULL,
 changed INTEGER NOT NULL,
 data TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS races_age ON races(changed);
