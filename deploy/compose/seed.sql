-- Demo data for the Docker Compose demo ONLY. Never applied by Kubernetes or Helm.
--
-- Creates one user, one organization and one experiment, and a FIXED, PUBLIC API key so that anyone can send traces to the demo:
--   mtk_demo_memtrace_local_only
-- That is acceptable only because the demo listens on 127.0.0.1 and holds no real data. Idempotent: safe to run on every start.
-- The experiment's service name is the one the bundled example agent uses (examples/scripts/02_multi_step_agent.py), because the ingest
-- gateway rejects traces whose service.name is not the experiment's (ADR-085): that way `make dev-data` works unchanged.
-- The demo user's email must match DEMO_USER_EMAIL in api/src/domain/demo.ts.

WITH u AS (
  INSERT INTO users (name, email)
  SELECT 'Demo', 'demo@memtrace.local'
  WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'demo@memtrace.local')
  RETURNING id
), o AS (
  INSERT INTO organizations (name)
  SELECT 'Demo'
  WHERE NOT EXISTS (SELECT 1 FROM organizations WHERE name = 'Demo')
  RETURNING id
)
SELECT (SELECT count(*) FROM u) AS users_created, (SELECT count(*) FROM o) AS organizations_created;

INSERT INTO org_memberships (organization_id, user_id, role)
SELECT o.id, u.id, 'org_admin'
FROM organizations o, users u
WHERE o.name = 'Demo' AND u.email = 'demo@memtrace.local'
  AND NOT EXISTS (SELECT 1 FROM org_memberships m WHERE m.organization_id = o.id AND m.user_id = u.id);

INSERT INTO experiments (organization_id, name, service_name)
SELECT o.id, 'Demo', 'asistente-soporte'
FROM organizations o
WHERE o.name = 'Demo'
  AND NOT EXISTS (SELECT 1 FROM experiments e WHERE e.organization_id = o.id AND e.service_name = 'asistente-soporte');

INSERT INTO experiment_memberships (experiment_id, user_id, role)
SELECT e.id, u.id, 'technical'
FROM experiments e, users u
WHERE e.service_name = 'asistente-soporte' AND u.email = 'demo@memtrace.local'
  AND NOT EXISTS (SELECT 1 FROM experiment_memberships m WHERE m.experiment_id = e.id AND m.user_id = u.id);

INSERT INTO api_keys (experiment_id, key_hash, key_prefix, created_by)
SELECT e.id, encode(sha256('mtk_demo_memtrace_local_only'::bytea), 'hex'), 'mtk_demo_mem', u.id
FROM experiments e, users u
WHERE e.service_name = 'asistente-soporte' AND u.email = 'demo@memtrace.local'
  AND NOT EXISTS (SELECT 1 FROM api_keys k WHERE k.experiment_id = e.id);
