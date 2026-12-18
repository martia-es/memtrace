import type { LiveFeedService } from "@/application/live-feed-service";
import type { TenantScope } from "@/domain/tenant";

const HEARTBEAT_MS = 15_000;

/**
 * Respuesta `text/event-stream` (SSE) con los avisos de un experimento. Cada aviso es `{"at": <ms>}`; no lleva datos.
 * El latido mantiene viva la conexión a través de proxies. Sin sitio libre responde 503 y el dashboard usa su respaldo.
 */
export function liveStreamResponse(request: Request, feed: LiveFeedService, scope: TenantScope): Response {
  if (feed.listenerCount >= feed.maxListeners) {
    return new Response(JSON.stringify({ title: "Service Unavailable", status: 503, detail: "Too many live connections" }), {
      status: 503,
      headers: { "content-type": "application/problem+json", "retry-after": "30" },
    });
  }
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };
      send("retry: 3000\n: connected\n\n");
      const unsubscribe = feed.subscribe(scope, (at) => send(`data: ${JSON.stringify({ at })}\n\n`));
      const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);
      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          /* ya cerrado */
        }
      };
      request.signal.addEventListener("abort", cleanup, { once: true });
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive", "x-accel-buffering": "no" },
  });
}
