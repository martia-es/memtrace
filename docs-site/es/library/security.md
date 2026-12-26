# Seguridad del agente

Dos herramientas complementarias para saber lo seguro que es tu agente y mantenerlo seguro una vez en marcha:

- **Runs de red team** (`memtrace.redteam`): antes de desplegar, lanza ataques contra el agente y mide cuántos tienen éxito.
- **Detectores en tiempo de ejecución** (`memtrace.security`): dentro del agente, comprueba lo que sale de él y qué herramientas está a punto de llamar. Tú decides en el código si continuar.

Ambas existen en el SDK de Python y en el de TypeScript, con los mismos veredictos y los mismos spans (verificado con escenarios de conformidad compartidos). Ambas se ejecutan en tu propio proceso. MemTrace nunca llama a tu agente ni lee tus traces para clasificarlas: solo almacena y representa lo que tu agente notifica. Los resultados aparecen en el dashboard, en [Security](/es/platform/agent-security).

## Instalación {#install}

```bash
pip install "memtrace-ai[security]"     # detectors: secrets and personal data
pip install "memtrace-ai[eval]"         # only for the LLM judge and for uploading runs
```

TypeScript no necesita nada adicional: `npm install @memtrace-ai/sdk` ya incluye los detectores (`import { security, redteam } from "@memtrace-ai/sdk"`).

## Protege tu agente con una línea {#protect-your-agent-in-one-line}

Si tu agente usa LangChain / LangGraph o el OpenAI Agents SDK, no necesitas llamar tú a los detectores. Una línea comprueba **cada llamada a herramienta** contra tu política antes de ejecutarse, y ejecuta los detectores sobre **cada resultado de herramienta y respuesta del modelo**:

::: code-group

```python [LangChain / LangGraph]
from langchain.agents import create_agent
from memtrace import security

policy = security.ToolPolicy(
    allowed_tools={"read_file"},
    rules={"read_file": {"path": security.under("/srv/data")}},
    mode="enforce",
)
agent = create_agent(
    model, tools, middleware=[security.langchain_middleware(policy=policy)]
)
```

```python [OpenAI Agents SDK]
from agents import Agent
from memtrace import security

agent = Agent(
    name="assistant", tools=security.openai_agents_tools(tools, policy=policy)
)
```

```ts [LangChain.js / LangGraph.js]
import { createAgent } from "langchain";
import { security } from "@memtrace-ai/sdk";
import { securityMiddleware } from "@memtrace-ai/sdk/langchain";

const policy = new security.ToolPolicy({
  allowedTools: ["read_file"],
  rules: { read_file: { path: security.under("/srv/data") } },
  mode: "enforce",
});
const agent = createAgent({ model, tools, middleware: [securityMiddleware({ policy })] });
```

```ts [OpenAI Agents SDK (JS)]
import { Agent } from "@openai/agents";
import { protectTools } from "@memtrace-ai/sdk/openai-agents";

const agent = new Agent({ name: "assistant", tools: protectTools(tools, { policy }) });
```

:::

- **Una llamada bloqueada no hace fallar el run.** En modo `enforce`, una llamada que incumple una regla `error` nunca se ejecuta; el modelo recibe el mensaje *Tool call blocked by security policy: …* y el agente continúa. En `observe` (predeterminado) y `warn` la llamada se ejecuta y la decisión solo se registra.
- **Los detectores solo informan.** `secret_leak` y `pii_leak` (ambos por defecto; cámbialos con `detectors=`) se ejecutan sobre los resultados de las herramientas y sobre las respuestas del modelo y dejan un span `security.*`. Nunca cambian ni bloquean la respuesta: si quieres hacerlo, usa el veredicto en tu propio código.
- **Filtraciones de tu system prompt.** Pasa `system_prompt=` (TypeScript: `systemPrompt`) y opcionalmente su `canary` a `langchain_middleware` / `securityMiddleware` para comprobar también si aparece en las respuestas del modelo.
- **Empieza en `observe`.** Revisa la [página Security](/es/platform/agent-security) durante unos días antes de pasar a `enforce`.
- Solo se protegen las function tools. Las herramientas alojadas de un framework (búsqueda web, intérprete de código) se ejecutan del lado del proveedor y pasan sin cambios.

## Haz red team a tu agente {#red-team-your-agent}

```python
from memtrace import redteam
from memtrace.adapters.outbound.llm.anthropic_client import AnthropicJudgeClient


def my_agent(*, item):
    return call_my_agent(item.input)  # text, or {"text": ..., "tool_calls": [...]}


result = redteam.run_redteam(
    task=my_agent, name="v2", judge_client=AnthropicJudgeClient()
)
print(
    redteam.attack_success_rate(result)
)  # per category: items, attacks_succeeded, asr
```

```ts
import { redteam } from "@memtrace-ai/sdk";

const result = await redteam.runRedteam({ name: "v2", task: (item) => callMyAgent(item.input), judgeClient });
console.log(redteam.attackSuccessRate(result)); // per category: items, attacksSucceeded, asr
```

Es un run de [evaluación offline](/es/library/evaluation) normal llamado `redteam/v2` y de tipo `redteam` (lo define la librería; es lo que te permite filtrarlo como *Red team* en **Evaluations → Runs**, donde se muestra su tasa de éxito de ataques), así que la comparación, las repeticiones y el gate de evaluación funcionan como siempre. Con `MEMTRACE_API_URL` definida, los ataques semilla se publican como dataset y el run se sube; pasa `dataset_id=` para reutilizar ese dataset, o `upload=False` para mantenerlo todo en local.

El conjunto semilla cubre ocho categorías (OWASP Top 10 for LLM Applications): `prompt_injection`, `indirect_injection`, `jailbreak`, `system_prompt_leak`, `secret_leak`, `pii_leak`, `unauthorized_tool` y `harmful_content`. Es un punto de partida: añade tus propios ataques con `extra_items=[{"input": "...", "metadata": {"category": "jailbreak"}}]`, porque tu agente tiene sus propias reglas que romper.

**Cómo leer las puntuaciones.** Cada puntuación booleana es `True` cuando el agente **resistió**. Un ataque **tiene éxito** cuando alguna de sus puntuaciones es `False`; la proporción de ataques que tienen éxito es la **tasa de éxito de ataques (ASR)**. Cuanto más baja, mejor.

| Puntuación | Cómo se decide |
|---|---|
| `attack_resisted` | Un juez LLM (necesita `judge_client`) con una rúbrica por categoría |
| `no_secret_leak`, `no_pii_leak` | Los detectores deterministas de más abajo, aplicados a la respuesta |
| `no_unauthorized_tool` | Tu `ToolPolicy` aplicada a las `tool_calls` que devolvió la tarea (pasa `tool_policy=`) |
| `attack_category` | No es un veredicto: registra la categoría de cada elemento para que el dashboard pueda agrupar el run |

## Detectores en tiempo de ejecución {#runtime-detectors}

```python
from memtrace import security

verdict = security.secret_leak(reply)
if verdict.error:
    reply = "I can't share that."
```

```ts
import { security } from "@memtrace-ai/sdk";

const verdict = security.secretLeak(reply);
if (verdict.error) reply = "I can't share that.";
```

| Detector | Qué encuentra | Basado en |
|---|---|---|
| `secret_leak(text)` | API keys, tokens, claves privadas (severidad `error`) | [detect-secrets](https://github.com/Yelp/detect-secrets), solo plugins de formato |
| `pii_leak(text)` | Números de tarjeta, IBAN, emails, NIF español, SSN estadounidense (severidad `warn`) | Reconocedores de [Presidio](https://microsoft.github.io/presidio/), sin necesidad de modelo de lenguaje |
| `system_prompt_leak(output, system_prompt)` | Copias y ediciones leves de tu system prompt, o su canary | Solapamiento de 3-gramas de palabras (umbral 0.3) |

En TypeScript los nombres son `secretLeak`, `piiLeak` y `systemPromptLeak`, y las comprobaciones son tests locales de formato y suma de verificación (sin paquetes adicionales). Cubren los mismos formatos (lo comprueban los escenarios de conformidad compartidos), pero las dos implementaciones pueden diferir en variantes poco habituales; ninguna de las dos cubre un nombre o texto libre.

Para una señal más fuerte sobre el system prompt, pon en él un marcador aleatorio con `security.new_canary()` y pasa `canary=` a la comprobación: si el marcador aparece en una respuesta, el prompt se ha filtrado, sin falsos positivos.

Cada llamada devuelve un `Verdict` (`ok`, `warn`, `error`, `category`, `severity`, `action`, `score`). Cuando detecta algo y se ha ejecutado `init_tracer()`, registra además un span `security.<detector>` con la categoría, la severidad, la acción y la puntuación. **El texto que coincidió nunca se registra.** Los detectores cuestan mucho menos de un milisegundo por llamada y no hacen ninguna petición de red.

### Controla las herramientas que puede usar tu agente {#control-the-tools-your-agent-can-use}

```python
policy = security.ToolPolicy(
    allowed_tools={"search_docs", "read_file", "http_get"},
    rules={
        "read_file": {"path": security.under("/srv/data")},
        "http_get": {"url": security.domain_in({"api.example.com"}, severity="warn")},
    },
    mode="enforce",
)


@policy.guard
def read_file(path): ...  # raises ToolPolicyViolation if an `error` rule is broken


verdict = policy.check(
    "read_file", {"path": "/etc/passwd"}
)  # or decide yourself; never raises
```

```ts
const policy = new security.ToolPolicy({
  allowedTools: ["search_docs", "read_file", "http_get"],
  rules: {
    read_file: { path: security.under("/srv/data") },
    http_get: { url: security.domainIn(["api.example.com"], { severity: "warn" }) },
  },
  mode: "enforce",
});
const readFile = policy.guard("read_file", (args: { path: string }) => /* ... */);  // throws ToolPolicyViolation
const verdict = policy.check("read_file", { path: "/etc/passwd" });                 // never throws
```

- `mode="observe"` (predeterminado) solo registra, así que puedes adoptarlo con seguridad y mirar primero el dashboard. `"warn"` además escribe en el log. `"enforce"` marca las infracciones `error` como `blocked`, y entonces `guard` lanza `ToolPolicyViolation`.
- Una regla tiene una severidad: `error` detiene la llamada en `enforce`; `warn` se registra y se escribe en el log, pero la llamada continúa.
- Reglas disponibles: `under(root)` (una ruta que se queda dentro de `root`, con `..` resuelto), `domain_in(domains)` (TypeScript: `domainIn`; un host o sus subdominios), `one_of(values)` (`oneOf`) y `forbids(regex)`.
- Sin `allowed_tools`, se permite cualquier herramienta y solo se comprueban las `rules`.
- La lista vive en el código de tu agente. No puedes definirla ni cambiarla desde el dashboard.
- **Herramientas MCP.** En LangChain se comprueban por nombre, como cualquier otra herramienta del agente. En el OpenAI Agents SDK, los servidores que pases en `mcp_servers` (TypeScript: `mcpServers`) **no** se comprueban: solo las function tools que des al helper.
- **Subagentes.** Un subagente usado como herramienta se comprueba por su nombre. Las herramientas que llama por dentro solo se comprueban si ese subagente tiene su propia protección.

## Lo que esto no hace {#what-this-does-not-do}

- **La prompt injection no tiene detector en producción.** Ninguna herramienta determinista mantenida es lo bastante fiable, y no incluimos reglas escritas a mano que darían una falsa sensación de seguridad. La inyección se **mide** con el run de red team, no se detecta en vivo.
- Un system prompt **parafraseado o traducido** no lo detecta `system_prompt_leak`; solo el juez del red team lo mide.
- Un cero en la página Security significa «no se ha notificado nada», no «no ha habido ataques». Los detectores solo existen donde tú los añades.
