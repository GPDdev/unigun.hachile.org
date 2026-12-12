-- Keep the list of allowed sites separate so the next addition needs only an INSERT.
CREATE TABLE connected_sites (site TEXT PRIMARY KEY NOT NULL);
INSERT INTO connected_sites (site) VALUES
  ('events'),('tools'),('team'),('opp'),('club'),('lost'),('room'),('tjfood'),('relay'),('tjsim'),
  ('vote'),('ideas'),('bench');

CREATE TABLE grants_next (
  session_hash TEXT NOT NULL REFERENCES sessions(hash) ON DELETE CASCADE,
  site TEXT NOT NULL REFERENCES connected_sites(site),
  created INTEGER NOT NULL,
  PRIMARY KEY(session_hash, site)
);
INSERT INTO grants_next SELECT session_hash,site,created FROM grants;
DROP TABLE grants;
ALTER TABLE grants_next RENAME TO grants;

CREATE TABLE favorites_next (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  site TEXT NOT NULL REFERENCES connected_sites(site) CHECK (site <> 'tjsim'),
  item TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY(user_id, site, item)
);
INSERT INTO favorites_next SELECT user_id,site,item,created FROM favorites;
DROP TABLE favorites;
ALTER TABLE favorites_next RENAME TO favorites;

CREATE TRIGGER favorites_limit BEFORE INSERT ON favorites
WHEN (SELECT COUNT(*) FROM favorites WHERE user_id=NEW.user_id AND site=NEW.site) >= 1000
  AND NOT EXISTS (SELECT 1 FROM favorites WHERE user_id=NEW.user_id AND site=NEW.site AND item=NEW.item)
BEGIN
  SELECT RAISE(ABORT,'favorites_limit');
END;
