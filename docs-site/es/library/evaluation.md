# Evaluación offline

Ejecuta tu agente contra un dataset de ejemplos y puntúa su salida, para comparar dos versiones antes de desplegar o detectar una regresión. El módulo `memtrace.evaluation` se ejecuta por completo en tu propio proceso (un script, un notebook, un job de CI). Funciona sin un despliegue de MemTrace; la plataforma solo es necesaria si quieres leer datasets de ella o subirle resultados.

::: tip La evaluación online no se trata aquí
Esta página trata sobre ejecutar un experimento bajo demanda contra un dataset que controlas. Muestrear y puntuar continuamente el tráfico real de producción es una función aparte que todavía no está disponible.
:::

## Instalación {#install}

```bash
pip install "memtrace-ai[eval]"   # MemTrace dataset source, results sink and bundled AnthropicJudgeClient
```

No hace falta si solo usas datos locales y `sink=None` y pasas tu propio `LLMClient`.

## Inicio rápido {#quick-start}

::: tip TypeScript
Los evaluadores y los jueces reciben un único objeto (`{ input, output, expectedOutput, metadata }`). Un juez usa **tu** modelo a través de un `LLMClient` (`complete({ system, prompt, model? })`); no hay proveedor predeterminado. Como en Python, todo cuelga de `evaluation` (`evaluation.runExperiment`, `evaluation.judges.Correctness`), y los nombres van en camelCase (`exactMatch`, `expectedOutput`).
:::

::: code-group

```python [Python]
from memtrace import evaluation


def my_agent(*, item):
    return call_my_agent(item.input)


result = evaluation.run_experiment(
    data=[{"input": "2+2?", "expected_output": "4"}],
    task=my_agent,
    evaluators=[evaluation.exact_match],
    name="smoke-test",
    sink=None,  # keep the result in memory
)

for item_result in result.items:
    print(item_result.output, [(s.name, s.value) for s in item_result.scores])
```

```ts [TypeScript]
import { evaluation } from "@memtrace-ai/sdk";

const result = await evaluation.runExperiment({
  data: [{ input: "2+2?", expectedOutput: "4" }],
  task: (item) => callMyAgent(String(item.input)),
  evaluators: [evaluation.exactMatch],
  name: "smoke-test",
});

for (const itemResult of result.items) console.log(itemResult.output, itemResult.scores.map((s) => [s.name, s.value]));
```

:::

Para cada elemento de `data`, `run_experiment` llama a `task`, después ejecuta todos los evaluadores de `evaluators` sobre `(input, output, expected_output)` y devuelve un `ExperimentResult` con una fila por elemento.

## Genera el script desde la plataforma {#generate-the-script-from-the-platform}

No tienes que escribir el script a mano. En el dashboard, abre un dataset y pulsa el botón de código (`</>`) en la barra superior. Solo genera el script, no ejecuta nada. La página **Evaluations › Runs** muestra los mismos pasos mientras todavía no tienes runs:

1. **Dataset**: el dataset y la versión que se va a leer (la última, o una fijada para que el run sea reproducible).
2. **Metrics**, en tres grupos:
   - Sin API key: `exact_match`, `contains`, `is_json`, `regex_match` (tú escribes el patrón), `numeric_close` (el margen) y `max_latency` (los segundos).
   - Juez LLM (key de Anthropic): `Correctness`, `relevance` y un criterio propio, respondido sí/no o de 1 a 5.
   - Embeddings (key de OpenAI): `similarity`.

   La descarga permanece deshabilitada mientras a una métrica elegida le falten datos.
3. **Agent to call**: el entorno (DEV, PRE, PRO) del agente. El script llama a su endpoint de chat con el contrato JSON declarado en la agent card. Si el agente no declara ningún endpoint de chat, deja una función `agent()` para que la rellenes.

Obtienes `run_eval.py`, un `.env` y los comandos de instalación, con colores de sintaxis (claro y oscuro) y **Copy** / **Download**. Todo viene rellenado (URL de la API con el id del experimento, id del dataset, nombre del servicio, endpoint de ingesta, URL del agente) excepto los secretos, que nunca se muestran en la plataforma: sustituye `PASTE_YOUR_MEMTRACE_API_KEY` por una key de agente (Experiment > API keys) y, según las métricas, `PASTE_YOUR_ANTHROPIC_API_KEY` o `PASTE_YOUR_OPENAI_API_KEY`. Para agentes que requieren autenticación, el `.env` pide además `AGENT_AUTHORIZATION`.

```bash
pip install "memtrace-ai[eval]>=0.5" httpx python-dotenv
python run_eval.py
```

El run aparece en **Datasets > tu dataset > Runs**, con la versión que usó y la latencia, los tokens y el coste de cada elemento.

::: tip Métricas que no se ofrecen aquí
`Faithfulness`, `ContextPrecision`, las métricas de recuperación y los evaluadores de agentes (`ToolCalls`, `MaxSteps`, …) necesitan lo que ocurre dentro del propio proceso del agente, y el script accede al agente por HTTP. Úsalos desde tu propio código (ver más abajo).
:::

## Escribir un evaluador {#writing-an-evaluator}

Un evaluador es cualquier callable con `name` definido que recibe argumentos solo por nombre (keyword-only):

```python
from memtrace import evaluation


class ExactMatch:
    name = "exact_match"

    def __call__(self, *, output, expected_output):
        return evaluation.Score(
            name=self.name, value=output == expected_output, data_type="boolean"
        )
```

Declara solo los argumentos que necesites: `input`, `output`, `expected_output` y `trace_id` están disponibles, pero `run_experiment` pasa solo los que declara tu `__call__` (o todos si acepta `**kwargs`). Devuelve un `Score`, o una lista de `Score` si un evaluador calcula varias métricas.

Incluidos y listos para usar: `exact_match` y `contains`, además de los de abajo. Las [métricas de recuperación](#retrieval-metrics-recall-k-mrr) y los [jueces LLM](#llm-as-judge-evaluators) tienen sus propias secciones.

## Evaluadores incluidos sin juez {#built-in-evaluators-without-a-judge}

::: code-group

```python [Python]
from memtrace import evaluation

evaluators = [
    evaluation.IsJson(),
    evaluation.JsonSchema({"type": "object", "required": ["city"]}),
    evaluation.RegexMatch(r"\d{5}"),
    evaluation.NumericClose(tolerance=0.01),
]
```

```ts [TypeScript]
import { evaluation } from "@memtrace-ai/sdk";

const evaluators = [
  evaluation.isJson,
  evaluation.jsonSchema({ type: "object", required: ["city"] }),
  evaluation.regexMatch(/\d{5}/),
  evaluation.numericClose({ tolerance: 0.01 }),
];
```

:::

| Nombre de la puntuación | True cuando | Notas |
|---|---|---|
| `is_json` | toda la salida es JSON válido | cuenta un objeto o array devuelto por tu agente; el JSON dentro de un bloque ``` no |
| `json_schema` | la salida es JSON que cumple el esquema | Python: `memtrace-ai[eval]` (`jsonschema`); TypeScript: `npm install ajv` |
| `regex_match` | el patrón se encuentra en cualquier parte de la salida | usa `^...$` para que coincida con toda la salida; las salidas que no son texto se comparan como JSON compacto |
| `numeric_close` | la salida y `expected_output` son números que difieren como mucho en `tolerance` | tolerancia absoluta, `0` por defecto; se aceptan números escritos como texto; false sin `expected_output` |

## Similitud con embeddings {#similarity-with-embeddings}

`similarity` puntúa de 0 a 1 lo cercana que está en significado la salida a `expected_output` (similitud coseno de sus embeddings). Cada elemento llama a tu proveedor de embeddings, así que tiene un coste. Los elementos sin `expected_output` no reciben puntuación.

::: code-group

```python [Python]
from memtrace import evaluation
from memtrace.adapters.outbound.llm.openai_embeddings import OpenAIEmbeddingClient

similarity = evaluation.Similarity(client=OpenAIEmbeddingClient())
```

```ts [TypeScript]
const similarity = evaluation.similarity({ client: new evaluation.OpenAIEmbeddingClient() });
```

:::

`OpenAIEmbeddingClient` funciona con cualquier servidor compatible con OpenAI (OpenAI, Ollama, vLLM). Lee `OPENAI_API_KEY` y `OPENAI_BASE_URL`, o acepta `api_key`, `base_url` (`apiKey`, `baseUrl`) y `model` (por defecto `text-embedding-3-small`); la key solo es obligatoria para el propio OpenAI. Para otro proveedor, implementa `EmbeddingClient`: `embed(texts)` devuelve un vector por texto. Python: crea una subclase de `evaluation.EmbeddingClient`.

## De dónde salen los datos {#where-the-data-comes-from}

`data` admite:

- **Una lista que ya tengas**: `[{"input": ..., "expected_output": ...}, ...]`, o una lista de `EvalItem`.
- **Un fichero local**: `data=Path("examples.jsonl")`, un objeto JSON `{"input", "expected_output"?, "metadata"?}` por línea, o un fichero `.json` que contenga una lista de ellos. Debe ser un `pathlib.Path`: una cadena sin más se trata siempre como un id de dataset. El `dataset_version` del resultado es una huella del contenido (`sha256:...`), así que se distinguen dos runs sobre un fichero editado.
- **Tu propio `DatasetSource`**: crea una subclase de `evaluation.DatasetSource` e implementa `fetch() -> Iterable[EvalItem]`, si quieres traer ejemplos de tu propio almacén. Tiene que heredar de la clase: `run_experiment` reconoce una fuente por su tipo.
- **Una cadena con un id de dataset**: se obtiene de la Query API de MemTrace. Necesita `pip install "memtrace-ai[eval]"`, `MEMTRACE_API_URL` y `MEMTRACE_API_KEY` (consulta [Adónde van los resultados](#send-them-to-memtrace-dataset-id)). Los datasets se crean y editan en la plataforma.

### Versiones de dataset {#dataset-versions}

Los datasets de MemTrace están versionados, y cada versión se identifica con `major.minor`. Se crea una versión cuando cambia el dataset, así que un run registrado ayer sigue siendo reproducible aunque hoy se edite el dataset.

`run_experiment(data=dataset_id)` lee la **última** versión en el momento en que se ejecuta. Para volver a ejecutar exactamente lo que ejecutaste antes, fija una versión:

```python
run_experiment(
    data="<dataset_id>", dataset_version="2.1", task=my_agent, evaluators=[exact_match]
)
```

`dataset_version` solo es válido junto con un id de dataset. Una versión desconocida lanza un error HTTP 404. El run se registra contra la versión que el servidor sirvió realmente, incluso si alguien edita el dataset mientras se ejecuta el experimento.

| | Fichero local | Dataset de MemTrace |
|---|---|---|
| Los datos están en | un fichero `.jsonl` / `.json` junto a tu código | MemTrace, editado desde la plataforma |
| Necesita | nada (ni stack ni red) | un despliegue, `memtrace-ai[eval]`, una API key de agente |
| Versiones | las gestionas tú (p. ej. con git); el resultado lleva una huella del contenido | las asigna MemTrace; lee la última o fija un `major.minor` |
| Resultados | en memoria, o en tu propio `sink` | se suben a MemTrace, registrados contra la versión usada |

### Ejemplo: un fichero local, de principio a fin {#example-a-local-file-end-to-end}

```python
import json
from pathlib import Path

from memtrace import evaluation

from memtrace import evaluation

dataset = Path("toy_dataset.jsonl")
dataset.write_text(
    "\n".join(
        json.dumps(row)
        for row in [
            {"input": "2+2?", "expected_output": "4"},
            {"input": "capital of France?", "expected_output": "Paris"},
            {"input": "capital of Spain?", "expected_output": "Madrid"},
        ]
    )
)


def toy_agent(*, item):
    # Deliberately imperfect: gets Spain wrong.
    answers = {
        "2+2?": "4",
        "capital of France?": "Paris",
        "capital of Spain?": "Barcelona",
    }
    return answers.get(item.input, "I don't know")


result = evaluation.run_experiment(
    data=dataset,  # a pathlib.Path -> local file (a plain str would be a dataset id)
    task=toy_agent,
    evaluators=[evaluation.exact_match, evaluation.contains],
    name="toy-agent-local",
    sink=None,  # keep the result in memory; nothing is uploaded
)

for r in result.items:
    print(
        f"{r.item.input!r:25} -> {r.output!r:12}", [(s.name, s.value) for s in r.scores]
    )
print(result.dataset_version, [(s.name, s.pass_rate) for s in result.summary()])
```

Imprime una línea por elemento y, al final, la huella del fichero (`sha256:...`) con una tasa de aciertos de 0.67 para ambos evaluadores.

## Adónde van los resultados {#where-the-results-go}

El destino depende de dónde vinieron los datos:

| `data` es | Los resultados van a | Qué escribes |
|---|---|---|
| Un id de dataset (`"<dataset_id>"`) | MemTrace, a los runs de ese dataset | nada: es el comportamiento predeterminado |
| Datos locales (lista, `Path`, `DatasetSource`) | a ningún sitio, hasta que elijas | `sink=...` |

`sink=None` significa siempre «conservar solo en memoria». Todas las recetas siguientes se pueden ejecutar.

### Enviarlos a MemTrace (id de dataset) {#send-them-to-memtrace-dataset-id}

Configura la conexión una vez. La API key es la misma key de agente que se usa para el tracing:

```bash
pip install "memtrace-ai[eval]"
export MEMTRACE_API_URL=http://localhost:3001/api/v1/experiments/<experimentId>
export MEMTRACE_API_KEY=mtk_...
```

| Variable | Valor |
|---|---|
| `MEMTRACE_API_URL` | Incluye el id del experimento, p. ej. `http://localhost:3001/api/v1/experiments/<experimentId>` |
| `MEMTRACE_API_KEY` | Una API key de agente creada en la plataforma |

Crea un dataset en la plataforma (o con la API), anota su id y pásalo como `data`. No hay `sink=` porque subir es lo predeterminado en este caso:

```python
from memtrace import evaluation


def toy_agent(*, item):
    return {"2+2?": "4", "capital of France?": "Paris"}.get(item.input, "I don't know")


latest = evaluation.run_experiment(
    data="<dataset_id>", task=toy_agent, evaluators=[evaluation.exact_match], name="toy-latest"
)
pinned = evaluation.run_experiment(
    data="<dataset_id>",
    dataset_version="2.0",
    task=toy_agent,
    evaluators=[evaluation.exact_match],
    name="toy-v2.0",
)

print(latest.dataset_version, pinned.dataset_version)  # the versions actually served
```

Ambos runs aparecen en el dashboard en **Datasets > tu dataset > Runs**, cada uno con la versión que usó.

Los elementos se suben **mientras se ejecuta el experimento**, por lotes, cada uno en cuanto termina, así que un elemento lento nunca retiene a los demás. Si el proceso muere a medias, los elementos ya calculados se conservan en MemTrace y el run queda incompleto. Un lote fallido se reintenta con el siguiente. Si al final queda algo sin enviar, `run_experiment` lanza `ResultsUploadError`, cuyo `.result` contiene el resultado completo.

### Subir datos locales a un dataset de MemTrace {#upload-local-data-to-a-memtrace-dataset}

Con datos locales no hay destino predeterminado, y un run debe indicar a qué versión del dataset pertenece: de lo contrario se rechaza en lugar de atribuirse a la «última». Construye tú el sink e indica la versión:

```python
from pathlib import Path
from memtrace.adapters.outbound.http.evaluation_api import MemTraceResultsSink

run_experiment(
    data=Path("toy_dataset.jsonl"),
    task=my_agent,
    evaluators=[exact_match],
    name="v2-local-data",
    sink=MemTraceResultsSink(
        "<dataset_id>", version="2.1"
    ),  # reads MEMTRACE_API_URL / MEMTRACE_API_KEY
)
```

Puedes pasar `base_url=` y `api_key=` a `MemTraceResultsSink` (y a `run_experiment` en el caso del id de dataset) en lugar de usar variables de entorno.

### Conservarlos en memoria {#keep-it-in-memory}
Nada sale de tu proceso:


```python
result = run_experiment(
    data=data, task=my_agent, evaluators=[exact_match], name="v1", sink=None
)
```

### Escribir un fichero JSON {#write-a-json-file}

Un sink sencillo es una subclase de `evaluation.ResultsSink` con `save(result)`; se llama una vez, al final:


```python
import json
from pathlib import Path


class JsonFileSink(evaluation.ResultsSink):
    def __init__(self, path):
        self.path = Path(path)

    def save(self, result):
        rows = [
            {
                "input": r.item.input,
                "output": r.output,
                "error": r.error,
                "scores": {s.name: s.value for s in r.scores},
            }
            for r in result.items
        ]
        self.path.write_text(
            json.dumps(
                {
                    "name": result.name,
                    "dataset_version": result.dataset_version,
                    "items": rows,
                },
                indent=2,
            )
        )


run_experiment(
    data=data,
    task=my_agent,
    evaluators=[exact_match],
    name="v1",
    sink=JsonFileSink("results.json"),
)
```

### Escribir en streaming a un fichero JSONL {#stream-to-a-jsonl-file}

Una subclase de `evaluation.IncrementalResultsSink` (`start`, `add`, `finish`) recibe cada elemento según termina, como el sink propio de MemTrace. Los elementos llegan en orden de finalización, así que cada línea lleva su `index` en el dataset; si el proceso se cae, se conserva todo lo escrito hasta ese momento:

```python
import json


class JsonlStreamSink:
    def __init__(self, path):
        self.path = path

    def start(self, *, name, dataset_version):
        self.file = open(self.path, "w")

    def add(self, index, item_result):
        row = {
            "index": index,
            "input": item_result.item.input,
            "output": item_result.output,
            "scores": {s.name: s.value for s in item_result.scores},
        }
        self.file.write(json.dumps(row) + "\n")
        self.file.flush()

    def finish(self, result):
        self.file.close()


run_experiment(
    data=data,
    task=my_agent,
    evaluators=[exact_match],
    name="v1",
    sink=JsonlStreamSink("results.jsonl"),
)
```

## Leer los resultados en local {#reading-the-results-locally}

`ExperimentResult` se puede usar sin MemTrace:

```python
print(
    result.dataset_version
)  # "2.1" (MemTrace dataset), "sha256:..." (local file), None (plain list)
print(result.error_count)  # items whose task raised
for s in result.summary():  # one entry per evaluator
    print(s.name, s.pass_rate, s.average, s.count)
```

`pass_rate` es la proporción de `True` en los evaluadores booleanos, y `average` la media en los numéricos. Los evaluadores categóricos no tienen ninguno de los dos.

## Mide el ruido de una evaluación {#measure-the-noise-of-an-evaluation}

Un agente y un juez LLM no son deterministas: ejecutar el **mismo** código sobre el **mismo** dataset dos veces puede dar un 70 % y después un 75 %. Antes de interpretar un +5 entre dos runs como una mejora, necesitas saber cuánto se mueve el resultado cuando no cambia nada. Pide repeticiones:

::: code-group

```python [Python]
result = run_experiment(
    data="<dataset_id>",
    task=my_agent,
    evaluators=[exact_match],
    name="prompt-v7",
    repeats=3,  # default 1: one execution, no extra cost
)

for s in result.summary():  # one entry per boolean or numeric evaluator
    print(
        s.name, s.values, s.mean, s.noise
    )  # e.g. exact_match (0.88, 0.92, 0.90) 0.90 0.02
```

```ts [TypeScript]
const result = await evaluation.runExperiment({
  data: { datasetId: "<dataset_id>" }, task: myAgent, evaluators: [evaluation.exactMatch], name: "prompt-v7",
  repeats: 3,          // default 1: one execution, no extra cost
});

for (const s of result.summary()) console.log(s.name, s.values, s.mean, s.noise);   // RepeatedExperimentResult
```

:::

Con `repeats=3` el experimento completo se ejecuta tres veces, una detrás de otra, en la misma llamada: mismo código, misma versión del dataset, mismos evaluadores. Eso es lo que hace comparables las ejecuciones: cualquier diferencia entre ellas es azar, no algo que hayas cambiado.

- `repeats` va de 1 a 10. Multiplica el tiempo y los tokens por ese número, así que pídelo solo cuando quieras la medición. Con el valor predeterminado no cambia nada.
- Obtienes un `RepeatedExperimentResult` en lugar de un `ExperimentResult`: `result.executions` contiene un `ExperimentResult` por ejecución, y `result.summary()` da el valor de cada evaluador por ejecución (`values`), su media (`mean`) y el ruido (`noise`).
- `noise` es la desviación estándar de los resultados por ejecución. Con dos o tres ejecuciones es una estimación aproximada; más repeticiones la hacen más estable.
- El dataset se lee una vez, así que cada ejecución ve exactamente los mismos elementos.
- Al subirlas a MemTrace, cada ejecución es un run propio, y quedan enlazadas por un grupo compartido.
- Un `IncrementalResultsSink` propio usado con `repeats > 1` debe aceptar `repeat=` en `start()`; en caso contrario `run_experiment` se niega a arrancar, antes de gastar ninguna llamada.

## Tipo de run {#kind-of-run}

Cada run subido a MemTrace tiene un tipo, que se muestra como una insignia en **Evaluations → Runs** y se puede usar como filtro. Es `quality` salvo que indiques otra cosa; el módulo de [red team](/es/library/security#red-team-your-agent) define `redteam` por ti, así que rara vez lo escribes tú.

```python
run_experiment(data="<dataset-id>", task=my_agent, evaluators=[...], name="v2")                 # kind="quality"
run_experiment(data="<dataset-id>", task=my_agent, evaluators=[...], name="v2", kind="redteam")
```

```ts
await evaluation.runExperiment({ data: { datasetId }, task, evaluators, name: "v2", kind: "redteam" });
```

- Los tipos admitidos son `quality` y `redteam`. Cualquier otro valor lanza un error (`ValueError` / `RangeError`) antes de la primera llamada a tu agente.
- Un `IncrementalResultsSink` propio recibe `kind=` en `start()` cuando no es `quality`. Un sink escrito antes de que esto existiera sigue funcionando, pero el run se almacena como `quality`.

## Latencia, tokens y coste {#latency-tokens-and-cost}

Llama a `memtrace.init_tracer()` antes de `run_experiment`. Entonces cada elemento se ejecuta dentro de su propia trace (un span `eval.item`), y el id de la trace se guarda con el resultado. La plataforma lee la latencia, los tokens y el coste de esa trace. El coste necesita un modelo con precio conocido.

`run_experiment` nunca inicializa el tracer por ti. Sin tracer, estas cifras simplemente no aparecen.

## Métricas de recuperación (recall@k, MRR) {#retrieval-metrics-recall-k-mrr}

Etiqueta en los metadatos del elemento qué documentos debe devolver una buena recuperación y añade los evaluadores:

```python
from memtrace import evaluation

data = [
    {
        "input": "refund policy?",
        "metadata": {"relevant_docs": ["policy-12", "kb/refunds.md"]},
    }
]
evaluation.run_experiment(
    data=data,
    task=my_rag_agent,
    evaluators=[evaluation.RecallAtK(5), evaluation.MRR(), evaluation.HitRate()],
    name="rag-v3",
)
```

Un fragmento recuperado cuenta como relevante cuando su `id` o `source` está en `relevant_docs`:

- `RecallAtK(k)`: la proporción de documentos relevantes encontrados en los *k* primeros (`recall_at_5`).
- `MRR()`: el rango recíproco del primer fragmento relevante (`mrr`).
- `HitRate()`: si se recuperó al menos un fragmento relevante.

Los elementos sin `relevant_docs` no reciben puntuación, en lugar de un cero engañoso.

Los fragmentos se leen de las llamadas a tu retriever mientras se ejecuta el elemento: los retrievers de LangChain lo hacen automáticamente y, en otro caso, llama a `memtrace.record_retrieved_chunks(documents)` dentro de un paso `retriever`. Se registran en el span como `memtrace.retriever.chunks`, en orden de ranking, con `text`, y con `id` / `source` / `score` / `metadata` cuando se conocen. El texto y los metadatos solo se exportan cuando la [captura de contenido](./configuration#privacy-and-content-capture) está activada. Las métricas funcionan con o sin ella.

## Evaluadores LLM-as-judge {#llm-as-judge-evaluators}

`exact_match` y `contains` solo sirven cuando la salida esperada coincide como cadena con la salida real. Para salidas abiertas de un agente, `memtrace.evaluation.judges` incluye evaluadores que piden a un LLM que juzgue el resultado:

```python
from memtrace import evaluation
from memtrace.adapters.outbound.llm.anthropic_client import AnthropicJudgeClient

correctness = evaluation.judges.Correctness(client=AnthropicJudgeClient())

result = evaluation.run_experiment(
    data=[{"input": "capital of France?", "expected_output": "Paris"}],
    task=my_agent,
    evaluators=[correctness],
    name="v2",
)
```

- **`Correctness`**: si `output` es semánticamente equivalente a `expected_output`, sea cual sea la redacción (a diferencia de `exact_match`).
- **`Faithfulness`**: si cada afirmación de `output` está respaldada por un contexto fuente, sin hechos inventados. Necesita `metadata={"context": "..."}` en el elemento:
  ```python
  {
      "input": "When was it founded?",
      "expected_output": None,
      "metadata": {"context": "Founded in 1999."},
  }
  ```

Ambos son `Evaluator` normales (`Score(source="llm_judge")`), así que van en `evaluators=[...]` junto a `exact_match` y `contains`. Cada elemento hace una llamada real a un LLM, paralelizada del mismo modo que `max_workers` paraleliza `task`, así que los runs con juez cuestan dinero y tardan más.

## Evaluadores de agentes {#agent-evaluators}

Estos puntúan lo que tu agente **hizo**, no solo su respuesta. Llama a `memtrace.init_tracer()` (`initTracer()`) antes de `run_experiment`: los pasos salen de los spans trazados mientras se ejecuta cada elemento (integraciones con frameworks y `trace_step`), sin cambios en tu agente.

::: code-group

```python [Python]
data = [
    {
        "input": "Weather in Vigo?",
        "metadata": {"expected_tools": [{"name": "get_weather", "arguments": {"city": "Vigo"}}]},
    }
]

memtrace.init_tracer(service_name="my-agent")
evaluation.run_experiment(
    data=data,
    task=my_agent,
    name="agent-v1",
    evaluators=[
        evaluation.ToolCalls(),
        evaluation.NoToolLoops(max_repeats=3),
        evaluation.NoToolErrors(),
        evaluation.MaxSteps(10),
        evaluation.MaxLatency(seconds=5),
        evaluation.MaxTokens(2000),
    ],
)
```

```ts [TypeScript]
const evaluators = [
  evaluation.toolCalls(),
  evaluation.noToolLoops({ maxRepeats: 3 }),
  evaluation.noToolErrors,
  evaluation.maxSteps(10),
  evaluation.maxLatency({ seconds: 5 }),
  evaluation.maxTokens(2000),
];
```

:::

| Nombre de la puntuación | True cuando |
|---|---|
| `tool_calls` | se llamaron las herramientas de `metadata["expected_tools"]` (los elementos sin él no reciben puntuación) |
| `no_tool_loops` | ninguna herramienta se llamó más de `max_repeats` veces con los mismos argumentos |
| `no_tool_errors` | no falló ninguna llamada a herramienta |
| `max_steps` | hubo como mucho ese número de llamadas a herramientas y modelos |
| `max_latency` | la tarea tardó como mucho `seconds` |
| `max_tokens` | las llamadas a modelos usaron como mucho ese número de tokens, entrada más salida |

- Cada herramienta esperada es un nombre o `{"name", "arguments"}`. De forma predeterminada vale cualquier orden, se permiten llamadas adicionales y los argumentos que indiques deben estar entre los reales. `ordered=True` exige ese orden; `strict=True` no permite ninguna llamada ni argumento adicional.
- Sin tracer, solo `max_latency` da puntuación.
- Con `MEMTRACE_CAPTURE_CONTENT=false` no se registran los argumentos: esperar argumentos es entonces un error, y los bucles se detectan solo por el nombre de la herramienta.
- Tu propio evaluador puede declarar `trajectory` para recibir `duration_seconds` y `steps` (`kind`, `name`, `arguments`, `failed`, `tokens`).

## Tu propio criterio, relevancia y precisión del contexto {#your-own-criterion-relevance-and-context-precision}

::: code-group

```python [Python]
from memtrace import evaluation
from memtrace.adapters.outbound.llm.openai_client import OpenAIJudgeClient

client = OpenAIJudgeClient(model="llama3.1", base_url="http://localhost:11434/v1")
judges = evaluation.judges

evaluators = [
    judges.Criteria(name="polite", criteria="The answer is polite", client=client),
    judges.Criteria(name="clarity", criteria="It is understood at first read", scale=True, client=client),
    judges.Relevance(client=client),
    judges.ContextPrecision(client=client),
]
```

```ts [TypeScript]
const { judges } = evaluation;
const client = new judges.OpenAIJudgeClient({ model: "llama3.1", baseUrl: "http://localhost:11434/v1" });

const evaluators = [
  new judges.Criteria({ name: "polite", criteria: "The answer is polite", client }),
  new judges.Criteria({ name: "clarity", criteria: "It is understood at first read", scale: true, client }),
  new judges.Relevance({ client }),
  new judges.ContextPrecision({ client }),
];
```

:::

| Juez | Puntuación | Valor |
|---|---|---|
| `Criteria` | el `name` que le des | true / false, o de 0 a 1 con `scale` |
| `Relevance` | `relevance` | de 0 a 1: ¿responde la respuesta a la pregunta? |
| `ContextPrecision` | `context_precision` | de 0 a 1: fragmentos útiles / fragmentos recuperados |

- En una escala el juez responde de 1 a 5, que se almacena como `(n - 1) / 4`: un 4 es `0.75`, con `4/5` en el comentario.
- `ContextPrecision` lee los fragmentos que devolvió tu retriever, como las [métricas de recuperación](#retrieval-metrics-recall-k-mrr), pero no necesita etiquetas. Su texto se envía a tu modelo juez. Los elementos sin fragmentos recuperados no reciben puntuación.
- `OpenAIJudgeClient` funciona con cualquier servidor compatible con OpenAI; `model` es obligatorio. Lee `OPENAI_API_KEY` y `OPENAI_BASE_URL`, y la key solo es obligatoria para el propio OpenAI.

### Qué juez produjo una puntuación {#which-judge-produced-a-score}

Cada puntuación de un juez registra el modelo (`judge_model`) y una huella corta de la rúbrica (`judge_prompt_hash`: el system prompt más la plantilla del prompt, no el texto de cada elemento). El modelo sale de `Correctness(client=..., model="...")` o, si no pasas ninguno, del atributo `model` del cliente. Un `LLMClient` propio sin él deja `judge_model` vacío.

Si el cliente devuelve `memtrace.evaluation.judges.LLMReply(text, model=...)` en lugar de una cadena sin más, lo que se registra es el modelo que este notifica. Así, un cambio de modelo del lado del proveedor también aparece como un cambio de juez.

Cambiar el modelo o editar el prompt de un juez cambia el hash, así que puedes saber qué runs son comparables.

`AnthropicJudgeClient` es un cliente predeterminado y opcional. Para usar otro proveedor, escribe el tuyo creando una subclase de `evaluation.LLMClient` e implementando `complete(*, system, prompt, model=None) -> str`.
