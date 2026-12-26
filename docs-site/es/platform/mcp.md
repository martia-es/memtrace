# Usa MemTrace desde Claude Code (MCP)

Conecta **tu propio Claude Code** a MemTrace para que pueda leer tus traces, conversaciones, prompts, datasets y evaluaciones y responder preguntas sobre ellos («¿por qué falló este trace?», «¿qué versión del prompt está en producción?»). Lee con **tus permisos**: puede ver exactamente lo que tú ves en el dashboard, y nada más. Es de **solo lectura**: no puede cambiar nada.

Claude Code se ejecuta en tu máquina con tu propia cuenta de Claude. MemTrace nunca ve ni almacena tu inicio de sesión de Claude.

## 1. Crea un token de acceso {#_1-create-an-access-token}

1. Abre **Settings** y, en el menú de ámbito, elige **Access tokens**.
2. Ponle un nombre (por ejemplo, *Mi portátil*), elige cuánto dura (de 30 a 365 días) y haz clic en **Create token**.
3. Copia el comando que aparece. El token se muestra **solo una vez**; si lo pierdes, revócalo y crea otro.

Puedes tener hasta 10 tokens activos. **Revoke** un token en cualquier momento y deja de funcionar de inmediato. La lista muestra cuándo se usó cada uno por última vez.

## 2. Conecta Claude Code {#_2-connect-claude-code}

Pega en tu terminal el comando de la pantalla. Tiene este aspecto:

```bash
claude mcp add --transport http memtrace https://<your-memtrace>/api/mcp \
  --header "Authorization: Bearer mt_pat_..."
```

Después arranca `claude` y pregunta, por ejemplo:

- *What experiments can I see in MemTrace?*
- *Show me the traces with errors from the last day in Weather bot and tell me what failed.*
- *Which prompt versions does the support agent have, and how did the latest one do in its last evaluation run?*

## Qué puede leer {#what-it-can-read}

| Área | Herramientas |
|---|---|
| Experimentos | `list_experiments`, `get_overview` (traces, errores, latencia, tokens, coste) |
| Traces y conversaciones | `list_traces`, `get_trace`, `get_trace_annotations`, `list_conversations`, `get_conversation`, `get_conversation_transcript` |
| Prompts | `list_prompts`, `get_prompt`, `get_prompt_version`, `resolve_prompt`, `get_prompt_failures`, `get_prompt_evidence`, `list_organization_prompts` |
| Datasets y evaluaciones | `list_datasets`, `get_dataset`, `list_dataset_items`, `list_dataset_runs`, `get_dataset_run`, `list_runs` |
| Agentes y alertas | `list_assistants`, `get_assistant`, `list_alerts` |

Cada herramienta admite los mismos filtros que la [Query API](/es/platform/api) (`from`, `to`, `status`, `limit`…) en un campo `query`. Las respuestas largas se cortan en unos 60.000 caracteres con una nota; pide un rango más estrecho o un `limit` menor.

## Privacidad y seguridad {#privacy-and-security}

- **Lo que lee Claude Code lo envía a Anthropic tu propia sesión de Claude Code**, incluidos los prompts y las respuestas guardados en los traces. Conéctalo solo a datos que tengas permiso para compartir así. [Protección de datos](/es/platform/data-protection) enmascara la PII de los traces nuevos antes de guardarlos.
- Abrir un trace o una conversación a través de Claude Code queda en el [registro de auditoría](/es/platform/data-protection) a tu nombre, igual que abrirlo en el dashboard.
- Un token funciona **solo** en `/api/mcp`. El resto de la API no lo acepta y no puede crear otros tokens.
- Trata un token como una contraseña: quien lo tenga puede leer lo que tú puedes leer hasta que caduque o lo revoques. Los tokens empiezan por `mt_pat_`, así que los escáneres de secretos pueden detectarlos.

## Solución de problemas {#troubleshooting}

| Síntoma | Causa |
|---|---|
| `401 Unauthorized` | El token es incorrecto, está revocado o ha caducado. Crea uno nuevo |
| `403`/`404` en un experimento | No tienes acceso a ese experimento; el MCP responde como el dashboard |
| `429 Too Many Requests` | Cada token permite 120 peticiones por minuto. Espera los segundos indicados en `Retry-After`; un administrador puede subir el límite (ver más abajo) |
| Claude dice que un resultado se truncó | Pide un rango temporal más corto o un `limit` menor |

### Cambiar el límite de peticiones {#change-the-rate-limit}

El valor por defecto es de 120 peticiones por minuto y token. Con Helm, defínelo al instalar o actualizar: `--set mcpRateLimitPerMinute=300`. Con los ficheros de Kustomize, cambia el valor de `MCP_RATE_LIMIT_PER_MINUTE` en `k8s/50-api.yaml` y ejecuta `make api`.
