---
id: T-20261225-lesson-effect
status: done
phase: Fase 2 (Mem, 2.4)
review: human
files:
  - api/src/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - migrations/postgres/
  - kustomization.yaml
  - deploy/helm/
  - k8s/
  - docs/
  - docs-site/
approved_by: Marta
approved_on: 2026-12-25
fingerprint: f1ce62144083
sessions: cbcc730f-45ea-4754-af67-98e302eb73c4
accepted_by: Marta
accepted_on: 2026-12-25
---
# Medir si una regla de Mem funciona

## Request
«empieza», sobre «medir si las reglas funcionan (si el fallo vuelve a ocurrir, con alerta)».

## Clarifications
- Q: ¿Qué parte hacemos primero? | A: Con uso real | by: Marta
- Q: ¿Con qué comparamos cuántas veces ocurre el fallo? | A: Antes y después | by: Marta
- Q: Si una regla activada no reduce el fallo, ¿qué pasa? | A: Aviso y decides | by: Marta
- Q: ¿A partir de qué resultado se avisa? (antes 12 de cada 100) | A: Si sigue fallando más de 6 | by: Marta
- Q: ¿Qué hacemos con las reglas escritas a mano? | A: No medirlas | by: Marta

## Target shape
Propuesta de pantalla: `MemEfecto` (165) en https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD

```
Aprendizaje › Reglas
  Confirma la ciudad…        12 → 3 de cada 100   [Funciona]
  Pide las dos fechas…       12 → 9 de cada 100   [No está funcionando]
  Responde en el idioma…     8 de 30 conversaciones   [Midiendo]
  Regla escrita a mano                            [Sin medición]

Página de la regla: «¿Está funcionando?» (antes / con la regla / límite) por entorno.
Campana: «Una regla de <agente> no está funcionando».
```

## Decisions
- El fallo que se cuenta es el de la causa del hallazgo (paso decisivo y error), sobre `mem_episodes`.
- Funciona si la tasa con la regla es como mucho la mitad de la de antes.
- La regla nunca se apaga sola.
- La cuenta va en la API, detrás de un puerto; el aviso lo lanza el job de alertas existente.

## Acceptance criteria
- [ ] Una regla nacida de un hallazgo muestra antes y con la regla, por entorno
- [x] Con 30 o más conversaciones se marca «Funciona» o «No está funcionando» según la mitad | evidence: `lesson-effect-service.test.ts` (working, not_working, measuring)
- [x] Al pasar a «No está funcionando» aparece un aviso en la campana, una sola vez por versión y entorno | evidence: `lesson-effect-service.test.ts`: marca una vez por activación; consulta de la campana sin probar en pantalla
- [x] Una regla manual muestra «Sin medición» | evidence: `lesson-effect-service.test.ts` (unmeasured, no guarda fila)
- [ ] Un agente no ve datos de otro
- [x] Tests y tipos de `api/` y `dashboard/` en verde | evidence: api 1603 pasan, dashboard 1247, tipos sin errores

## Assumptions
- [x] Hacen falta 30 conversaciones tras activarla; antes pone «Midiendo» | confirmed: Marta 2026-12-25
- [x] «Antes» es la tasa medida cuando se propuso la regla a partir del hallazgo, recalculada sobre los 30 días previos a activarla si hay datos | confirmed: Marta 2026-12-25
- [x] El aviso es solo en la campana, sin correo | confirmed: Marta 2026-12-25
- [x] Al editar el texto o reactivar, la medición empieza de cero | confirmed: Marta 2026-12-25

## Next step
Marta prueba en pantalla: lista y página de una regla creada desde un problema, y el aviso de la campana. Sin probar en navegador ni el aislamiento entre agentes contra Postgres real.

## History
