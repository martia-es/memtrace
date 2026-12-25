import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json, problem } from "@/adapters/inbound/http/problem";
import { sendMetricReportEmailBody } from "@/adapters/inbound/http/schemas";
import { getChartCatalog, getIdentity, getTraceQueryService } from "@/dependency-container";
import type { StepNames } from "@/domain/chart-presentation";
import type { CustomMetricDefinition } from "@/domain/metrics";
import { BOARD_OTHER } from "@/domain/board";
import type { EmailBlock, EmailChart, ReportEmail } from "@/domain/report-email";
import { resolveTimeRange } from "@/domain/time-range";

export const dynamic = "force-dynamic";

/** Envía el informe por email con su diseño (ADR-107): recalcula ahora cada gráfico, para el periodo que se ve en pantalla. */
export async function POST(request: Request, context: { params: Promise<{ experimentId: string; reportId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, reportId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    const { authorizationService, identityRepository, emailSender } = getIdentity();
    if (!(await authorizationService.canReadExperiment(user.id, experimentId))) {
      return problem(403, "Forbidden", "No access to this experiment");
    }

    const [report, experiment] = await Promise.all([identityRepository.getMetricReport(experimentId, reportId), identityRepository.getExperiment(experimentId)]);
    if (!report || !experiment) return problem(404, "Not Found", "Report not found");

    const { toEmails, from, to } = await parseJsonOrThrow(sendMetricReportEmailBody, request);
    const { fromMs, toMs } = resolveTimeRange({ from, to }, Date.now());
    const catalog = await getChartCatalog().list(experiment.id);
    const stepNames: StepNames = Object.fromEntries(catalog.filter((e) => e.kind === "step" && e.displayName).map((e) => [e.key, e.displayName!]));

    const traceQueryService = getTraceQueryService();
    // una consulta por gráfico guardado, aunque salga en varios bloques
    const charts = new Map<string, EmailChart>(
      await Promise.all(
        report.charts.map(async (c): Promise<[string, EmailChart]> => {
          const definition = c.definition as unknown as CustomMetricDefinition; // validada al guardar el gráfico
          const chart = { name: c.name, chartType: definition.chartType, metric: definition.metric, groupByAttribute: definition.groupByAttribute };
          const scope = { experimentId: experiment.id, serviceName: experiment.serviceName };
          try {
            if (definition.chartType === "board" && definition.board) {
              // en el correo un tablero es su total por columna
              const columns = await traceQueryService.getBoard({ board: definition.board, stepTypes: definition.stepTypes, filters: definition.filters, from: new Date(fromMs), to: new Date(toMs), scope });
              const points = columns.map((col) => ({ label: col.value === BOARD_OTHER ? "Otros" : col.value || "Sin valor", value: col.total }));
              return [c.customMetricId, { name: c.name, chartType: "table", metric: "count", groupByAttribute: definition.board.columnBy, result: { points, timeseries: [] } }];
            }
            const result = await traceQueryService.getCustomMetric({ ...definition, metricAttribute: definition.metricAttribute ?? null, from: new Date(fromMs), to: new Date(toMs), scope });
            return [c.customMetricId, { ...chart, result }];
          } catch (err) {
            console.error("[report-email] could not compute a chart:", err);
            return [c.customMetricId, { ...chart, result: null }];
          }
        }),
      ),
    );

    const email: ReportEmail = {
      reportName: report.name,
      experimentName: experiment.name,
      from: new Date(fromMs),
      to: new Date(toMs),
      appUrl: new URL(request.url).origin,
      tabs: report.layout.tabs.map((tab) => ({
        title: tab.title,
        sections: tab.sections.map((section) => ({
          title: section.title,
          // el layout ya viene sin gráficos borrados
          blocks: section.blocks.map((b): EmailBlock => (b.type === "text" ? b : { ...b, type: b.type, chart: charts.get(b.customMetricId)! })),
        })),
      })),
    };
    await emailSender.sendReportSnapshotEmail({ to: toEmails, report: email, stepNames });
    return json({ status: "ok" });
  });
}
