CREATE TABLE IF NOT EXISTS tracker (
  id integer PRIMARY KEY CHECK (id=1),
  revision integer NOT NULL DEFAULT 0,
  items jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(items)='array')
);
INSERT INTO tracker (id) VALUES (1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS snapshots (
  revision integer PRIMARY KEY, saved timestamptz DEFAULT now(), items jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS login_window (
  singleton boolean PRIMARY KEY DEFAULT true, started timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS devices (
  digest text PRIMARY KEY, expires timestamptz NOT NULL
);
