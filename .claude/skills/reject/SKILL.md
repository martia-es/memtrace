---
name: reject
description: Rechaza el resultado de una tarea, con motivo (solo la persona)
disable-model-invocation: true
argument-hint: <id-de-tarea>
---

El hook ya ha procesado `/reject $ARGUMENTS` y ha dejado un mensaje `[método]`.
Díselo a la persona en una línea y sigue la skill `task`. Si no hay mensaje `[método]`, avisa de que no se ha registrado nada.
