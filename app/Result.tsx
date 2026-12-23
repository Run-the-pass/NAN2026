"use client";

import { useEffect, useRef, useState } from "react";
import { currentStage, isLastStage } from "../game/core";
import type { Round } from "./round";
import SlimeSprite from "./SlimeSprite";
import { roundRank } from "./tutorial";

// 정산 숫자는 0에서부터 올라간다.
function CountUp({ value, delay = 0 }: { value: number; delay?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now() + delay;
    const step = (now: number) => {
      const ratio = Math.min(1, Math.max(0, (now - start) / 620));
      setShown(Math.round(value * ratio));
      if (ratio < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, delay]);
  return <>{shown}</>;
}

export default function Result({
  round: { state },
  onNext,
  onRetry,
  onLeave,
}: {
  round: Round;
  onNext: () => void;
  onRetry: () => void;
  onLeave: () => void;
}) {
  const main = useRef<HTMLButtonElement>(null);
  useEffect(() => main.current?.focus(), []);
  const stage = currentStage(state);
  const endless = state.mode === "endless";
  const won = state.phase === "won";
  const rank = roundRank(state);
  const next = won && !endless && !isLastStage(state);
  return (
    <section className="overlay" role="dialog" aria-modal="true" aria-labelledby="result-title">
      <div className="window result">
        <img
          id="result-title"
          className="result-title"
          src={won || endless ? "/text/business-end-title.png" : "/text/game-over-title.png"}
          alt={won || endless ? "영업 종료" : "게임 오버"}
        />
        <div className="result-crowd">
          {state.squad.map((typeId) => <SlimeSprite key={typeId} who={typeId} mood={won || endless ? "happy" : "tired"} />)}
        </div>
        {!endless && (
          <p className="result-stars" aria-label={`별 ${rank}개`}>
            {stage.stars.map((_, index) => (
              <img
                key={index}
                src={index < rank ? "/ui/star-on.png" : "/ui/star-off.png"}
                alt=""
                data-on={index < rank ? "" : undefined}
                style={{ animationDelay: `${300 + index * 240}ms` }}
              />
            ))}
          </p>
        )}
        <dl className="settle">
          <div><dt><img src="/food/plate.png" alt="" />낸 주문</dt><dd><CountUp value={state.filled} />건</dd></div>
          <div><dt><img src="/ui/clock.png" alt="" />남은 턴</dt><dd><CountUp value={state.turnsLeft} delay={360} />턴</dd></div>
        </dl>
        <div className="result-actions">
          {next && <button ref={main} className="button button-go" onClick={onNext}><img src="/ui/next.png" alt="" />다음 스테이지</button>}
          <button ref={next ? undefined : main} className="button button-retry" onClick={onRetry}><img src="/ui/retry.png" alt="" />다시 하기</button>
          <button className="button button-leave" onClick={onLeave}><img src="/ui/exit.png" alt="" />나가기</button>
        </div>
      </div>
    </section>
  );
}
