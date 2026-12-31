-- RLS: tenant isolation for multi-tenancy
-- Applied via withTenantContext(rls.ts) + set_config()

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;

-- Tenants: user can only see their own tenant (matched by id)
DROP POLICY IF EXISTS "tenant_isolation" ON tenants;
CREATE POLICY "tenant_isolation" ON tenants
  FOR ALL
  USING (
    id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );

-- Memberships: scoped to the current tenant
DROP POLICY IF EXISTS "tenant_isolation" ON memberships;
CREATE POLICY "tenant_isolation" ON memberships
  FOR ALL
  USING (
    tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );
