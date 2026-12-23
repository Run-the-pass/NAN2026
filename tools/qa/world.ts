// 에이전트가 보는 세계. 게임 코어를 그대로 불러 쓰고 규칙을 따로 흉내 내지 않는다.
//
// 한 번의 결정은 "슬라임 하나를 설비 하나로 보내 상호작용한다"이다. 걷기와
// 상호작용을 한 칸씩 쪼개면 판 하나가 200수를 넘어 학습이 되지 않는다.
import {
  actionCost,
  activeOrders,
  endTurn,
  interactActor,
  isDish,
  isWalkable,
  maxActionPoints,
  moveActor,
  neighboursOf,
  recipes,
  servedBare,
  stationElements,
  stationInstances,
  stationInstancesByType,
  stationType,
  tileKeyOf,
  upcomingOrders,
  type ActorId,
  type ActorState,
  type Carried,
  type GameState,
  type ItemId,
  type SlimeElement,
  type StationId,
  type StationInstance,
  type StationInstanceId,
  type TilePosition,
} from "../../game/core.js";

// ---------- 거리: 벽만 보는 최단 걸음 수. 맵이 고정이라 한 번만 잰다.
const access = new Map<StationInstanceId, TilePosition[]>(
  stationInstances.map((station) => [
    station.id,
    station.tiles.flatMap(neighboursOf).filter(isWalkable),
  ]),
);

const distances = new Map<StationInstanceId, Map<string, number>>(
  stationInstances.map(({ id }) => {
    const from = new Map<string, number>(access.get(id)!.map((tile) => [tileKeyOf(tile), 0]));
    const queue = [...access.get(id)!];
    for (let at = 0; at < queue.length; at += 1) {
      const step = from.get(tileKeyOf(queue[at]!))!;
      for (const side of neighboursOf(queue[at]!)) {
        const key = tileKeyOf(side);
        if (from.has(key) || !isWalkable(side)) continue;
        from.set(key, step + 1);
        queue.push(side);
      }
    }
    return [id, from];
  }),
);

export const walkTo = (tile: TilePosition, station: StationInstanceId) =>
  distances.get(station)!.get(tileKeyOf(tile)) ?? 99;

const nearest = (tile: TilePosition, type: StationId) =>
  Math.min(...stationInstancesByType[type].map(({ id }) => walkTo(tile, id)));

// 설 자리를 남이 다 차지했으면 비켜 줄 때까지 기다려야 한다.
const jammed = (state: GameState, actor: ActorState, station: StationInstanceId) =>
  access.get(station)!.every((tile) =>
    Object.values(state.actors).some((one) => one !== actor && one!.col === tile.col && one!.row === tile.row))
    ? 2 : 0;

const between = new Map<string, number>();
function stationGap(from: StationInstanceId, type: StationId) {
  const key = `${from}>${type}`;
  let gap = between.get(key);
  if (gap === undefined) {
    gap = Math.min(...access.get(from)!.map((tile) => nearest(tile, type)));
    between.set(key, gap);
  }
  return gap;
}

// ---------- 결정
export type Decision =
  | { kind: "use"; actorId: ActorId; station: StationInstanceId; walk: number; reached: boolean }
  | { kind: "end" };
export type Option = { decision: Decision; after: GameState };

const occupied = (state: GameState, except: ActorId) =>
  new Set(
    Object.entries(state.actors)
      .filter(([id]) => id !== except)
      .map(([, actor]) => tileKeyOf(actor!)),
  );

// 이번 턴 행동력으로 설비 쪽으로 걸어간다. 닿으면 멈추고, 못 닿으면 가장
// 가까워지는 칸에 선다.
export function walkToward(state: GameState, actorId: ActorId, station: StationInstance) {
  const actor = state.actors[actorId]!;
  const steps = Math.floor(actor.actionPoints / actionCost.move);
  const blocked = occupied(state, actorId);
  const start = { col: actor.col, row: actor.row };
  let best = { tile: start, left: walkTo(start, station.id), cost: 0 };
  const seen = new Set([tileKeyOf(start)]);
  let edge: TilePosition[] = [start];
  for (let step = 1; step <= steps && best.left > 0; step += 1) {
    const next: TilePosition[] = [];
    for (const tile of edge) {
      for (const side of neighboursOf(tile)) {
        const key = tileKeyOf(side);
        if (seen.has(key) || blocked.has(key) || !isWalkable(side)) continue;
        seen.add(key);
        next.push(side);
        const left = walkTo(side, station.id);
        if (left < best.left) best = { tile: side, left, cost: step };
      }
    }
    edge = next;
  }
  return {
    state: best.cost > 0 ? moveActor(state, actorId, best.tile) : state,
    walk: best.cost,
    arrived: best.left === 0,
  };
}

// 설비 앞에 서 있다고 치고 코어에 물어본다. 거절당하지 않으면 뜻이 있는 일이다.
function wouldAccept(state: GameState, actorId: ActorId, station: StationInstance) {
  const actor = state.actors[actorId]!;
  const spot = access.get(station.id)![0]!;
  const near = {
    ...state,
    refusal: null,
    actors: { ...state.actors, [actorId]: { ...actor, ...spot, actionPoints: Math.max(1, actor.actionPoints) } },
  };
  return interactActor(near, actorId, station.id).refusal === null;
}

// 지금 고를 수 있는 모든 결정과 그 결과. 규칙에 어긋나는 것은 넣지 않는다.
export function optionsFor(state: GameState): Option[] {
  const options: Option[] = [{ decision: { kind: "end" }, after: endTurn(state) }];
  for (const [actorId, actor] of Object.entries(state.actors)) {
    if (actor!.actionPoints < 1) continue;
    for (const station of stationInstances) {
      if (!wouldAccept(state, actorId, station)) continue;
      const moved = walkToward(state, actorId, station);
      const ready = moved.arrived && moved.state.actors[actorId]!.actionPoints > 0;
      if (!ready && moved.walk === 0) continue;
      options.push({
        decision: { kind: "use", actorId, station: station.id, walk: moved.walk, reached: ready },
        after: ready ? interactActor(moved.state, actorId, station.id) : moved.state,
      });
    }
  }
  return options;
}

// ---------- 주문까지 남은 일. 상태 가치의 바탕이다.
export type Remaining = { steps: number; walk: number };

const contentOf = (carried: Carried) => (isDish(carried) ? carried.content : carried);

type Thing = { item: ItemId; plated: boolean; station?: StationInstanceId; actor?: ActorState; used?: boolean };
// 이미 주문에 배정한 슬라임. 한 마리가 두 주문을 동시에 맡는 것처럼 세지 않는다.
type Things = Thing[] & { busy: Set<ActorState>; plate: Remaining };

function thingsIn(state: GameState): Things {
  const things = Object.assign([] as Thing[], { busy: new Set<ActorState>(), plate: plateCost(state) });
  for (const actor of Object.values(state.actors)) {
    for (const held of actor!.carrying) {
      const item = contentOf(held);
      if (item) things.push({ item, plated: isDish(held), actor: actor! });
    }
  }
  for (const [id, items] of Object.entries(state.stoves)) {
    if (items![0]) things.push({ item: items![0], plated: false, station: id as StationInstanceId });
  }
  for (const [id, items] of Object.entries(state.tables)) {
    const item = items![0] && contentOf(items![0]);
    if (item) things.push({ item, plated: isDish(items![0]!), station: id as StationInstanceId });
  }
  for (const [id, blender] of Object.entries(state.blenders)) {
    const item = blender!.food ?? blender!.fruit;
    if (item) things.push({ item, plated: false, station: id as StationInstanceId });
  }
  return things;
}

// 깨끗한 그릇이 하나도 없으면 씻어서 마련하는 일이 먼저다. 설거지에 가장 가까운
// 그릇 하나를 기준으로 센다.
function plateCost(state: GameState): Remaining {
  const actors = Object.values(state.actors) as ActorState[];
  const empties = actors.flatMap((actor) => actor.carrying.flatMap((held) =>
    isDish(held) && !held.content ? [{ actor, status: held.status }] : []));
  if (Object.values(state.dishRacks).some((rack) => rack!.length) || empties.some(({ status }) => status === "clean")) {
    return { steps: 0, walk: 0 };
  }
  const closest = (list: ActorState[], type: StationId) =>
    Math.min(12, ...list.map((actor) => nearest(actor, type) * pace(actor)));
  const washed = Object.values(state.washers).flatMap((washer) => washer!.dishes);
  if (washed.some(({ status }) => status === "clean")) {
    return { steps: 1, walk: closest(actors.filter(({ carrying }) => !carrying.length), "washer") };
  }
  const washing = closest(actors.filter(({ typeId }) => stationElements.wash.includes(typeId)), "washer");
  if (washed.length) return { steps: 2, walk: washing };
  const holders = empties.map(({ actor }) => actor);
  if (holders.length) return { steps: 3, walk: washing + closest(holders, "washer") };
  const back = stationInstancesByType["dish-return"][0]!.id;
  return Object.values(state.dishReturns).some((dishes) => dishes!.length)
    ? { steps: 4, walk: washing + closest(actors, "dish-return") + stationGap(back, "washer") }
    // 그릇이 모두 음식에 쓰이는 중이다. 하나를 내야 돌아온다.
    : { steps: 6, walk: washing };
}

// 걸음을 시간으로 바꾼다. 행동력이 두 배인 슬라임은 같은 거리를 절반에 간다.
const pace = (actor: ActorState) => 2 / maxActionPoints(actor.typeId);

// 설비에 놓인 것을 가지러 갈 빈손. 다 바쁘면 손을 비우는 수고를 더한다.
function fetcherFor(things: Things, state: GameState, station: StationInstanceId) {
  let actor: ActorState | null = null;
  for (const one of Object.values(state.actors)) {
    if (one!.carrying.length || things.busy.has(one!)) continue;
    if (!actor || walkTo(one!, station) * pace(one!) < walkTo(actor, station) * pace(actor)) actor = one!;
  }
  return { actor, walk: actor ? walkTo(actor, station) * pace(actor) : 6 };
}

const gapTo = (thing: Thing, type: StationId) =>
  thing.actor ? nearest(thing.actor, type) * pace(thing.actor) : stationGap(thing.station!, type);

// 완성 음식을 접시에 담아 내기까지.
function serveCost(things: Things, state: GameState, thing: Thing): Remaining {
  if (thing.station) {
    // 가지러 온 슬라임이 그 자리에서 이어서 나른다.
    const fetcher = fetcherFor(things, state, thing.station);
    const carrier = fetcher.actor ?? Object.values(state.actors)[0]!;
    const served = serveCost(things, state, { ...thing, station: undefined, actor: { ...carrier, ...access.get(thing.station)![0]! } });
    return { steps: served.steps + 1, walk: served.walk + fetcher.walk };
  }
  return thing.plated || servedBare(thing.item)
    ? { steps: 1, walk: gapTo(thing, "submission") }
    : { steps: 2 + things.plate.steps, walk: gapTo(thing, "dish-rack") + 1 + things.plate.walk };
}

const boxOf: Partial<Record<ItemId, StationId>> = {
  potato: "potato-box", carrot: "carrot-box", cabbage: "cabbage-box",
  banana: "banana-box", strawberry: "strawberry-box", mushroom: "mushroom-box",
};

function take(things: Things, state: GameState, test: (thing: Thing) => boolean, cost: (thing: Thing) => Remaining) {
  let best: { thing: Thing; cost: Remaining } | null = null;
  for (const thing of things) {
    if (thing.used || !test(thing)) continue;
    const value = cost(thing);
    if (!best || value.steps * 3 + value.walk < best.cost.steps * 3 + best.cost.walk) best = { thing, cost: value };
  }
  if (best) {
    best.thing.used = true;
    const carrier = best.thing.actor ??
      (best.cost.walk > 0 ? fetcherFor(things, state, best.thing.station!).actor : null);
    if (carrier) things.busy.add(carrier);
  }
  return best?.cost ?? null;
}

// 음식 하나를 손에 넣기까지(접시·제출 제외) 남은 일.
function cookCost(state: GameState, things: Things, food: ItemId): Remaining {
  const recipe = recipes[food]!;
  if (recipe.station === "table") {
    // 두 재료를 각각 준비해 테이블에서 합친다. 먼저 놓인 쪽은 그대로 두고,
    // 다른 테이블에 놓인 쪽은 집어서 옮겨야 한다.
    let waiting = false;
    return recipe.ingredients.reduce<Remaining>(
      (sum, { itemId }) => {
        const ready = take(things, state, ({ item }) => item === itemId, (thing) => {
          if (thing.actor) return { steps: 1, walk: gapTo(thing, "table") };
          const settled = stationType(thing.station!) === "table" && !waiting;
          if (settled) return { steps: 0, walk: 0 };
          return {
            steps: 2,
            walk: gapTo(thing, "table") + fetcherFor(things, state, thing.station!).walk,
          };
        });
        if (ready?.steps === 0) waiting = true;
        const part = ready ?? cookCost(state, things, itemId);
        return { steps: sum.steps + part.steps + (ready ? 0 : 2), walk: sum.walk + part.walk };
      },
      { steps: 0, walk: 0 },
    );
  }
  const raw = recipe.ingredients[0]!.itemId;
  const extra = recipe.station === "blender" ? 1 : 0;
  // 조리는 정해진 속성만 한다. 그 슬라임이 와야 하는 거리도 남은 일이다.
  const comes = (workers: SlimeElement[], stations: StationInstance[]) =>
    Math.min(...Object.values(state.actors)
      .filter((actor) => workers.includes(actor!.typeId))
      .flatMap((actor) => stations.map(({ id }) => walkTo(actor!, id) * pace(actor!) + jammed(state, actor!, id))));
  const workerWalk = (stations: StationInstance[]) =>
    comes(recipe.workers, stations) + (extra ? comes(stationElements.wash, stations) : 0);
  const cookers = stationInstancesByType[recipe.station];
  const byWorker = (actor?: ActorState | null) =>
    Boolean(actor && !extra && recipe.workers.includes(actor.typeId));
  const started = take(things, state, ({ item, station }) =>
    item === raw && Boolean(station) && stationType(station!) === recipe.station,
    ({ station }) => ({
      steps: 1 + (extra && !state.blenders[station!]!.water ? 1 : 0),
      walk: comes(recipe.workers, cookers.filter(({ id }) => id === station)) +
        (extra && !state.blenders[station!]!.water
          ? comes(stationElements.wash, cookers.filter(({ id }) => id === station))
          : 0),
    }));
  if (started) return started;
  const held = take(things, state, ({ item, station }) =>
    item === raw && (!station || stationType(station) === "table"),
    (thing) => ({
      steps: 2 + extra + (thing.actor ? 0 : 1),
      walk: gapTo(thing, recipe.station) +
        (thing.actor ? 0 : fetcherFor(things, state, thing.station!).walk) +
        (byWorker(thing.actor) ? 0 : workerWalk(cookers)),
    }));
  if (held) return held;
  const box = stationInstancesByType[boxOf[raw]!][0]!;
  const fetcher = fetcherFor(things, state, box.id);
  if (fetcher.actor) things.busy.add(fetcher.actor);
  return {
    steps: 3 + extra + (fetcher.actor ? 0 : 2),
    walk: stationGap(box.id, recipe.station) + fetcher.walk +
      (byWorker(fetcher.actor) ? 0 : workerWalk(cookers)),
  };
}

export function remainingFor(state: GameState, things: Things, food: ItemId): Remaining {
  const cooked = take(things, state, ({ item }) => item === food, (thing) => serveCost(things, state, thing));
  if (cooked) return cooked;
  const making = cookCost(state, things, food);
  const bare = servedBare(food);
  return {
    steps: making.steps + (bare ? 2 : 3 + things.plate.steps),
    walk: making.walk + (bare ? 0 : things.plate.walk) + stationGap(stationInstancesByType[recipes[food]!.station][0]!.id, bare ? "submission" : "dish-rack") + 1,
  };
}

// ---------- 상태의 가치
const SLOTS = 3;
const GLOBALS = 9;
export type View = { orders: (Remaining | null)[]; globals: number[] };

// 상태를 가치 계산에 필요한 숫자로 줄인다. 앞 세 주문의 남은 일과 자원의 여유다.
export function viewOf(state: GameState): View {
  const things = thingsIn(state);
  const queue = [...activeOrders(state), ...upcomingOrders(state)];
  const orders = Array.from({ length: SLOTS }, (_, slot) =>
    queue[slot] ? remainingFor(state, things, queue[slot]!.foodId) : null);
  const actors = Object.values(state.actors) as ActorState[];
  const count = <T>(lists: (T[] | undefined)[]) => lists.reduce((sum, list) => sum + list!.length, 0);
  const clean = count(Object.values(state.dishRacks)) +
    actors.flatMap(({ carrying }) => carrying).filter((one) => isDish(one) && one.status === "clean").length;
  const washers = Object.values(state.washers).flatMap((one) => one!.dishes);
  return {
    orders,
    globals: [
      // 손에 들었지만 앞 세 주문에 쓸 데가 없는 것.
      things.filter(({ used, actor }) => !used && actor).length,
      things.filter(({ used, station }) => !used && station).length,
      actors.filter(({ carrying }) => carrying.length === 0).length,
      actors.reduce((sum, one) => sum + one.actionPoints, 0) / 10,
      clean < 1 ? 1 : 0,
      Math.min(3, clean) / 3,
      count(Object.values(state.dishReturns)) / 5,
      washers.filter(({ status }) => status === "clean").length / 3,
      washers.filter(({ status }) => status === "dirty").length / 3,
    ],
  };
}

// 정책의 전부. 주문 자리마다 [남은 일 한 번의 무게, 한 걸음의 무게, 기본 할인]과
// 자원 항목의 무게다. 처음 값은 사람이 어림한 것이고 학습이 고친다.
export type Policy = number[];
export const firstGuess: Policy = [
  0.045, 0.045, 0,
  0.022, 0.022, 0.1,
  0.018, 0.018, 0.25,
  -0.05, -0.02, 0.01, 0, -0.1, 0, 0, 0, 0,
];
export const spread: Policy = [
  0.015, 0.015, 0.05,
  0.01, 0.01, 0.1,
  0.01, 0.01, 0.15,
  0.05, 0.03, 0.02, 0.02, 0.1, 0.1, 0.05, 0.05, 0.05,
];

export function valueOf(state: GameState, policy: Policy) {
  if (state.phase !== "playing") return 0;
  const { orders, globals } = viewOf(state);
  let sum = 0;
  orders.forEach((left, slot) => {
    if (!left) return;
    const at = slot * 3;
    sum += Math.exp(-(policy[at]! * left.steps + policy[at + 1]! * left.walk + policy[at + 2]!));
  });
  for (let at = 0; at < GLOBALS; at += 1) sum += policy[SLOTS * 3 + at]! * globals[at]!;
  return sum;
}
