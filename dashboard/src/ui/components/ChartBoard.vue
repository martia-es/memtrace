<script setup lang="ts">
/** Tablero de tarjetas (backlog F12): una columna por valor del campo elegido y, en cada una, sus ejecuciones más recientes. */
import { computed, inject, ref, watch } from "vue";
import { routerKey } from "vue-router";
import type { BoardCardDto, BoardResponse, CustomMetricDefinitionDto } from "@contract";
import type { RangeParams } from "@/application/trace-api";
import { formatCostUsd, formatCount, formatDateTime, formatDuration } from "@/domain/format";
import { useTraceApi } from "../composables/useTraceApi";
import Button from "./Button.vue";
import Card from "./Card.vue";
import Spinner from "./Spinner.vue";
import { t } from "../i18n";

const props = defineProps<{ definition: CustomMetricDefinitionDto; experimentId: string; range: RangeParams }>();
const api = useTraceApi();
const router = inject(routerKey, null);

const columns = ref<BoardResponse["columns"] | null>(null);
const failed = ref(false);
const loadingMore = ref<string | null>(null);
let seq = 0;

const query = computed(() => ({ board: props.definition.board!, stepTypes: props.definition.stepTypes, filters: props.definition.filters }));

async function load() {
  const current = ++seq;
  columns.value = null;
  failed.value = false;
  try {
    const res = await api.getBoard(query.value, props.range);
    if (current === seq) columns.value = res.columns;
  } catch {
    if (current === seq) failed.value = true;
  }
}
// las opciones de la tarjeta solo cambian lo que se pinta: no vuelven a consultar
watch(() => JSON.stringify([query.value.board.source, query.value.board.columnBy, query.value.stepTypes, query.value.filters, props.range]), load, { immediate: true });

async function more(value: string) {
  const column = columns.value?.find((c) => c.value === value);
  if (!column) return;
  const current = seq;
  loadingMore.value = value;
  try {
    const res = await api.getBoard({ ...query.value, column: value, offset: column.cards.length }, props.range);
    if (current === seq) column.cards.push(...(res.columns[0]?.cards ?? []));
  } finally {
    loadingMore.value = null;
  }
}

const KNOWN: Record<string, () => string> = {
  __other__: () => t("chartBoard.other"),
  "": () => t("chartBoard.no_value"),
  ok: () => "OK",
  error: () => t("chartBoard.error"),
  running: () => t("chartBoard.running"),
  stopped: () => t("chartBoard.stopped"),
  no_signal: () => t("chartBoard.no_signal"),
};
const columnName = (value: string) => (KNOWN[value] && (value === "__other__" || value === "" || query.value.board.columnBy === "status") ? KNOWN[value]() : value);

const title = (card: BoardCardDto) => card.input || card.name || card.id;

function chips(card: BoardCardDto): string[] {
  const values: Record<string, string | null> = {
    duration: formatDuration(card.durationMs),
    cost: formatCostUsd(card.costUsd),
    tokens: card.totalTokens ? `${formatCount(card.totalTokens)} tokens` : null,
    model: card.model,
    user: card.userId,
    service: card.service,
    date: formatDateTime(card.startTime),
  };
  return query.value.board.fields.map((f) => values[f]).filter((v): v is string => !!v);
}

function open(card: BoardCardDto) {
  const params = { experimentId: props.experimentId };
  const source = query.value.board.source;
  if (source === "sandboxes") return void router?.push({ name: "sandboxes", params, query: { sandbox: card.id } });
  const trace = source === "spans";
  void router?.push({ name: "conversations", params, query: { group: trace ? "flat" : "conversation", open: trace ? card.traceId! : card.id } });
}
</script>

<template>
  <p v-if="failed" class="hint">{{ t("reportBlockCard.could_not_load") }}</p>
  <Spinner v-else-if="!columns" size="sm" />
  <p v-else-if="!columns.length" class="hint">{{ t("customChartsPanel.no_data_for_this_combination_in") }}</p>
  <div v-else class="board">
    <section v-for="c in columns" :key="c.value" class="column" data-testid="board-column">
      <header class="column-head"><span>{{ columnName(c.value) }}</span><span class="hint">{{ formatCount(c.total) }}</span></header>
      <Card v-for="card in c.cards" :key="card.id" as="button" type="button" padding="sm" gap="sm" class="item" data-testid="board-card" @click="open(card)">
        <span class="item-title">{{ title(card) }}</span>
        <span class="chips"><span v-for="(v, i) in chips(card)" :key="i" class="chip">{{ v }}</span></span>
      </Card>
      <Button v-if="c.cards.length < c.total" variant="link" :loading="loadingMore === c.value" data-testid="board-more" @click="more(c.value)">{{ t("chartBoard.more") }}</Button>
    </section>
  </div>
</template>

<style scoped>
.board { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(200px, 1fr); gap: 12px; overflow-x: auto; align-items: start; }
.column { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 8px; border-radius: var(--mt-radius-sm, 8px); background: var(--mt-surface); }
.column-head { display: flex; justify-content: space-between; gap: 8px; font-size: var(--mt-fs-md); font-weight: 700; color: var(--mt-ink); }
.item { text-align: left; cursor: pointer; font: inherit; color: var(--mt-ink); }
.item-title { font-size: var(--mt-fs-md); font-weight: 600; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; }
.chip { font-size: var(--mt-fs-sm); color: var(--mt-muted); border: 1px solid var(--mt-line-2); border-radius: 999px; padding: 0 8px; }
.hint { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
</style>
