<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { TourStep } from "@/domain/tour";
import { t } from "../i18n";
import Button from "./Button.vue";
import Card from "./Card.vue";

/**
 * Tour guiado (docs/ui-conventions.md): resalta una entrada del menú y explica su pantalla en un globo.
 * La navegación la hace quien lo usa, al recibir `step`. La parada `connect` no oscurece la página
 * porque la persona tiene que usar la guía de conexión mientras el globo sigue abierto.
 */
const props = defineProps<{ steps: readonly TourStep[]; compact: boolean }>();
const emit = defineEmits<{ step: [step: TourStep]; close: [] }>();

const index = ref(0);
const step = computed(() => props.steps[index.value]);
const rect = ref<DOMRect | null>(null);
const last = computed(() => index.value === props.steps.length - 1);
const dimmed = computed(() => step.value?.id !== "connect");

function measure() {
  const anchor = props.compact || !step.value ? null : document.querySelector(`[data-testid='${step.value.anchor}']`);
  rect.value = anchor?.getBoundingClientRect() ?? null;
}

const spotStyle = computed(() => rect.value && { top: `${rect.value.top}px`, left: `${rect.value.left}px`, width: `${rect.value.width}px`, height: `${rect.value.height}px` });
const CARD_HEIGHT = 220;
const cardStyle = computed(() => {
  if (!rect.value || !dimmed.value) return undefined;
  const top = Math.max(12, Math.min(rect.value.top, window.innerHeight - CARD_HEIGHT));
  return { top: `${top}px`, left: `${rect.value.right + 16}px` };
});

watch(
  step,
  async (s) => {
    if (!s) return;
    emit("step", s);
    // el submenú de la entrada se despliega al navegar: se mide después
    await nextTick();
    measure();
  },
  { immediate: true },
);

const onKeydown = (e: KeyboardEvent) => { if (e.key === "Escape") emit("close"); };
onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("resize", measure);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("resize", measure);
});
</script>

<template>
  <div v-if="step" class="tour" :class="{ 'tour-dim': dimmed }" data-testid="tour">
    <div v-if="dimmed" class="blocker" :class="{ flat: !spotStyle }" />
    <div v-if="dimmed && spotStyle" class="spot" :style="spotStyle" />
    <Card class="tour-card" :class="{ docked: !cardStyle }" :style="cardStyle" gap="sm" padding="lg" role="dialog" :aria-label="t(`tour.${step.id}.title`)">
      <span class="count" data-testid="tour-count">{{ t("tour.count", { current: index + 1, total: steps.length }) }}</span>
      <strong class="title" data-testid="tour-title">{{ t(`tour.${step.id}.title`) }}</strong>
      <p class="text">{{ t(`tour.${step.id}.text`) }}</p>
      <div class="actions">
        <Button variant="link" data-testid="tour-skip" @click="emit('close')">{{ t("tour.skip") }}</Button>
        <span class="moves">
          <Button v-if="index > 0" size="sm" data-testid="tour-back" @click="index--">{{ t("tour.back") }}</Button>
          <Button variant="primary" size="sm" data-testid="tour-next" @click="last ? emit('close') : index++">{{ t(last ? "tour.done" : "tour.next") }}</Button>
        </span>
      </div>
    </Card>
  </div>
</template>

<style scoped>
.tour { position: fixed; inset: 0; z-index: 6000; pointer-events: none; }
.blocker { position: absolute; inset: 0; pointer-events: auto; }
.blocker.flat { background: rgba(0, 0, 0, 0.45); }
.spot { position: fixed; border: 2px solid var(--mt-accent); border-radius: var(--mt-radius-sm); box-shadow: 0 0 0 100vmax rgba(0, 0, 0, 0.45); }
.tour-card { position: fixed; width: 340px; max-width: calc(100vw - 24px); box-sizing: border-box; pointer-events: auto; }
.tour-card.docked { right: 16px; bottom: 16px; }
.count { font-size: var(--mt-fs-sm); color: var(--mt-muted); }
.title { font-size: var(--mt-fs-lg); color: var(--mt-ink); }
.text { margin: 0; color: var(--mt-muted); line-height: 1.5; }
.actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 4px; }
.moves { display: flex; gap: 8px; }
</style>
