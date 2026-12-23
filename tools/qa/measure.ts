// 한 판을 두고 지표로 줄인다.
import {
  defaultStages,
  moveOptions,
  stationType,
  tileKeyOf,
  type GameState,
  type ItemId,
  type SlimeElement,
  type StationId,
} from "../../game/core.js";
import { play, randomFrom, search, type Skill, type Step } from "./player.js";
import { ordersOf, startOf } from "./train.js";
import type { Policy } from "./world.js";

// 행동력이 어디로 갔는가.
export const spendings = ["빈손 이동", "운반", "조리", "집기·놓기", "접시·제출", "못 쓰고 버림"] as const;
export type Spending = (typeof spendings)[number];

export type Game = {
  filled: number;
  // k번째 접시를 낸 턴.
  servedAt: number[];
  spent: Record<SlimeElement, Record<Spending, number>>;
  uses: Partial<Record<StationId, number>>;
  // 칸마다 밟은 횟수. "열,행"으로 센다.
  steps: Record<string, number>;
};

const points = (state: GameState, id: string) => state.actors[id]!.actionPoints;

function spendingOf({ before, after, decision }: Step): Spending {
  if (decision.kind === "end") return "못 쓰고 버림";
  const type = stationType(decision.station);
  if (type === "submission" || type === "dish-rack") return "접시·제출";
  // 손에 든 것이 그대로면 설비에 힘을 쓴 것이다.
  const same = JSON.stringify(before.actors[decision.actorId]!.carrying) ===
    JSON.stringify(after.actors[decision.actorId]!.carrying);
  return same ? "조리" : "집기·놓기";
}

export function summarise(path: Step[]): Game {
  const spent = Object.fromEntries(["lightning", "fire", "water", "earth"].map((element) =>
    [element, Object.fromEntries(spendings.map((name) => [name, 0]))])) as Game["spent"];
  const game: Game = { filled: 0, servedAt: [], spent, uses: {}, steps: {} };
  for (const step of path) {
    const { before, after, decision } = step;
    for (let count = before.filled; count < after.filled; count += 1) game.servedAt.push(before.turn);
    if (decision.kind === "end") {
      for (const [id, actor] of Object.entries(before.actors)) {
        spent[actor!.typeId]["못 쓰고 버림"] += points(before, id);
      }
      continue;
    }
    const actor = before.actors[decision.actorId]!;
    spent[actor.typeId][actor.carrying.length ? "운반" : "빈손 이동"] += decision.walk;
    if (decision.walk > 0) {
      const to = tileKeyOf(after.actors[decision.actorId]!);
      const route = moveOptions(before, decision.actorId).find((option) => tileKeyOf(option) === to)!;
      for (const tile of route.path.slice(1)) game.steps[tileKeyOf(tile)] = (game.steps[tileKeyOf(tile)] ?? 0) + 1;
    }
    if (!decision.reached) continue;
    spent[actor.typeId][spendingOf(step)] +=
      points(before, decision.actorId) - points(after, decision.actorId) - decision.walk;
    const type = stationType(decision.station);
    game.uses[type] = (game.uses[type] ?? 0) + 1;
  }
  game.filled = game.servedAt.length;
  return game;
}

// 실수율은 사람을 재서 얻은 값이 아니라 눈금이다. 세 실력을 서로 견주는 데 쓴다.
export const skills: Record<string, Skill> = {
  숙련: { ahead: 2, width: 4, slip: 0.02 },
  보통: { ahead: 1, width: 3, slip: 0.12 },
  초보: { ahead: 1, width: 1, slip: 0.35 },
};

// 제한 턴을 t로 바꿨다면 k개 이상 냈을 비율. byLimit[k][t-1]
export const byLimitOf = (results: Game[], orders: number, longest: number) =>
  Array.from({ length: orders }, (_, k) => Array.from({ length: longest }, (__, t) =>
    results.filter(({ servedAt }) => (servedAt[k] ?? Infinity) <= t + 1).length / results.length));

// 제한 턴을 늘려 끝까지 두게 하면, 제한을 바꿨을 때의 통과율을 한 번에 알 수 있다.
// 주문을 적으면 그 스테이지의 주문 대신 쓴다.
const startWith = (stage: string, turnLimit: number | null, seed: number, foods?: ItemId[]) =>
  startOf(stage, seed, defaultStages().map((one) => ({
    ...one, turnLimit: turnLimit ?? one.turnLimit, orders: foods ? ordersOf(foods) : one.orders,
  })));

export function measureGame(stage: string, turnLimit: number | null, policy: Policy, skill: Skill, seed: number, foods?: ItemId[]) {
  const path: Step[] = [];
  play(startWith(stage, turnLimit, seed, foods), policy, skill, randomFrom(seed), (step) => path.push(step));
  return summarise(path);
}

export const measureExpert = (stage: string, turnLimit: number, policy: Policy, width: number) =>
  summarise(search(startWith(stage, turnLimit, 1), policy, width));
