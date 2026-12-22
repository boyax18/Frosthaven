CREATE TABLE guests (
  id TEXT PRIMARY KEY, secret TEXT NOT NULL, room TEXT NOT NULL, nickname TEXT NOT NULL,
  state TEXT NOT NULL, seen INTEGER NOT NULL, posted INTEGER NOT NULL DEFAULT 0,
  seat TEXT, UNIQUE(room, nickname COLLATE NOCASE), UNIQUE(room, seat)
);
--> statement-breakpoint
CREATE INDEX guests_room ON guests(room,seen);
--> statement-breakpoint
CREATE INDEX guests_age ON guests(seen);
--> statement-breakpoint
CREATE TABLE moments (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL, who TEXT NOT NULL,
  nickname TEXT NOT NULL, kind TEXT NOT NULL, content TEXT NOT NULL, stamp INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX moments_room ON moments(room,seq);
--> statement-breakpoint
CREATE INDEX moments_age ON moments(stamp);
--> statement-breakpoint
CREATE TABLE feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT, reporter TEXT NOT NULL, subject TEXT NOT NULL, nickname TEXT NOT NULL,
  reason TEXT NOT NULL, recent TEXT NOT NULL, stamp INTEGER NOT NULL, UNIQUE(reporter,subject)
);
