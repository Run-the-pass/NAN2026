import type { CSSProperties } from "react";
import type { Speaker } from "./dialogue-script";

// art/slimes.lua의 태그별 장 수와 한 장이 머무는 시간. 성격은 숨쉬는 빠르기에서 나온다.
const FRAMES = { idle: 8, happy: 8, tired: 6 };
// 점장은 모자가 커서 한 장이 60칸이다. 몸 크기는 40칸인 다른 슬라임과 같다.
const CHIEF_ZOOM = 60 / 40;
const IDLE_MS: Record<Speaker, number> = { water: 170, fire: 140, lightning: 130, earth: 240, chief: 200 };

export default function SlimeSprite({ who, mood = "idle" }: { who: Speaker; mood?: keyof typeof FRAMES }) {
  const frame = mood === "idle" ? IDLE_MS[who] : mood === "happy" ? 110 : 300;
  return (
    <i
      className="slime"
      aria-hidden
      style={{
        zoom: who === "chief" ? CHIEF_ZOOM : undefined,
        backgroundImage: `url(/slimes/${who}-${mood}.png)`,
        "--frames": FRAMES[mood],
        "--beat": `${frame * FRAMES[mood]}ms`,
      } as CSSProperties}
    />
  );
}
