# Library

La librería MemTrace instrumenta tu agente en Python (`memtrace-ai`) o TypeScript / Node.js (`@memtrace-ai/sdk`); todos los ejemplos de estas páginas tienen una pestaña por lenguaje y exportan traces por OTLP, siguiendo las [convenciones semánticas GenAI](https://opentelemetry.io/docs/specs/semconv/gen-ai/) de OpenTelemetry (`gen_ai.*`).

Las traces salen como OTLP estándar, por HTTP de forma predeterminada. El SDK no sabe nada sobre dónde se almacenan, así que el código de tu agente no cambia si cambia el backend: puedes enviarlas a la plataforma MemTrace, a tu propio OpenTelemetry Collector o a cualquier otro backend OTLP ([Usa tu propio backend](./bring-your-own-backend)).

- **Decoradores** para trazar funciones y herramientas, síncronas o asíncronas.
- **`trace_llm_call`** para registrar modelo, tokens y mensajes en el span actual.
- **Conversaciones**: agrupa los turnos de un chat en una sola conversación.
- **Integraciones** para LangChain / LangGraph, Pydantic AI y OpenAI Agents SDK.
- **Seguro por defecto**: los prompts y las respuestas no se capturan a menos que lo actives, y el SDK nunca lanza excepciones hacia tu código.

## Empieza

<div class="mt-cards">
  <a class="mt-card" href="./installation"><span class="mt-card-tag">Empieza</span><strong>Instalación</strong><span>Instala el SDK de Python o TypeScript.</span></a>
  <a class="mt-card" href="./quickstart"><span class="mt-card-tag">Empieza</span><strong>Inicio rápido</strong><span>Tu primera trace en pocas líneas.</span></a>
  <a class="mt-card" href="./authentication"><span class="mt-card-tag">Empieza</span><strong>Autenticación</strong><span>Claves de API para tu agente.</span></a>
  <a class="mt-card" href="./troubleshooting"><span class="mt-card-tag">Empieza</span><strong>Solución de problemas</strong><span>Traces que no aparecen.</span></a>
</div>

## Observar

<div class="mt-cards">
  <a class="mt-card" href="./tracing"><span class="mt-card-tag">Observar</span><strong>Trazar pasos</strong><span>Decoradores, llamadas al modelo, MCP y otros agentes.</span></a>
  <a class="mt-card" href="./conversations"><span class="mt-card-tag">Observar</span><strong>Conversaciones</strong><span>Agrupa los turnos de un chat.</span></a>
  <a class="mt-card" href="./users"><span class="mt-card-tag">Observar</span><strong>Usuarios</strong><span>Sabe de quién es cada trace.</span></a>
  <a class="mt-card" href="./feedback"><span class="mt-card-tag">Observar</span><strong>Feedback de usuarios</strong><span>Pulgar arriba o abajo.</span></a>
</div>

## Integrar

<div class="mt-cards">
  <a class="mt-card" href="./integrations"><span class="mt-card-tag">Integrar</span><strong>Integraciones</strong><span>LangChain, LangGraph, Pydantic AI, OpenAI Agents SDK.</span></a>
  <a class="mt-card" href="./bring-your-own-backend"><span class="mt-card-tag">Integrar</span><strong>Usa tu propio backend</strong><span>Envía las traces a cualquier backend OTLP.</span></a>
  <a class="mt-card" href="./configuration"><span class="mt-card-tag">Integrar</span><strong>Configuración</strong><span>Captura de contenido, redacción y versión del código.</span></a>
</div>

## Evaluar y mejorar

<div class="mt-cards">
  <a class="mt-card" href="./evaluation"><span class="mt-card-tag">Evaluar y mejorar</span><strong>Evaluación offline</strong><span>Datasets, jueces y ruido.</span></a>
  <a class="mt-card" href="./prompts"><span class="mt-card-tag">Evaluar y mejorar</span><strong>Prompts</strong><span>Prompts versionados desde el registro.</span></a>
  <a class="mt-card" href="./mem"><span class="mt-card-tag">Evaluar y mejorar</span><strong>Mem</strong><span>Reglas aprendidas de los fallos.</span></a>
</div>

## Proteger

<div class="mt-cards">
  <a class="mt-card" href="./pii"><span class="mt-card-tag">Proteger</span><strong>Datos personales (PII)</strong><span>Anonimiza antes de que salga nada.</span></a>
  <a class="mt-card" href="./security"><span class="mt-card-tag">Proteger</span><strong>Seguridad de agentes</strong><span>Detectores y red team.</span></a>
</div>
