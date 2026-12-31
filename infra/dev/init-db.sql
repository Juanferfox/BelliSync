CREATE EXTENSION IF NOT EXISTS btree_gist;   -- exclusion constraints (booking engine)
CREATE EXTENSION IF NOT EXISTS pgcrypto;     -- gen_random_uuid(), crypt()
CREATE EXTENSION IF NOT EXISTS pg_trgm;      -- búsqueda fuzzy de clientes (Paso 2.6)

-- App role (non-superuser) that respects RLS
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'vitalsync_app') THEN
    CREATE ROLE vitalsync_app WITH LOGIN PASSWORD 'vitalsync_app_dev';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE vitalsync TO vitalsync_app;
GRANT USAGE ON SCHEMA public TO vitalsync_app;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO vitalsync_app;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO vitalsync_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO vitalsync_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO vitalsync_app;
