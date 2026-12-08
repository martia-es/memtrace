---
name: tarea
description: Úsala ANTES de modificar cualquier archivo de este repo. Define la petición como tarea en tasks/, pide aprobación y registra decisiones y evidencias.
---

# Método de tareas

`definicion` → `en_progreso` → `verificacion` → `hecha`

Los hooks hacen cumplir las reglas: sin tarea aprobada no se edita nada.

## 1. Definir
Crea `tasks/T-AAAAMMDD-nombre-corto.md` en el worktree donde vayas a trabajar.
Pregunta lo que no esté claro antes de pedir aprobación. Sin secretos ni datos personales.

```markdown
---
id: T-AAAAMMDD-nombre-corto
estado: definicion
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

## Historial
```

Después, resume la tarea y pide a la persona que escriba `/aprobar <id>`. No sigas sin ello.

## 2. Construir
Toca solo los `archivos` de la tarea. Si necesitas otro (o cambia la petición o un criterio),
actualiza la tarea y pide `/aprobar <id>` de nuevo. Anota las decisiones según surjan.

## 3. Verificar
Marca cada criterio con su prueba real: `- [x] Criterio | evidencia: comando y resultado`.
No marques nada que no hayas ejecutado. Cambia `estado: verificacion`, incluye la tarea en el
commit y pide `/aceptar <id>` o `/rechazar <id> motivo`. Tras aceptar, commitea la tarea.
