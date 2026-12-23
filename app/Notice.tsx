import { useState } from "react";
import type { GameState } from "../game/core";
import { noticeOf } from "./narration";

export default function Notice({ state }: { state: GameState }) {
  const [before, setBefore] = useState(state);
  const [shown, setShown] = useState<{ icon: string; text: string } | null>(null);
  if (state !== before) {
    setBefore(state);
    const next = noticeOf(before, state);
    if (next) setShown(next);
  }
  return shown && (
    <p className="notice" key={shown.text} role="status" onAnimationEnd={() => setShown(null)}>
      <img src={`/ui/${shown.icon}.png`} alt="" />{shown.text}
    </p>
  );
}
