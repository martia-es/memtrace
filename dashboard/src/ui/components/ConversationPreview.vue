<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import TraceTimeline from "./TraceTimeline.vue";
import Button from "./Button.vue";
import LoadingState from "./LoadingState.vue";
import Card from "./Card.vue";
import MarkdownText from "./MarkdownText.vue";
import { t } from "../i18n";

/**
 * Panel de vista previa de la lista de Conversations (ADR-048): permite leer una conversación o una traza sin
 * salir de la lista. Es presentacional: la página decide qué cargar y qué mostrar.
 */
export interface PreviewMessage {
  role: "user" | "assistant";
  text: string;
  /** trace of the turn this assistant reply belongs to: its timeline is shown under the reply */
  traceId?: string;
}
export interface PreviewStat {
  k: string;
  v: string;
}

defineProps<{
  title: string;
  subtitle: string;
  stats: PreviewStat[];
  messages: PreviewMessage[];
  loading?: boolean;
  /** se muestra en lugar de los mensajes cuando no hay contenido capturado */
  emptyHint?: string;
  openLabel?: string;
  /** muestra Annotate / Add to queue / Add to dataset; se desactivan si no hay una traza sobre la que actuar */
  actionsDisabled?: boolean;
  actionsHint?: string;
  showActions?: boolean;
}>();
const emit = defineEmits<{ open: []; close: []; annotate: []; addToQueue: []; addToDataset: [] }>();

// Se superpone a la página: Esc cierra, como el resto de paneles laterales.
const onKey = (e: KeyboardEvent) => e.key === "Escape" && emit("close");
onMounted(() => window.addEventListener("keydown", onKey));

// The panel can be widened by dragging its left edge (or with the arrow keys); the width is remembered per browser.
const DEFAULT_WIDTH = 500;
const MIN_WIDTH = 400;
const STORAGE_KEY = "mt.preview.width";
const maxWidth = () => Math.max(MIN_WIDTH, Math.min(1100, Math.round(window.innerWidth * 0.75)));
const clampWidth = (w: number) => Math.min(Math.max(Math.round(w), MIN_WIDTH), maxWidth());
const stored = (() => {
  try {
    const n = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(n) && n > 0 ? clampWidth(n) : DEFAULT_WIDTH;
  } catch {
    return DEFAULT_WIDTH;
  }
})();
const width = ref(stored);
const dragging = ref(false);
function remember() {
  try {
    localStorage.setItem(STORAGE_KEY, String(width.value));
  } catch {
    /* private mode: the width just is not remembered */
  }
}
let startX = 0;
let startWidth = 0;
const onMove = (e: PointerEvent) => (width.value = clampWidth(startWidth + (startX - e.clientX)));
function stopDrag() {
  if (!dragging.value) return;
  dragging.value = false;
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", stopDrag);
  remember();
}
function startDrag(e: PointerEvent) {
  startX = e.clientX;
  startWidth = width.value;
  dragging.value = true;
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", stopDrag);
}
function nudge(delta: number) {
  width.value = clampWidth(width.value + delta);
  remember();
}
function reset() {
  width.value = DEFAULT_WIDTH;
  remember();
}
onBeforeUnmount(() => {
  stopDrag();
  window.removeEventListener("keydown", onKey);
});
</script>

<template>
  <Teleport to="body">
  <div class="preview-backdrop" data-testid="preview-backdrop" @click="emit('close')" />
  <Card as="aside" padding="none" block class="preview" :class="{ dragging }" :style="{ width: `${width}px` }" :aria-label="t('conversationPreview.preview')">
    <div
      class="resize"
      role="separator"
      aria-orientation="vertical"
      :aria-label="t('conversationPreview.resize_preview')"
      :aria-valuenow="width"
      :aria-valuemin="MIN_WIDTH"
      tabindex="0"
      :title="t('conversationPreview.drag_to_resize_double_click_to')"
      data-testid="preview-resize"
      @pointerdown.prevent="startDrag"
      @dblclick="reset"
      @keydown.left.prevent="nudge(40)"
      @keydown.right.prevent="nudge(-40)"
    />
    <header class="head">
      <div class="head-top">
        <span class="eyebrow">{{ t("conversationPreview.preview2") }}</span>
        <Button variant="link" data-testid="preview-open" @click="$emit('open')">{{ openLabel ?? t("conversationPreview.open_full_view") }} ↗</Button>
        <Button variant="icon" size="sm" class="close" :aria-label="t('conversationPreview.close_preview')" data-testid="preview-close" @click="$emit('close')">✕</Button>
      </div>
      <h2 class="title" :title="title">{{ title }}</h2>
      <span class="sub mono">{{ subtitle }}</span>
    </header>

    <div class="thread">
      <LoadingState v-if="loading" size="md" />
      <template v-else-if="messages.length">
        <div v-for="(m, i) in messages" :key="i" class="bubble" :class="m.role">
          <span class="who">{{ m.role === "user" ? t("conversationPreview.user") : t("conversationPreview.assistant") }}</span>
          <MarkdownText class="text" breaks :source="m.text" />
          <TraceTimeline v-if="m.role === 'assistant' && m.traceId" :key="m.traceId" :trace-id="m.traceId" />
        </div>
      </template>
      <p v-else class="state muted">{{ emptyHint ?? t("conversationPreview.no_content_was_captured_for_this") }}</p>
    </div>

    <footer class="foot">
      <div v-for="s in stats" :key="s.k" class="stat">
        <span class="k">{{ s.k }}</span>
        <span class="v mono">{{ s.v }}</span>
      </div>
      <div v-if="showActions" class="actions" :title="actionsHint">
        <Button variant="primary" data-testid="preview-annotate" :disabled="actionsDisabled" @click="$emit('annotate')">{{ t("conversationPreview.annotate") }}</Button>
        <Button data-testid="preview-add-to-queue" :disabled="actionsDisabled" @click="$emit('addToQueue')">{{ t("conversationPreview.add_to_queue") }}</Button>
        <Button data-testid="preview-add-to-dataset" :disabled="actionsDisabled" @click="$emit('addToDataset')">{{ t("conversationPreview.add_to_dataset") }}</Button>
      </div>
    </footer>
  </Card>
  </Teleport>
</template>

<style scoped>
.preview-backdrop {
  position: fixed;
  inset: 0;
  z-index: 990;
  background: var(--martia-overlay);
}
.preview {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 991;
  max-width: 100vw;
  border-radius: 0;
  box-shadow: var(--mt-shadow-float);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.resize {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 2;
  width: 6px;
  cursor: col-resize;
  touch-action: none;
}
.resize:hover,
.resize:focus-visible,
.dragging .resize {
  background: var(--mt-accent-soft);
  outline: none;
}
.dragging {
  user-select: none;
}
.head {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--mt-line);
}
.head-top {
  display: flex;
  align-items: center;
  gap: 10px;
}
.eyebrow {
  flex: 1;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--mt-faint);
}
.link {
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  color: var(--mt-accent-text);
  cursor: pointer;
}
.link:hover {
  text-decoration: underline;
}

.title {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.01em;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.sub {
  font-size: 11.5px;
  color: var(--mt-muted);
  overflow-wrap: anywhere;
}
.thread {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  background: var(--mt-bg);
}
.bubble {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 90%;
}
.bubble.assistant {
  max-width: 100%;
}
.bubble.assistant .text {
  align-self: flex-start;
  max-width: 92%;
}
.bubble.user {
  align-self: flex-end;
}
.who {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: var(--mt-faint);
}
.bubble.user .who {
  text-align: right;
}
.bubble .text {
  margin: 0;
  padding: 9px 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
  border: 1px solid var(--mt-line);
  background: var(--mt-card);
  border-radius: var(--mt-radius-lg) var(--mt-radius-lg) 2px var(--mt-radius-lg);
}
.bubble.assistant .text {
  background: var(--mt-accent-tint);
  border-color: var(--mt-accent-soft);
  border-radius: var(--mt-radius-lg) var(--mt-radius-lg) var(--mt-radius-lg) 2px;
}
.state {
  display: flex;
  justify-content: center;
  padding: 24px 0;
  margin: 0;
}
.muted {
  color: var(--mt-muted);
  text-align: center;
}
.foot {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--mt-line);
}
.stat {
  display: flex;
  flex-direction: column;
  padding: 6px 10px;
  border: 1px solid var(--mt-line);
  border-radius: var(--mt-radius-sm);
}
.actions {
  grid-column: 1 / -1;
  display: flex;
  gap: 8px;
}
.btn {
  height: 34px;
  padding: 0 14px;
  border-radius: var(--mt-radius-sm);
  border: 1px solid var(--mt-line);
  background: var(--mt-card);
  color: var(--mt-ink);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.btn.primary {
  flex: 1;
  border-color: var(--mt-accent);
  background: var(--mt-accent);
  color: var(--mt-accent-ink);
  font-weight: 800;
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.k {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: var(--mt-faint);
}
.v {
  font-size: 12.5px;
  font-weight: 500;
}
</style>
