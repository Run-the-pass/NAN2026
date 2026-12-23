// 게임 상태를 화면이 쓰는 말로 옮긴다. Phaser도 React도 모르는 순수 함수라
// 지도와 정보 창이 같은 답을 쓰고, 테스트도 그림 없이 돈다.
import {
  allRecipes,
  blenderStage,
  dishConfig,
  incineratorConfig,
  isCooktop,
  isDish,
  recipeAt,
  recipes,
  stationElements,
  stationInstances,
  stationType,
  type Carried,
  type GameState,
  type ItemId,
  type SlimeTypeId,
  type StationId,
  type StationInstance,
  type StationInstanceId,
} from "../game/core.js";

export const foodArt = (item: ItemId) => `/food/${item}.png`;
export const stationArt = (type: StationId) => `/stations/${type}.png`;

// 아틀라스에서 이 설비가 지금 보여 줄 클립. 이름은 "파일:태그"다.
export function stationClip(state: GameState, { id, type }: StationInstance): string {
  const of = (tag: string | number) => `station-${type}:${tag}`;
  if (type === "dish-rack") return of(state.dishRacks[id]!.length);
  if (type === "dish-return") return of(state.dishReturns[id]!.length);
  if (type === "trash") return of(state.incinerators[id]!.count);
  if (type === "blender") {
    const blender = state.blenders[id]!;
    const stage = blenderStage(blender);
    return of(stage === "empty" ? stage : `${fruitOf(blender)}-${stage}`);
  }
  return of("idle");
}
const fruitOf = ({ fruit, food }: { fruit: ItemId | null; food: ItemId | null }) =>
  (food ?? fruit)!.split("-")[0]!;

// 설비 위에 놓인 물건. 믹서기 속은 그림에 이미 담겨 있어 정보 창만 쓴다.
export function heldAt(state: GameState, id: StationInstanceId): Carried | null {
  const type = stationType(id);
  if (type === "table") return state.tables[id]![0] ?? null;
  if (isCooktop(type)) return state.stoves[id]![0] ?? null;
  if (type === "washer") return state.washers[id]!.dishes[0] ?? null;
  if (type === "dish-return") return state.dishReturns[id]![0] ?? null;
  if (type === "blender") return state.blenders[id]!.food ?? state.blenders[id]!.fruit;
  return null;
}

export function stockAt(state: GameState, id: StationInstanceId) {
  const type = stationType(id);
  const of = (label: string, have: number, max: number) => ({ label, have, max });
  if (type === "dish-rack") return of("깨끗한 그릇", state.dishRacks[id]!.length, dishConfig.rackCapacity);
  if (type === "trash") return of("쌓인 쓰레기", state.incinerators[id]!.count, incineratorConfig.capacity);
  if (type === "dish-return") return of("더러운 그릇", state.dishReturns[id]!.length, dishConfig.returnCapacity);
  if (type === "washer") return of("맡긴 그릇", state.washers[id]!.dishes.length, dishConfig.washerCapacity);
  return null;
}

// 이 설비를 돌릴 수 있는 슬라임. 빈 목록은 누구나 쓴다는 뜻이다. 밸런스 파일을 고치면 화면 설명도 따라 바뀐다.
export function workersFor(type: StationId): SlimeTypeId[] {
  if (type === "table") return [];
  if (type === "washer") return stationElements.wash;
  if (type === "trash") return stationElements.burn;
  const cooks = allRecipes.filter((recipe) => recipe.station === type).flatMap((recipe) => recipe.workers);
  return [...new Set(type === "blender" ? [...stationElements.wash, ...cooks] : cooks)];
}

// 날재료부터 완성까지의 순서. 주문표가 "무엇을 어디로"를 그대로 적는다.
export type RecipeStep = { items: ItemId[]; station: StationId; workers: SlimeTypeId[] };
export function stepsFor(food: ItemId): RecipeStep[] {
  const recipe = recipes[food];
  if (!recipe) return [];
  const items = recipe.ingredients.map(({ itemId }) => itemId);
  return [
    ...items.flatMap(stepsFor),
    { items, station: recipe.station, workers: workersFor(recipe.station) },
  ];
}

export const jobsOf = (typeId: SlimeTypeId) =>
  [...new Set(stationInstances.map(({ type }) => type))].filter((type) => workersFor(type).includes(typeId));

// 재료나 그릇은 놓였는데 일할 슬라임이 아직 안 온 설비가 기다리는 속성.
// 지도에 이 속성을 띄우면 "다음은 누구 차례인가"를 외우지 않아도 된다.
export function waitingFor(state: GameState, { id, type }: StationInstance): SlimeTypeId | null {
  if (isCooktop(type)) {
    const item = state.stoves[id]![0];
    const recipe = item && state.workstations[id]!.status !== "COMPLETE" ? recipeAt(type, item) : null;
    return recipe?.workers[0] ?? null;
  }
  if (type === "blender") {
    const stage = blenderStage(state.blenders[id]!);
    if (stage === "needs-water") return stationElements.wash[0]!;
    return stage === "ready" ? recipeAt(type, state.blenders[id]!.fruit!)?.workers[0] ?? null : null;
  }
  if (type === "washer") {
    return state.washers[id]!.dishes.some(({ status }) => status === "dirty") ? stationElements.wash[0]! : null;
  }
  if (type === "trash") {
    return state.incinerators[id]!.count >= incineratorConfig.capacity ? stationElements.burn[0]! : null;
  }
  return null;
}

// 이번 행동으로 손과 설비 사이를 오간 것 하나. 접시만, 음식만, 담긴 접시째일 수 있다.
export function passed(before: Carried | undefined, after: Carried | undefined): { item: Carried; toHand: boolean } | null {
  if (JSON.stringify(before) === JSON.stringify(after)) return null;
  if (!before || !after) return { item: (after ?? before)!, toHand: Boolean(after) };
  if (!isDish(after)) return null;
  // 음식을 든 채 접시를 꺼내 담았다.
  if (!isDish(before)) return { item: { ...after, status: "clean", content: null }, toHand: true };
  const food = after.content ?? before.content;
  return food ? { item: food, toHand: after.content !== null } : null;
}

export type FxName =
  | `trail-${SlimeTypeId}` | "place" | "chips" | "splash" | "embers" | "oil"
  | "steam" | "smoke" | "zap" | "flame" | "shine" | "coins" | "lift";
export type StationEffect = { id: StationInstanceId; fx: FxName[]; work?: string };

// 두 상태를 견줘 설비에서 방금 일어난 일을 고른다. 한 번에 두 가지까지만
// 터뜨린다. 하나는 무슨 일인지, 다른 하나는 끝났는지를 알린다.
export function stationEffects(before: GameState, after: GameState): StationEffect[] {
  return stationInstances.flatMap(({ id, type }): StationEffect[] => {
    if (isCooktop(type)) {
      const [was, now] = [before.workstations[id]!, after.workstations[id]!];
      const finished = now.status === "COMPLETE" && was.status !== "COMPLETE";
      if (finished || now.progress > was.progress) {
        const cooking = ({ stove: "chips", oven: "embers", fryer: "oil" } as const)[type as "stove"];
        return [{ id, work: "work", fx: finished ? [cooking, "shine"] : [cooking] }];
      }
      return before.stoves[id]![0] !== after.stoves[id]![0] ? [{ id, fx: ["place"] }] : [];
    }
    if (type === "blender") {
      const [was, now] = [blenderStage(before.blenders[id]!), blenderStage(after.blenders[id]!)];
      if (was === now) return [];
      if (now === "ready") return [{ id, fx: ["splash"] }];
      if (now === "done") return [{ id, work: `${fruitOf(after.blenders[id]!)}-spin`, fx: ["zap", "shine"] }];
      return [{ id, fx: ["place"] }];
    }
    if (type === "washer") {
      const clean = (state: GameState) => state.washers[id]!.dishes.filter(({ status }) => status === "clean").length;
      const [was, now] = [before.washers[id]!, after.washers[id]!];
      if (clean(after) > clean(before)) return [{ id, work: "work", fx: ["splash", "shine"] }];
      if (now.progress > was.progress) return [{ id, work: "work", fx: ["splash"] }];
      return was.dishes.length !== now.dishes.length ? [{ id, fx: ["place"] }] : [];
    }
    if (type === "trash") {
      const [was, now] = [before.incinerators[id]!.count, after.incinerators[id]!.count];
      if (now < was) return [{ id, work: "work", fx: ["flame", "smoke"] }];
      return now > was ? [{ id, fx: ["smoke"] }] : [];
    }
    if (type === "submission") {
      return after.filled > before.filled ? [{ id, work: "work", fx: ["coins"] }] : [];
    }
    if (type === "table") {
      return JSON.stringify(before.tables[id]) !== JSON.stringify(after.tables[id]) ? [{ id, fx: ["place"] }] : [];
    }
    return [];
  });
}
