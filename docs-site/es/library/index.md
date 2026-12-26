# Library

La librería MemTrace instrumenta tu agente en Python (`memtrace-ai`) o TypeScript / Node.js (`@memtrace-ai/sdk`); todos los ejemplos de estas páginas tienen una pestaña por lenguaje y exportan traces por OTLP, siguiendo las [convenciones semánticas GenAI](https://opentelemetry.io/docs/specs/semconv/gen-ai/) de OpenTelemetry (`gen_ai.*`).

Las traces salen como OTLP estándar, por HTTP de forma predeterminada. El SDK no sabe nada sobre dónde se almacenan, así que el código de tu agente no cambia si cambia el backend: puedes enviarlas a la plataforma MemTrace, a tu propio OpenTelemetry Collector o a cualquier otro backend OTLP ([Usa tu propio backend](./bring-your-own-backend)).

- **Decoradores** para trazar funciones y herramientas, síncronas o asíncronas.
- **`trace_llm_call`** para registrar modelo, tokens y mensajes en el span actual.
- **Conversaciones**: agrupa los turnos de un chat en una sola conversación.
- **Integraciones** para LangChain / LangGraph y Pydantic AI.
- **Seguro por defecto**: los prompts y las respuestas no se capturan a menos que lo actives, y el SDK nunca lanza excepciones hacia tu código.

<div class="mt-cards">
  <a class="mt-card" href="./installation"><span class="mt-card-tag">Empezar</span><strong>Instalación</strong><span>Instala el SDK de Python o TypeScript.</span></a>
  <a class="mt-card" href="./quickstart"><span class="mt-card-tag">Empezar</span><strong>Inicio rápido</strong><span>Tu primera trace en pocas líneas.</span></a>
  <a class="mt-card" href="./tracing"><span class="mt-card-tag">Núcleo</span><strong>Trazar pasos</strong><span>Decoradores y trace_llm_call.</span></a>
  <a class="mt-card" href="./conversations"><span class="mt-card-tag">Núcleo</span><strong>Conversaciones</strong><span>Agrupa los turnos de un chat en una conversación.</span></a>
  <a class="mt-card" href="./integrations"><span class="mt-card-tag">Frameworks</span><strong>Integraciones</strong><span>LangChain, LangGraph y Pydantic AI.</span></a>
  <a class="mt-card" href="./evaluation"><span class="mt-card-tag">Calidad</span><strong>Evaluación offline</strong><span>Ejecuta experimentos sobre datasets.</span></a>
</div>
