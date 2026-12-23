// 조작을 멈추고 들려줄 이야기. 무엇을 이미 봤는지(seen)만 기억하고, 지금 띄울
// 장면은 게임 상태에서 바로 계산한다. 장면마다 켜고 끄는 값을 따로 두지 않는다.
import {
  ENDLESS_ORDER_TURN_BONUS,
  RUSH_TURNS_LEFT,
  currentStage,
  isLastStage,
  stageRank,
  type ActorId,
  type GameState,
} from "../game/core.js";
import {
  actionPointLines,
  earthInfoLines,
  finalLines,
  openingLines,
  platedFoodLines,
  stageOpeningLines,
  tutorialCompleteLines,
  waterArrivalLines,
  type DialogueLine,
} from "./dialogue-script.js";
import { onTutorialStage, platedIntroReady, tutorialDone, waterIntroReady } from "./tutorial.js";

export type Scene = {
  id: string;
  lines: DialogueLine[];
  // 얼굴 없이 해설 상자만 띄운다.
  narration?: boolean;
  // 듣고 나면 턴을 넘긴다.
  endsTurn?: boolean;
  // 영업 시작 전 인사. 끝난 뒤에 "영업 시작"이 뜬다.
  opening?: boolean;
};

export function sceneFor(
  state: GameState,
  selected: ActorId | null,
  seen: ReadonlySet<string>,
): Scene | null {
  const stage = currentStage(state);
  const tutorial = onTutorialStage(state);
  const playing = tutorial && state.phase === "playing";
  const candidates: [boolean, Scene][] = [
    [tutorial, { id: "opening", lines: openingLines, opening: true }],
    [playing && selected === "earth-1", { id: "earth-info", lines: earthInfoLines }],
    [
      playing && state.actors["earth-1"]?.actionPoints === 0 && state.turnsLeft === stage.turnLimit,
      { id: "action-points", lines: actionPointLines, narration: true, endsTurn: true },
    ],
    [waterIntroReady(state), { id: "water-arrival", lines: waterArrivalLines, endsTurn: true }],
    [playing && platedIntroReady(state), { id: "plated-food", lines: platedFoodLines }],
    [tutorialDone(state), { id: "tutorial-complete", lines: tutorialCompleteLines }],
    [
      !tutorial && state.mode === "shift",
      { id: `stage-${stage.id}`, lines: stageOpeningLines(stage.id), opening: true },
    ],
    [
      state.mode === "shift" && state.phase === "won" && isLastStage(state),
      { id: "final", lines: finalLines },
    ],
  ];
  return candidates.find(([ready, scene]) => ready && !seen.has(scene.id))?.[1] ?? null;
}

// 지도 위쪽 벽에 잠깐 뜨는 알림. 턴은 저절로 넘어가므로 넘어간 순간을 알려야 한다.
export function noticeOf(before: GameState, after: GameState) {
  // 튜토리얼에서는 같은 자리에 안내가 뜬다.
  if (after.stageIndex !== before.stageIndex || after.phase !== "playing" || onTutorialStage(after)) return null;
  if (after.filled > before.filled) {
    if (after.mode === "endless") return { icon: "clock", text: `+${ENDLESS_ORDER_TURN_BONUS}턴` };
    if (stageRank(after) > stageRank(before)) return { icon: "star-on", text: `별 ${stageRank(after)}개` };
  }
  // 마감이 닥친 턴에는 "마감 임박" 글자가 따로 뜬다.
  if (after.turn > before.turn && after.turnsLeft !== RUSH_TURNS_LEFT) return { icon: "clock", text: `${after.turnsLeft}턴 남음` };
  return null;
}
