# Organizaciones y roles

MemTrace es multi-tenant. Una **organización** contiene cualquier número de **experimentos**; un experimento son los traces y el dashboard de un agente.

## Dónde se gestiona {#where-to-manage-it}

Todo lo que aparece en esta página está en **Settings**, al final de la barra lateral. Se abre como una ventana sobre la página en la que estás, con las secciones agrupadas a la izquierda y la seleccionada a la derecha. El selector de arriba elige qué estás configurando: una **organización** (Experiments, Members, Approvals, Risk & retention, Data protection, Partners, Identity, Appearance) o uno de sus **experimentos** (Connect, API keys, Members, Score configs, Approvals, Export). El mismo selector tiene **New organization**, **Clients** y **All members**. La dirección de la ventana conserva la sección en la que estás (`?settings=…`), así que puedes enviar un enlace a ella; la cruz la cierra y te deja donde estabas.

## Roles {#roles}

| Rol | Nivel | Puede |
|---|---|---|
| `org_admin` | Organización | Crea experimentos, invita a personas (como `org_admin` o a un experimento con un rol), ve y revoca todas las claves de API, decide cuánto tiempo se guardan los traces y lee el registro de auditoría (consulta [Protección de datos](/es/platform/data-protection)). **No lee traces ni el dashboard**: para trabajar en un experimento necesita además un rol `technical` o `business` en él. Quien crea un experimento se añade a él como `technical` |
| `technical` | Experimento | Todo el dashboard, incluido el trace técnico, más todo lo que da forma a la revisión: crear [colas](/es/platform/annotations#review-queues), gestionar rúbricas (score configs), ver las respuestas de todos los revisores, resolver desacuerdos, construir datasets y crear su propia clave de API |
| `business` | Experimento | Todo el dashboard en modo solo lectura (métricas, costes, evaluaciones automáticas), con las conversaciones mostradas como un chat y nunca como el trace técnico a nivel de span. Anota traces y revisa las colas que tiene asignadas |

Lo que puede hacer cada rol es un conjunto de **permisos** almacenados como datos, no escritos en el código, así que más adelante se pueden añadir otros roles. Consulta [Roles y permisos](./roles-and-permissions) para ver la matriz completa y un simulador.

Tus permisos efectivos en un experimento son la unión de tu rol en la organización y tu rol en el experimento.

## Primeros pasos {#getting-started}

1. Inicia sesión con Google, Microsoft o tu propio [proveedor OIDC](#who-can-sign-in). No hay contraseñas; el primer inicio de sesión crea tu cuenta.
2. Cualquier usuario que haya iniciado sesión puede crear una organización y pasa a ser su primer `org_admin`.
3. Un `org_admin` crea experimentos dentro de ella.

## Invitar a personas {#inviting-people}

Invita por email, aunque la persona nunca haya iniciado sesión. Si ya tiene cuenta, el rol se aplica de inmediato (`201`); si no, la invitación queda pendiente (`202`), se envía un email y el rol se aplica en su primer inicio de sesión.

```bash
# As org_admin of an organization
curl -X POST $API/api/v1/organizations/{organizationId}/members \
  -H "Content-Type: application/json" \
  -d '{"email": "new.person@company.com"}'

# As org_admin, into an experiment (role: technical or business)
curl -X POST $API/api/v1/experiments/{experimentId}/members \
  -H "Content-Type: application/json" \
  -d '{"email": "new.person@company.com", "role": "business"}'
```

## Quién puede iniciar sesión {#who-can-sign-in}

Por defecto, cualquiera con una cuenta de Google (o una cuenta en tu tenant de Microsoft) puede iniciar sesión y crear su propia organización. En tu propia instalación, restríngelo:

```bash
AUTH_ALLOWED_DOMAINS=company.com,subsidiary.com
```

Con la lista definida, solo entran esos dominios exactos, además de personas de fuera a las que haya dado acceso una organización que tenga un `org_admin` de uno de ellos: una invitación, un rol asignado a mano, acceso de partner o SCIM. Los emails que el proveedor marca como no verificados se rechazan. La comprobación se hace al iniciar sesión, así que las sesiones ya abiertas duran hasta que caducan.

Para iniciar sesión con Okta, Keycloak o cualquier otro proveedor de OpenID Connect, registra una aplicación con la URI de redirección `https://<your-host>/api/auth/callback/oidc` y define:

```bash
OIDC_ISSUER=https://sso.company.com/realms/main
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...
OIDC_NAME=Company SSO   # text of the button
```

LDAP y SAML no se admiten directamente: conéctalos a un broker como Keycloak y apunta MemTrace al broker. Para mapear grupos, el proveedor debe incluirlos en el token de ID. Un email que ya se haya usado con Google o Microsoft no puede cambiar a este proveedor.

## Tu proveedor de identidad (Entra ID, Okta, SailPoint) {#your-identity-provider-entra-id-okta-sailpoint}

Si tu empresa gestiona quién puede hacer qué en su proveedor de identidad, MemTrace puede seguirlo en lugar de que invites a las personas una a una. Un `org_admin` lo configura en **Settings → tu organización → Identity**. La pantalla tiene dos pestañas: **Group roles** y **Automatic sync (SCIM)**. Hay dos formas, que se pueden usar a la vez:

- **Roles por grupo.** Usa los grupos que ya tienes en tu proveedor; no creas grupos en MemTrace. Para cada asignación, pega el ID del grupo (en Microsoft Entra ID es el **Object ID** del grupo: centro de administración de Entra → Groups → el grupo → Overview), elige dónde se aplica y qué rol da: `technical` o `business` en un experimento, u `org_admin` para toda la organización. El formulario describe cada rol y muestra una vista previa del resultado antes de que lo añadas. En cada inicio de sesión, MemTrace lee los grupos del token y añade o quita esos roles. Entra ID envía el Object ID, no el nombre del grupo; Okta envía el nombre. El claim del token es `groups` por defecto; en *Advanced*, en esa pestaña, cámbialo a `roles` si usas app roles de Entra.
- **Aprovisionamiento SCIM (opcional).** Sin él, los cambios de rol se aplican en el siguiente inicio de sesión de cada persona. Para que sean inmediatos, crea un token y luego da a tu proveedor la URL base que aparece en esa pestaña (`https://<your-host>/api/scim/v2`) y el token. El proveedor crea y desactiva personas y envía la pertenencia a grupos. Una persona desactivada pierde **al momento** los roles que obtuvo de los grupos, sin esperar a su siguiente inicio de sesión. La pestaña te avisa si la URL base es local o no es HTTPS, porque tu proveedor no puede alcanzarla. El `userName` de SCIM debe ser el email con el que la persona inicia sesión; quien aún no ha iniciado sesión recibe sus roles en el primer inicio.

Reglas que mantienen esto seguro:

- Los roles que asignas a mano el proveedor nunca los cambia ni los quita. Los miembros cuyo rol viene del proveedor muestran la insignia **IdP**.
- Si un token de inicio de sesión no lleva ningún grupo (por ejemplo, Google, o Entra cuando una persona está en demasiados grupos), no cambia el acceso de nadie. Un token con una lista *vacía* sí elimina los roles que venían de grupos.
- Si dos grupos dan roles distintos en el mismo experimento, gana el que tiene más permisos.
- El proveedor nunca elimina al último `org_admin` de una organización.
- Hay un único conjunto de proveedores de inicio de sesión por instalación; todavía no es posible tener un proveedor distinto por organización.

## Trabajar con una consultora (acceso de partner) {#working-with-a-consultancy-partner-access}

Si una consultora gestiona tus agentes, dale **su propia organización** y mantén la tuya separada: por defecto no se comparte nada, y ser parte del personal de la consultora no da acceso a nada.

En el dashboard, un `org_admin` hace todo esto en **Settings › tu organización › Partners**, y las personas de la consultora encuentran a sus clientes (y el id de organización que hay que entregar) en **Clients**, en el selector de la parte superior de Settings. Los mismos pasos a través de la API:

1. La consultora te da el id de su organización. Como `org_admin` de tu organización, `POST /api/v1/organizations/{yourOrg}/partnerships` con `{ "partnerOrganizationId": "…" }`. Esto por sí solo no concede nada.
2. Nombra a cada persona: `POST …/partnerships/{partnershipId}/grants` con `{ "email": "ana@consulting.com", "role": "business", "experimentId": null }`. La persona debe pertenecer a la organización de la consultora. `experimentId: null` significa todos los experimentos de tu organización, incluidos los futuros; un id lo limita a ese experimento. El rol es un rol de experimento (`technical`, `business`…), nunca un rol de administrador. Un partner puede trabajar con tus traces, prompts y datasets, pero **nunca puede exportar tus datos**: `data:export` se quita de todos los roles concedidos a través de una relación de partner, incluso de `technical`.
3. Quita a una persona con `DELETE …/grants/{grantId}` o termina toda la relación con `DELETE …/partnerships/{partnershipId}`. Surte efecto en la siguiente petición.

Si la consultora quita a alguien de su organización, esa persona pierde de golpe el acceso a todos sus clientes, y volver a añadirla no lo restaura: tienes que concederlo otra vez. Las personas de la consultora ven los clientes que les han concedido acceso con `GET /api/v1/partner/clients` (solo nombres y roles, nunca datos de traces).

## Registro de auditoría {#audit-log}

Las acciones relevantes para la seguridad van al [registro de auditoría](/es/platform/data-protection#the-audit-log): las relaciones de partner y las concesiones que se crean o se revocan, y cada vez que alguien que solo tiene acceso por una concesión de consultora abre uno de tus experimentos (`partner.access`, como mucho una vez por persona y experimento cada cinco minutos). Como `org_admin`, léelo en **Settings › tu organización › Data protection › Audit log** o con `GET /api/v1/organizations/{id}/audit`.

## Aislamiento de datos entre experimentos {#data-isolation-between-experiments}

Cada experimento es su propio tenant. Sus traces, conversaciones, puntuaciones, anotaciones, votos y evidencias de prompts se guardan bajo el id del experimento y toda lectura se limita a él, así que dos organizaciones que usen el mismo `service.name` (o los mismos ids de trace o de conversación) no pueden ver los datos de la otra. Ahora `GET /api/v1/services` requiere una sesión y solo lista los servicios de los experimentos que puedes leer.

Si actualizas una instalación que ya tiene datos, ejecuta una vez el Job `backfill-experiment-id` (en local: `kubectl -n memtrace delete job backfill-experiment-id --ignore-not-found && kubectl apply -k .`): asigna las filas anteriores a su experimento. Cuando dos organizaciones compartían un nombre de servicio, esas filas anteriores no se pueden atribuir, así que permanecen ocultas hasta que decidas a quién pertenecen (el log del job las lista).

## Acceso a la red y a la base de datos {#network-and-database-access}

Los traces llegan a ClickHouse solo a través del servicio de ingesta (`ingest`, con su propio deployment, separado de la Query API): el OpenTelemetry Collector acepta OTLP solo por HTTP, y solo desde él (un token compartido, más un conjunto de `NetworkPolicy` que deniegan por defecto en `k8s/05-network-policies.yaml`). Ya no es posible enviar traces directamente al collector, ni por gRPC, así que apunta tus agentes a `/api/v1/ingest` con una clave de API.

La plataforma se conecta a ClickHouse con usuarios separados: la API lee con un usuario de solo lectura, los datos de evaluación los escribe un usuario que solo puede insertar, y el collector solo puede escribir traces. `make netpol-check` te dice si el plugin de red de tu clúster aplica de verdad las políticas (puede que el de kind por defecto no lo haga).

## Claves de API de los agentes {#agent-api-keys}

Los agentes se autentican con una clave de API vinculada a un experimento, no con una cuenta de usuario. Un perfil `technical` crea sus propias claves, y un `org_admin` las ve y las revoca todas, en **Settings → tu experimento → API keys** (la sección **Connect** te guía en la configuración), o con `POST /api/v1/experiments/{experimentId}/api-keys`.

- Las claves tienen el aspecto `mtk_Ab3xY9...`. El texto en claro se muestra **una sola vez**; solo se guarda su hash.
- Una clave sirve para la ingesta OTLP y para los endpoints de evaluación de su propio experimento. No alcanza ningún otro experimento.
- Una clave no válida o revocada se rechaza con `401`. Revoca una clave con `DELETE /api/v1/experiments/{experimentId}/api-keys/{keyId}`. El servicio de ingesta recuerda una clave válida durante 30 segundos, así que una clave revocada puede seguir enviando traces como mucho durante ese tiempo. Si la base de datos de identidad no está disponible, sigue aceptando las claves que validó en los últimos 10 minutos y responde `503` (que los exportadores OTLP reintentan) al resto.
- La pasarela de ingesta comprueba que la clave es válida **y** que cada trace lleva el `service.name` del experimento de la clave: una petición con otro nombre, o sin ninguno, se rechaza con `403` y el mensaje indica qué nombre usar. Una vez aceptada, la pasarela **asigna el tenant de cada trace**: fija `service.name` y `memtrace.experiment_id` a partir del experimento de la clave, descartando cualquier cosa que el agente haya declarado, de modo que un trace nunca se puede escribir en otro experimento.

Cómo envía la clave el SDK se explica en [Autenticación](/es/library/authentication).
