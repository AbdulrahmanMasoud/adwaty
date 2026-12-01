-- migrate:up
-- Cookieless analytics: one row per page view or tool use. No IP, no cookie:
-- `visitor` is a hash of (daily salt, IP, user agent), so a visitor counts
-- once per day and can't be followed across days.
CREATE TABLE events (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ts        timestamptz NOT NULL DEFAULT now(),
  type      text        NOT NULL CHECK (type IN ('view', 'use')),
  path      text        NOT NULL,
  tool_id   text,
  locale    text,
  country   text,          -- ISO 3166 alpha-2 from Cloudflare, or null
  device    text        NOT NULL CHECK (device IN ('mobile', 'tablet', 'desktop')),
  referrer  text,          -- host only, never the full URL
  visitor   text        NOT NULL
);
CREATE INDEX events_ts_idx ON events (ts);
CREATE INDEX events_tool_ts_idx ON events (tool_id, ts) WHERE tool_id IS NOT NULL;

-- Dashboard roles: owner (everything incl. the team), editor (rules +
-- reports), support (reports only).
ALTER TABLE admin_users
  ADD COLUMN role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'editor', 'support')),
  ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;
ALTER TABLE admin_users ALTER COLUMN role SET DEFAULT 'support';

-- Who did what in the dashboard
CREATE TABLE admin_audit (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ts        timestamptz NOT NULL DEFAULT now(),
  user_id   bigint REFERENCES admin_users (id) ON DELETE SET NULL,
  action    text NOT NULL,
  target    text,
  detail    jsonb,
  ip        text
);
CREATE INDEX admin_audit_ts_idx ON admin_audit (ts DESC);

-- Per-tool switches from the dashboard (absent row = defaults)
CREATE TABLE tool_settings (
  tool_id      text PRIMARY KEY,
  -- shows a maintenance notice instead of the tool (e.g. a wrong formula)
  paused       boolean NOT NULL DEFAULT false,
  pause_note   text,
  updated_by   bigint REFERENCES admin_users (id) ON DELETE SET NULL,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- migrate:down
DROP TABLE tool_settings;
DROP TABLE admin_audit;
ALTER TABLE admin_users DROP COLUMN must_change_password, DROP COLUMN role;
DROP TABLE events;
