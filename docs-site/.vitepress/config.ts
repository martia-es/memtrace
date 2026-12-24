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
    search: { provider: "local" },
    outline: [2, 3],
  },
});
