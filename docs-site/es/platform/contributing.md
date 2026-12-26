# Contribuir

MemTrace está abierto a contribuciones: código, documentación, ejemplos e informes de errores. La guía completa es [CONTRIBUTING.md](https://github.com/martia-es/memtrace/blob/main/CONTRIBUTING.md) en el repositorio. Esta página es la versión corta.

## Por dónde empezar {#where-to-start}

Abre las issues etiquetadas como [`good first issue`](https://github.com/martia-es/memtrace/labels/good%20first%20issue). Cada una dice qué cambiar, qué ficheros están implicados y cuándo está terminada. Comenta en la issue antes de empezar.

## La regla: empieza con la skill `task` {#the-rule-start-with-the-task-skill}

Antes de modificar cualquier fichero debes usar la skill `task` de Claude Code. Es obligatorio, también para cambios pequeños. El flujo es:

1. `/task <what you want>` define el cambio en un fichero de tarea dentro de `tasks/`: petición, respuestas, ficheros y criterios de aceptación.
2. Lo apruebas con `/approve <id>`. No se edita nada antes de eso.
3. El asistente lo construye y registra la evidencia de cada criterio.
4. Confirmas sus supuestos con `/confirm <id>`.
5. Un maintainer lo acepta en tu pull request.

Haz commit del fichero de tarea en tu pull request: sin él, el cambio no se fusiona.

## Antes de abrir la pull request {#before-you-open-the-pull-request}

- Trabaja en un git worktree y usa Conventional Commits (`feat(api): …`, `fix(sdk): …`, `docs(readme): …`).
- Ejecuta las pruebas de la carpeta que hayas cambiado. Los comandos están en la guía.
- Actualiza esta documentación si un usuario puede notar el cambio.

## Informar de problemas {#reporting-problems}

- Errores e ideas: abre una issue con la plantilla.
- Problemas de seguridad: **no** abras una issue pública. Usa **Report a vulnerability** en la pestaña Security del repositorio ([política](https://github.com/martia-es/memtrace/blob/main/SECURITY.md)).
