"use client";

import { useEffect, useRef } from "react";
import { openKitchen, type Kitchen as View, type KitchenFrame, type KitchenHandlers } from "./KitchenScene";

export default function Kitchen({
  frame,
  handlers,
  paused,
}: {
  frame: KitchenFrame;
  handlers: KitchenHandlers;
  paused: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const latest = useRef({ frame, handlers });

  useEffect(() => {
    latest.current = { frame, handlers };
    view.current?.sync(frame);
  });

  useEffect(() => {
    view.current = openKitchen(host.current!, () => latest.current);
    return () => {
      view.current?.destroy();
      view.current = null;
    };
  }, []);

  useEffect(() => view.current?.setPaused(paused), [paused]);

  return <div className="kitchen" ref={host} role="img" aria-label="위에서 내려다본 주방" />;
}
