# Arquitectura

```
WRITE   agent + SDK ──OTLP──► Collector ──batch──► ClickHouse
READ    Dashboard ◄──HTTP/JSON──► Query API ──────► ClickHouse
                                       └──────────► PostgreSQL (identity)
```

Cada pieza expone un contrato estable a sus vecinas y oculta su propia tecnología:

- El **SDK nunca conoce el almacén.** Solo habla OTLP, el estándar de OpenTelemetry.
- El **dashboard nunca conoce el almacén.** Solo habla el contrato HTTP/JSON de la Query API.
- **La escritura y la lectura son procesos separados**, porque sus perfiles de carga son distintos: la ingesta es continua, las consultas son bajo demanda.
- La **Query API tiene todo el conocimiento del almacenamiento** (SQL, reconstrucción de la jerarquía). Cambiar el almacén analítico significa reescribirla por dentro, no cambiar el contrato.
- **La identidad vive en PostgreSQL**, separada de ClickHouse: los usuarios y los roles son datos transaccionales, los traces son analítica de gran volumen.

## Dónde se guardan los datos {#where-data-is-stored}

| Almacén | Qué contiene | ¿Datos personales de tus agentes? |
|---|---|---|
| ClickHouse | Traces, puntuaciones automáticas, anotaciones humanas y los resultados por elemento de las ejecuciones de evaluación | **Sí**, si la captura de contenido está activada. Anonimiza en el SDK ([Anonimizar datos personales](/es/library/pii)); el Collector también enmascara los datos personales de formato fijo antes de almacenarlos ([Protección de datos](/es/platform/data-protection)) |
| PostgreSQL | Usuarios, organizaciones, roles, claves de API con hash, datasets y sus versiones, score configs, colas de revisión | Los elementos de dataset duran mucho y los escriben personas, así que deja también los datos personales fuera de ellos |

Retención: los traces se guardan durante el periodo del nivel de riesgo de su agente, 30 días por defecto y al menos 180 para los agentes de alto riesgo y sin clasificar ([Protección de datos](/es/platform/data-protection#how-long-traces-are-kept)), y el texto de los elementos de las ejecuciones de evaluación durante 180 días. Los detalles están en [Datasets y evaluaciones offline](/es/platform/evaluation#retention).

Los atributos de los traces siguen las [convenciones semánticas GenAI](https://opentelemetry.io/docs/specs/semconv/gen-ai/) de OpenTelemetry, así que los traces de otras librerías que emitan atributos `gen_ai.*` también funcionan.
