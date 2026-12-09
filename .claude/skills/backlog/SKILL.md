---
name: backlog
description: Convierte la fase actual de docs/roadmap.md en fichas de tarea para el kanban. Úsala cuando la persona pida planificar el roadmap o crear las tareas.
argument-hint: <fase del roadmap>
---

# Del roadmap al kanban

1. Lee `docs/roadmap.md` y `tasks/KANBAN.md`. Fase: `$ARGUMENTS`; si no se indica, pregúntala.
2. Si la fase no dice con claridad qué se quiere, pregunta. El alcance lo define la persona.
3. Compara con el código: no crees tareas de lo que ya existe ni de lo que ya tiene ficha.
4. Crea una ficha por tarea (formato en la skill `task`), en `estado: definicion`, solo de esa
   fase. Cada una debe caber en una sesión y poder probarse sola. Indica `depende`.
5. Enseña la lista ordenada y espera a que la persona la revise antes de aprobar ninguna.
