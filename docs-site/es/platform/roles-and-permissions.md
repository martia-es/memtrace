# Roles y permisos

Referencia técnica de cómo decide MemTrace quién puede hacer qué. Para el día a día (invitar personas, API keys) consulta [Organizaciones y roles](./access-control).

El código nunca pregunta "¿es esta persona administradora?". Pregunta "¿tiene esta persona el permiso `queue:curate`?". Cada rol es un conjunto de permisos guardado en la base de datos (`roles` y `role_permissions`), así que añadir un perfil significa añadir filas. Las tablas están en el [Modelo de datos](./data-model).

## Cómo se decide una petición {#how-a-request-is-decided}

En cada petición, MemTrace une los permisos del rol de organización de la persona y de su rol de experimento. Si el permiso que necesita la acción está en esa unión, sigue adelante; si no, la respuesta es `403`.

1. **Persona.** Inicia sesión con Google o Microsoft. Su cuenta es `users`.
2. **Rol de organización** (`org_memberships`) **+ rol de experimento** (`experiment_memberships`). Hoy el rol de organización es `org_admin`; los roles de experimento son `technical` y `business`. El rol de organización se aplica a todos los experimentos de esa organización; el de experimento, solo a ese experimento.
3. **Permisos efectivos.** La unión de los permisos de ambos roles (`role_permissions`).
4. **¿Está el que hace falta?** Sí: la acción sigue adelante. No: `403 Missing permission`.

## Los tres roles integrados {#the-three-built-in-roles}

| Rol | Nivel | En una línea |
|---|---|---|
| `org_admin` | Organización | Gestiona personas, experimentos y keys. **No lee datos.** |
| `technical` | Experimento | El perfil que da forma a la revisión y la evaluación: todo el dashboard incluido el trace técnico, colas, rúbricas, datasets y curación, además de su propia API key. |
| `business` | Experimento | Las personas que saben qué debe responder el agente: todo el dashboard en solo lectura (métricas, costes, evaluaciones automáticas), los traces solo como conversación, y etiquetado en las colas en las que son revisores. |

## Matriz de permisos {#permission-matrix}

Haz clic en un permiso para ver qué desbloquea, o en el nombre de un rol para resaltar su columna.

<ClientOnly>
  <PermissionMatrix />
</ClientOnly>

## Simulador {#simulator}

Elige el rol de organización y el rol de experimento de una persona para ver qué puede hacer.

<ClientOnly>
  <PermissionSimulator />
</ClientOnly>

## Roles que vienen del proveedor de identidad {#roles-that-come-from-the-identity-provider}

Si una empresa gestiona quién hace qué en Entra ID, Okta o SailPoint, MemTrace puede seguirlo en lugar de invitar a las personas una a una. Hay dos puntos de entrada, que pueden convivir; ambos terminan en la misma reconciliación. Un `org_admin` lo configura en **Admin → organization → Identity**.

| | Grupos del token (al iniciar sesión) | SCIM 2.0 (tiempo real) |
|---|---|---|
| Cómo | El token de inicio de sesión lleva los grupos de la persona (claim `groups` por defecto). `external_mappings` dice qué grupo da qué rol. | El proveedor usa un token (`scim_tokens`) contra `/api/scim/v2`, crea o desactiva personas (`scim_users`) y envía grupos (`scim_groups`). |
| Cuándo se aplica | En el siguiente inicio de sesión | Al instante. Una persona desaprovisionada pierde el acceso sin necesidad de iniciar sesión |
| Detalle | El nombre del claim se configura por organización | El `userName` de SCIM debe ser el email con el que la persona inicia sesión |

Ambos dejan las membresías externas de la persona exactamente como dicen las asignaciones. Cada membresía lleva un `source`: `manual`, `oidc` o `scim`, y cada origen solo toca las suyas.

Reglas de seguridad:

- **Manda lo manual.** Una membresía asignada a mano nunca se sobrescribe ni se elimina.
- **Sin grupos, no hay cambios.** Si el token no trae el claim de grupos (Google, o Entra cuando una persona está en demasiados grupos), no se elimina nada. Una lista *vacía* sí quita el acceso.
- **Gana el más fuerte.** Si dos grupos dan roles distintos en el mismo experimento, se queda el que tiene más permisos.
- **Nunca sin administrador.** El último `org_admin` de una organización nunca se elimina.
- **Un fallo no bloquea.** Si la reconciliación falla, se registra en el log y la persona puede seguir iniciando sesión con el acceso que ya tenía.
- **Solo nuestros roles.** El cliente asigna grupos a roles, nunca a permisos individuales. El catálogo de permisos es interno.

::: warning Aún no disponible
Inicio de sesión con un proveedor propio por organización (issuer y client secret propios), y lectura de los grupos de Entra a través de Microsoft Graph cuando el token los omite.
:::

## Preguntas frecuentes {#frequently-asked-questions}

### ¿Por qué el `org_admin` no puede ver traces? {#why-can-t-the-org-admin-see-traces}

Separación de funciones: quien invita a personas y gestiona keys no tiene por qué leer datos. Quien además trabaja en un experimento necesita allí su propio rol. Cuando creas un experimento se te añade a él como `technical`.

### ¿Qué ve exactamente un perfil `business`? {#what-exactly-does-a-business-profile-see}

Todo el dashboard en solo lectura (métricas, costes, evaluaciones automáticas) y los traces como conversación, nunca el árbol de spans. Etiqueta en las colas en las que es revisor, pero no crea colas, no ve las respuestas de otros revisores y no promociona nada a un dataset.

### ¿Ocultar el trace técnico a `business` es una frontera de seguridad? {#is-hiding-the-technical-trace-from-business-a-security-boundary}

Solo en parte. La API bloquea el endpoint `spans` y el árbol de la conversación, pero la vista de conversación se construye a partir del detalle del trace, que sigue llevando los spans. Para un perfil `business`, ocultar el árbol es una regla de la interfaz. Cerrarlo del todo necesita un endpoint solo de conversación.

### ¿Quién puede ser revisor de una cola? {#who-can-be-a-reviewer-of-a-queue}

Solo los miembros del experimento con el permiso `annotation:write`. Un `org_admin` sin rol de trabajo no aparece como candidato.

### ¿Cómo añado un rol nuevo? {#how-do-i-add-a-new-role}

Inserta filas en `roles` y `role_permissions` y asígnalo. No hace falta cambiar ninguna ruta. Si el rol necesita una capacidad que no existe, añade un permiso nuevo al catálogo, que es lo único que conoce el código.

### ¿Qué pasa con `org:manage` y `experiment:create`? {#what-about-org-manage-and-experiment-create}

Están en el catálogo y en el rol `org_admin`, pero hoy las rutas de organización los comprueban preguntando si la persona es `org_admin`, lo cual es equivalente mientras ese sea el único rol de organización. Cuando haya más, comprobarán el permiso.
