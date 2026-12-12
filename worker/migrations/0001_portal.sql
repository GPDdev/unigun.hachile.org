CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  pins TEXT,
  created INTEGER NOT NULL
);
CREATE TABLE passkeys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL,
  transports TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX passkeys_owner ON passkeys(user_id);
CREATE TABLE sessions (
  hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX sessions_owner ON sessions(user_id);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE TABLE challenges (
  hash TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  purpose TEXT NOT NULL,
  user_id TEXT,
  name TEXT,
  session_hash TEXT REFERENCES sessions(hash) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX challenges_expiry ON challenges(expires);
CREATE TABLE grants (
  session_hash TEXT NOT NULL REFERENCES sessions(hash) ON DELETE CASCADE,
  site TEXT NOT NULL CHECK (site IN ('tools','events')),
  created INTEGER NOT NULL,
  PRIMARY KEY(session_hash, site)
);
CREATE TABLE tasks (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  PRIMARY KEY(user_id, id)
);
CREATE TABLE favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  site TEXT NOT NULL CHECK (site IN ('tools','events')),
  item TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY(user_id, site, item)
);
