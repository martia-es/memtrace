import { readonly, ref } from "vue";

const requests = ref(0);

/** Peticiones de «Ver tutorial»: el menú de usuario pide, el layout (que sabe qué paradas hay) lo abre. */
export function useTour() {
  return { requests: readonly(requests), requestTour: () => void requests.value++ };
}
