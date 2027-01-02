CREATE TABLE accounts (
  id              TEXT PRIMARY KEY,
  role            TEXT NOT NULL CHECK (role IN ('adult', 'child')),
  login           TEXT NOT NULL UNIQUE,
  nickname        TEXT NOT NULL,
  password_hash   TEXT NOT NULL,
  parent_id       TEXT REFERENCES accounts(id) ON DELETE CASCADE,
  consent_at      TEXT,
  consent_version TEXT,
  created_at      TEXT NOT NULL,
  -- A child always has an adult and a recorded consent.
  CHECK ((role = 'child') = (parent_id IS NOT NULL AND consent_at IS NOT NULL AND consent_version IS NOT NULL))
);
CREATE INDEX accounts_parent ON accounts(parent_id);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE INDEX sessions_account ON sessions(account_id);

CREATE TABLE library_items (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('creations', 'builds', 'runs')),
  id         TEXT NOT NULL,
  -- NULL marks a deleted item.
  data       TEXT,
  PRIMARY KEY (account_id, kind, id)
);

CREATE TABLE shares (
  code        TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  mode        TEXT NOT NULL CHECK (mode IN ('run', 'challenge')),
  fingerprint TEXT NOT NULL,
  scene       TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  UNIQUE (account_id, mode, fingerprint)
);
