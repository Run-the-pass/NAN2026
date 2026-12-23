// 게임이 다루는 것들의 이름과 밸런스 수치. 원본은 balance.json과 recipes.json이고
// 여기서 한 번 검증한 뒤 나머지 코드에 넘긴다.
import balanceData from "./balance.json" with { type: "json" };
import recipeData from "./recipes.json" with { type: "json" };

export type SlimeElement = "water" | "fire" | "lightning" | "earth";
export type SlimeTypeId = SlimeElement;
// 슬라임 한 마리의 인스턴스 ID(`water-1`, `water-2`). 같은 속성을 여러
// 마리 데려올 수 있으므로 속성 자체를 키로 쓰지 않는다. 속성은
// ActorState.typeId에서 읽는다.
export type ActorId = string;
export type ItemId =
  | "potato"
  | "shredded-potato"
  | "carrot"
  | "shredded-carrot"
  | "cabbage"
  | "shredded-cabbage"
  | "banana"
  | "strawberry"
  | "mushroom"
  | "banana-smoothie"
  | "strawberry-smoothie"
  | "fried-potato"
  | "fried-mushroom"
  | "grilled-mushroom"
  | "roasted-potato"
  | "salad";
export type DishStatus = "clean" | "filled" | "dirty";
export type Dish = { id: string; status: DishStatus; content: ItemId | null };
export type Carried = ItemId | Dish;
export type StationId =
  | "potato-box"
  | "carrot-box"
  | "cabbage-box"
  | "banana-box"
  | "strawberry-box"
  | "mushroom-box"
  | "stove"
  | "oven"
  | "fryer"
  | "blender"
  | "submission"
  | "trash"
  | "dish-rack"
  | "dish-return"
  | "washer"
  | "table";
export type StationInstanceId = `${StationId}@${number},${number}`;
export type StationInstance = {
  id: StationInstanceId;
  type: StationId;
  // 이 기구가 차지한 칸. 위→아래, 왼쪽→오른쪽 순서다.
  tiles: TilePosition[];
};
// 마지막 행동. 화면이 어떤 모션을 재생할지 고르는 데만 쓴다.
export type ActorStatus = "IDLE" | "MOVING" | "WORKING" | "CARRYING";
export type WorkstationStatus =
  | "IDLE"
  | "MISSING_MATERIAL"
  | "WORKING"
  | "COMPLETE";
export type TilePosition = { col: number; row: number };
export type Position = { x: number; y: number };

export const itemLabels: Record<ItemId, string> = {
  potato: "감자",
  "shredded-potato": "채썬 감자",
  carrot: "당근",
  "shredded-carrot": "채썬 당근",
  cabbage: "양배추",
  "shredded-cabbage": "채썬 양배추",
  banana: "바나나",
  strawberry: "딸기",
  mushroom: "버섯",
  "banana-smoothie": "바나나 스무디",
  "strawberry-smoothie": "딸기 스무디",
  "fried-potato": "감자 튀김",
  "fried-mushroom": "버섯 튀김",
  "grilled-mushroom": "버섯 구이",
  "roasted-potato": "구운 감자",
  salad: "샐러드",
};

export const itemLabel = (item: ItemId) => itemLabels[item];

export const isDish = (carried: Carried): carried is Dish =>
  typeof carried !== "string";

export const carriedLabel = (carried: Carried) => {
  if (!isDish(carried)) return itemLabel(carried);
  if (carried.status === "dirty") return "더러운 그릇";
  if (carried.content) return `${itemLabel(carried.content)} 그릇`;
  return "빈 그릇";
};

export function withParticle(word: string, pair: [string, string] = ["을", "를"]) {
  const code = word.charCodeAt(word.length - 1);
  const hasFinal =
    code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0;
  return `${word}${hasFinal ? pair[0] : pair[1]}`;
}

export const stationLabels: Record<StationId, string> = {
  "potato-box": "감자 상자",
  "carrot-box": "당근 상자",
  "cabbage-box": "양배추 상자",
  "banana-box": "바나나 상자",
  "strawberry-box": "딸기 상자",
  "mushroom-box": "버섯 상자",
  stove: "도마",
  oven: "화덕",
  fryer: "튀김기",
  blender: "믹서기",
  submission: "음식 제출대",
  trash: "소각기",
  "dish-rack": "그릇 상자",
  "dish-return": "그릇 반납대",
  washer: "세척대",
  table: "테이블",
};

export const allItems = Object.keys(itemLabels) as ItemId[];
export const allElements: SlimeElement[] = ["water", "fire", "lightning", "earth"];
export const allStations = Object.keys(stationLabels) as StationId[];

// 재료 상자마다 꺼내는 재료. 여기 없는 설비는 재료를 주지 않는다.
export const boxItems = {
  "potato-box": "potato",
  "carrot-box": "carrot",
  "cabbage-box": "cabbage",
  "banana-box": "banana",
  "strawberry-box": "strawberry",
  "mushroom-box": "mushroom",
} as const satisfies Partial<Record<StationId, ItemId>>;

export const isBoxStation = (type: StationId): type is keyof typeof boxItems =>
  type in boxItems;

// 한 기구가 차지하는 타일 수. 여기 없는 기구는 한 칸이다.
export const stationTileCount: Partial<Record<StationId, number>> = {
  washer: 2,
  submission: 2,
};

export const tilesFor = (type: StationId) => stationTileCount[type] ?? 1;

// 재료를 하나 올려 두고 조리하는 기구. 도마·화덕·튀김기가 같은 규칙으로
// 돈다. 레시피가 무엇을 어디서 만드는지 정한다.
export const cooktopStations: StationId[] = ["stove", "oven", "fryer"];

export const isCooktop = (type: StationId) => cooktopStations.includes(type);

export type Recipe = {
  foodId: ItemId;
  ingredients: { itemId: ItemId; count: number }[];
  station: StationId;
  // 조리를 시작할 수 있는 속성. 여럿일 수 있고, 그중 아무나 돌리면 된다.
  // 재료를 올리고 완성품을 가져가는 것은 누구나 할 수 있다.
  workers: SlimeElement[];
  requiresCleanDish: boolean;
  submissionStation: StationId;
};

// 밸런스 원본은 game/balance.json이다. 손으로 고치는 파일이라 코어에
// 들이기 전에 한 번 검증한다. 어긋난 값으로 조용히 도는 것보다 시작할 때
// 멈추는 편이 낫다.
function checkBalance() {
  const whole = (value: unknown, min = 0) =>
    Number.isSafeInteger(value) && (value as number) >= min;
  const problems: string[] = [];
  for (const element of allElements) {
    if (!whole(balanceData.actionPointsPerTurn[element], 1)) {
      problems.push(`${element} 행동력은 1 이상 정수여야 합니다.`);
    }
  }
  for (const [name, cost] of Object.entries(balanceData.actionCost)) {
    if (!whole(cost, 1)) problems.push(`${name} 비용은 1 이상 정수여야 합니다.`);
  }
  for (const [job, list] of Object.entries(balanceData.stationElements)) {
    if (
      !Array.isArray(list) ||
      list.length < 1 ||
      list.some((one) => !allElements.includes(one as SlimeElement))
    ) {
      problems.push(`${job}을(를) 맡을 속성이 올바르지 않습니다.`);
    }
  }
  if (!whole(balanceData.endless.turnLimit, 1) || !whole(balanceData.endless.orderTurnBonus, 1)) {
    problems.push("무한 모드 수치는 1 이상 정수여야 합니다.");
  }
  const dish = balanceData.dish;
  if (
    !whole(dish.rackCapacity, 1) ||
    !whole(dish.initialCount, 0) ||
    dish.initialCount > dish.rackCapacity ||
    !whole(dish.washerCapacity, 1) ||
    !whole(dish.returnCapacity, 1) ||
    !whole(dish.tableCapacity, 1)
  ) {
    problems.push("그릇 수치가 올바르지 않습니다. 초기 개수는 보관함 용량 이하여야 합니다.");
  }
  if (!whole(balanceData.incinerator.capacity, 1)) {
    problems.push("소각기 용량은 1 이상 정수여야 합니다.");
  }
  const orders = balanceData.orders;
  if (
    !whole(orders.activeOrderCount, 1) ||
    typeof orders.endRoundWhenOrdersDone !== "boolean"
  ) {
    problems.push("주문 설정이 올바르지 않습니다.");
  }
  if (!whole(balanceData.rushTurnsLeft, 0)) {
    problems.push("마감 임박 턴은 0 이상 정수여야 합니다.");
  }
  if (problems.length) throw new Error(`balance.json: ${problems.join(" ")}`);
}

checkBalance();

// 레시피 원본은 game/recipes.json이다. 밸런스는 코드가 아니라 그 파일에서
// 만진다. 손으로 고치는 파일이라 코어에 들이기 전에 한 번 검증한다.
function readRecipes(): Partial<Record<ItemId, Recipe>> {
  const table: Partial<Record<ItemId, Recipe>> = {};
  // 한 기구 안에서 같은 재료가 두 결과를 내면 어느 쪽인지 정할 수 없다.
  const perStation = new Set<string>();
  for (const row of recipeData.recipes) {
    const { foodId, ingredient, station, workers, servedInDish } = row as {
      foodId: ItemId;
      ingredient: ItemId | ItemId[];
      station: StationId;
      workers: SlimeElement[];
      servedInDish?: boolean;
    };
    const ingredients = (Array.isArray(ingredient) ? ingredient : [ingredient]) as ItemId[];
    if (
      !allItems.includes(foodId) ||
      ingredients.length < 1 ||
      ingredients.some((item) => !allItems.includes(item)) ||
      !allStations.includes(station) ||
      !Array.isArray(workers) ||
      workers.length < 1 ||
      workers.some((one) => !allElements.includes(one)) ||
      table[foodId] ||
      perStation.has(`${station}/${ingredients.join("+")}`)
    ) {
      throw new Error(`recipes.json의 레시피가 올바르지 않습니다: ${row.foodId}`);
    }
    perStation.add(`${station}/${ingredients.join("+")}`);
    table[foodId] = {
      foodId,
      ingredients: ingredients.map((itemId) => ({ itemId, count: 1 })),
      station,
      workers: [...workers],
      // 적지 않으면 그릇에 담아 낸다. 스무디처럼 컵째 나가는 것만 false다.
      requiresCleanDish: servedInDish !== false,
      submissionStation: "submission",
    };
  }
  if (Object.keys(table).length < 1) throw new Error("recipes.json에 레시피가 없습니다.");
  return table;
}

export const recipes = readRecipes();

export const allRecipes = Object.values(recipes) as Recipe[];

// 이 재료로 이 기구에서 만들 수 있는 레시피. 도마에 과일을 올릴 수 없고
// 믹서기에 감자를 넣을 수 없는 것이 여기서 갈린다.
export const recipeAt = (station: StationId, item: ItemId) =>
  allRecipes.find(
    (recipe) => recipe.station === station &&
      recipe.ingredients.length === 1 &&
      recipe.ingredients[0]!.itemId === item,
  ) ?? null;

// 그릇 없이 그대로 내는 음식인지. 스무디는 컵째 나간다.
export const servedBare = (item: ItemId) =>
  allRecipes.some((recipe) => recipe.foodId === item && !recipe.requiresCleanDish);

// 완성 음식인지. 도마에서 회수할 수 있는 것은 이것뿐이다.
export const isCookedFood = (item: ItemId) =>
  allRecipes.some((recipe) => recipe.foodId === item);

export const slimeTypes: Record<
  SlimeTypeId,
  {
    name: string;
    trait: string;
    // 정보 패널의 "특징". 이름과, 마우스를 올렸을 때 보여 줄 설명이다.
    traits: { id: string; name: string; detail: string }[];
    element: SlimeElement;
    elementLabel: string;
  }
> = {
  water: {
    name: "퐁당이",
    trait: "물을 공급하고 설거지를 담당합니다.",
    traits: [
      { id: "water-supply", name: "물 공급", detail: "믹서기에 물을 채웁니다. 과일을 넣은 뒤에만 채울 수 있습니다." },
      { id: "wash", name: "설거지", detail: "세척대에 든 더러운 그릇을 한 번에 씻습니다." },
    ],
    element: "water",
    elementLabel: "물",
  },
  fire: {
    name: "이글이",
    trait: "불을 다뤄 화덕에서 굽고 쓰레기를 태웁니다.",
    traits: [
      { id: "cook-heat", name: "굽기", detail: "화덕에서 버섯과 감자를 굽습니다." },
      { id: "burn", name: "소각", detail: "소각기에 쌓인 쓰레기를 한 번에 비웁니다." },
    ],
    element: "fire",
    elementLabel: "불",
  },
  lightning: {
    name: "번쩍이",
    trait: "다른 슬라임보다 두 배 많이 움직여 빠르게 나르고 튀깁니다.",
    traits: [
      { id: "double-move", name: "두 배 행동", detail: `턴마다 행동력이 ${balanceData.actionPointsPerTurn.lightning}입니다. 다른 슬라임은 ${balanceData.actionPointsPerTurn.earth}입니다.` },
      { id: "fry", name: "튀기기", detail: "튀김기에서 감자와 버섯을 튀깁니다." },
      { id: "power", name: "발전", detail: "믹서기를 돌려 스무디를 만듭니다." },
    ],
    element: "lightning",
    elementLabel: "번개",
  },
  earth: {
    name: "푸름이",
    trait: "재료를 도마에서 손질합니다.",
    traits: [
      { id: "chop", name: "손질", detail: "도마에서 감자·당근·양배추를 채썹니다." },
    ],
    element: "earth",
    elementLabel: "땅",
  },
};

// 턴당 행동력. 번개만 다른 속성의 두 배다.
export const actionPointsPerTurn: Record<SlimeTypeId, number> =
  balanceData.actionPointsPerTurn;

export const maxActionPoints = (typeId: SlimeTypeId) =>
  actionPointsPerTurn[typeId];

// 행동별 행동력. 값은 balance.json에서 조절한다.
export const actionCost = balanceData.actionCost;

// 레시피와 무관하게 설비가 고정으로 요구하는 속성. 썰기는 레시피마다
// 다를 수 있어 `Recipe.workers`가 정한다. 여기 없는 기구는 모든
// 슬라임이 쓰고, 물건을 집고 놓는 것은 "물건" 분류라 제한을 받지 않는다.
export const stationElements = balanceData.stationElements as {
  wash: SlimeElement[];
  burn: SlimeElement[];
};

// 작업할 수 있는 슬라임 이름을 "퐁당이·번쩍이"처럼 붙인다.
export const elementNames = (list: SlimeElement[]) =>
  list.map((one) => slimeTypes[one].name).join("·");

export const orderConfig = balanceData.orders as {
  // 동시에 노출하는 주문 수.
  activeOrderCount: number;
  // 레시피 목록을 다 처리했을 때 스테이지를 바로 끝낼지.
  endRoundWhenOrdersDone: boolean;
};

export const dishConfig = balanceData.dish;
export const incineratorConfig = balanceData.incinerator;
// 남은 턴이 이 이하면 마감이 임박한 것으로 본다. 음악·배너가 함께 쓴다.
export const RUSH_TURNS_LEFT = balanceData.rushTurnsLeft;
export const ENDLESS_TURN_LIMIT = balanceData.endless.turnLimit;
export const ENDLESS_ORDER_TURN_BONUS = balanceData.endless.orderTurnBonus;
