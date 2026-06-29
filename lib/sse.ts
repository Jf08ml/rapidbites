// Server-Sent Events helper: holds the connection open and polls `fetchData`
// on the server, emitting only when the payload changes. The client uses a
// single EventSource instead of polling. Works on serverless (the connection
// may be recycled; EventSource auto-reconnects).

interface SseOptions {
  signal: AbortSignal;
  fetchData: () => Promise<unknown>;
  intervalMs?: number;
}

export function sseStream({ signal, fetchData, intervalMs = 2000 }: SseOptions): Response {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let lastHash = "";
      let closed = false;
      let running = false;

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(poll);
        clearInterval(heartbeat);
        try { controller.close(); } catch { /* already closed */ }
      };

      const tick = async () => {
        if (closed || running) return; // avoid overlapping queries
        running = true;
        try {
          const data = await fetchData();
          const hash = JSON.stringify(data);
          if (!closed && hash !== lastHash) {
            lastHash = hash;
            controller.enqueue(encoder.encode(`data: ${hash}\n\n`));
          }
        } catch {
          /* keep the stream alive on transient errors */
        } finally {
          running = false;
        }
      };

      const poll = setInterval(tick, intervalMs);
      // Comment line keeps proxies/the connection from timing out.
      const heartbeat = setInterval(() => {
        if (!closed) {
          try { controller.enqueue(encoder.encode(": ping\n\n")); } catch { cleanup(); }
        }
      }, 25000);

      signal.addEventListener("abort", cleanup);
      void tick(); // emit immediately on connect
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
