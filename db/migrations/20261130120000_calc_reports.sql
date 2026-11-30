-- migrate:up
-- Visitors telling us a calculation looks wrong. Each report keeps what the
-- tool showed and which rule versions it used, so an admin can check it later.
CREATE TABLE calc_reports (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tool_id      text        NOT NULL,
  locale       text        NOT NULL,
  message      text        NOT NULL CHECK (length(message) BETWEEN 3 AND 2000),
  email        text        CHECK (email IS NULL OR (email = lower(email) AND length(email) <= 254)),
  -- [{label, value}] as shown on screen, and the result panel's text
  inputs       jsonb       NOT NULL DEFAULT '[]'::jsonb,
  results      text        NOT NULL DEFAULT '',
  -- [{id, reviewedAt}] of the rule files the tool used at the time
  rules        jsonb       NOT NULL DEFAULT '[]'::jsonb,
  status       text        NOT NULL DEFAULT 'new'
                 CHECK (status IN ('new', 'checking', 'fixed', 'not_a_bug', 'duplicate')),
  admin_note   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  resolved_at  timestamptz
);

-- the admin inbox: open reports, newest first, per tool
CREATE INDEX calc_reports_open_idx ON calc_reports (created_at DESC) WHERE status IN ('new', 'checking');
CREATE INDEX calc_reports_tool_idx ON calc_reports (tool_id, created_at DESC);

-- migrate:down
DROP TABLE calc_reports;
