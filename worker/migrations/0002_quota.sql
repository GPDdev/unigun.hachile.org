CREATE TRIGGER favorites_limit BEFORE INSERT ON favorites
WHEN (SELECT COUNT(*) FROM favorites WHERE user_id=NEW.user_id AND site=NEW.site) >= 1000
  AND NOT EXISTS (SELECT 1 FROM favorites WHERE user_id=NEW.user_id AND site=NEW.site AND item=NEW.item)
BEGIN
  SELECT RAISE(ABORT,'favorites_limit');
END;
