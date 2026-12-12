import type { ModelMatch } from "@/domain/model-quality";

export interface ModelMatchStore {
  /** guarda el cruce; la última versión de cada clave gana */
  save(matches: ModelMatch[]): Promise<void>;
}
