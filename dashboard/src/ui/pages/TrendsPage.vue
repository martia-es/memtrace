<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import OfflineEvalPanel from "../components/OfflineEvalPanel.vue";
import PageHeader from "../components/PageHeader.vue";
import { useFilters } from "../composables/useFilters";
import { t } from "../i18n";

/**
 * Evaluations › Quality trends: ¿mejora o empeora el agente? Veredicto, una tarjeta por evaluador, la gráfica por run y la
 * lista de runs (ADR-059). Abrir una run o comparar lleva a su propia página; `?compare=` se redirige en el router.
 */
const route = useRoute();
const f = useFilters();
const experimentId = computed(() => route.params.experimentId as string);
const range = computed(() => f.resolve());
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: 'Evaluations' }, { label: 'Trends' }]" icon="M3 3v18h18M7 14l4-4 3 3 5-6" :title="t('trendsPage.trends')" />
    <OfflineEvalPanel :experiment-id="experimentId" :range="range" />
  </div>
</template>

<style scoped>
.page {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 24px 20px;
  background: var(--mt-bg);
}
</style>
