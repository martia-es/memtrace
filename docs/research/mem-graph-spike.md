# Spike de Mem: grafo de conversaciones (noviembre 2026)

Experimento aparcado. El código está en [spikes/mem-graph](../../spikes/mem-graph/README.md), incluida la repetición de conversaciones con y sin lección (`replay.py`, `replay_app.py`), guardada sin volver a ejecutarla. Los datos y resultados no se conservaron.

**Pregunta**: ¿se pueden construir, solo con los spans de MemTrace, un grafo (episodio, pasos, herramientas, entidades, intención, señales) y encontrar en él patrones que expliquen los fallos de un agente?

**Datos**: 190 trazas (160 conversaciones) generadas contra una copia del weather assistant.

## Qué se construyó

1. Estructura leída de los spans (pasos, herramientas, argumentos, errores), sin LLM.
2. Un LLM lee cada mensaje (qué pide y qué nombra) y agrupa las peticiones en 5-10 categorías.
3. Señales genéricas: responde sin consultar, la consulta da error, repite la consulta, usa un dato que el usuario no dio, etc.
4. Un juez de resultado con dos modelos (solo vale si coinciden) y minería de patrones que separan fallos de éxitos (test de Fisher con Benjamini-Hochberg y validación en la mitad de las sesiones).
5. Un visor HTML.

## Lo que se vio

- El grafo sale solo, sin nada escrito a mano para el agente: 10 categorías de petición, 45 entidades y 3 herramientas.
- Agrupar las peticiones fue lo más delicado. Funcionó que un LLM viera a la vez las ~43 plantillas; agrupar por embeddings mezclaba o colapsaba categorías. Dos modelos coinciden solo de forma moderada (ARI 0,57).
- Las señales son pistas, no veredictos: casi todas las 41 «responde sin consultar» eran correctas.
- Las peticiones bloqueadas por seguridad hay que dejarlas fuera del veredicto: forman un patrón de fallo trivial.
- Sin un juez no se detecta que se ignora algo pedido (p. ej. la unidad).
- **Sin medir**: se preparó la validación del juez contra etiquetas humanas, pero no quedó ningún resultado guardado. No se sabe cuánto fiarse de sus veredictos ni de los patrones que salen de ellos.

Relacionado: [ADR-100](../adrs/storage/adr-100-arcadedb-knowledge-store.md) (almacén de grafo, aplazado) y M15 del [backlog](../backlog.md).
