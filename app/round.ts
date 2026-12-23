// 한 판의 진행. 게임 상태에 "누구를 골랐나"와 "어떤 이야기를 들었나"를 더한
// 값 하나로 돌린다. 되돌리기는 이 값을 통째로 되살리면 끝난다.
import {
  currentStage,
  defaultStages,
  endTurn,
  initialEndlessState,
  initialState,
  nextReadyActor,
  nextStage,
  stageIndexOf,
  type ActorId,
  type GameState,
  type SlimeTypeId,
} from "../game/core.js";
import { sceneFor } from "./narration.js";
import { activeActorIds, finishTutorial, onTutorialStage, prepareTutorialState, tutorialCue } from "./tutorial.js";

export type Round = {
  state: GameState;
  selected: ActorId | null;
  seen: ReadonlySet<string>;
};

export const SEED = 2026;
const SQUAD: SlimeTypeId[] = ["water", "fire", "lightning", "earth"];

// 다시 도전할 때는 이미 들은 영업 인사를 되풀이하지 않는다.
export function openRound(id: string, retry = false, seed = SEED): Round {
  const state = id === "endless"
    ? initialEndlessState(seed, SQUAD)
    : prepareTutorialState(initialState(seed, SQUAD, defaultStages(), Math.max(0, stageIndexOf(id))));
  return { state, selected: null, seen: new Set(retry ? [`stage-${id}`] : []) };
}

export const openNextStage = (round: Round): Round => ({
  state: nextStage(round.state),
  selected: null,
  seen: new Set(),
});

export const sceneOf = ({ state, selected, seen }: Round) => sceneFor(state, selected, seen);

export const cueOf = (round: Round) =>
  round.state.phase === "playing" && !sceneOf(round)
    ? tutorialCue(round.state, round.selected, currentStage(round.state).turnLimit)
    : null;

// 다음 턴. 튜토리얼은 안내가 지목한 슬라임을, 아니면 첫 번째로 움직일 수 있는
// 슬라임을 골라 준다.
export function passTurn(round: Round): Round {
  const state = endTurn(round.state);
  const guided = onTutorialStage(state)
    ? tutorialCue(state, null, currentStage(state).turnLimit)?.actor
    : null;
  const ready = [...(guided ? [guided] : []), ...activeActorIds(state)].find(
    (id) => (state.actors[id]?.actionPoints ?? 0) > 0,
  );
  return { ...round, state, selected: ready ?? null };
}

// 고른 슬라임이 행동력을 다 썼으면 다음 슬라임으로, 모두 썼으면 다음 턴으로
// 넘긴다. 이야기가 남아 있으면 먼저 듣는다.
function settle(round: Round): Round {
  const { state, selected } = round;
  if (state.phase !== "playing" || !selected || sceneOf(round)) return round;
  if ((state.actors[selected]?.actionPoints ?? 0) > 0) return round;
  const next = nextReadyActor(state, activeActorIds(state), selected);
  return next ? { ...round, selected: next } : passTurn(round);
}

export const act = (round: Round, change: (state: GameState) => GameState): Round =>
  settle({ ...round, state: finishTutorial(change(round.state)) });

// 거절된 행동은 되돌릴 것이 없다.
export const acted = (before: Round, after: Round) =>
  Object.entries(after.state.actors).some(
    ([id, actor]) => actor!.acts > (before.state.actors[id]?.acts ?? 0),
  );

export function finishScene(round: Round): Round {
  const scene = sceneOf(round);
  if (!scene) return round;
  const heard = { ...round, seen: new Set([...round.seen, scene.id]) };
  return scene.endsTurn ? passTurn(heard) : settle(heard);
}
