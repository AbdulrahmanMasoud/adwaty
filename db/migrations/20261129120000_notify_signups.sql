-- migrate:up
-- Visitors asking to be told when an unreleased tool launches.
-- First piece of customer data; linked to users once accounts exist.
CREATE TABLE notify_signups (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email       text        NOT NULL CHECK (email = lower(email) AND length(email) <= 254),
  tool_id     text        NOT NULL,
  locale      text        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  notified_at timestamptz,
  CONSTRAINT notify_signups_email_tool_key UNIQUE (email, tool_id)
);

-- "who is waiting for tool X and hasn't been told yet"
CREATE INDEX notify_signups_pending_idx ON notify_signups (tool_id) WHERE notified_at IS NULL;

-- migrate:down
DROP TABLE notify_signups;
