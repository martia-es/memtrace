<script setup lang="ts">
/** Un bloque de un informe: gráfico, cifra KPI o texto. En edición permite mover a otra sección, quitar y escribir. */
import { computed } from "vue";
import { useQuasar } from "quasar";
import type { CustomMetricDefinitionDto, CustomMetricPointDto } from "@contract";
import { formatMetricValue, singleNumber } from "@/domain/custom-chart-vocabulary";
import { blockHeight, type ReportBlock } from "@/domain/report-layout";
import { customMetricChartOption } from "../custom-metric-chart-option";
import Button from "./Button.vue";
import Card from "./Card.vue";
import EChart from "./EChart.vue";
import MarkdownText from "./MarkdownText.vue";
import Menu from "./Menu.vue";
import MenuItem from "./MenuItem.vue";
import Spinner from "./Spinner.vue";
import TextInput from "./TextInput.vue";
import { t } from "../i18n";

const props = defineProps<{
  block: ReportBlock;
  chart?: { name: string; definition: CustomMetricDefinitionDto };
  result?: { points: CustomMetricPointDto[]; timeseries: { bucketStart: string; points: CustomMetricPointDto[] }[] } | null;
  editMode: boolean;
  destinations: { value: string; label: string }[];
}>();
defineEmits<{ remove: []; move: [sectionId: string]; "update:markdown": [value: string] }>();

const $q = useQuasar();
const definition = computed(() => props.chart?.definition);
/** Un bloque KPI, o un gráfico guardado de tipo número, se pinta como una sola cifra. */
const isNumber = computed(() => props.block.type === "kpi" || definition.value?.chartType === "number");
const number = computed(() => (definition.value ? formatMetricValue(definition.value.metric, singleNumber(definition.value.metric, props.result?.points ?? [])) : ""));
// alto del gráfico en píxeles, calculado desde las filas del bloque (menos cabecera y márgenes): con un 100% de CSS Safari lo dejaba sin altura
const HEAD_AND_PADDING = 55;
const plotHeight = computed(() => `${blockHeight(props.block.h) - HEAD_AND_PADDING}px`);
const heading = computed(() => (props.block.type === "text" ? t("reportBlockCard.text") : props.chart?.name));
</script>

<template>
  <Card padding="none" class="block">
    <div v-if="editMode || block.type === 'chart'" class="head">
      <span class="name">{{ heading }}</span>
      <span v-if="editMode" class="tools">
        <Button v-if="destinations.length" variant="icon" size="sm" :title="t('reportBlockCard.move_to')" :aria-label="t('reportBlockCard.move_to')">
          <q-icon name="drive_file_move" size="16px" />
          <Menu auto-close>
            <MenuItem v-for="d in destinations" :key="d.value" @click="$emit('move', d.value)">{{ d.label }}</MenuItem>
          </Menu>
        </Button>
        <Button variant="icon" size="sm" :title="t('reportBlockCard.remove')" :aria-label="t('reportBlockCard.remove')" @click="$emit('remove')"><q-icon name="close" size="16px" /></Button>
      </span>
    </div>

    <div v-if="block.type === 'text'" class="body">
      <TextInput v-if="editMode" class="editor" multiline :model-value="block.markdown ?? ''" :placeholder="t('reportBlockCard.write_in_markdown')" :aria-label="t('reportBlockCard.text')" maxlength="5000" @update:model-value="$emit('update:markdown', String($event))" />
      <MarkdownText v-else :source="block.markdown ?? ''" />
    </div>
    <div v-else class="body">
      <div v-if="!chart || result === null" class="hint">{{ t("reportBlockCard.could_not_load") }}</div>
      <div v-else-if="!result" class="loading"><Spinner size="sm" /></div>
      <div v-else-if="isNumber" class="kpi">
        <span v-if="block.type === 'kpi' && !editMode" class="kpi-label">{{ chart.name }}</span>
        <strong>{{ number }}</strong>
      </div>
      <table v-else-if="definition!.chartType === 'table'" class="result-table">
        <thead>
          <tr>
            <th>{{ definition!.groupByAttribute || t("metricReportView.step") }}</th>
            <th>{{ t("metricReportView.value") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in result.points" :key="p.label">
            <td>{{ p.label }}</td>
            <td>{{ formatMetricValue(definition!.metric, p.value) }}</td>
          </tr>
        </tbody>
      </table>
      <EChart v-else :option="customMetricChartOption(result, definition!.chartType, $q.dark.isActive, definition!.metric)" :height="plotHeight" :label="chart.name" />
    </div>
  </Card>
</template>

<style scoped>
.block { height: 100%; overflow: hidden; }
.head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 12px; min-height: 36px; border-bottom: 1px solid var(--mt-line-2); flex-shrink: 0; }
.name { font-size: 12.5px; font-weight: 700; color: var(--mt-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tools { display: flex; gap: 4px; flex-shrink: 0; }
.body { flex: 1 1 auto; min-height: 0; padding: 8px 12px; overflow: auto; }
.editor { height: 100%; }
.editor :deep(textarea) { height: 100%; resize: none; }
.hint { font-size: 12px; color: var(--mt-muted); }
.loading { display: flex; justify-content: center; align-items: center; height: 100%; }
.kpi { display: flex; flex-direction: column; justify-content: center; height: 100%; }
.kpi-label { font-size: 11.5px; font-weight: 700; color: var(--mt-muted); }
.kpi strong { font-size: 28px; font-weight: 700; line-height: 1.2; color: var(--mt-ink); }
.result-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.result-table th, .result-table td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--mt-line-2); }
.result-table th { font-weight: 700; color: var(--mt-muted); }
</style>
