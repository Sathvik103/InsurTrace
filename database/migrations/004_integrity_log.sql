-- 004: append-only integrity log (hash chain). Idempotent. Apply after 003.
--
-- Holds fingerprints only, never personal details. Each row carries the hash of
-- the row before it; see backend/services/hash_chain.py for the hash rule.

CREATE TABLE IF NOT EXISTS integrity_log (
  seq         bigint PRIMARY KEY CHECK (seq > 0),
  vehicle_id  text NOT NULL,
  event_type  text NOT NULL,
  entity_id   text NOT NULL UNIQUE,
  data_hash   text NOT NULL,
  -- Text on purpose: it is part of the hash, so it must come back exactly as written.
  event_time  text NOT NULL,
  -- UNIQUE stops two entries from following the same one (no forks).
  prev_hash   char(64) NOT NULL UNIQUE,
  entry_hash  char(64) NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_integrity_log_vehicle ON integrity_log(vehicle_id);

CREATE OR REPLACE FUNCTION public.integrity_log_is_append_only() RETURNS trigger
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'integrity_log is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS integrity_log_no_change ON integrity_log;
CREATE TRIGGER integrity_log_no_change BEFORE UPDATE OR DELETE ON integrity_log
  FOR EACH ROW EXECUTE FUNCTION public.integrity_log_is_append_only();
DROP TRIGGER IF EXISTS integrity_log_no_truncate ON integrity_log;
CREATE TRIGGER integrity_log_no_truncate BEFORE TRUNCATE ON integrity_log
  FOR EACH STATEMENT EXECUTE FUNCTION public.integrity_log_is_append_only();

-- Only the API (service role) reads or appends. No policies: browsers get nothing.
ALTER TABLE integrity_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON integrity_log FROM anon, authenticated;
