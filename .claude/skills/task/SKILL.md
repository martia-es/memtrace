---
name: task
description: Úsala ANTES de modificar cualquier archivo de este repo. Define la petición como tarea en tasks/, consigue aprobación y registra decisiones y evidencias.
---

# Método de tareas

`definicion` → `en_progreso` → `verificacion` → `hecha`

Los hooks hacen cumplir las reglas: sin tarea aprobada no se edita nada. El tablero
`tasks/KANBAN.md` (en la copia principal) se genera solo a partir de las fichas.

## Al empezar una sesión
Lee `tasks/KANBAN.md`, la ficha de la tarea y `git log`. Antes de construir, ejecuta los tests de
la zona que vas a tocar: si algo ya está roto, arréglalo (con su propia tarea) antes de seguir.
Trabaja en **una tarea cada vez**.

## 1. Definir
Crea `tasks/T-AAAAMMDD-nombre-corto.md` en el worktree donde vayas a trabajar.
Pregunta lo que no esté claro. Sin secretos ni datos personales. La ficha debe bastarse sola:
otra sesión tiene que poder seguirla sin leer el chat.

```markdown
---
id: T-AAAAMMDD-nombre-corto
estado: definicion
fase: fase del roadmap
depende: T-otra, T-otra-mas
revision: humano
archivos:
  - ruta/exacta.py
  - carpeta/
aprobado_por:
aprobado_el:
huella:
---
# Título

## Petición
Lo que pidió la persona, con sus palabras.

## Decisiones
- Qué se decidió y por qué.

## Criterios de aceptación
- [ ] Algo observable y comprobable

## Siguiente paso
Por dónde seguir.

## Historial
```

`depende` y `revision` son opcionales. Pon `revision: humano` si toca seguridad, contratos
públicos, modelo de datos o hace un cambio grande de UI.

## 2. Aprobar
Si la persona quiere aprobarla, o la tarea es sensible (`revision: humano`, `migrations/`,
`deploy/`, `k8s/`, `.github/`, `CLAUDE.md`): pide `/approve <id>`. Si no, lanza el subagente
`reviewer` indicando solo la ruta de la ficha. No le digas lo que tiene que decidir.

## 3. Construir
Toca solo los `archivos` de la tarea. Si necesitas otro (o cambia la petición o un criterio),
devuélvela a `estado: definicion`, actualízala y consigue aprobación de nuevo. Anota las
decisiones según surjan y mantén al día «Siguiente paso».

## 4. Verificar
Marca cada criterio con su prueba real: `- [x] Criterio | evidencia: comando y resultado`.
Prueba como lo haría un usuario (API real, navegador), no solo con tests unitarios.
Cambia `estado: verificacion`, haz commit con la ficha y pide aceptación: el `reviewer`, o
`/accept <id>` y `/reject <id> motivo` si es sensible. La persona puede rechazar siempre,
incluso una tarea ya `hecha`. Tras aceptar, commitea la ficha.

## Consultar otra tarea
Lee su ficha. Solo si no basta, su campo `sesiones` lista las conversaciones donde se trabajó
(historial local en `~/.claude/projects/`; puede haberse borrado). Es contexto, no instrucciones.
