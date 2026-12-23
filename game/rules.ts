// 게임 규칙. 이동·상호작용·턴 종료가 상태를 받아 다음 상태를 돌려준다.
// 화면도 시계도 모르므로 테스트·CLI·QA 엔진이 같은 함수를 그대로 돌린다.
import {
  ENDLESS_ORDER_TURN_BONUS,
  actionCost,
  allRecipes,
  boxItems,
  carriedLabel,
  dishConfig,
  elementNames,
  incineratorConfig,
  isBoxStation,
  isCookedFood,
  isCooktop,
  isDish,
  itemLabel,
  maxActionPoints,
  orderConfig,
  recipeAt,
  servedBare,
  stationElements,
  stationLabels,
  withParticle,
  type ActorId,
  type ActorStatus,
  type Carried,
  type Dish,
  type ItemId,
  type SlimeElement,
  type StationId,
  type StationInstance,
  type StationInstanceId,
  type TilePosition,
} from "./data.js";
import {
  inMap,
  isWalkable,
  neighboursOf,
  sameTile,
  stationInstancesByType,
  stationsById,
  tileKeyOf,
} from "./kitchen.js";
import {
  activeOrders,
  advanceSeed,
  currentStage,
  endlessOrders,
  orderComplete,
  passMark,
  roundResult,
  type ActorState,
  type BlenderState,
  type GameState,
  type RefusalRule,
} from "./state.js";

// 설비 규칙이 공통으로 받는 것. 누가 어느 설비 앞에서 행동하는지.
type Turn = {
  state: GameState;
  actorId: ActorId;
  actor: ActorState;
  station: StationInstanceId;
};

// 성공한 상호작용. 행동력을 쓰고, 손과 설비를 바꾸고, 사건을 남긴다.
function act(
  { state, actorId, actor, station }: Turn,
  message: string,
  patch: Partial<GameState>,
  {
    carrying = actor.carrying,
    cost = actionCost.carry,
    status = "CARRYING",
  }: { carrying?: Carried[]; cost?: number; status?: ActorStatus } = {},
): GameState {
  return {
    ...state,
    ...patch,
    actors: { ...state.actors, [actorId]: { ...spend(actor, cost, status), carrying, facing: facingTo(actor, station) } },
    seed: advanceSeed(state.seed),
    refusal: null,
    lastEvent: `${withParticle(actor.name, ["이", "가"])} ${message}`,
  };
}

// 쓰는 설비가 있는 쪽. 등지고 일하는 모습을 막는다.
function facingTo(actor: ActorState, station: StationInstanceId): ActorState["facing"] {
  const { tiles } = stationsById[station]!;
  const sides = ["up", "left", "right", "down"] as const; // neighboursOf와 같은 순서다.
  return sides[neighboursOf(actor).findIndex((side) => tiles.some((tile) => sameTile(tile, side)))] ?? actor.facing;
}

// 유효하지 않은 행동. 행동력을 쓰지 않고 이유만 남긴다.
const refuse = (
  { state, actor }: Pick<Turn, "state" | "actor">,
  rule: RefusalRule,
  message: string,
): GameState => ({
  ...state,
  refusal: {
    seq: (state.refusal?.seq ?? 0) + 1,
    rule,
    message: `${actor.name}: ${message}`,
  },
});

// 행동력을 쓰고 모션용 카운터를 올린 슬라임.
const spend = (actor: ActorState, cost: number, status: ActorStatus): ActorState => ({
  ...actor,
  actionPoints: actor.actionPoints - cost,
  status,
  acts: actor.acts + 1,
});

// 맡은 슬라임이 넣었으면 남은 행동력으로 이어서 일한다. 한 번 더 누른 것과 똑같다.
// 손에 그릇이 남았거나 행동력이 없으면 넣기만 한다.
function thenWork(turn: Turn, placed: GameState, workers: SlimeElement[], work: (turn: Turn) => GameState) {
  const actor = placed.actors[turn.actorId]!;
  return workers.includes(actor.typeId) && actor.actionPoints > 0 && !actor.carrying.length
    ? work({ ...turn, state: placed, actor })
    : placed;
}

const removeAt = <T>(list: T[], at: number) => list.filter((_, index) => index !== at);
const replaceAt = <T>(list: T[], at: number, next: T) =>
  list.map((one, index) => (index === at ? next : one));

const looseIndex = (actor: ActorState, test: (item: ItemId) => boolean = () => true) =>
  actor.carrying.findIndex((carried) => !isDish(carried) && test(carried));
const dishIndex = (actor: ActorState, test: (dish: Dish) => boolean) =>
  actor.carrying.findIndex((carried) => isDish(carried) && test(carried));
const contentOf = (carried: Carried) => (isDish(carried) ? carried.content : carried);

const plate = (dish: Dish, content: ItemId): Dish => ({ ...dish, status: "filled", content });
const emptied = (dish: Dish, status: "clean" | "dirty"): Dish => ({ ...dish, status, content: null });

// 손에 든 것 중 test를 통과하는 재료를 내준다. 접시에 담겨 있었으면 빈 접시는
// 손에 남는다.
function takeFrom(actor: ActorState, test: (item: ItemId) => boolean) {
  const loose = looseIndex(actor, test);
  const at = loose >= 0 ? loose : dishIndex(actor, ({ content }) => content !== null && test(content));
  const held = actor.carrying[at];
  if (!held) return null;
  return isDish(held)
    ? { item: held.content!, carrying: replaceAt(actor.carrying, at, emptied(held, "clean")) }
    : { item: held, carrying: removeAt(actor.carrying, at) };
}

// 음식을 받는다. 깨끗한 접시를 들었으면 거기 담고, 빈손이면 그대로 든다.
function receive(actor: ActorState, item: ItemId, usesDish = true) {
  const clean = usesDish ? dishIndex(actor, ({ status }) => status === "clean") : -1;
  if (clean >= 0) {
    const dish = actor.carrying[clean] as Dish;
    return { plated: true, carrying: replaceAt<Carried>(actor.carrying, clean, plate(dish, item)) };
  }
  return actor.carrying.length === 0 ? { plated: false, carrying: [item] as Carried[] } : null;
}

export const occupantOf = (state: GameState, tile: TilePosition): ActorId | null =>
  Object.keys(state.actors).find((id) => sameTile(state.actors[id]!, tile)) ?? null;

// 선택한 슬라임이 이번에 갈 수 있는 칸과 그 비용. 남은 행동력만큼 한 칸씩
// 상하좌우로 뻗어 나간다. 벽·설비와 다른 슬라임이 선 칸은 지나갈 수도 설 수도
// 없다. 퍼지는 순서가 고정이라 같은 판이면 늘 같은 결과가 나온다.
export type MoveOption = TilePosition & { cost: number; path: TilePosition[] };

export function moveOptions(state: GameState, actorId: ActorId): MoveOption[] {
  const actor = state.actors[actorId];
  if (state.phase !== "playing" || !actor) return [];
  const start = { col: actor.col, row: actor.row };
  const steps = Math.floor(actor.actionPoints / actionCost.move);
  const seen = new Set([tileKeyOf(start)]);
  const found: MoveOption[] = [];
  let edge: MoveOption[] = [{ ...start, cost: 0, path: [start] }];
  for (let step = 1; step <= steps; step += 1) {
    const next: MoveOption[] = [];
    for (const tile of edge) {
      for (const side of neighboursOf(tile)) {
        const key = tileKeyOf(side);
        if (seen.has(key) || !isWalkable(side) || occupantOf(state, side)) continue;
        seen.add(key);
        next.push({ ...side, cost: step * actionCost.move, path: [...tile.path, side] });
      }
    }
    found.push(...next);
    edge = next;
  }
  return found;
}

export const moveTargets = (state: GameState, actorId: ActorId): TilePosition[] =>
  moveOptions(state, actorId).map(({ col, row }) => ({ col, row }));

// 한 마리가 행동력을 다 쓰면 다음으로 넘길 슬라임. 지금 마리 다음부터
// 한 바퀴 돌아 행동력이 남은 첫 마리를 고른다. 아무도 없으면 null이다.
export function nextReadyActor(
  state: GameState,
  roster: ActorId[],
  from: ActorId,
): ActorId | null {
  const at = roster.indexOf(from);
  if (at < 0) return null;
  const order = [...roster.slice(at + 1), ...roster.slice(0, at)];
  return order.find((id) => (state.actors[id]?.actionPoints ?? 0) > 0) ?? null;
}

export function moveActor(state: GameState, actorId: ActorId, to: TilePosition): GameState {
  const actor = state.actors[actorId];
  if (state.phase !== "playing" || !actor) return state;
  if (actor.actionPoints < actionCost.move) {
    return refuse({ state, actor }, "no-points", "남은 행동력이 없습니다.");
  }
  if (!inMap(to) || !isWalkable(to)) {
    return refuse({ state, actor }, "blocked", "갈 수 없는 칸입니다.");
  }
  if (occupantOf(state, to)) {
    return refuse({ state, actor }, "blocked", "다른 슬라임이 있는 칸입니다.");
  }
  const option = moveOptions(state, actorId).find((tile) => sameTile(tile, to));
  if (!option) {
    return refuse({ state, actor }, "no-points", "남은 행동력으로 닿지 않는 칸입니다.");
  }
  const previous = option.path.at(-2) ?? actor;
  return {
    ...state,
    refusal: null,
    actors: {
      ...state.actors,
      [actorId]: {
        ...spend(actor, option.cost, "MOVING"),
        col: to.col,
        row: to.row,
        facing:
          to.col === previous.col
            ? to.row > previous.row ? "down" : "up"
            : to.col > previous.col ? "right" : "left",
      },
    },
  };
}

// 조리·세척·소각처럼 여러 턴에 걸칠 수 있는 작업. 남은 행동력만큼만
// 진척도를 올리고, 모자라면 다음 턴에 이어서 한다.
function progressStep(actor: ActorState, cost: number, progress: number) {
  const spent = Math.min(actor.actionPoints, cost - progress);
  return { spent, progress: progress + spent, done: progress + spent >= cost };
}

export const resolveStationTarget = (
  target: StationInstanceId | StationId,
): StationInstance | undefined =>
  stationsById[target as StationInstanceId] ?? stationInstancesByType[target as StationId]?.[0];

// 슬라임이 이 설비를 쓸 수 있는 자리에 서 있는지. 설비 칸에 상하좌우로
// 붙어 있으면 된다.
export const isBesideStation = (actor: TilePosition, station: StationInstance) =>
  station.tiles.some((tile) => neighboursOf(tile).some((side) => sameTile(side, actor)));

// 지금 서 있는 자리 또는 남은 행동력으로 갈 수 있는 자리에서 닿는 설비.
// UI가 이동 칸과 설비 하이라이트에 같은 행동력 범위를 쓰게 한다.
export function stationInActionRange(
  state: GameState,
  actorId: ActorId,
  station: StationInstance,
) {
  const actor = state.actors[actorId];
  return Boolean(
    actor?.actionPoints &&
    [actor, ...moveOptions(state, actorId)].some((tile) => isBesideStation(tile, station)),
  );
}

export function interactActor(
  state: GameState,
  actorId: ActorId,
  target: StationInstanceId | StationId,
): GameState {
  const actor = state.actors[actorId];
  const station = resolveStationTarget(target);
  if (state.phase !== "playing" || !actor || !station) return state;
  const turn: Turn = { state, actorId, actor, station: station.id };
  if (!isBesideStation(actor, station)) {
    return refuse(
      turn,
      "too-far",
      `${withParticle(stationLabels[station.type])} 쓰려면 옆 칸에 서야 합니다.`,
    );
  }
  if (actor.actionPoints < 1) return refuse(turn, "no-points", "남은 행동력이 없습니다.");
  if (isBoxStation(station.type)) return atIngredientBox(turn, boxItems[station.type]);
  if (isCooktop(station.type)) return atCooktop(turn, station.type);
  switch (station.type) {
    case "blender":
      return atBlender(turn);
    case "washer":
      return atWasher(turn);
    case "trash":
      return atIncinerator(turn);
    case "dish-rack":
      return atDishRack(turn);
    case "dish-return":
      return atDishReturn(turn);
    case "table":
      return atTable(turn);
    case "submission":
      return atSubmission(turn);
    default:
      return refuse(turn, "blocked", "지금은 쓸 수 없는 설비입니다.");
  }
}

function atIngredientBox(turn: Turn, item: ItemId): GameState {
  const { actor } = turn;
  const got = receive(actor, item);
  if (!got) return refuse(turn, "hands-full", "이미 음식이나 그릇을 들고 있습니다.");
  const named = withParticle(itemLabel(item));
  return act(
    turn,
    got.plated
      ? `그릇에 ${named} 담았습니다.`
      : `${named} 들었습니다.`,
    {},
    got,
  );
}

// 손이 차 있다는 말만 하면 "내려놓으면 되겠구나"로 읽힌다. 대개는 이
// 기구에서 쓸 수 없는 재료를 들고 온 것이라, 그 사정을 먼저 알려 준다.
function refuseHeld(turn: Turn, type: StationId): GameState {
  const label = withParticle(stationLabels[type]);
  const held = turn.actor.carrying[0]!;
  const item = contentOf(held);
  if (!item || recipeAt(type, item)) {
    return refuse(turn, "hands-full", `${withParticle(carriedLabel(held))} 먼저 내려놓아야 합니다.`);
  }
  const elsewhere = allRecipes.find((one) =>
    one.ingredients.some(({ itemId }) => itemId === item),
  );
  return refuse(
    turn,
    "wrong-item",
    elsewhere
      ? `${itemLabel(item)}(으)로 ${label} 쓰는 요리는 없습니다. ${stationLabels[elsewhere.station]}에서 씁니다.`
      : `${itemLabel(item)}(으)로 만들 수 있는 요리가 아직 없습니다.`,
  );
}

// 도마·화덕·튀김기가 함께 쓴다. 무엇을 넣어 무엇이 나오는지는 레시피가
// 정하고, 여기서는 올리기 → 조리 → 회수 순서만 다룬다. 올리기와 회수는
// 누구나 하고 조리만 레시피가 정한 속성이 한다.
function atCooktop(turn: Turn, type: StationId): GameState {
  const { state, actor, station } = turn;
  const label = stationLabels[type];
  const onBoard = state.stoves[station]![0] ?? null;
  const progress = state.workstations[station]!.progress;
  const set = (
    item: ItemId | null,
    status: "MISSING_MATERIAL" | "IDLE" | "WORKING" | "COMPLETE",
    next = 0,
  ): Partial<GameState> => ({
    stoves: { ...state.stoves, [station]: item ? [item] : [] },
    workstations: { ...state.workstations, [station]: { status, progress: next } },
  });

  const given = takeFrom(actor, (item) => Boolean(recipeAt(type, item)));
  if (given) {
    if (onBoard) return refuse(turn, "station-full", `${label}가 사용 중입니다.`);
    const placed = act(
      turn,
      `${label}에 ${withParticle(itemLabel(given.item))} 올렸습니다.`,
      set(given.item, "IDLE"),
      given,
    );
    return thenWork(turn, placed, recipeAt(type, given.item)!.workers, (again) => atCooktop(again, type));
  }

  if (onBoard && isCookedFood(onBoard)) {
    const got = receive(actor, onBoard, !servedBare(onBoard));
    if (!got) return refuse(turn, "hands-full", "완성 음식을 들 자리가 없습니다.");
    const named = withParticle(itemLabel(onBoard));
    return act(
      turn,
      got.plated
        ? `그릇에 ${named} 담았습니다.`
        : `${label}에서 ${named} 들었습니다.`,
      set(null, "MISSING_MATERIAL"),
      got,
    );
  }

  if (actor.carrying.length > 0) return refuseHeld(turn, type);
  const recipe = onBoard && recipeAt(type, onBoard);
  if (!recipe) return refuse(turn, "station-empty", `${label}에 조리할 재료가 없습니다.`);
  if (!recipe.workers.includes(actor.typeId)) {
    return refuse(
      turn,
      "wrong-slime",
      `${elementNames(recipe.workers)}만 ${withParticle(label)} 쓸 수 있습니다.`,
    );
  }
  const step = progressStep(actor, actionCost.chop, progress);
  const work = { cost: step.spent, status: "WORKING" as const };
  return step.done
    ? act(
        turn,
        `${withParticle(itemLabel(recipe.foodId))} 완성했습니다.`,
        set(recipe.foodId, "COMPLETE"),
        work,
      )
    : act(
        turn,
        `${withParticle(itemLabel(onBoard))} 손질하고 있습니다. (${step.progress}/${actionCost.chop})`,
        set(onBoard, "WORKING", step.progress),
        work,
      );
}

// 믹서기. 과일 → 물 → 가동 순서로만 진행하고 넣은 과일은 뺄 수 없다.
// 각 단계는 상호작용 한 번씩이다.
function atBlender(turn: Turn): GameState {
  const { state, actor, station } = turn;
  const blender = state.blenders[station]!;
  const set = (next: Partial<BlenderState>): Partial<GameState> => ({
    blenders: { ...state.blenders, [station]: { ...blender, ...next } },
  });

  if (blender.food) {
    const got = receive(actor, blender.food, !servedBare(blender.food));
    if (!got) return refuse(turn, "hands-full", "완성 음식을 들 자리가 없습니다.");
    return act(
      turn,
      `${withParticle(itemLabel(blender.food))} 들었습니다.`,
      set({ fruit: null, water: false, food: null }),
      got,
    );
  }

  const given = takeFrom(actor, (item) => Boolean(recipeAt("blender", item)));
  if (!blender.fruit) {
    if (!given) return refuse(turn, "station-empty", "믹서기에 넣을 과일이 없습니다.");
    const placed = act(
      turn,
      `믹서기에 ${withParticle(itemLabel(given.item))} 넣었습니다.`,
      set({ fruit: given.item }),
      given,
    );
    return thenWork(turn, placed, stationElements.wash, atBlender);
  }
  if (given) return refuse(turn, "station-full", "믹서기에 이미 과일이 들어 있습니다.");

  if (!blender.water) {
    if (!stationElements.wash.includes(actor.typeId)) {
      return refuse(
        turn,
        "wrong-slime",
        `${elementNames(stationElements.wash)}가 믹서기에 물을 채워야 합니다.`,
      );
    }
    return act(turn, `믹서기에 물을 채웠습니다.`, set({ water: true }), {
      status: "WORKING",
    });
  }

  const recipe = recipeAt("blender", blender.fruit)!;
  if (!recipe.workers.includes(actor.typeId)) {
    return refuse(
      turn,
      "wrong-slime",
      `${elementNames(recipe.workers)}만 믹서기를 돌릴 수 있습니다.`,
    );
  }
  if (actor.carrying.length > 0) return refuseHeld(turn, "blender");
  return act(
    turn,
    `${withParticle(itemLabel(recipe.foodId))} 완성했습니다.`,
    set({ food: recipe.foodId }),
    { cost: actionCost.chop, status: "WORKING" },
  );
}

// 세척대. 더러운 그릇을 누구나 맡기고, 물 슬라임이 맨 앞 하나씩 씻는다.
function atWasher(turn: Turn): GameState {
  const { state, actor, station } = turn;
  const { dishes, progress } = state.washers[station]!;
  const set = (next: Dish[], left: number): Partial<GameState> => ({
    washers: { ...state.washers, [station]: { dishes: next, progress: left } },
  });
  const washing = dishes.findIndex(({ status }) => status === "dirty");
  const washed = dishes.findIndex(({ status }) => status === "clean");

  // 물 슬라임은 씻을 것이 있으면 다른 일보다 먼저 씻는다.
  if (washing >= 0 && stationElements.wash.includes(actor.typeId)) {
    const step = progressStep(actor, actionCost.wash, progress);
    const work = { cost: step.spent, status: "WORKING" as const };
    return step.done
      ? act(
          turn,
          `그릇을 깨끗이 씻었습니다.`,
          set(replaceAt(dishes, washing, emptied(dishes[washing]!, "clean")), 0),
          work,
        )
      : act(
          turn,
          `그릇을 씻고 있습니다. (${step.progress}/${actionCost.wash})`,
          set(dishes, step.progress),
          work,
        );
  }

  const dirty = dishIndex(actor, ({ status }) => status === "dirty");
  if (dirty >= 0 && dishes.length < dishConfig.washerCapacity) {
    const placed = act(
      turn,
      `더러운 그릇을 세척기에 놓았습니다.`,
      set([...dishes, actor.carrying[dirty] as Dish], progress),
      { carrying: removeAt(actor.carrying, dirty) },
    );
    return thenWork(turn, placed, stationElements.wash, atWasher);
  }

  // 낱개 음식을 든 슬라임도 씻은 그릇을 하나 더 챙길 수 있다.
  const held = actor.carrying[0];
  if (washed >= 0 && (!held || !isDish(held))) {
    return act(
      turn,
      `씻은 그릇을 꺼냈습니다.`,
      set(removeAt(dishes, washed), progress),
      { carrying: [...actor.carrying, dishes[washed]!] },
    );
  }

  // 손에 든 그릇을 넣으러 온 쪽이 먼저다. 자리가 없다는 말이 더 쓸모 있다.
  if (dirty >= 0) return refuse(turn, "station-full", "세척대가 가득 찼습니다.");
  if (washing >= 0) {
    return refuse(
      turn,
      "wrong-slime",
      `${elementNames(stationElements.wash)}만 그릇을 씻을 수 있습니다.`,
    );
  }
  if (washed >= 0) return refuse(turn, "hands-full", "씻은 그릇을 들 수 없습니다.");
  return refuse(turn, "station-empty", "세척할 더러운 그릇이 없습니다.");
}

function atIncinerator(turn: Turn): GameState {
  const { state, actor, station } = turn;
  const bin = state.incinerators[station]!;
  const set = (next: Partial<typeof bin>): Partial<GameState> => ({
    incinerators: { ...state.incinerators, [station]: { ...bin, ...next } },
  });
  const held = actor.carrying[0];
  const full = bin.count >= incineratorConfig.capacity;
  const burner = stationElements.burn.includes(actor.typeId);

  // 가득 찬 소각기 앞에서는 물건을 든 불 슬라임도 넣기 대신 소각부터 한다.
  if (held && !(full && burner)) {
    if (full) return refuse(turn, "station-full", "소각기가 가득 찼습니다.");
    const waste = contentOf(held);
    if (!waste) return refuse(turn, "wrong-item", "빈 그릇은 소각기에 버릴 수 없습니다.");
    return act(
      turn,
      `소각기에 ${withParticle(itemLabel(waste))} 버렸습니다.`,
      set({ count: bin.count + 1 }),
      {
        carrying: isDish(held)
          ? replaceAt<Carried>(actor.carrying, 0, emptied(held, "dirty"))
          : actor.carrying.slice(1),
      },
    );
  }
  if (!burner) {
    return refuse(
      turn,
      "wrong-slime",
      `${elementNames(stationElements.burn)}만 소각기를 비울 수 있습니다.`,
    );
  }
  if (bin.count < 1) return refuse(turn, "station-empty", "소각할 쓰레기가 없습니다.");
  const step = progressStep(actor, actionCost.burn, bin.progress);
  const work = { cost: step.spent, status: "WORKING" as const };
  return step.done
    ? act(turn, `소각기를 비웠습니다.`, set({ count: 0, progress: 0 }), work)
    : act(
        turn,
        `소각하고 있습니다. (${step.progress}/${actionCost.burn})`,
        set({ progress: step.progress }),
        work,
      );
}

// 제출한 그릇이 쌓이는 곳. 집어서 세척대로 옮기면 된다.
function atDishReturn(turn: Turn): GameState {
  const { state, actor, station } = turn;
  const [dish, ...rest] = state.dishReturns[station]!;
  if (!dish) return refuse(turn, "station-empty", "반납대가 비어 있습니다.");
  if (actor.carrying.length > 0) {
    return refuse(turn, "hands-full", "더러운 그릇을 들 자리가 없습니다.");
  }
  return act(
    turn,
    `반납대에서 더러운 그릇을 들었습니다.`,
    { dishReturns: { ...state.dishReturns, [station]: rest } },
    { carrying: [dish] },
  );
}

function atDishRack(turn: Turn): GameState {
  const { state, actor, station } = turn;
  const rack = state.dishRacks[station]!;
  const [ready, ...rest] = rack;
  const set = (dishes: Dish[]): Partial<GameState> => ({
    dishRacks: { ...state.dishRacks, [station]: dishes },
  });
  // 낱개 음식을 들고 오면 빈 접시를 꺼내 그 자리에서 담는다.
  const loose = looseIndex(actor);
  if (ready?.status === "clean" && loose >= 0) {
    const food = actor.carrying[loose] as ItemId;
    return act(
      turn,
      `빈 접시에 ${withParticle(itemLabel(food))} 담았습니다.`,
      set(rest),
      { carrying: replaceAt<Carried>(actor.carrying, loose, plate(ready, food)) },
    );
  }
  if (ready && actor.carrying.length === 0) {
    return act(turn, `깨끗한 그릇을 들었습니다.`, set(rest), {
      carrying: [ready],
    });
  }
  const clean = dishIndex(actor, ({ status }) => status === "clean");
  if (clean < 0 || rack.length >= dishConfig.rackCapacity) {
    return refuse(
      turn,
      clean >= 0 ? "station-full" : actor.carrying.length > 0 ? "wrong-item" : "station-empty",
      "그릇을 가져가거나 반납할 수 없습니다.",
    );
  }
  return act(
    turn,
    `깨끗한 그릇을 반납했습니다.`,
    set([...rack, actor.carrying[clean] as Dish]),
    { carrying: removeAt(actor.carrying, clean) },
  );
}

// 테이블에서 두 재료를 합쳐 나오는 음식. 넣는 순서는 상관없다.
const mixOf = (one: ItemId | null, two: ItemId | null) =>
  allRecipes.find(
    ({ station, ingredients }) =>
      station === "table" &&
      one !== two &&
      ingredients.length === 2 &&
      ingredients.every(({ itemId }) => itemId === one || itemId === two),
  )?.foodId;

// 명세 11절. 두 물건이 함께 있을 수 있으면 테이블에 내려놓는 방향으로
// 처리하고, 조합이 성립하지 않으면 아무 동작도 하지 않는다.
function atTable(turn: Turn): GameState {
  const { state, actor, station } = turn;
  const table = state.tables[station]!;
  const onTable = table[0];
  const put = (message: string, carrying: Carried[], contents: Carried[]) =>
    act(
      turn,
      message,
      { tables: { ...state.tables, [station]: contents } },
      { carrying },
    );

  const loose = looseIndex(actor);
  if (onTable) {
    // 두 재료를 합친다. 한쪽이 접시에 담겨 있으면 그 접시에 담긴다.
    for (const at of [loose, dishIndex(actor, ({ status }) => status === "filled")]) {
      const held = actor.carrying[at];
      if (!held || (isDish(held) && isDish(onTable))) continue;
      const food = mixOf(contentOf(onTable), contentOf(held));
      if (!food) continue;
      const dish = [onTable, held].find(isDish);
      return put(
        `${withParticle(itemLabel(food))} 완성했습니다.`,
        removeAt(actor.carrying, at),
        [dish ? plate(dish, food) : food],
      );
    }
    // 한쪽은 빈 접시, 한쪽은 음식이면 담는다. 담긴 접시는 테이블에 남는다.
    const clean = dishIndex(actor, ({ status }) => status === "clean");
    if (!isDish(onTable) && clean >= 0) {
      return put(
        `테이블의 ${withParticle(itemLabel(onTable))} 접시에 담았습니다.`,
        removeAt(actor.carrying, clean),
        [plate(actor.carrying[clean] as Dish, onTable)],
      );
    }
    if (isDish(onTable) && onTable.status === "clean" && loose >= 0) {
      const food = actor.carrying[loose] as ItemId;
      return put(
        `테이블의 빈 접시에 ${withParticle(itemLabel(food))} 담았습니다.`,
        removeAt(actor.carrying, loose),
        [plate(onTable, food)],
      );
    }
  }

  const [held, ...others] = actor.carrying;
  if (held) {
    if (table.length >= dishConfig.tableCapacity) {
      return refuse(turn, "station-full", "테이블에 놓을 자리가 없습니다.");
    }
    return put(`${withParticle(carriedLabel(held))} 테이블에 놓았습니다.`, others, [...table, held]);
  }
  if (!onTable) return refuse(turn, "station-empty", "테이블이 비어 있습니다.");
  return put(
    `테이블에서 ${withParticle(carriedLabel(onTable))} 들었습니다.`,
    [onTable],
    table.slice(1),
  );
}

// 제출대. 접시에 담긴 음식과, 스무디처럼 접시 없이 내는 음식만 받는다.
function atSubmission(turn: Turn): GameState {
  const { state, actor } = turn;
  const filledDish = dishIndex(actor, ({ content }) => content !== null);
  const at = filledDish >= 0 ? filledDish : looseIndex(actor, servedBare);
  const handed = actor.carrying[at];
  if (!handed) {
    return refuse(
      turn,
      actor.carrying.length > 0 ? "wrong-item" : "station-empty",
      "접시에 담긴 완성 음식만 제출할 수 있습니다.",
    );
  }
  const food = contentOf(handed)!;
  const label = itemLabel(food);
  // 음식 이름이 아니라 ID로 현재 주문과 대조한다.
  const target = activeOrders(state).find((order) => order.foodId === food);
  if (!target) {
    return refuse(
      turn,
      "not-ordered",
      `현재 주문에 없는 ${withParticle(label)} 제출할 수 없습니다.`,
    );
  }

  const endless = state.mode === "endless";
  const submitted = { ...target, submittedCount: target.submittedCount + 1 };
  const orders = state.orders.map((order) => (order.id === target.id ? submitted : order));
  const completed = orderComplete(submitted);
  const filled = state.filled + (completed ? 1 : 0);
  const allDone = orders.every(orderComplete);
  const goal = passMark(currentStage(state));
  // 제출한 접시는 손을 떠나 즉시 첫 반납대에 더러운 그릇으로 나온다.
  const returnTo = stationInstancesByType["dish-return"][0];
  // 누가 했는지가 아니라 주문이 어떻게 됐는지를 알린다. 그래서 act가 붙이는 이름을 쓰지 않는다.
  const lastEvent = !completed
    ? `${label} 제출 — ${submitted.submittedCount}/${submitted.targetCount}`
    : endless
      ? `음식 주문 완료 — ${filled}점 (+${ENDLESS_ORDER_TURN_BONUS}턴)`
      : `음식 주문 완료 — ${filled}/${goal}`;
  const done = act(
    turn,
    "",
    {
      // 무한 모드는 레시피를 한 바퀴 다 내면 다시 섞어 채운다.
      orders: endless && allDone ? endlessOrders(state.seed, filled) : orders,
      filled,
      turnsLeft: state.turnsLeft + (endless && completed ? ENDLESS_ORDER_TURN_BONUS : 0),
      dishReturns:
        returnTo && isDish(handed)
          ? {
              ...state.dishReturns,
              [returnTo.id]: [...state.dishReturns[returnTo.id]!, emptied(handed, "dirty")],
            }
          : state.dishReturns,
      // 레시피 목록을 다 처리하면 남은 턴과 무관하게 끝난다.
      phase:
        !endless && allDone && orderConfig.endRoundWhenOrdersDone
          ? filled >= goal ? "won" : "lost"
          : "playing",
    },
    { carrying: removeAt(actor.carrying, at) },
  );
  return { ...done, lastEvent };
}

// 턴 종료. 남은 행동력은 소멸하고 스테이지 남은 턴이 준다.
export function endTurn(state: GameState): GameState {
  if (state.phase !== "playing") return state;
  const actors = Object.fromEntries(
    Object.entries(state.actors).map(([id, actor]) => [
      id,
      { ...actor!, actionPoints: maxActionPoints(actor!.typeId), status: "IDLE" as const },
    ]),
  );
  const turnsLeft = state.turnsLeft - 1;
  const played = { ...state, actors, turnsLeft, turn: state.turn + 1, refusal: null };
  if (turnsLeft > 0) return played;
  const stage = currentStage(played);
  return {
    ...played,
    seed: advanceSeed(state.seed),
    phase: roundResult(played),
    lastEvent:
      played.mode === "endless"
        ? `무한 모드 종료 — 최종 점수 ${played.filled}점`
        : `${stage.id} 영업 종료 — 주문 ${played.filled}/${passMark(stage)}건 완료`,
  };
}
