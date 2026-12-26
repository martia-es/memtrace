import { defineConfig } from "vitepress";

// Base path: "/" (Docker/nginx, custom domain) or "/memtrace/" (GitHub Pages project site).
const base = process.env.DOCS_BASE ?? "/";
const hostname = process.env.DOCS_HOSTNAME ?? "https://docs.memtraces.ai";

export default defineConfig({
  base,
  title: "MemTrace Docs",
  description: "Observability and learning for AI agents: the Python library and the MemTrace platform.",
  cleanUrls: true,
  markdown: { theme: { light: "github-dark", dark: "github-dark" } },
  sitemap: { hostname },
  locales: {
    root: { label: "English", lang: "en" },
    es: {
      label: "Español",
      lang: "es",
      description: "Observabilidad y aprendizaje para agentes de IA: la librería de Python y la plataforma MemTrace.",
      themeConfig: {
        nav: [
          { text: "Librería", link: "/es/library/", activeMatch: "/es/library/" },
          { text: "Plataforma", link: "/es/platform/", activeMatch: "/es/platform/" },
        ],
        sidebar: {
          "/es/library/": [
            {
              text: "Librería",
              items: [
                { text: "Visión general", link: "/es/library/" },
                { text: "Instalación", link: "/es/library/installation" },
                { text: "Inicio rápido", link: "/es/library/quickstart" },
                { text: "Trazar pasos", link: "/es/library/tracing" },
                { text: "Conversaciones", link: "/es/library/conversations" },
                { text: "Usuarios", link: "/es/library/users" },
                { text: "Integraciones", link: "/es/library/integrations" },
                { text: "Usa tu propio backend", link: "/es/library/bring-your-own-backend" },
                { text: "Configuración", link: "/es/library/configuration" },
                { text: "Datos personales (PII)", link: "/es/library/pii" },
                { text: "Seguridad de agentes", link: "/es/library/security" },
                { text: "Evaluación offline", link: "/es/library/evaluation" },
                { text: "Feedback de usuarios", link: "/es/library/feedback" },
                { text: "Prompts", link: "/es/library/prompts" },
                { text: "Mem: lecciones y correcciones", link: "/es/library/mem" },
                { text: "Autenticación", link: "/es/library/authentication" },
                { text: "Solución de problemas", link: "/es/library/troubleshooting" },
              ],
            },
          ],
          "/es/platform/": [
            {
              text: "Plataforma",
              items: [
                { text: "Visión general", link: "/es/platform/" },
                { text: "Ejecutarla en local", link: "/es/platform/getting-started" },
                { text: "Ciclo de mejora", link: "/es/platform/improvement-cycle" },
                { text: "Dashboard", link: "/es/platform/dashboard" },
                { text: "Alertas y presupuestos", link: "/es/platform/alerts" },
                { text: "Incidentes graves", link: "/es/platform/incidents" },
                { text: "Seguridad de agentes", link: "/es/platform/agent-security" },
                { text: "Precios y calidad de modelos", link: "/es/platform/model-pricing" },
                { text: "Datasets y evaluaciones offline", link: "/es/platform/evaluation" },
                { text: "Anotaciones y revisión", link: "/es/platform/annotations" },
                { text: "Prompts", link: "/es/platform/prompts" },
                { text: "Organizaciones y roles", link: "/es/platform/access-control" },
                { text: "Protección de datos", link: "/es/platform/data-protection" },
                { text: "Catálogo de asistentes", link: "/es/platform/assistants" },
                { text: "Configurar despliegues", link: "/es/platform/deploy-setup" },
                { text: "Desplegar con GitLab", link: "/es/platform/deploy-gitlab" },
                { text: "Operación", link: "/es/platform/operations" },
                { text: "Claude Code (MCP)", link: "/es/platform/mcp" },
                { text: "API de consulta", link: "/es/platform/api" },
                { text: "Arquitectura", link: "/es/platform/architecture" },
                { text: "Contribuir", link: "/es/platform/contributing" },
              ],
            },
            {
              text: "Referencia técnica",
              items: [
                { text: "Modelo de datos", link: "/es/platform/data-model" },
                { text: "Roles y permisos", link: "/es/platform/roles-and-permissions" },
              ],
            },
          ],
        },
        outlineTitle: "En esta página",
        docFooter: { prev: "Anterior", next: "Siguiente" },
        returnToTopLabel: "Volver arriba",
        sidebarMenuLabel: "Menú",
        darkModeSwitchLabel: "Apariencia",
        langMenuLabel: "Cambiar idioma",
      },
    },
  },
  themeConfig: {
    nav: [
      { text: "Library", link: "/library/", activeMatch: "/library/" },
      { text: "Platform", link: "/platform/", activeMatch: "/platform/" },
    ],
    sidebar: {
      "/library/": [
        {
          text: "Library",
          items: [
            { text: "Overview", link: "/library/" },
            { text: "Installation", link: "/library/installation" },
            { text: "Quickstart", link: "/library/quickstart" },
            { text: "Tracing steps", link: "/library/tracing" },
            { text: "Conversations", link: "/library/conversations" },
            { text: "Users", link: "/library/users" },
            { text: "Integrations", link: "/library/integrations" },
            { text: "Bring your own backend", link: "/library/bring-your-own-backend" },
            { text: "Configuration", link: "/library/configuration" },
            { text: "Personal data (PII)", link: "/library/pii" },
            { text: "Agent security", link: "/library/security" },
            { text: "Offline evaluation", link: "/library/evaluation" },
            { text: "User feedback", link: "/library/feedback" },
            { text: "Prompts", link: "/library/prompts" },
            { text: "Mem: lessons and fixes", link: "/library/mem" },
            { text: "Authentication", link: "/library/authentication" },
            { text: "Troubleshooting", link: "/library/troubleshooting" },
          ],
        },
      ],
      "/platform/": [
        {
          text: "Platform",
          items: [
            { text: "Overview", link: "/platform/" },
            { text: "Run it locally", link: "/platform/getting-started" },
            { text: "Improvement cycle", link: "/platform/improvement-cycle" },
            { text: "Dashboard", link: "/platform/dashboard" },
            { text: "Alerts & budgets", link: "/platform/alerts" },
            { text: "Serious incidents", link: "/platform/incidents" },
            { text: "Agent security", link: "/platform/agent-security" },
            { text: "Model pricing & quality", link: "/platform/model-pricing" },
            { text: "Datasets & offline evals", link: "/platform/evaluation" },
            { text: "Annotations & review", link: "/platform/annotations" },
            { text: "Prompts", link: "/platform/prompts" },
            { text: "Organizations & roles", link: "/platform/access-control" },
            { text: "Data protection", link: "/platform/data-protection" },
            { text: "Assistants catalog", link: "/platform/assistants" },
            { text: "Set up deploys", link: "/platform/deploy-setup" },
            { text: "Deploy with GitLab", link: "/platform/deploy-gitlab" },
            { text: "Operations", link: "/platform/operations" },
            { text: "Claude Code (MCP)", link: "/platform/mcp" },
            { text: "Query API", link: "/platform/api" },
            { text: "Architecture", link: "/platform/architecture" },
            { text: "Contributing", link: "/platform/contributing" },
          ],
        },
        {
          text: "Technical reference",
          items: [
            { text: "Data model", link: "/platform/data-model" },
            { text: "Roles & permissions", link: "/platform/roles-and-permissions" },
          ],
        },
      ],
    },
    search: {
      provider: "local",
      options: {
        locales: {
          es: {
            translations: {
              button: { buttonText: "Buscar", buttonAriaLabel: "Buscar" },
              modal: {
                displayDetails: "Mostrar detalles",
                resetButtonTitle: "Borrar búsqueda",
                backButtonTitle: "Cerrar búsqueda",
                noResultsText: "Sin resultados para",
                footer: { selectText: "seleccionar", navigateText: "navegar", closeText: "cerrar" },
              },
            },
          },
        },
      },
    },
    outline: [2, 3],
  },
});
