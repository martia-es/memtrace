<script setup lang="ts">
/**
 * Tabla de datos única del dashboard. El contenido (<thead>/<tbody>) lo pone quien la usa, así que
 * las celdas pueden ser cualquier cosa; aquí viven la cabecera, el borde de fila y el hover.
 * - por defecto va envuelta en una caja con borde y scroll horizontal;
 * - `bare`: sin caja (ya está dentro de una tarjeta);
 * - `sticky`: cabecera fija al hacer scroll en el contenedor (implica `bare`);
 * - `density="sm"`: celdas compactas; `nowrap`: sin saltos de línea en las celdas.
 * Helpers de celda: `.num` (derecha, cifras tabulares), `.strong`, `.muted`, `.preview` (una línea con elipsis).
 * Atributos (class, data-testid…) caen sobre el <table>.
 */
defineOptions({ inheritAttrs: false });

withDefaults(defineProps<{ bare?: boolean; sticky?: boolean; density?: "md" | "sm"; nowrap?: boolean }>(), { bare: false, sticky: false, density: "md", nowrap: false });
</script>

<template>
  <div v-if="!bare && !sticky" class="mt-table-wrap martia-table-wrap">
    <table class="mt-table martia-table" :class="[`d-${density}`, { nowrap, 'martia-table--dense': density === 'sm' }]" v-bind="$attrs"><slot /></table>
  </div>
  <table v-else class="mt-table martia-table" :class="[`d-${density}`, { nowrap, sticky, 'martia-table--dense': density === 'sm' }]" v-bind="$attrs"><slot /></table>
</template>

<style scoped>
/* El aspecto de cabeceras y celdas lo pone la librería (martia-table, modo compacto); aquí solo lo propio del dashboard.
   :where() deja la especificidad baja: una página puede ajustar columnas sin pelearse con la base. */
.mt-table-wrap.martia-table-wrap { overflow-x: auto; }
:where(.mt-table.nowrap) :deep(td) { white-space: nowrap; }
:where(.mt-table.sticky) :deep(th) { position: sticky; top: 0; z-index: 1; }
:where(.mt-table) :deep(th.num) { text-align: right; }
:where(.mt-table) :deep(.num) { text-align: right; font-variant-numeric: tabular-nums; }
:where(.mt-table) :deep(.strong) { font-weight: 700; }
:where(.mt-table) :deep(.muted) { color: var(--mt-muted); }
:where(.mt-table) :deep(.preview) { max-width: 420px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
