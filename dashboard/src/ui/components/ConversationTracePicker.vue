<script setup lang="ts">
import { computed, watch } from "vue";
import ErrorBanner from "./ErrorBanner.vue";
import LoadingState from "./LoadingState.vue";
import Checkbox from "./Checkbox.vue";
import { useAsync } from "../composables/useAsync";
import { useTraceApi } from "../composables/useTraceApi";
import { formatDateTime } from "@/domain/format";
import { PROMOTE_BATCH_SIZE } from "@/domain/queue-promotion";
import { t } from "../i18n";

/**
 * Para las conversaciones marcadas en la tabla: lista las trazas (turnos) de cada una, todas marcadas al abrir,
 * y deja desmarcar las que no se quieren enviar. `modelValue` son los ids de traza elegidos.
 */
const props = defineProps<{ conversationIds: string[]; modelValue: string[] }>();
const emit = defineEmits<{ "update:modelValue": [traceIds: string[]] }>();

const api = useTraceApi();
const trees = useAsync(async (signal) => Promise.all(props.conversationIds.map(async (id) => ({ id, items: (await api.getConversationTree(id, {}, signal)).items }))));
void trees.run().then(() => emit("update:modelValue", groups.value.flatMap((g) => g.items.map((x) => x.traceId))));

const groups = computed(() => trees.data.value ?? []);
const chosen = computed(() => new Set(props.modelValue));
function toggle(traceId: string, on: boolean) {
  const next = new Set(props.modelValue);
  if (on) next.add(traceId);
  else next.delete(traceId);
  emit("update:modelValue", [...next]);
}
watch(() => props.conversationIds, () => void trees.run());
</script>

<template>
  <div class="picker" data-testid="trace-picker">
    <ErrorBanner v-if="trees.error.value" :error="trees.error.value" @retry="trees.run()" />
    <LoadingState v-else-if="trees.loading.value && !groups.length" size="sm" />
    <section v-for="g in groups" :key="g.id" class="group">
      <h4 class="mono">{{ g.id }}</h4>
      <Checkbox v-for="x in g.items" :key="x.traceId" class="row" :model-value="chosen.has(x.traceId)" :data-testid="`pick-${x.traceId}`" @update:model-value="toggle(x.traceId, Boolean($event))">
        <span class="muted mono">{{ formatDateTime(x.startTime) }}</span>
        <span class="name">{{ x.roots[0]?.name ?? x.traceId }}</span>
      </Checkbox>
    </section>
    <p class="muted" data-testid="picked-count">{{ t("bulkSelection.traces_picked", { count: modelValue.length }) }}</p>
    <p v-if="modelValue.length > PROMOTE_BATCH_SIZE" class="warn" data-testid="picked-over">{{ t("bulkSelection.too_many_traces", { max: PROMOTE_BATCH_SIZE }) }}</p>
  </div>
</template>

<style scoped>
.picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 260px;
  overflow: auto;
}
.group h4 {
  margin: 0 0 4px;
  font-size: var(--mt-fs-sm);
  color: var(--mt-muted);
}
.row {
  display: flex;
  gap: 8px;
  padding: 2px 0;
}
.warn {
  color: var(--mt-danger, #b42318);
  font-size: var(--mt-fs-md);
  margin: 0;
}
.muted {
  color: var(--mt-muted);
  font-size: var(--mt-fs-md);
  margin: 0;
}
</style>
