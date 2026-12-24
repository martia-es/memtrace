<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { useRoute } from "vue-router";
import type { ChartCatalogEntryDto } from "@contract";
import ChartCatalogPanel from "../components/ChartCatalogPanel.vue";
import LoadingState from "../components/LoadingState.vue";
import PageHeader from "../components/PageHeader.vue";
import { useFilters } from "../composables/useFilters";
import { useIdentityApi } from "../composables/useIdentityApi";
import { usePermissions } from "../composables/usePermissions";
import TextInput from "../components/TextInput.vue";
import { t } from "../i18n";

/**
 * Analytics › Data catalog (ADR-079): los pasos y atributos que ven las Custom charts, con el nombre que les pone el equipo y si se
 * muestran en los selectores. Lista y detalle (`ChartCatalogPanel`). Quien no tiene `catalog:manage` la ve en solo lectura.
 */
const route = useRoute();
const f = useFilters();
const identity = useIdentityApi();
const { can } = usePermissions();

const experimentId = computed(() => route.params.experimentId as string);
const range = computed(() => f.resolve());
const entries = ref<ChartCatalogEntryDto[] | null>(null);
const search = ref("");
const dirty = ref(0);

// avisa antes de perder cambios sin guardar al cerrar o recargar la pestaña
function warnUnsaved(e: BeforeUnloadEvent) {
  if (dirty.value > 0) e.preventDefault();
}
window.addEventListener("beforeunload", warnUnsaved);
onBeforeUnmount(() => window.removeEventListener("beforeunload", warnUnsaved));

async function load() {
  try {
    entries.value = await identity.listChartCatalog(experimentId.value);
  } catch {
    entries.value = [];
  }
}
void load();
</script>

<template>
  <div class="page">
    <PageHeader :crumbs="[{ label: t('nav.analytics') }, { label: t('nav.dataCatalog') }]" icon="M4 6h16M4 12h16M4 18h10" :title="t('chartCatalogPage.data_catalog')" />
    <div class="body" data-testid="catalog-page">
      <p class="intro">
        {{ t("chartCatalogPage.everything_your_agent_reports_that_custo") }}
        <template v-if="!can('catalog:manage')"> {{ t("chartCatalogPage.you_can_look_but_not_change") }}</template>
      </p>
      <TextInput v-model="search" type="search" class="search" :placeholder="t('chartCatalogPage.search_steps_and_attributes')" :aria-label="t('chartCatalogPage.search_the_catalog')" data-testid="catalog-search" />
      <LoadingState v-if="entries === null" size="md" />
      <ChartCatalogPanel v-else :experiment-id="experimentId" :range="range" :entries="entries" :readonly="!can('catalog:manage')" :search="search" @dirty="dirty = $event" />
    </div>
  </div>
</template>

<style scoped>
.page { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 12px; padding: 16px 24px 20px; background: var(--mt-bg); }
.body { display: flex; flex-direction: column; gap: 14px; }
.intro { margin: 0; font-size: var(--mt-fs-md); line-height: 1.5; color: var(--mt-muted); max-width: 80ch; }
.search { max-width: min(420px, 100%); }
</style>
