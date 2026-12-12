export const documentAdapters: Array<{ matches: (value: unknown) => boolean; convert: (value: any) => unknown }> = [];
/** Register a converter once for a custom document type. */
export function registerDocumentAdapter<T>(matches: (value: unknown) => value is T, convert: (value: T) => unknown): void {
  documentAdapters.push({ matches, convert });
}
