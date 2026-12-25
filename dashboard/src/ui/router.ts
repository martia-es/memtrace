import { createRouter, createWebHistory, type RouteLocationNormalized } from "vue-router";
import { watch } from "vue";
import { getContainer } from "@/dependency-container";
import { locale, routeTitle } from "./i18n";
import { formatSettingsTarget } from "./composables/useSettingsModal";

const metricsPage = () => import("./pages/MetricsPage.vue");
const queuesPage = () => import("./pages/AnnotationQueuesPage.vue");

// enlaces guardados de cuando Overview tenía pestañas: /overview?tab=custom|offline
const LEGACY_TABS: Record<string, string> = { custom: "overview-reports", offline: "trends" };
function legacyOverviewTab(to: RouteLocationNormalized) {
  const name = LEGACY_TABS[String(to.query.tab)];
  if (!name) return true;
  const { tab: _tab, ...query } = to.query;
  return { name, params: to.params, query };
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/login", name: "login", component: () => import("./pages/LoginPage.vue"), meta: { title: "Login", bare: true, public: true } },
    // chat del asistente a pantalla completa, en su propia pestaña (ADR-063): requiere sesión pero no lleva sidebar
    { path: "/assistant", name: "assistant-fullscreen", component: () => import("./pages/AssistantFullscreenPage.vue"), meta: { title: "Assistant", bare: true } },
    // nunca se renderiza: beforeEach siempre la resuelve a /e/:id/overview o a /start
    { path: "/", name: "home", component: { render: () => null } },
    // pantalla de aterrizaje de quien aún no puede leer ningún experimento (p. ej. un org_admin recién creado): Settings se abre encima como modal (ADR-037)
    { path: "/start", name: "start", component: () => import("./pages/StartPage.vue"), meta: { title: "MemTrace" } },
    // catálogo de asistentes para gobernanza (ADR-053): de organización, no cuelga de :experimentId; el parámetro se llama :expId para que el guard de abajo no lo tome por el experimento activo
    { path: "/assistants", name: "assistants", component: () => import("./pages/AssistantsPage.vue"), meta: { title: "Assistants", section: "assistants" } },
    { path: "/assistants/:expId", name: "assistant", component: () => import("./pages/AssistantDetailPage.vue"), props: (route) => ({ experimentId: route.params.expId }), meta: { title: "Assistant", section: "assistants" } },
    { path: "/model-pricing", name: "model-pricing", component: () => import("./pages/ModelPricingPage.vue"), meta: { title: "Model pricing", section: "model-pricing" } },
    // informe imprimible de un incidente: sin barra lateral para que se imprima solo el documento
    { path: "/incident-report/:organizationId/:incidentId", name: "incident-report", component: () => import("./pages/IncidentReportPage.vue"), props: true, meta: { title: "Incident report", bare: true } },
    {
      path: "/e/:experimentId",
      children: [
        { path: "", redirect: (to) => ({ name: "overview", params: to.params }) },
        { path: "spans", redirect: (to) => ({ name: "conversations", params: to.params }) },
        { path: "conversations", name: "conversations", component: () => import("./pages/ConversationsPage.vue"), meta: { title: "Conversations", section: "conversations" } },
        { path: "sandboxes", name: "sandboxes", component: () => import("./pages/SandboxesPage.vue"), meta: { title: "Sandboxes", section: "sandboxes" } },
        // la antigua pantalla completa de una conversación es ahora el panel de Conversations: los enlaces guardados lo abren
        { path: "conversations/:conversationId", name: "conversation", redirect: (to) => ({ name: "conversations", params: { experimentId: to.params.experimentId }, query: { ...to.query, group: "conversation", open: to.params.conversationId as string } }) },
        // la página de traza ya no existe: el panel de Traces la muestra entera (los enlaces antiguos siguen valiendo)
        {
          path: "traces/:traceId",
          name: "trace",
          redirect: (to) => ({ name: "conversations", params: { experimentId: to.params.experimentId }, query: { ...to.query, group: "flat", open: to.params.traceId as string } }),
        },
        // Overview: una sola página con varias vistas; cada una tiene su URL y su entrada de submenú (ADR-059)
        { path: "overview", name: "overview", component: metricsPage, beforeEnter: legacyOverviewTab, meta: { title: "Overview", section: "overview", view: "summary" } },
        // enlaces guardados de la antigua vista «Compare agents»
        { path: "overview/compare", redirect: (to) => ({ name: "overview", params: to.params, query: to.query }) },
        // enlaces guardados de la antigua vista «Breakdown»: sus cifras están ahora en cada prompt
        { path: "overview/breakdown", redirect: (to) => ({ name: "prompts", params: to.params }) },
        // Learning (Mem fase 2): sustituye a Patterns; los enlaces guardados siguen valiendo
        { path: "learning", name: "learning", component: () => import("./pages/LearningPage.vue"), meta: { title: "Learning", section: "learning" } },
        { path: "learning/problems/:findingId", name: "learning-problem", component: () => import("./pages/LearningProblemPage.vue"), meta: { title: "Learning", section: "learning" } },
        { path: "learning/rules/:lessonId", name: "learning-rule", component: () => import("./pages/LessonPage.vue"), meta: { title: "Learning", section: "learning", timeRange: false } },
        { path: "overview/patterns", redirect: (to) => ({ name: "learning", params: to.params, query: to.query }) },
        // enlaces guardados de la antigua vista «Charts»: se crean y borran desde los informes
        { path: "overview/charts", redirect: (to) => ({ name: "overview-reports", params: to.params, query: to.query }) },
        { path: "overview/catalog", name: "overview-catalog", component: () => import("./pages/ChartCatalogPage.vue"), meta: { title: "Data catalog", section: "catalog" } },
        // seguridad del agente (ADR-103): detecciones en producción (Watch); los runs de red team se ven en Evaluations › Runs con el tipo «Red team»
        { path: "security", name: "security", component: () => import("./pages/AgentSecurityPage.vue"), meta: { title: "Security monitor", section: "security", timeRange: false } },
        // el registro de incidentes es una pestaña de Alerts: los enlaces de los correos y los guardados siguen valiendo
        { path: "incidents", name: "incidents", redirect: (to) => ({ name: "alerts", params: to.params, query: { ...to.query, tab: "incidents" } }) },
        { path: "alerts", name: "alerts", component: () => import("./pages/AlertsPage.vue"), meta: { title: "Alerts", section: "alerts", timeRange: false } },
        { path: "overview/reports", name: "overview-reports", component: metricsPage, meta: { title: "Reports", section: "reports", view: "reports" } },
        { path: "overview/reports/:reportId", name: "overview-report", component: metricsPage, meta: { title: "Report", section: "reports", view: "report" } },
        // antes "Metrics": se mantiene el path para enlaces guardados (ADR-048)
        { path: "metrics", redirect: (to) => ({ name: "overview", params: to.params, query: to.query }) },
        // Review: una sola pantalla de colas; el alcance y el estado son filtros en la URL (?scope=all, ?status=archived)
        { path: "annotation-queues", name: "annotation-queues", component: queuesPage, meta: { title: "Review", section: "review", timeRange: false } },
        // rutas anteriores (favoritos): redirigen a la pantalla única con el filtro equivalente
        { path: "annotation-queues/all", redirect: (to) => ({ name: "annotation-queues", params: to.params, query: { scope: "all" } }) },
        { path: "annotation-queues/archived", redirect: (to) => ({ name: "annotation-queues", params: to.params, query: { scope: "all", status: "archived" } }) },
        { path: "annotation-queues/:queueId", name: "annotation-queue", component: () => import("./pages/AnnotationQueuePage.vue"), props: true, meta: { title: "Review", section: "review", framed: true, timeRange: false } },
        { path: "annotation-queues/:queueId/review", name: "annotation-queue-review", component: () => import("./pages/AnnotationQueueReviewPage.vue"), props: true, meta: { title: "Review", section: "review", framed: true, timeRange: false } },
        // registro de prompts (ADR-067): versiones inmutables y tags por entorno
        { path: "prompts", name: "prompts", component: () => import("./pages/PromptsPage.vue"), meta: { title: "Prompts", section: "prompts", timeRange: false } },
        { path: "prompts/:promptId", name: "prompt", component: () => import("./pages/PromptDetailPage.vue"), props: true, meta: { title: "Prompt", section: "prompts", framed: true, timeRange: false } },
        { path: "datasets", name: "datasets", component: () => import("./pages/DatasetsPage.vue"), meta: { title: "Datasets", section: "datasets", timeRange: false } },
        { path: "datasets/:datasetId", name: "dataset", component: () => import("./pages/DatasetDetailPage.vue"), props: true, meta: { title: "Dataset", section: "datasets", framed: true, timeRange: false } },
        { path: "runs", name: "runs", component: () => import("./pages/RunsPage.vue"), meta: { title: "Runs", section: "runs", timeRange: false } },
        // antes la pestaña "Offline evals" de Overview (ADR-059)
        // enlaces guardados con ?compare=a,b (antes un modo dentro de Trends): ahora la comparación tiene su ruta
        { path: "evaluations/trends", name: "trends", component: () => import("./pages/TrendsPage.vue"), meta: { title: "Quality trends", section: "trends" }, beforeEnter: (to) => (to.query.compare ? { name: "trends-compare", params: to.params, query: { compare: to.query.compare } } : true) },
        { path: "evaluations/trends/compare", name: "trends-compare", component: () => import("./pages/TrendsComparePage.vue"), meta: { title: "Compare runs", section: "trends", timeRange: false } },
        { path: "datasets/:datasetId/runs/:runId", name: "dataset-run", component: () => import("./pages/DatasetRunDetailPage.vue"), props: true, meta: { title: "Run", section: "runs", framed: true, timeRange: false } },
      ],
    },
    { path: "/:pathMatch(.*)*", redirect: { name: "home" } },
  ],
});

const setDocumentTitle = (meta: Record<string | symbol, unknown>) => {
  document.title = `${routeTitle(meta.title)} · MemTrace`;
};
router.afterEach((to) => setDocumentTitle(to.meta));
watch(locale, () => setDocumentTitle(router.currentRoute.value.meta));

// Sesión + scoping por experimento (ADR-013): sin sesión -> /login; con experimentId en la ruta -> se
// fija en el TraceApi compartido antes de que las páginas disparen ninguna petición.
const LAST_EXPERIMENT_KEY = "memtrace:lastExperimentId";
let sessionChecked = false;
router.beforeEach(async (to) => {
  const { identityApi, traceApi } = getContainer();

  if (!to.meta.public) {
    if (!sessionChecked) {
      const me = await identityApi.getMe();
      sessionChecked = true;
      if (!me) return { name: "login" };
    }
  }

  // landing tras login: entra directo al último experimento usado (o al primero disponible),
  // y si el usuario no tiene ninguno todavía, a la gestión de experimentos para crear uno.
  if (to.name === "home") {
    const experiments = await identityApi.listExperiments();
    const lastId = localStorage.getItem(LAST_EXPERIMENT_KEY);
    // solo experimentos que puede leer: un org_admin sin rol de trabajo aterriza en /start con Settings abierto en su organización (ADR-052)
    const readable = experiments.filter((e) => e.permissions.includes("experiment:read"));
    const target = readable.find((e) => e.id === lastId) ?? readable[0];
    if (!target) {
      const [organization] = await identityApi.listOrganizations();
      const settings = to.query.settings ?? (organization ? formatSettingsTarget({ scope: "org", id: organization.id }) : formatSettingsTarget({ scope: "members" }));
      return { name: "start", query: { ...to.query, settings } };
    }
    // un enlace directo `/?settings=…` conserva el modal que pedía
    return { name: "overview", params: { experimentId: target.id }, query: to.query };
  }

  const experimentId = to.params.experimentId;
  if (typeof experimentId === "string") {
    traceApi.setExperimentId(experimentId);
    localStorage.setItem(LAST_EXPERIMENT_KEY, experimentId);
  }

  return true;
});
