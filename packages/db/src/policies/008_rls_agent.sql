-- RLS: tenant isolation for VitalBot agent tables
-- Apply manually: psql "$DATABASE_URL" -f packages/db/src/policies/008_rls_agent.sql

ALTER TABLE agent_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_conversations FORCE ROW LEVEL SECURITY;
ALTER TABLE agent_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_messages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation" ON agent_conversations;
CREATE POLICY "tenant_isolation" ON agent_conversations
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

DROP POLICY IF EXISTS "tenant_isolation" ON agent_messages;
CREATE POLICY "tenant_isolation" ON agent_messages
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON agent_conversations TO vitalsync_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON agent_messages TO vitalsync_app;

-- Fast lookup: find active conversation by tenant + phone
CREATE INDEX IF NOT EXISTS idx_agent_conv_tenant_phone
  ON agent_conversations (tenant_id, phone, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_agent_msg_conv
  ON agent_messages (conversation_id, created_at);

-- Dedupe incoming messages by Evolution external ID
CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_msg_external
  ON agent_messages (tenant_id, external_id) WHERE external_id IS NOT NULL;
