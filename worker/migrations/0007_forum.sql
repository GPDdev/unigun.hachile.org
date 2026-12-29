INSERT OR IGNORE INTO connected_sites (site) VALUES ('forum');

-- Removing a grant or its parent session invalidates all unspent tickets.
CREATE TABLE forum_tickets (
  hash TEXT PRIMARY KEY NOT NULL,
  session_hash TEXT NOT NULL,
  site TEXT NOT NULL DEFAULT 'forum' CHECK(site = 'forum'),
  expires INTEGER NOT NULL,
  FOREIGN KEY(session_hash, site) REFERENCES grants(session_hash, site) ON DELETE CASCADE
);
CREATE INDEX forum_ticket_owner ON forum_tickets(session_hash, site);
CREATE INDEX forum_ticket_expiry ON forum_tickets(expires);
