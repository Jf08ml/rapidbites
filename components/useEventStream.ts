"use client";

import { useEffect, useRef } from "react";

// Subscribes to a Server-Sent Events endpoint and calls `onData` with each
// parsed JSON payload. EventSource auto-reconnects on transient errors, so the
// connection survives serverless function recycling.
export function useEventStream<T>(url: string, onData: (data: T) => void) {
  const cb = useRef(onData);
  useEffect(() => {
    cb.current = onData;
  }, [onData]);

  useEffect(() => {
    const es = new EventSource(url);
    es.onmessage = (e) => {
      try {
        cb.current(JSON.parse(e.data) as T);
      } catch {
        /* ignore malformed frame */
      }
    };
    return () => es.close();
  }, [url]);
}
