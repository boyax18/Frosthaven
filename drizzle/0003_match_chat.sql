CREATE TABLE IF NOT EXISTS match_chat (
 id TEXT PRIMARY KEY, room TEXT NOT NULL, who TEXT NOT NULL, channel TEXT NOT NULL,
 content TEXT NOT NULL, stamp INTEGER NOT NULL, audience TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS match_chat_lookup ON match_chat(room,who,stamp);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS match_chat_expiry ON match_chat(stamp);
