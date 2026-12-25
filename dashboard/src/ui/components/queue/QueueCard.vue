<script setup lang="ts">
import { computed } from "vue";
import type { QueueResultItemDto, ScoreConfigDto } from "@contract";
import { formatDay, shortId } from "@/domain/format";
import { columnOf, reviewedBy } from "@/domain/queue-board";
import { valueLabel } from "../../score-config-form";
import PersonAvatar from "../assistants/PersonAvatar.vue";
import Button from "../Button.vue";
import Card from "../Card.vue";
import Checkbox from "../Checkbox.vue";
import Pill from "../Pill.vue";
import { t } from "../../i18n";

/** Una conversación del tablero de una cola. No se arrastra: su columna sale del estado del item. */
const props = defineProps<{ row: QueueResultItemDto; configs: ScoreConfigDto[]; images: Map<string, string | null>; required: number; myTurn: boolean; selected: boolean }>();
defineEmits<{ open: []; toggle: [] }>();

const column = computed(() => columnOf(props.row));
const title = computed(() => {
  if (props.row.question) return props.row.question;
  if (!props.row.traceId) return t("queueResults.run_id_item_index", { id: shortId(props.row.datasetRunId ?? ""), index: props.row.itemIndex });
  // nunca el id de la traza: no le dice nada a nadie
  return t(props.row.expired ? "queueBoard.expired_title" : "queueBoard.no_text_title", { date: formatDay(props.row.addedAt) });
});
// en la tarjeta cabe un criterio: el que está en desacuerdo o, si no, el primero con respuestas
const criterion = computed(() => props.row.criteria.find((c) => c.status === "disagreement" && !c.resolution) ?? props.row.criteria.find((c) => c.labels.length));
const config = computed(() => props.configs.find((c) => c.id === criterion.value?.configId));
const showAnswers = computed(() => column.value === "decide" || column.value === "ready" || column.value === "reviewed");
</script>

<template>
  <Card as="article" padding="sm" gap="sm" class="queue-card" :class="{ selected }" data-testid="queue-card">
    <Button variant="link" class="title" data-testid="card-open" @click="$emit('open')"><span class="clamp">{{ title }}</span></Button>
    <div class="meta">
      <Checkbox v-if="column === 'ready'" class="tick" :checked="selected" :aria-label="t('queueResults.select_id', { id: title })" data-testid="card-select" @change="$emit('toggle')" />
      <Pill v-if="column === 'to_review' && myTurn" tone="accent" data-testid="your-turn">{{ t("queueBoard.your_turn") }}</Pill>
      <Pill v-if="column === 'to_review' && (required > 1 || !myTurn)">{{ t("queueBoard.reviews_of", { done: Math.min(reviewedBy(row).length, required), required }) }}</Pill>
      <Pill v-if="column === 'decide'" tone="error">{{ t("queueBoard.disagree") }}</Pill>
      <Pill v-for="p in column === 'in_dataset' ? row.promotedTo : []" :key="p.datasetId" tone="info" data-testid="promoted-to">{{ p.datasetName }} v{{ p.version }}</Pill>
      <template v-if="showAnswers && criterion && config">
        <Pill v-if="column !== 'decide' && configs.length > 1">{{ config.name }}</Pill>
        <span class="answers">
          <strong v-if="criterion.resolution" class="answer" data-testid="final-value">{{ valueLabel(config, criterion.resolution.value) }}</strong>
          <template v-else>
            <span v-for="l in criterion.labels" :key="l.userId" class="answer">
              <PersonAvatar :name="l.name ?? t('queueResults.former_member')" email="" :image="images.get(l.userId) ?? null" />
              <strong>{{ valueLabel(config, l.value) }}</strong>
            </span>
          </template>
        </span>
      </template>
    </div>
  </Card>
</template>

<style scoped>
.queue-card { position: relative; }
.queue-card:hover, .queue-card.selected { border-color: var(--mt-accent); }
.title { display: block; text-align: left; white-space: normal; overflow-wrap: anywhere; color: var(--mt-ink); font-size: var(--mt-fs-md); font-weight: 700; }
.clamp { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
/* toda la tarjeta abre el panel; la casilla queda por encima */
.title::after { content: ""; position: absolute; inset: 0; }
.tick { position: relative; z-index: 1; }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.answers { display: flex; flex-wrap: wrap; gap: 4px 10px; margin-left: auto; }
.answer { display: inline-flex; align-items: center; gap: 4px; font-size: var(--mt-fs-md); }
</style>
