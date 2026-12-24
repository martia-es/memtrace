/** Descarga en flujo de un fichero JSON Lines (ADR-084): una línea por registro y el identificador para pedir el comprobante. */
export function jsonlResponse(file: { exportId: string; filename: string; rows: number; lines: AsyncIterable<string> }): Response {
  const encoder = new TextEncoder();
  const iterator = file.lines[Symbol.asyncIterator]();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await iterator.next();
        if (next.done) controller.close();
        else controller.enqueue(encoder.encode(`${next.value}\n`));
      } catch (error) {
        console.error("[export] stream failed:", error);
        controller.error(error);
      }
    },
    async cancel() {
      await iterator.return?.();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "X-Export-Id": file.exportId,
      "X-Export-Rows": String(file.rows),
      "Cache-Control": "no-store",
    },
  });
}
