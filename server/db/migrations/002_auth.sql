CREATE TABLE auth_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL CHECK (length(token_hash) = 64),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at),
  idle_expires_at INTEGER NOT NULL CHECK (idle_expires_at > created_at AND idle_expires_at <= expires_at)
) STRICT;
CREATE INDEX auth_sessions_user_idx ON auth_sessions(user_id);
CREATE INDEX auth_sessions_expiry_idx ON auth_sessions(expires_at, idle_expires_at);

CREATE TABLE password_reset_tokens (
  token_hash TEXT PRIMARY KEY NOT NULL CHECK (length(token_hash) = 64),
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at)
) STRICT;
CREATE INDEX password_reset_expiry_idx ON password_reset_tokens(expires_at);

-- Invalidação também cobre mudanças administrativas diretas na persistência.
CREATE TRIGGER users_auth_invalidated AFTER UPDATE OF password_hash, status, role ON users
WHEN OLD.password_hash <> NEW.password_hash OR OLD.status <> NEW.status OR OLD.role <> NEW.role
BEGIN
  DELETE FROM auth_sessions WHERE user_id = NEW.id;
  DELETE FROM password_reset_tokens WHERE user_id = NEW.id;
END;
