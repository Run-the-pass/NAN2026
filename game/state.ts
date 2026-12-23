// 한 판의 상태와 시작·스테이지 전환. 규칙(행동)은 rules.ts에 있다.
import stageData from "./stages.json" with { type: "json" };
import {
  ENDLESS_TURN_LIMIT,
  allElements,
  allItems,
  allRecipes,
  dishConfig,
  isCooktop,
  maxActionPoints,
  orderConfig,
  recipes,
  slimeTypes,
  type ActorId,
  type ActorStatus,
  type Carried,
  type Dish,
  type ItemId,
  type SlimeTypeId,
  type StationInstanceId,
  type TilePosition,
  type WorkstationStatus,
} from "./data.js";
import { spawnTilesFor, stationInstances, stationInstancesByType } from "./kitchen.js";

// 현재 주문 뒤에 미리 보여 주는 다음 레시피 수. 밸런스 값이 아니라 카드
// 자리가 정해진 화면 규칙이라 고정이다.
export const PREVIEW_COUNT = 1;

export type Order = {
  id: string;
  foodId: ItemId;
  targetCount: number;
  submittedCount: number;
};

// 스테이지 한 판. 스테이지를 늘릴 때 코드가 아니라 stages.json만 바꾼다.
// orders는 적힌 순서대로 나오는 주문이고, stars는 [통과·별2·별3] 기준으로
// 처리한 주문 수다. 오름차순이며 첫 값이 통과 기준이다.
export type Stage = {
  id: string;
  orders: Order[];
  turnLimit: number;
  stars: number[];
};

// 통과에 필요한 주문 수. 별 하나를 받는 지점과 같다.
export const passMark = (stage: Stage) => stage.stars[0];

// 믹서기 한 대. fruit → water → food 순서로만 진행하고 되돌릴 수 없다.
export type BlenderState = {
  fruit: ItemId | null;
  water: boolean;
  food: ItemId | null;
};

// 화면이 믹서기 그림과 안내 아이콘을 고르는 데 쓴다.
export type BlenderStage = "empty" | "needs-water" | "ready" | "done";

export const blenderStage = (blender: BlenderState): BlenderStage =>
  blender.food ? "done" : !blender.fruit ? "empty" : blender.water ? "ready" : "needs-water";

export type ActorState = {
  typeId: SlimeTypeId;
  name: string;
  col: number;
  row: number;
  facing: "down" | "up" | "left" | "right";
  actionPoints: number;
  status: ActorStatus;
  // 이 슬라임이 지금까지 한 행동 수. 화면이 모션을 한 번씩 재생하는 데 쓴다.
  acts: number;
  carrying: Carried[];
};

// 행동력을 쓰지 않고 거절된 이유. 화면은 seq가 바뀔 때 토스트를 띄우고,
// QA 엔진은 rule로 어떤 규칙에서 자주 막히는지 센다.
export type RefusalRule =
  | "too-far" // 옆 칸에 서지 않았다
  | "no-points" // 행동력이 없다
  | "blocked" // 갈 수 없는 칸이다
  | "wrong-slime" // 이 일을 맡은 속성이 아니다
  | "wrong-item" // 든 물건을 여기서 쓸 수 없다
  | "hands-full" // 손이 차 있다
  | "station-full" // 설비에 자리가 없다
  | "station-empty" // 설비에 쓸 것이 없다
  | "not-ordered"; // 지금 주문에 없는 음식이다
export type Refusal = { seq: number; rule: RefusalRule; message: string };

export type GameState = {
  seed: number;
  mode: "shift" | "endless";
  phase: "playing" | "won" | "lost";
  turn: number;
  turnsLeft: number;
  filled: number;
  goal: number;
  actors: Partial<Record<ActorId, ActorState>>;
  stoves: Partial<Record<StationInstanceId, ItemId[]>>;
  // 믹서기. 과일을 넣고(뺄 수 없다) 물을 채운 뒤 번개가 돌린다.
  blenders: Partial<Record<StationInstanceId, BlenderState>>;
  dishRacks: Partial<Record<StationInstanceId, Dish[]>>;
  // 제출 즉시 반납대에 놓인 더러운 그릇.
  dishReturns: Partial<Record<StationInstanceId, Dish[]>>;
  tables: Partial<Record<StationInstanceId, Carried[]>>;
  incinerators: Partial<Record<StationInstanceId, { count: number; progress: number }>>;
  // 세척대. dishConfig.washerCapacity만큼 그릇이 들어가고, progress는 맨 앞
  // 더러운 그릇 하나에만 붙는다.
  washers: Partial<Record<StationInstanceId, { dishes: Dish[]; progress: number }>>;
  workstations: Partial<Record<StationInstanceId, {
    status: WorkstationStatus;
    progress: number;
  }>>;
  orders: Order[];
  // 이번 판의 스테이지 목록과 지금 진행 중인 위치.
  stages: Stage[];
  stageIndex: number;
  squad: SlimeTypeId[];
  refusal: Refusal | null;
  lastEvent: string;
};

// 스쿼드 순서대로 인스턴스 ID를 만든다. 같은 속성은 1호부터 번호가
// 붙으므로 중복 영입해도 키가 겹치지 않는다.
export function squadActorIds(squad: SlimeTypeId[]): ActorId[] {
  const seen: Partial<Record<SlimeTypeId, number>> = {};
  return squad.map((typeId) => {
    const ordinal = (seen[typeId] = (seen[typeId] ?? 0) + 1);
    return `${typeId}-${ordinal}`;
  });
}

function makeActor(
  typeId: SlimeTypeId,
  spawn: TilePosition,
  name: string,
): ActorState {
  return {
    typeId,
    name,
    col: spawn.col,
    row: spawn.row,
    facing: "down",
    actionPoints: maxActionPoints(typeId),
    status: "IDLE",
    acts: 0,
    carrying: [],
  };
}

// 주문 목록은 외부에서 들어올 수 있으므로 코어에 들이기 전에 검증한다.
function checkOrders(orders: Order[]): Order[] {
  if (
    orders.length < 1 ||
    new Set(orders.map((order) => order.id)).size !== orders.length ||
    orders.some(
      (order) =>
        !order.id ||
        !allItems.includes(order.foodId) ||
        !Number.isSafeInteger(order.targetCount) ||
        order.targetCount < 1 ||
        !Number.isSafeInteger(order.submittedCount) ||
        order.submittedCount < 0,
    )
  ) {
    throw new Error("주문 목록이 올바르지 않습니다.");
  }
  return orders.map((order) => ({ ...order }));
}

export const orderComplete = (order: Order) =>
  order.submittedCount >= order.targetCount;

const pendingOrders = (state: GameState) =>
  state.orders.filter((order) => !orderComplete(order));

export const activeOrders = (state: GameState) =>
  pendingOrders(state).slice(0, orderConfig.activeOrderCount);

// 현재 주문 뒤에 이어서 나올 레시피. 주문 카드 옆에 작게 보여 준다.
export const upcomingOrders = (state: GameState) =>
  pendingOrders(state).slice(
    orderConfig.activeOrderCount,
    orderConfig.activeOrderCount + PREVIEW_COUNT,
  );

// 스테이지 통과 판정. 최소 주문 수를 채웠는지만 본다.
export const roundResult = (state: GameState): "won" | "lost" =>
  state.mode === "endless" || state.filled >= passMark(currentStage(state))
    ? "won"
    : "lost";

// 처리한 주문 수가 스테이지의 별 기준을 몇 개나 넘겼는지. 못 넘겼으면 0이다.
export function stageRank(state: GameState) {
  return currentStage(state).stars.filter((need) => state.filled >= need).length;
}

// 맵에 놓인 모든 조리 기구. 도마·화덕·튀김기가 같은 상태를 쓴다.
export const cooktopInstances = stationInstances.filter((station) =>
  isCooktop(station.type),
);

const initialStationState = () => ({
  stoves: Object.fromEntries(cooktopInstances.map(({ id }) => [id, [] as ItemId[]])),
  blenders: Object.fromEntries(
    stationInstancesByType.blender.map(({ id }) => [
      id,
      { fruit: null, water: false, food: null } as BlenderState,
    ]),
  ),
  dishRacks: Object.fromEntries(
    stationInstancesByType["dish-rack"].map(({ id }) => [
      id,
      Array.from(
        { length: Math.min(dishConfig.initialCount, dishConfig.rackCapacity) },
        (_, index) => ({
          id: `${id}/dish-${index + 1}`,
          status: "clean" as const,
          content: null,
        }),
      ),
    ]),
  ),
  dishReturns: Object.fromEntries(
    stationInstancesByType["dish-return"].map(({ id }) => [id, [] as Dish[]]),
  ),
  tables: Object.fromEntries(stationInstancesByType.table.map(({ id }) => [id, [] as Carried[]])),
  incinerators: Object.fromEntries(
    stationInstancesByType.trash.map(({ id }) => [id, { count: 0, progress: 0 }]),
  ),
  washers: Object.fromEntries(
    stationInstancesByType.washer.map(({ id }) => [id, { dishes: [] as Dish[], progress: 0 }]),
  ),
  workstations: Object.fromEntries(
    cooktopInstances.map(({ id }) => [
      id,
      { status: "MISSING_MATERIAL" as WorkstationStatus, progress: 0 },
    ]),
  ),
});

// 별 기준은 [통과·별2·별3] 세 값이고 반드시 커져야 한다.
const validStars = (stars: number[]) =>
  Array.isArray(stars) &&
  stars.length === 3 &&
  stars.every(
    (need, index) =>
      Number.isSafeInteger(need) && need >= 1 && (index === 0 || need > stars[index - 1]),
  );

const newOrders = (foods: ItemId[], prefix: string, offset = 0): Order[] =>
  foods.map((foodId, index) => ({
    id: `${prefix}-${offset + index + 1}`,
    foodId,
    targetCount: 1,
    submittedCount: 0,
  }));

// 기본 스테이지 목록의 원본은 game/stages.json이다. 제한 턴·통과 기준·
// 나오는 레시피는 코드가 아니라 그 파일에서 조절한다.
export const defaultStages = (): Stage[] =>
  stageData.stages.map((stage) => {
    const list = stage.orders as ItemId[];
    const stars = stage.stars as number[];
    if (
      !Array.isArray(list) ||
      list.length < 1 ||
      list.some((foodId) => !recipes[foodId]) ||
      !validStars(stars) ||
      stars[2] > list.length
    ) {
      throw new Error(`stages.json의 ${stage.id} 스테이지가 올바르지 않습니다.`);
    }
    return {
      id: stage.id,
      turnLimit: stage.turnLimit,
      stars: [...stars],
      // 적힌 순서 그대로 주문이 된다.
      orders: newOrders(list, "order"),
    };
  });

// 첫 화면에서 고르는 두 가지. 아르바이트는 스테이지를 처음부터 끝까지
// 이어서 도는 한 판이고, 무한은 그것을 끝내야 열린다.
export type GameMode = {
  id: "shift" | "endless";
  name: string;
  ready: boolean;
};

export const gameModes: GameMode[] = [
  {
    id: "shift",
    name: "아르바이트 모드",
    ready: true,
  },
  {
    id: "endless",
    name: "무한 모드",
    ready: true,
  },
];

// 아르바이트를 끝까지 깼는지. 마지막 스테이지에서 별을 하나라도 받으면 된다.
export const shiftCleared = (progress: Record<string, number>) => {
  const last = defaultStages().at(-1);
  return Boolean(last && (progress[last.id] ?? 0) > 0);
};

export const stageIndexOf = (id: string) =>
  defaultStages().findIndex((stage) => stage.id === id);

// 스테이지 목록도 외부에서 들어올 수 있으므로 코어에 들이기 전에 검증한다.
function checkStages(stages: Stage[], stageIndex: number): Stage[] {
  if (
    stages.length < 1 ||
    new Set(stages.map((stage) => stage.id)).size !== stages.length ||
    stages.some(
      (stage) =>
        !stage.id ||
        !Number.isSafeInteger(stage.turnLimit) ||
        stage.turnLimit < 1 ||
        !validStars(stage.stars) ||
        // 통과 자체는 할 수 있어야 한다. 별 2·3이 주문 수를 넘는 것은
        // 기획 실수지만 판을 못 돌 정도는 아니라 stages.json 쪽에서만 막는다.
        stage.stars[0] > stage.orders.length,
    ) ||
    !Number.isSafeInteger(stageIndex) ||
    stageIndex < 0 ||
    stageIndex >= stages.length
  ) {
    throw new Error("스테이지 목록이 올바르지 않습니다.");
  }
  return stages.map((stage) => ({
    ...stage,
    stars: [...stage.stars],
    orders: checkOrders(stage.orders),
  }));
}

export const isLastStage = (state: GameState) =>
  state.stageIndex >= state.stages.length - 1;

export const currentStage = (state: GameState) => state.stages[state.stageIndex];

export function initialState(
  seed = 2026,
  squad: SlimeTypeId[] = ["water"],
  stages: Stage[] = defaultStages(),
  stageIndex = 0,
  mode: GameState["mode"] = "shift",
): GameState {
  // 같은 속성을 여러 마리 데려올 수 있다. 인원 상한은 맵의 빈 바닥이 정한다.
  if (squad.length < 1 || squad.some((typeId) => !(typeId in slimeTypes))) {
    throw new Error("스쿼드는 속성 슬라임 1마리 이상이어야 합니다.");
  }
  const placements = spawnTilesFor(squad);
  if (placements.length < squad.length) {
    throw new Error(
      `슬라임 ${squad.length}마리를 세울 빈 바닥이 모자랍니다.`,
    );
  }
  const roundStages = checkStages(stages, stageIndex);
  const stage = roundStages[stageIndex];
  const roundOrders = stage.orders.map((order) => ({ ...order }));
  const ids = squadActorIds(squad);
  // 같은 속성이 둘 이상이면 로그와 UI에서 구분되도록 번호를 붙인다.
  const total = squad.reduce<Partial<Record<SlimeTypeId, number>>>(
    (acc, typeId) => ({ ...acc, [typeId]: (acc[typeId] ?? 0) + 1 }),
    {},
  );
  const actors: Partial<Record<ActorId, ActorState>> = {};
  squad.forEach((typeId, index) => {
    const label = slimeTypes[typeId].name;
    actors[ids[index]] = makeActor(
      typeId,
      placements[index],
      total[typeId]! > 1 ? `${label} ${ids[index].split("-")[1]}호` : label,
    );
  });
  const stationState = initialStationState();
  return {
    seed: seed >>> 0,
    mode,
    phase: "playing",
    turn: 1,
    turnsLeft: stage.turnLimit,
    filled: 0,
    goal: passMark(stage),
    actors,
    ...stationState,
    orders: roundOrders,
    stages: roundStages,
    stageIndex,
    squad: [...squad],
    refusal: null,
    lastEvent: `${stage.id} — ${stage.turnLimit}턴 안에 음식 주문 ${passMark(stage)}건을 완료하세요.`,
  };
}

// 스테이지를 깬 뒤 다음 스테이지 상태를 만든다. 스쿼드는 잇고 설비·
// 소지품은 새로 시작한다.
export function nextStage(state: GameState): GameState {
  if (state.phase !== "won" || isLastStage(state)) return state;
  return initialState(state.seed, state.squad, state.stages, state.stageIndex + 1, state.mode);
}

export function advanceSeed(seed: number) {
  let next = seed || 1;
  next ^= next << 13;
  next ^= next >>> 17;
  next ^= next << 5;
  return next >>> 0;
}

export function endlessOrders(seed: number, offset = 0): Order[] {
  const foods = allRecipes.map(({ foodId }) => foodId);
  let random = seed;
  for (let index = foods.length - 1; index > 0; index -= 1) {
    random = advanceSeed(random);
    const swap = random % (index + 1);
    [foods[index], foods[swap]] = [foods[swap]!, foods[index]!];
  }
  return newOrders(foods, "endless-order", offset);
}

export function initialEndlessState(
  seed = 2026,
  squad: SlimeTypeId[] = [...allElements],
): GameState {
  const orders = endlessOrders(seed);
  return initialState(seed, squad, [{
    id: "endless",
    turnLimit: ENDLESS_TURN_LIMIT,
    stars: [1, 2, 3],
    orders,
  }], 0, "endless");
}
