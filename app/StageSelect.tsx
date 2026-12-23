"use client";

import { useState } from "react";
import { defaultStages, gameModes, itemLabel, type GameMode, type SlimeTypeId, type Stage } from "../game/core";
import type { Speaker } from "./dialogue-script";
import { SettingsButton } from "./Music";
import { Dish } from "./Orders";
import { endlessUnlocked, shiftStars, stageUnlocked, type StageProgress } from "./progress";
import SlimeSprite from "./SlimeSprite";

const Stars = ({ have }: { have: number }) => (
  <span className="stars" aria-hidden>
    {[0, 1, 2].map((index) => <img key={index} src={index < have ? "/ui/star-on.png" : "/ui/star-off.png"} alt="" />)}
  </span>
);

// 노점마다 주인이 있다. 차양 색도 주인을 따른다.
const keepers: SlimeTypeId[] = ["earth", "water", "fire", "lightning"];

// 열린 노점은 받을 주문을 진열장에 그대로 늘어놓는다. 못 여는 곳은 셔터와 자물쇠로만 알린다.
function Stall({ stage, keeper, progress, onPick }: { stage: Stage; keeper: SlimeTypeId; progress: StageProgress; onPick: () => void }) {
  const open = stageUnlocked(progress, stage.id);
  const stars = progress[stage.id] ?? 0;
  const foods = stage.orders.map(({ foodId }) => foodId);
  const shelf = Math.ceil(foods.length / 2);
  const tutorial = stage.id === "0";
  return (
    <button
      type="button"
      className="shop stall"
      disabled={!open}
      style={{ backgroundImage: `url(/ui/stall-${keeper}${open ? "" : "-shut"}.png)` }}
      aria-label={open
        ? `${tutorial ? "튜토리얼" : `스테이지 ${stage.id}`}, ${[...new Set(foods.map(itemLabel))].join(", ")}, 별 ${stars}개`
        : `스테이지 ${stage.id} 잠김`}
      onClick={onPick}
    >
      <img className="stall-number" src={`/text/stage-number-${stage.id}.png`} alt="" />
      {open ? (
        <>
          <span className="shop-crew"><SlimeSprite who={keeper} mood={stars ? "happy" : "idle"} /></span>
          {[foods.slice(0, shelf), foods.slice(shelf)].map((row, index) => (
            <span key={index} className="stall-shelf">{row.map((item, at) => <Dish key={at} item={item} />)}</span>
          ))}
          <Stars have={stars} />
        </>
      ) : <Lock />}
    </button>
  );
}

const Lock = () => <img className="shop-lock" src="/ui/lock.png" alt="" />;
const crews: Record<GameMode["id"], Speaker[]> = { shift: ["water", "chief", "earth"], endless: ["fire", "lightning"] };

export default function StageSelect({
  progress,
  onPick,
  onBack,
}: {
  progress: StageProgress;
  onPick: (stageId: string) => void;
  onBack: () => void;
}) {
  const [showStages, setShowStages] = useState(false);
  const stars = shiftStars(progress);
  return (
    <main className="scene select">
      <header className="select-bar">
        <button type="button" className="button" onClick={() => (showStages ? setShowStages(false) : onBack())}>
          <img src="/ui/back.png" alt="" />뒤로
        </button>
        <h1>
          <img src={showStages ? "/text/stage-select-title.png" : "/text/mode-select-title.png"} alt={showStages ? "스테이지 선택" : "모드 선택"} />
        </h1>
        <SettingsButton />
      </header>
      <div className="shops">
        {showStages
          ? defaultStages().map((stage, index) => (
            <Stall key={stage.id} stage={stage} keeper={keepers[index % keepers.length]!} progress={progress} onPick={() => onPick(stage.id)} />
          ))
          : gameModes.map(({ id, name }) => {
            const open = id === "shift" || endlessUnlocked(progress);
            return (
              <button
                key={id}
                type="button"
                className="shop mode"
                disabled={!open}
                aria-label={!open ? `${name} 잠김` : id === "shift" ? `${name}, 별 ${stars.max}개 중 ${stars.have}개` : name}
                style={{ backgroundImage: `url(/ui/shop-${id}${open ? "" : "-shut"}.png)` }}
                onClick={() => (id === "shift" ? setShowStages(true) : onPick(id))}
              >
                <b>{name}</b>
                {open ? (
                  <>
                    <span className="shop-crew">{crews[id].map((who) => <SlimeSprite key={who} who={who} mood={who === "chief" ? "happy" : "idle"} />)}</span>
                    {id === "shift" && <span className="mode-stars"><img src="/ui/star-on.png" alt="" />{stars.have}/{stars.max}</span>}
                  </>
                ) : <Lock />}
              </button>
            );
          })}
      </div>
    </main>
  );
}
