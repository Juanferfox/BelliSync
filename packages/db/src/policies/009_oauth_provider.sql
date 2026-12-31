-- 009_oauth_provider.sql
-- Tablas del OAuth 2.1 Provider + JWT de better-auth (para el MCP server).
--
-- SOLO aditivo: CREATE TABLE IF NOT EXISTS. No altera ni borra nada existente.
-- Estas tablas son GLOBALES (sin tenant_id) y NO llevan RLS — better-auth las
-- accede con el rol superusuario (postgres) vía el pool global, igual que
-- users/sessions/accounts/verifications.
--
-- FKs mapeadas a los nombres REALES de este esquema: users(id), sessions(id)
-- (better-auth genera "user"/"session" en singular; aquí son plurales).
--
-- Aplicar manualmente:
--   psql "$DATABASE_URL" -f packages/db/src/policies/009_oauth_provider.sql

BEGIN;

CREATE TABLE IF NOT EXISTS jwks (
  id          text PRIMARY KEY,
  public_key  text NOT NULL,
  private_key text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz
);

CREATE TABLE IF NOT EXISTS oauth_client (
  id                          text PRIMARY KEY,
  client_id                   text NOT NULL UNIQUE,
  client_secret               text,
  disabled                    boolean DEFAULT false,
  skip_consent                boolean,
  enable_end_session          boolean,
  subject_type                text,
  scopes                      text[],
  user_id                     text REFERENCES users(id) ON DELETE CASCADE,
  created_at                  timestamptz DEFAULT now(),
  updated_at                  timestamptz DEFAULT now(),
  name                        text,
  uri                         text,
  icon                        text,
  contacts                    text[],
  tos                         text,
  policy                      text,
  software_id                 text,
  software_version            text,
  software_statement          text,
  redirect_uris               text[] NOT NULL DEFAULT '{}',
  post_logout_redirect_uris   text[],
  token_endpoint_auth_method  text,
  grant_types                 text[],
  response_types              text[],
  public                      boolean,
  type                        text,
  require_pkce                boolean,
  reference_id                text,
  metadata                    jsonb
);
CREATE INDEX IF NOT EXISTS oauth_client_user_id_idx ON oauth_client (user_id);

CREATE TABLE IF NOT EXISTS oauth_refresh_token (
  id           text PRIMARY KEY,
  token        text NOT NULL UNIQUE,
  client_id    text NOT NULL REFERENCES oauth_client(client_id) ON DELETE CASCADE,
  session_id   text REFERENCES sessions(id) ON DELETE SET NULL,
  user_id      text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reference_id text,
  expires_at   timestamptz,
  created_at   timestamptz DEFAULT now(),
  revoked      timestamptz,
  auth_time    timestamptz,
  scopes       text[] NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS oauth_refresh_token_client_id_idx ON oauth_refresh_token (client_id);
CREATE INDEX IF NOT EXISTS oauth_refresh_token_session_id_idx ON oauth_refresh_token (session_id);
CREATE INDEX IF NOT EXISTS oauth_refresh_token_user_id_idx ON oauth_refresh_token (user_id);

CREATE TABLE IF NOT EXISTS oauth_access_token (
  id           text PRIMARY KEY,
  token        text UNIQUE,
  client_id    text NOT NULL REFERENCES oauth_client(client_id) ON DELETE CASCADE,
  session_id   text REFERENCES sessions(id) ON DELETE SET NULL,
  user_id      text REFERENCES users(id) ON DELETE CASCADE,
  reference_id text,
  refresh_id   text REFERENCES oauth_refresh_token(id) ON DELETE CASCADE,
  expires_at   timestamptz,
  created_at   timestamptz DEFAULT now(),
  scopes       text[] NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS oauth_access_token_client_id_idx ON oauth_access_token (client_id);
CREATE INDEX IF NOT EXISTS oauth_access_token_session_id_idx ON oauth_access_token (session_id);
CREATE INDEX IF NOT EXISTS oauth_access_token_user_id_idx ON oauth_access_token (user_id);
CREATE INDEX IF NOT EXISTS oauth_access_token_refresh_id_idx ON oauth_access_token (refresh_id);

CREATE TABLE IF NOT EXISTS oauth_consent (
  id           text PRIMARY KEY,
  client_id    text NOT NULL REFERENCES oauth_client(client_id) ON DELETE CASCADE,
  user_id      text REFERENCES users(id) ON DELETE CASCADE,
  reference_id text,
  scopes       text[] NOT NULL DEFAULT '{}',
  created_at   timestamptz DEFAULT now(),
  updated_at   timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS oauth_consent_client_id_idx ON oauth_consent (client_id);
CREATE INDEX IF NOT EXISTS oauth_consent_user_id_idx ON oauth_consent (user_id);

COMMIT;
