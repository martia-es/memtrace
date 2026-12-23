/** Contador de peticiones por clave en una ventana fija (ADR-092). Compartido entre réplicas si el adaptador puede. */
export interface RateCounter {
  /** Suma una petición a la ventana actual y devuelve cuántas lleva. */
  increment(key: string, windowMs: number): Promise<number>;
  /** Cuántas lleva la ventana actual, sin contar. */
  current(key: string, windowMs: number): Promise<number>;
}
