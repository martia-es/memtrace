# Incidentes graves

El Reglamento europeo de IA (art. 73) exige notificar dentro de un plazo los incidentes graves de los sistemas de IA de alto riesgo. MemTrace lleva el registro: qué pasó, quién es el responsable y cuánto tiempo queda. **No envía nada a ninguna autoridad**, y no es asesoramiento jurídico.

Abre **Alerts & budget** en un agente y elige la pestaña **Incidents**. Lista los incidentes de todos los agentes que puedes ver.

## Abrir un incidente {#open-an-incident}

- Desde una alerta disparada: **Open incident** en su fila. La alerta queda vinculada como evidencia.
- A mano: **New incident**.

Indica el momento en que tuviste conocimiento de él: el plazo cuenta desde ahí.

| Gravedad | Días para notificar |
|---|---|
| Por evaluar, o grave | 15 |
| Fallecimiento | 10 |
| Infracción generalizada o perturbación de una infraestructura crítica | 2 |

Para los agentes que no están clasificados como de alto riesgo, la cuenta atrás es solo orientativa.

## Seguimiento {#follow-it}

Un incidente está **Open**, **Investigating**, **Notified**, **Closed** o **Not serious**. No se borra nada, y cada cambio se conserva en su historial y en el registro de auditoría. **Export report** abre una página que puedes imprimir o guardar como PDF.

El responsable y los destinatarios adicionales reciben un email cuando se asigna el incidente, a mitad del plazo y el día antes. Los usuarios de gobernanza editan la lista con **Extra recipients** (hasta 10 direcciones). Los emails necesitan el proveedor de correo configurado, igual que las [alertas](/es/platform/alerts).

## Quién puede hacer qué {#who-can-do-what}

Todo el que puede leer un agente ve sus incidentes. Abrirlos y cambiarlos requiere `incident:manage`, que tienen los perfiles `technical`, `governance` y `org_admin`. El [servidor MCP](/es/platform/api) puede listarlos y leerlos con `list_incidents` y `get_incident`.
