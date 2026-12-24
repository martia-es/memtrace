-- Alertas de picos de uso (ADR-086, actualización 2026-12-24). Idempotente.
-- `params` de una regla de uso (cost, tokens, model_calls, requests, max_calls_per_request): {} (límite fijo) o
-- {"compare": "usual", "floor": 10000}, con `threshold` = veces lo normal.
ALTER TABLE alert_rules DROP CONSTRAINT IF EXISTS alert_rules_metric_check;
ALTER TABLE alert_rules ADD CONSTRAINT alert_rules_metric_check
    CHECK (metric IN ('error_rate', 'latency_p95', 'cost', 'satisfaction', 'custom', 'security_detections', 'security_blocked', 'eval_score', 'eval_stale',
                      'tokens', 'model_calls', 'requests', 'max_calls_per_request'));
