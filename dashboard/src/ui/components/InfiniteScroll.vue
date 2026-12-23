<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import Spinner from "./Spinner.vue";

/** End of a cursor-paged list: asks for more when it scrolls into view, with a spinner while it loads.
 *  Unmount it when there is nothing left or the last load failed, so it does not retry in a loop. */
const props = defineProps<{ busy: boolean }>();
const emit = defineEmits<{ more: [] }>();

const sentinel = ref<HTMLElement>();
let observer: IntersectionObserver | undefined;

onMounted(() => {
  if (typeof IntersectionObserver === "undefined") return; // jsdom
  observer = new IntersectionObserver((entries) => {
    if (!props.busy && entries.at(-1)?.isIntersecting) emit("more");
  });
  observer.observe(sentinel.value!);
});
onBeforeUnmount(() => observer?.disconnect());

// The observer only reports changes: observe again so a page that did not fill the screen loads the next one.
watch(
  () => props.busy,
  (busy) => {
    if (busy || !observer) return;
    observer.unobserve(sentinel.value!);
    observer.observe(sentinel.value!);
  },
  { flush: "post" },
);
</script>

<template>
  <div ref="sentinel" class="more" data-testid="infinite-scroll">
    <Spinner v-if="props.busy" size="sm" />
  </div>
</template>

<style scoped>
/* sticky: stays in view when a wide table is scrolled sideways */
.more { position: sticky; left: 0; display: flex; justify-content: center; align-items: center; min-height: 40px; flex-shrink: 0; }
</style>
