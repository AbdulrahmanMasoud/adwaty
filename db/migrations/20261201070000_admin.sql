-- migrate:up
-- Admin dashboard: who can sign in, their sessions, and the rule values they
-- override (the JSON files in src/data/rules stay the defaults).

CREATE TABLE admin_users (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email          text        NOT NULL UNIQUE CHECK (email = lower(email) AND length(email) <= 254),
  name           text        NOT NULL DEFAULT '',
  -- scrypt$N$r$p$salt$hash (base64url)
  password_hash  text        NOT NULL,
  -- base32 TOTP secret; 2FA is on once totp_enabled is true
  totp_secret    text,
  totp_enabled   boolean     NOT NULL DEFAULT false,
  -- the last TOTP time step used, so a code can't be replayed
  totp_last_step bigint,
  disabled       boolean     NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_login_at  timestamptz
);

CREATE TABLE admin_sessions (
  -- sha256 of the cookie token; the token itself is never stored
  token_hash   text        PRIMARY KEY,
  user_id      bigint      NOT NULL REFERENCES admin_users (id) ON DELETE CASCADE,
  -- false until the second factor is passed (when the user has 2FA)
  verified     boolean     NOT NULL DEFAULT false,
  ip           text,
  user_agent   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL
);
CREATE INDEX admin_sessions_user_idx ON admin_sessions (user_id);
CREATE INDEX admin_sessions_expiry_idx ON admin_sessions (expires_at);

-- The full rule set as edited in the dashboard; wins over the JSON file.
CREATE TABLE rule_overrides (
  rule_id     text        PRIMARY KEY,
  rule        jsonb       NOT NULL,
  updated_by  bigint      REFERENCES admin_users (id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Every change, so any version can be seen and restored.
CREATE TABLE rule_history (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rule_id     text        NOT NULL,
  -- the rule after the change; null when reset to the file version
  rule        jsonb,
  action      text        NOT NULL CHECK (action IN ('edit', 'reviewed', 'restore', 'reset')),
  note        text,
  user_id     bigint      REFERENCES admin_users (id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rule_history_rule_idx ON rule_history (rule_id, created_at DESC);

-- Reports: who last changed the status
ALTER TABLE calc_reports ADD COLUMN handled_by bigint REFERENCES admin_users (id) ON DELETE SET NULL;

-- migrate:down
ALTER TABLE calc_reports DROP COLUMN handled_by;
DROP TABLE rule_history;
DROP TABLE rule_overrides;
DROP TABLE admin_sessions;
DROP TABLE admin_users;
