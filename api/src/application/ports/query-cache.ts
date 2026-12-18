/**
 * Almacén compartido de resultados de consulta (ADR-109). Es solo una caché: se puede perder sin perder datos, y
 * ninguna implementación debe lanzar por un fallo del almacén (falla en abierto: `get` devuelve `undefined`).
 */
export interface QueryCache {
  /** Valor guardado, o `undefined` si no existe, caducó o el almacén falló. */
  get(key: string): Promise<unknown | undefined>;
  /** Guarda `value` (JSON) durante `ttlSeconds`. Un fallo se ignora. */
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  /** Versión de un experimento: sube cuando llegan datos nuevos y deja sin valor las claves anteriores. 0 si no hay. */
  version(experimentId: string): Promise<number>;
  /** Sube la versión del experimento. */
  bump(experimentId: string): Promise<void>;
}
