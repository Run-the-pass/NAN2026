import { pointerToastAnchor, rotatedPointerPosition } from "../app/pointer-position.js";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { assetManifest } from "../app/asset-manifest.js";
import { simulate, actAt } from "../game/cli.js";
import { activeActorIds, finishTutorial, prepareTutorialState, roundRank, tutorialAllowsStation, tutorialCue, tutorialDone, tutorialMoveOptions } from "../app/tutorial.js";
import { actionPointLines, dialogueParts, finalLines, stageOpeningLines } from "../app/dialogue-script.js";
import { passed, stationClip, stationEffects, stepsFor, waitingFor } from "../app/kitchen-view.js";
import { noticeOf } from "../app/narration.js";
import { act, acted, cueOf, finishScene, openRound, passTurn, sceneOf } from "../app/round.js";
import { parseSession } from "../game/session.js";
import recipeData from "../game/recipes.json" with { type: "json" };
import stageData from "../game/stages.json" with { type: "json" };
import { gameMusicSource } from "../app/music-source.js";
import { gameSoundCues } from "../app/sound-events.js";
import { sanitizeProgress, stageUnlocked } from "../app/progress.js";
import { arrowLayoutFor } from "../app/tutorial-arrow-layout.js";
import {
  ENDLESS_ORDER_TURN_BONUS,
  ENDLESS_TURN_LIMIT,
  KITCHEN_ROWS,
  MAP_HEIGHT,
  MAP_WIDTH,
  RUSH_TURNS_LEFT,
  orderConfig,
  actionCost,
  actionPointsPerTurn,
  endTurn,
  initialState,
  initialEndlessState,
  interactActor,
  isBesideStation,
  isWalkable,
  maxActionPoints,
  moveActor,
  moveOptions,
  moveTargets,
  neighboursOf,
  nextReadyActor,
  occupantOf,
  slimeTypes,
  stationTiles,
  spawnTiles,
  spawnTilesFor,
  canPlaceSquad,
  allElements,
  boxItems,
  tilesFor,
  activeOrders,
  upcomingOrders,
  dishConfig,
  isDish,
  recipes,
  allRecipes,
  stageRank,
  validateKitchenMap,
  roundResult,
  currentStage,
  passMark,
  defaultStages,
  gameModes,
  isLastStage,
  nextStage,
  incineratorConfig,
  blenderStage,
  stationElements,
  stationInstances,
  stationInstancesByType,
  stationInActionRange,
  type ActorId,
  type Carried,
  type GameState,
  type Order,
  type Stage,
} from "../game/core.js";

const potatoBoxId = stationInstancesByType["potato-box"][0].id;
const carrotBoxId = stationInstancesByType["carrot-box"][0].id;
const stoveId = stationInstancesByType.stove[0].id;
const dishRackId = stationInstancesByType["dish-rack"][0].id;
const dishReturnId = stationInstancesByType["dish-return"][0].id;
const washerId = stationInstancesByType.washer[0].id;
const tableId = stationInstancesByType.table[0].id;
const secondTableId = stationInstancesByType.table[1].id;
const incineratorId = stationInstancesByType.trash[0].id;

// 테스트용 스테이지. 턴 제한은 넉넉히 둬서 조작 규칙만 보게 한다.
const oneStage = (
  orders: Order[],
  turnLimit = 400,
  pass = orders.length,
): Stage[] => [
  // 별 기준은 오름차순 셋이어야 하므로 통과 기준 뒤로 한 칸씩 벌려 둔다.
  { id: "1-1", orders, turnLimit, stars: [pass, pass + 1, pass + 2] },
];

// 재료를 올려 완성한다. 걸어가느라 행동력이 모자라 올리기만 했으면 한 번 더 누른다.
function cookAt(state: GameState, who: ActorId, station: typeof stoveId) {
  const placed = actAt(state, who, station);
  return placed.workstations[station]!.status === "COMPLETE" ? placed : actAt(placed, who, station);
}

// 한 마리가 감자 하나를 굽고 제출하는 한 바퀴. 손에 그릇이 남아 있으면
// 빈 테이블에 먼저 내려놓는다.
function cookAndSubmit(start: GameState, actorId: ActorId = "earth-1") {
  let state = start;
  if (state.actors[actorId]!.carrying.length) {
    const free = stationInstancesByType.table.find(
      (table) => (state.tables[table.id]?.length ?? 0) === 0,
    );
    if (free) state = actAt(state, actorId, free.id);
  }
  state = actAt(state, actorId, "potato-box");
  state = cookAt(state, actorId, stoveId);
  state = actAt(state, actorId, "stove");   // 완성품 회수
  state = actAt(state, actorId, "dish-rack");
  return actAt(state, actorId, "submission");
}

test("레시피는 recipes.json을 그대로 읽어 온다", () => {
  assert.deepEqual(recipes["shredded-potato"], {
    foodId: "shredded-potato",
    ingredients: [{ itemId: "potato", count: 1 }],
    station: "stove",
    workers: ["earth"],
    requiresCleanDish: true,
    submissionStation: "submission",
  });
  assert.deepEqual(recipes["banana-smoothie"], {
    foodId: "banana-smoothie",
    ingredients: [{ itemId: "banana", count: 1 }],
    station: "blender",
    workers: ["lightning"],
    // 스무디는 컵째 나간다.
    requiresCleanDish: false,
    submissionStation: "submission",
  });
  assert.equal(allRecipes.length, recipeData.recipes.length);
  // 한 기구 안에서 같은 재료가 두 결과를 내지 않는다. recipeAt이 이걸 믿는다.
  // 기구가 다르면 같은 재료를 써도 된다(감자는 도마와 튀김기 둘 다).
  assert.equal(
    new Set(allRecipes.map((recipe) =>
      `${recipe.station}/${recipe.ingredients.map(({ itemId }) => itemId).join("+")}`
    )).size,
    allRecipes.length,
  );
  assert.ok(allRecipes.filter((recipe) =>
    recipe.ingredients.some(({ itemId }) => itemId === "potato")
  ).length > 1);
  assert.deepEqual(
    recipes.salad!.ingredients.map(({ itemId }) => itemId),
    ["shredded-carrot", "shredded-cabbage"],
  );
});

test("스테이지는 stages.json에 적힌 순서 그대로 주문을 낸다", () => {
  const stages = defaultStages();
  assert.equal(stages.length, stageData.stages.length);
  stages.forEach((stage, index) => {
    const source = stageData.stages[index];
    assert.equal(stage.id, source.id);
    assert.equal(stage.turnLimit, source.turnLimit);
    // 적힌 목록이 그대로 주문 순서가 된다. 같은 것을 여러 번 적어도 된다.
    assert.deepEqual(stage.orders.map((order) => order.foodId), source.orders);
    assert.deepEqual(stage.stars, source.stars);
    // 통과·별2·별3은 오름차순이고 마지막은 주문 수를 넘지 않는다.
    assert.deepEqual(stage.stars, [...stage.stars].sort((a, b) => a - b));
    assert.equal(new Set(stage.stars).size, 3);
    assert.ok(stage.stars[2] <= stage.orders.length);
    assert.equal(passMark(stage), stage.stars[0]);
  });
});

test("스테이지 번호가 없으면 판을 열지 않는다", () => {
  const stages = defaultStages();
  stages[0] = { ...stages[0]!, id: "" };
  assert.throws(() => initialState(1, ["water"], stages));
});

// 슬라임 자리는 맵에서 속성별로 직접 찍는다.
test("슬라임은 맵에 지정한 속성별 자리에 선다", () => {
  const squad = ["water", "fire", "lightning", "earth"] as const;
  const state = initialState(1, [...squad]);
  for (const element of allElements) {
    const actor = state.actors[`${element}-1`]!;
    assert.deepEqual({ col: actor.col, row: actor.row }, spawnTiles[element]);
    assert.ok(isWalkable({ col: actor.col, row: actor.row }));
    // 아무도 첫 턴부터 갇히지 않는다.
    assert.ok(moveTargets(state, `${element}-1`).length > 0);
  }
  assert.deepEqual(spawnTilesFor([...squad]), allElements.map((e) => spawnTiles[e]));
});

test("같은 속성을 여러 마리 데려오면 옆 빈 바닥으로 밀려난다", () => {
  const state = initialState(1, ["water", "water"]);
  const first = state.actors["water-1"]!;
  const second = state.actors["water-2"]!;
  assert.deepEqual({ col: first.col, row: first.row }, spawnTiles.water);
  assert.notDeepEqual({ col: second.col, row: second.row }, spawnTiles.water);
  assert.ok(isWalkable({ col: second.col, row: second.row }));
  assert.ok(canPlaceSquad(["water", "water"]));
});

test("모든 기구는 붙어 설 수 있는 바닥을 가진다", () => {
  assert.equal(KITCHEN_ROWS.length, MAP_HEIGHT);
  assert.ok(KITCHEN_ROWS.every((row) => row.length === MAP_WIDTH));
  assert.deepEqual(validateKitchenMap({ rows: KITCHEN_ROWS, spawnTiles }), []);
  for (const station of stationInstances) {
    // 차지한 칸 수가 종류별 규격과 같다.
    assert.equal(station.tiles.length, tilesFor(station.type));
    // 어느 방향에서든 쓸 수 있으므로 붙은 바닥이 하나는 있어야 한다.
    const beside = station.tiles.some((tile) =>
      [
        { col: tile.col, row: tile.row - 1 },
        { col: tile.col - 1, row: tile.row },
        { col: tile.col + 1, row: tile.row },
        { col: tile.col, row: tile.row + 1 },
      ].some(isWalkable),
    );
    assert.ok(beside, `${station.id}: 붙어 설 바닥이 없다`);
  }
});

test("제출대와 세척대는 두 칸을 한 대로 묶는다", () => {
  for (const type of ["submission", "washer"] as const) {
    assert.equal(tilesFor(type), 2);
    for (const station of stationInstancesByType[type]) {
      assert.equal(station.tiles.length, 2);
      // 가로나 세로로 이어져 있다.
      const [one, two] = station.tiles;
      assert.equal(Math.abs(one.col - two.col) + Math.abs(one.row - two.row), 1);
      assert.deepEqual(stationTiles[station.id], station.tiles);
    }
  }
  // 한 칸짜리는 붙어 있어도 각각 다른 대다.
  assert.ok(stationInstancesByType.table.length > 1);
  assert.ok(stationInstancesByType.table.every((table) => table.tiles.length === 1));
});

test("맵 편집 데이터는 누락 설비와 잘못된 칸 수·슬라임 자리를 거부한다", () => {
  // 감자 상자를 지우고, 세척대를 한 칸으로 줄이고, 슬라임 자리를 벽으로 옮긴다.
  const rows = KITCHEN_ROWS.map((row) =>
    row.replaceAll("P", ".").replace("WW", "W."),
  );
  const errors = validateKitchenMap({
    rows,
    spawnTiles: { ...spawnTiles, water: { col: 0, row: 0 } },
  });
  assert.ok(errors.some((error) => error.includes("감자 상자")));
  assert.ok(errors.some((error) => error.includes("세척대")));
  assert.ok(errors.some((error) => error.includes("퐁당이 위치")));
});

test("재료 상자마다 다른 재료를 꺼낸다", () => {
  assert.deepEqual(boxItems, {
    "potato-box": "potato",
    "carrot-box": "carrot",
    "cabbage-box": "cabbage",
    "banana-box": "banana",
    "strawberry-box": "strawberry",
    "mushroom-box": "mushroom",
  });
  let state = initialState(1, ["water"]);
  state = actAt(state, "water-1", potatoBoxId);
  assert.deepEqual(state.actors["water-1"]!.carrying, ["potato"]);
  let other = initialState(1, ["water"]);
  other = actAt(other, "water-1", carrotBoxId);
  assert.deepEqual(other.actors["water-1"]!.carrying, ["carrot"]);
});

test("맡은 슬라임이 넣으면 이어서 일하고, 결과는 따로 두 번 누른 것과 같다", () => {
  const blenderId = stationInstancesByType.blender[0].id;
  const dirty = { id: "d", status: "dirty" as const, content: null };
  const cases: [ActorId, string, Carried][] = [
    ["earth-1", stoveId, "potato"],
    ["water-1", blenderId, "banana"],
    ["water-1", washerId, dirty],
  ];
  for (const [who, station, held] of cases) {
    const type = stationInstances.find(({ id }) => id === station)!;
    const tile = type.tiles.flatMap(neighboursOf).find(isWalkable)!;
    const ready = (actionPoints: number): GameState => {
      const state = initialState(1, ["earth", "water"]);
      return { ...state, actors: { ...state.actors, [who]: { ...state.actors[who]!, ...tile, carrying: [held], actionPoints } } };
    };
    const use = (state: GameState) => interactActor(state, who, type.id);
    const refill = (state: GameState): GameState =>
      ({ ...state, actors: { ...state.actors, [who]: { ...state.actors[who]!, actionPoints: 1 } } });
    const once = use(ready(2));
    const twice = use(refill(use(ready(1))));
    assert.deepEqual(once, twice);
    // 행동력이 모자라거나 맡은 슬라임이 아니면 넣기만 한다.
    assert.notDeepEqual(use(ready(1)), once);
    assert.equal(use(ready(1)).actors[who]!.acts, 1);
    assert.equal(once.actors[who]!.acts, 2);
  }
});

test("슬라임은 쓰는 설비를 바라보고, 오간 물건 하나만 날아간다", () => {
  for (const station of stationInstances) {
    for (const tile of station.tiles.flatMap(neighboursOf).filter(isWalkable)) {
      const start = initialState(1, ["earth"]);
      const state = { ...start, actors: { "earth-1": { ...start.actors["earth-1"]!, ...tile, facing: "down" as const } } };
      const after = interactActor(state, "earth-1", station.id);
      if (after.refusal) continue;
      const { facing } = after.actors["earth-1"]!;
      const [col, row] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[facing] as [number, number];
      assert.ok(station.tiles.some((one) => one.col === tile.col + col && one.row === tile.row + row), station.id);
    }
  }
  const clean = { id: "d", status: "clean" as const, content: null };
  const filled = { id: "d", status: "filled" as const, content: "salad" as const };
  assert.deepEqual(passed(undefined, "potato"), { item: "potato", toHand: true });
  assert.deepEqual(passed(filled, undefined), { item: filled, toHand: false });
  assert.deepEqual(passed("salad", filled), { item: clean, toHand: true });
  assert.deepEqual(passed(clean, filled), { item: "salad", toHand: true });
  assert.deepEqual(passed(filled, clean), { item: "salad", toHand: false });
  assert.equal(passed(clean, clean), null);
});

test("알림은 별, 추가 턴, 턴이 바뀐 순간에만 뜬다", () => {
  const start = initialState(1, ["earth"], defaultStages(), 1);
  const later = endTurn(start);
  assert.equal(noticeOf(start, start), null);
  assert.equal(noticeOf(start, later)?.text, `${later.turnsLeft}턴 남음`);
  assert.equal(noticeOf(later, start), null); // 되돌렸다.
  const [pass] = currentStage(start).stars;
  assert.equal(noticeOf({ ...start, filled: pass! - 1 }, { ...later, filled: pass! })?.text, "별 1개");
  assert.equal(noticeOf({ ...start, turnsLeft: RUSH_TURNS_LEFT + 1 }, { ...later, turnsLeft: RUSH_TURNS_LEFT }), null);
  const endless = initialEndlessState(1);
  assert.equal(noticeOf(endless, { ...endless, filled: 1 })?.text, `+${ENDLESS_ORDER_TURN_BONUS}턴`);
});

test("튀김기와 화덕은 도마와 같은 규칙으로 돈다", () => {
  const fryerId = stationInstancesByType.fryer[0].id;
  const ovenId = stationInstancesByType.oven[0].id;
  const mushroomBoxId = stationInstancesByType["mushroom-box"][0].id;

  // 버섯을 튀김기에 올리고 번개 슬라임이 튀긴다.
  let state = initialState(1, ["lightning"], oneStage([
    { id: "a", foodId: "fried-mushroom", targetCount: 1, submittedCount: 0 },
  ]));
  state = actAt(state, "lightning-1", mushroomBoxId);
  state = cookAt(state, "lightning-1", fryerId);
  assert.deepEqual(state.stoves[fryerId], ["fried-mushroom"]);

  // 같은 버섯이 화덕에서는 구이가 된다.
  let oven = initialState(1, ["fire"], oneStage([
    { id: "a", foodId: "grilled-mushroom", targetCount: 1, submittedCount: 0 },
  ]));
  oven = actAt(oven, "fire-1", mushroomBoxId);
  oven = cookAt(oven, "fire-1", ovenId);
  assert.deepEqual(oven.stoves[ovenId], ["grilled-mushroom"]);

  // 레시피가 정한 속성이 아니면 돌릴 수 없다.
  let wrong = initialState(1, ["fire", "water"], oneStage([
    { id: "a", foodId: "fried-mushroom", targetCount: 1, submittedCount: 0 },
  ]));
  wrong = actAt(wrong, "fire-1", mushroomBoxId);
  wrong = actAt(wrong, "fire-1", fryerId);
  wrong = actAt(wrong, "water-1", fryerId);
  assert.ok(wrong.refusal?.message.includes("번쩍이만"));
});

test("쓸 수 없는 재료를 들고 오면 그 사정을 알려 준다", () => {
  const mushroomBoxId = stationInstancesByType["mushroom-box"][0].id;
  let state = initialState(1, ["earth"]);
  state = actAt(state, "earth-1", mushroomBoxId);
  const refused = actAt(state, "earth-1", stoveId);
  // "내려놓으면 될 것"처럼 들리지 않게, 왜 안 되는지와 어디서 쓰는지를 말한다.
  assert.ok(refused.refusal?.message.includes("버섯"));
  assert.ok(!refused.refusal!.message.includes("내려놓아야"));
  assert.ok(refused.refusal!.message.includes("튀김기"));

  // 손에 그릇만 든 채 도마를 쓰려는 것은 그대로 "내려놓으라"가 맞다.
  let dish = initialState(1, ["earth"]);
  dish = actAt(dish, "earth-1", potatoBoxId);
  dish = actAt(dish, "earth-1", stoveId);
  dish = actAt(dish, "earth-1", dishRackId);
  const busy = actAt(dish, "earth-1", stoveId);
  assert.ok(busy.refusal?.message.includes("내려놓아야"));
});

test("믹서기는 과일 → 물 → 가동 순서로만 스무디를 만든다", () => {
  const bananaBoxId = stationInstancesByType["banana-box"][0].id;
  const blenderId = stationInstancesByType.blender[0].id;
  let state = initialState(1, ["water", "lightning"], oneStage([
    { id: "a", foodId: "banana-smoothie", targetCount: 1, submittedCount: 0 },
  ]));

  // 물을 먼저 채울 수는 없다.
  const early = actAt(state, "water-1", blenderId);
  assert.ok(early.refusal?.message.includes("넣을 과일이 없습니다"));
  assert.equal(early.blenders[blenderId]!.water, false);

  // 과일 넣기는 누구나 하고, 한 번에 끝난다.
  state = actAt(state, "lightning-1", bananaBoxId);
  state = actAt(state, "lightning-1", blenderId);
  assert.equal(state.blenders[blenderId]!.fruit, "banana");
  assert.equal(blenderStage(state.blenders[blenderId]!), "needs-water");
  assert.deepEqual(state.actors["lightning-1"]!.carrying, []);

  // 넣은 과일은 뺄 수 없고, 물이 없으면 돌아가지도 않는다.
  const dry = actAt(state, "lightning-1", blenderId);
  assert.ok(dry.refusal?.message.includes("퐁당이"));
  assert.equal(dry.blenders[blenderId]!.fruit, "banana");

  // 물 슬라임이 물을 채운다.
  state = actAt(state, "water-1", blenderId);
  assert.equal(blenderStage(state.blenders[blenderId]!), "ready");
  // 물은 채웠어도 번개가 아니면 돌릴 수 없다.
  const wrong = actAt(state, "water-1", blenderId);
  assert.ok(wrong.refusal?.message.includes("번쩍이만"));

  state = actAt(state, "lightning-1", blenderId);
  assert.equal(state.blenders[blenderId]!.food, "banana-smoothie");
  assert.equal(blenderStage(state.blenders[blenderId]!), "done");

  // 회수하면 믹서기는 다시 빈다.
  state = actAt(state, "lightning-1", blenderId);
  assert.deepEqual(state.actors["lightning-1"]!.carrying, ["banana-smoothie"]);
  assert.deepEqual(state.blenders[blenderId], { fruit: null, water: false, food: null });
});

test("기구를 돌릴 수 있는 속성은 여럿일 수 있다", () => {
  // 목록에 든 속성이면 누구나 돌린다. 밸런스 파일에서 늘리고 줄인다.
  assert.ok(recipes["shredded-potato"]!.workers.length >= 1);
  assert.ok(Array.isArray(stationElements.wash) && stationElements.wash.length >= 1);
  assert.ok(Array.isArray(stationElements.burn) && stationElements.burn.length >= 1);

  const stoveWorkers = recipes["shredded-potato"]!.workers;
  for (const element of allElements) {
    let state = initialState(1, [element]);
    state = actAt(state, `${element}-1`, potatoBoxId);
    state = actAt(state, `${element}-1`, stoveId);
    const after = actAt(state, `${element}-1`, stoveId);
    if (stoveWorkers.includes(element)) {
      assert.deepEqual(after.stoves[stoveId], ["shredded-potato"], `${element}는 썰 수 있어야 한다`);
    } else {
      assert.ok(after.refusal?.message.includes("만"), `${element}는 거절당해야 한다`);
      // 거절 문구는 목록에 든 속성을 모두 알려 준다.
      for (const allowed of stoveWorkers) {
        assert.ok(after.refusal!.message.includes(slimeTypes[allowed].name));
      }
    }
  }
});

test("스무디는 그릇 없이 손에 들고 제출한다", () => {
  const bananaBoxId = stationInstancesByType["banana-box"][0].id;
  const blenderId = stationInstancesByType.blender[0].id;
  let state = initialState(1, ["water", "lightning"], oneStage([
    { id: "a", foodId: "banana-smoothie", targetCount: 1, submittedCount: 0 },
  ]));
  state = actAt(state, "lightning-1", bananaBoxId);
  state = actAt(state, "lightning-1", blenderId);
  state = actAt(state, "water-1", blenderId);
  state = actAt(state, "lightning-1", blenderId);
  // 그릇에 담기지 않고 손에 그대로 들린다.
  state = actAt(state, "lightning-1", blenderId);
  assert.deepEqual(state.actors["lightning-1"]!.carrying, ["banana-smoothie"]);

  state = actAt(state, "lightning-1", "submission");
  assert.equal(state.filled, 1);
  assert.deepEqual(state.actors["lightning-1"]!.carrying, []);
  // 그릇을 낸 것이 아니므로 반납대로 돌아갈 그릇도 없다.
  assert.deepEqual(state.dishReturns[dishReturnId], []);
  assert.equal(recipes["banana-smoothie"]!.requiresCleanDish, false);
  // 도마 음식은 그대로 그릇이 필요하다.
  assert.equal(recipes["shredded-potato"]!.requiresCleanDish, true);
});

test("도마와 믹서기는 서로의 재료를 받지 않는다", () => {
  const bananaBoxId = stationInstancesByType["banana-box"][0].id;
  const blenderId = stationInstancesByType.blender[0].id;
  let state = initialState(1, ["lightning"]);

  // 도마에 바나나는 올라가지 않는다.
  state = actAt(state, "lightning-1", bananaBoxId);
  const onBoard = actAt(state, "lightning-1", stoveId);
  assert.deepEqual(onBoard.stoves[stoveId], []);
  assert.deepEqual(onBoard.actors["lightning-1"]!.carrying, ["banana"]);

  // 믹서기에 감자는 들어가지 않는다.
  let potato = initialState(1, ["lightning"]);
  potato = actAt(potato, "lightning-1", potatoBoxId);
  const inBlender = actAt(potato, "lightning-1", blenderId);
  assert.equal(inBlender.blenders[blenderId]!.fruit, null);
  assert.deepEqual(inBlender.actors["lightning-1"]!.carrying, ["potato"]);
});

test("턴이 끝나면 행동력이 초기화되고 전기만 두 번 움직인다", () => {
  assert.deepEqual(actionPointsPerTurn, {
    water: 2,
    fire: 2,
    lightning: 4,
    earth: 2,
  });
  let state = initialState(1, ["lightning", "water"]);
  assert.equal(state.actors["lightning-1"]!.actionPoints, 4);
  assert.equal(state.actors["water-1"]!.actionPoints, 2);
  assert.equal(state.turn, 1);

  // 전기는 한 턴에 두 칸을 간다.
  for (let i = 0; i < 4; i += 1) {
    state = moveActor(state, "lightning-1", moveTargets(state, "lightning-1")[0]);
  }
  assert.equal(state.actors["lightning-1"]!.actionPoints, 0);
  // 다 쓰면 갈 수 있는 칸이 사라진다.
  assert.deepEqual(moveTargets(state, "lightning-1"), []);

  // 쓰지 않은 행동력은 턴이 끝나면 사라지고 다시 가득 찬다.
  const turned = endTurn(state);
  assert.equal(turned.turn, 2);
  assert.equal(turned.turnsLeft, state.turnsLeft - 1);
  assert.equal(turned.actors["lightning-1"]!.actionPoints, 4);
  assert.equal(turned.actors["water-1"]!.actionPoints, 2);
});

test("갈 수 있는 칸은 남은 행동력만큼 뻗고 벽·설비 칸은 후보에 없다", () => {
  const state = initialState(1, ["water"]);
  const actor = state.actors["water-1"]!;
  const targets = moveTargets(state, "water-1");
  assert.ok(targets.length > 0);
  // 행동력 2인 슬라임은 두 칸까지 닿는다.
  for (const tile of targets) {
    assert.ok(Math.abs(tile.col - actor.col) + Math.abs(tile.row - actor.row) <= 2);
    assert.ok(isWalkable(tile));
  }

  const moved = moveActor(state, "water-1", targets[0]);
  assert.equal(moved.actors["water-1"]!.col, targets[0].col);
  assert.equal(moved.actors["water-1"]!.row, targets[0].row);
  assert.equal(moved.actors["water-1"]!.actionPoints, 2 - actionCost.move);
  assert.equal(
    moved.actors["water-1"]!.facing,
    targets[0].col === actor.col
      ? targets[0].row > actor.row ? "down" : "up"
      : targets[0].col > actor.col ? "right" : "left",
  );

  // 행동력으로 닿지 않는 칸은 거절하고 행동력을 쓰지 않는다.
  const far = { col: actor.col + 3, row: actor.row };
  const refused = moveActor(state, "water-1", far);
  assert.equal(refused.actors["water-1"]!.actionPoints, 2);
  assert.ok(refused.refusal !== null);
});

test("행동력으로 인접 칸까지 갈 수 있는 설비도 상호작용 범위에 든다", () => {
  const state = initialState(1, ["lightning"]);
  const bananaBox = stationInstancesByType["banana-box"][0];
  assert.equal(isBesideStation(state.actors["lightning-1"]!, bananaBox), false);
  assert.equal(stationInActionRange(state, "lightning-1", bananaBox), true);
  assert.equal(stationInActionRange({
    ...state,
    actors: {
      ...state.actors,
      "lightning-1": { ...state.actors["lightning-1"]!, actionPoints: 0 },
    },
  }, "lightning-1", bananaBox), false);
});

// 번개 슬라임은 행동력이 4라 네 칸까지 표시되고, 한 번에 갈 수 있다.
test("행동력이 4면 네 칸 범위가 후보에 들어오고 한 번에 간다", () => {
  const state = initialState(1, ["lightning"]);
  const actor = state.actors["lightning-1"]!;
  const options = moveOptions(state, "lightning-1");
  assert.ok(options.some((tile) => tile.cost === 4));
  for (const tile of options) {
    const away = Math.abs(tile.col - actor.col) + Math.abs(tile.row - actor.row);
    assert.ok(away <= 4 && tile.cost <= 4);
    // 돌아가야 하는 칸은 거리보다 비용이 클 수 있지만 그 반대는 없다.
    assert.ok(tile.cost >= away);
    assert.equal(tile.path.length, tile.cost / actionCost.move + 1);
    assert.deepEqual(tile.path[0], { col: actor.col, row: actor.row });
    assert.deepEqual(tile.path.at(-1), { col: tile.col, row: tile.row });
    for (let index = 1; index < tile.path.length; index += 1) {
      const before = tile.path[index - 1]!;
      const after = tile.path[index]!;
      assert.equal(Math.abs(after.col - before.col) + Math.abs(after.row - before.row), 1);
      assert.ok(isWalkable(after));
      assert.equal(occupantOf(state, after), null);
    }
  }
  const fourAway = options.find((tile) => tile.cost === 4)!;
  const moved = moveActor(state, "lightning-1", fourAway);
  assert.equal(moved.actors["lightning-1"]!.col, fourAway.col);
  assert.equal(moved.actors["lightning-1"]!.actionPoints, 0);
  const previous = fourAway.path.at(-2)!;
  assert.equal(
    moved.actors["lightning-1"]!.facing,
    fourAway.col === previous.col
      ? fourAway.row > previous.row ? "down" : "up"
      : fourAway.col > previous.col ? "right" : "left",
  );
  // 행동력을 다 쓰면 갈 수 있는 칸이 사라진다.
  assert.equal(moveOptions(moved, "lightning-1").length, 0);
});

test("다른 슬라임이 선 칸으로는 갈 수 없고 행동력도 줄지 않는다", () => {
  const base = initialState(1, ["water", "fire"]);
  const water = base.actors["water-1"]!;
  const target = moveTargets(base, "water-1")[0];
  // 물 슬라임이 가려던 칸에 불 슬라임을 세워 둔다.
  const blocked: GameState = {
    ...base,
    actors: {
      ...base.actors,
      "fire-1": { ...base.actors["fire-1"]!, col: target.col, row: target.row },
    },
  };
  assert.equal(occupantOf(blocked, target), "fire-1");
  // 점유된 칸은 이동 가능 표시에서 아예 빠진다.
  assert.ok(
    !moveTargets(blocked, "water-1").some(
      (tile) => tile.col === target.col && tile.row === target.row,
    ),
  );
  const refused = moveActor(blocked, "water-1", target);
  assert.equal(refused.actors["water-1"]!.actionPoints, 2);
  assert.equal(refused.actors["water-1"]!.col, water.col);
  assert.equal(refused.actors["water-1"]!.row, water.row);
  assert.ok(refused.refusal?.message.includes("다른 슬라임"));
});

test("도마는 땅 슬라임만 쓰고 한 턴에 끝난다", () => {
  assert.equal(actionCost.chop, 1);
  let state = initialState(1, ["earth", "water"], oneStage([
    { id: "a", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 },
  ]));
  state = actAt(state, "earth-1", "potato-box");
  state = actAt(state, "earth-1", stoveId);
  assert.deepEqual(state.stoves[stoveId], ["potato"]);

  // 물 슬라임은 도마를 쓸 수 없다. 행동력도 줄지 않는다.
  const wrong = actAt(state, "water-1", stoveId);
  assert.equal(wrong.workstations[stoveId]!.progress, 0);
  assert.ok(wrong.refusal?.message.includes("푸름이만"));

  // 땅 슬라임은 행동력 1로 한 번에 끝낸다.
  state = actAt(state, "earth-1", stoveId);
  assert.equal(state.workstations[stoveId]!.status, "COMPLETE");
  assert.deepEqual(state.stoves[stoveId], ["shredded-potato"]);
});

test("행동력을 다 쓰면 다음으로 넘길 슬라임을 고른다", () => {
  const roster = ["water-1", "fire-1", "lightning-1", "earth-1"];
  let state = initialState(1, ["water", "fire", "lightning", "earth"]);
  // 바로 다음 마리로 넘어간다.
  assert.equal(nextReadyActor(state, roster, "water-1"), "fire-1");
  // 마지막 마리에서는 한 바퀴 돌아 처음으로 간다.
  assert.equal(nextReadyActor(state, roster, "earth-1"), "water-1");

  // 행동력이 없는 마리는 건너뛴다.
  const spent = (id: string): GameState => ({
    ...state,
    actors: { ...state.actors, [id]: { ...state.actors[id]!, actionPoints: 0 } },
  });
  state = spent("fire-1");
  assert.equal(nextReadyActor(state, roster, "water-1"), "lightning-1");

  // 아무도 안 남으면 null이라 선택이 풀린다.
  const empty: GameState = {
    ...state,
    actors: Object.fromEntries(
      Object.entries(state.actors).map(([id, actor]) => [
        id,
        { ...actor!, actionPoints: 0 },
      ]),
    ),
  };
  assert.equal(nextReadyActor(empty, roster, "water-1"), null);
  // 명단에 없는 슬라임은 넘길 곳이 없다.
  assert.equal(nextReadyActor(state, roster, "water-9"), null);
});

test("유효하지 않은 상호작용은 행동력을 쓰지 않고 이유를 남긴다", () => {
  const state = initialState(1, ["water"]);
  // 옆 칸에 서지 않고 설비를 쓰려 할 때. 화덕은 물 슬라임 자리에서 멀다.
  const far = interactActor(state, "water-1", "oven");
  assert.equal(far.actors["water-1"]!.actionPoints, 2);
  assert.ok(far.refusal?.message.includes("옆 칸"));

  // 빈손으로 빈 테이블을 쓸 때.
  const emptyTable = actAt(state, "water-1", tableId);
  assert.equal(emptyTable.actors["water-1"]!.actionPoints, 1);
  assert.ok(emptyTable.refusal?.message.includes("비어 있습니다"));

  // 성공한 행동은 거절 표시를 지운다.
  const ok = actAt(emptyTable, "water-1", "potato-box");
  assert.equal(ok.refusal, null);
  assert.deepEqual(ok.actors["water-1"]!.carrying, ["potato"]);
});

test("재료 상자는 재고 소진 없이 계속 꺼낸다", () => {
  let state = initialState(1, ["water"]);
  for (let count = 0; count < 10; count += 1) {
    state = {
      ...state,
      actors: {
        ...state.actors,
        "water-1": { ...state.actors["water-1"]!, carrying: [], actionPoints: 1 },
      },
    };
    state = actAt(state, "water-1", potatoBoxId);
    assert.deepEqual(state.actors["water-1"]!.carrying, ["potato"]);
  }
});

test("같은 종류 설비는 좌표 ID별로 내용물을 따로 보관한다", () => {
  let state = initialState(1, ["lightning"]);
  state = actAt(state, "lightning-1", dishRackId);
  state = actAt(state, "lightning-1", tableId);
  assert.equal(state.tables[tableId]!.length, 1);
  assert.equal(state.tables[secondTableId]!.length, 0);

  state = actAt(state, "lightning-1", potatoBoxId);
  state = actAt(state, "lightning-1", secondTableId);
  assert.equal(state.tables[tableId]!.length, 1);
  assert.deepEqual(state.tables[secondTableId], ["potato"]);
});

// 명세 11.3: 어느 쪽을 먼저 놓든 음식이 담긴 그릇이 테이블 위에 남는다.
test("테이블의 감자와 빈 접시는 순서와 무관하게 테이블 위에서 합쳐진다", () => {
  let foodFirst = initialState(1, ["lightning"]);
  foodFirst = actAt(foodFirst, "lightning-1", potatoBoxId);
  foodFirst = actAt(foodFirst, "lightning-1", tableId);
  foodFirst = actAt(foodFirst, "lightning-1", dishRackId);
  foodFirst = actAt(foodFirst, "lightning-1", tableId);
  assert.deepEqual(foodFirst.actors["lightning-1"]!.carrying, []);
  const left = foodFirst.tables[tableId]![0];
  assert.ok(isDish(left) && left.status === "filled" && left.content === "potato");

  let dishFirst = initialState(1, ["lightning"]);
  dishFirst = actAt(dishFirst, "lightning-1", dishRackId);
  dishFirst = actAt(dishFirst, "lightning-1", tableId);
  dishFirst = actAt(dishFirst, "lightning-1", potatoBoxId);
  dishFirst = actAt(dishFirst, "lightning-1", tableId);
  assert.deepEqual(dishFirst.actors["lightning-1"]!.carrying, []);
  const stayed = dishFirst.tables[tableId]![0];
  assert.ok(isDish(stayed) && stayed.status === "filled" && stayed.content === "potato");
});

test("썬 당근과 썬 양배추를 한 접시에 올리면 샐러드가 된다", () => {
  const base = initialState(1, ["water"], oneStage([
    { id: "salad", foodId: "salad", targetCount: 1, submittedCount: 0 },
  ]));
  const dish = base.dishRacks[dishRackId]![0]!;
  const state: GameState = {
    ...base,
    actors: {
      ...base.actors,
      "water-1": {
        ...base.actors["water-1"]!,
        carrying: [{ ...dish, status: "filled", content: "shredded-carrot" }],
      },
    },
    tables: { ...base.tables, [tableId]: ["shredded-cabbage"] },
  };
  const mixed = actAt(state, "water-1", tableId);
  const salad = mixed.tables[tableId]![0];
  assert.ok(isDish(salad) && salad.content === "salad");
  const picked = actAt(mixed, "water-1", tableId);
  const submitted = actAt(picked, "water-1", stationInstancesByType.submission[0].id);
  assert.equal(submitted.filled, 1);
  assert.match(submitted.lastEvent!, /^음식 주문 완료 — 1\//);
});

test("썬 당근과 썬 양배추는 접시 없이 테이블에서 샐러드로 합쳐진다", () => {
  const base = initialState(1, ["lightning"], oneStage([
    { id: "salad", foodId: "salad", targetCount: 1, submittedCount: 0 },
  ]));
  const state: GameState = {
    ...base,
    actors: {
      ...base.actors,
      "lightning-1": { ...base.actors["lightning-1"]!, carrying: ["shredded-carrot"] },
    },
    tables: { ...base.tables, [tableId]: ["shredded-cabbage"] },
  };
  const mixed = actAt(state, "lightning-1", tableId);
  assert.deepEqual(mixed.tables[tableId], ["salad"]);
  assert.deepEqual(mixed.actors["lightning-1"]!.carrying, []);
});

test("남은 턴이 얼마 없으면 러쉬 음악을 사용한다", () => {
  assert.equal(gameMusicSource(RUSH_TURNS_LEFT + 1, "playing"), "/music/main.mp3");
  assert.equal(gameMusicSource(RUSH_TURNS_LEFT, "playing"), "/music/rush.mp3");
  assert.equal(gameMusicSource(RUSH_TURNS_LEFT + 1, "won"), "/music/main.mp3");
  assert.equal(gameMusicSource(0, "lost"), "/music/game-over.mp3");
});

test("효과음은 조리·세척·음식 제출을 구분한다", () => {
  const state = initialState(1, ["water", "fire"]);
  assert.deepEqual(gameSoundCues(null, state), ["round-start"]);
  assert.deepEqual(
    gameSoundCues(state, {
      ...state,
      workstations: {
        ...state.workstations,
        [stoveId]: { status: "WORKING", progress: 1 },
      },
    }),
    ["chop"],
  );
  assert.deepEqual(
    gameSoundCues(state, {
      ...state,
      washers: {
        ...state.washers,
        [washerId]: { ...state.washers[washerId]!, progress: 1 },
      },
    }),
    ["wash"],
  );
  const submitted = {
    ...state,
    filled: 1,
    orders: state.orders.map((order, index) =>
      index === 0 ? { ...order, submittedCount: 1 } : order,
    ),
  };
  assert.ok(gameSoundCues(state, submitted).includes("food-submit"));
});

test("감자를 썰어 제출하면 주문 수가 오른다", () => {
  const state = cookAndSubmit(
    initialState(1, ["earth"], oneStage([
      { id: "a", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 },
      { id: "b", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 },
    ], 400, 2)),
  );
  assert.equal(state.filled, 1);
  // 제출한 그릇은 손을 떠나 즉시 반납대로 나온다.
  assert.deepEqual(state.actors["earth-1"]!.carrying, []);
  assert.equal(state.dishReturns[dishReturnId]!.length, 1);
  assert.equal(state.dishReturns[dishReturnId]![0].status, "dirty");
});

test("빈 접시 없이 음식은 꺼내도 제출은 접시에 담아야 한다", () => {
  // 1스테이지 첫 주문은 튜토리얼용 채썬 양배추라 여기서는 주문을 직접 정한다.
  let state = initialState(1, ["earth"], oneStage([
    { id: "a", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 },
  ]));
  state = actAt(state, "earth-1", "potato-box");
  state = actAt(state, "earth-1", stoveId);
  state = actAt(state, "earth-1", stoveId);
  state = actAt(state, "earth-1", stoveId);
  state = actAt(state, "earth-1", stoveId);
  assert.deepEqual(state.actors["earth-1"]!.carrying, ["shredded-potato"]);

  // 낱개 음식은 제출대에서 거절한다.
  const bare = actAt(state, "earth-1", "submission");
  assert.deepEqual(bare.actors["earth-1"]!.carrying, ["shredded-potato"]);
  assert.equal(bare.orders[0].submittedCount, 0);
  assert.ok(bare.refusal?.message.includes("접시에 담긴"));

  // 그릇 생성대에서 담으면 제출할 수 있다.
  state = actAt(state, "earth-1", dishRackId);
  state = actAt(state, "earth-1", "submission");
  assert.equal(state.orders[0].submittedCount, 1);
  assert.deepEqual(state.actors["earth-1"]!.carrying, []);
});

test("음식을 들고 그릇 생성대에 가면 접시에 담는다", () => {
  let state = initialState(1, ["water"]);
  state = actAt(state, "water-1", potatoBoxId);
  state = actAt(state, "water-1", dishRackId);
  const carrying = state.actors["water-1"]!.carrying;
  assert.equal(carrying.length, 1);
  assert.ok(
    isDish(carrying[0]!) &&
      carrying[0].status === "filled" &&
      carrying[0].content === "potato",
  );
});

test("소각기는 거절 이유를 구체적으로 알려 준다", () => {
  // 상자는 턴마다 하나씩만 차므로 오가며 여러 턴을 쓴다. 제한 턴이 넉넉한
  // 테스트 스테이지로 채운다.
  let state = initialState(1, ["fire", "lightning"], oneStage([
    { id: "a", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 },
  ]));
  for (
    let guard = 0;
    guard < 40 && state.incinerators[incineratorId]!.count < incineratorConfig.capacity;
    guard += 1
  ) {
    state = actAt(state, "lightning-1", potatoBoxId);
    state = actAt(state, "lightning-1", incineratorId);
    state = endTurn(state);
  }
  assert.equal(state.incinerators[incineratorId]!.count, incineratorConfig.capacity);

  // 가득 찬 소각기
  let full = actAt(state, "lightning-1", potatoBoxId);
  full = actAt(full, "lightning-1", incineratorId);
  assert.ok(full.refusal?.message.includes("가득 찼습니다"));

  // 가득 찬 소각기 앞에서는 물건을 든 불 슬라임도 소각부터 한다.
  let busy = actAt(state, "fire-1", potatoBoxId);
  assert.deepEqual(busy.actors["fire-1"]!.carrying, ["potato"]);
  busy = actAt(busy, "fire-1", incineratorId);
  assert.equal(busy.incinerators[incineratorId]!.count, 0);
  // 손에 든 물건은 그대로 남고, 비워진 뒤에는 다시 넣을 수 있다.
  assert.deepEqual(busy.actors["fire-1"]!.carrying, ["potato"]);
  busy = actAt(busy, "fire-1", incineratorId);
  assert.equal(busy.incinerators[incineratorId]!.count, 1);

  // 비운 뒤 다시 비우려 할 때
  let emptied = actAt(state, "fire-1", incineratorId);
  assert.equal(emptied.incinerators[incineratorId]!.count, 0);
  emptied = actAt(emptied, "fire-1", incineratorId);
  assert.ok(emptied.refusal?.message.includes("소각할 쓰레기가 없습니다"));
});

test("소각은 한 턴에 끝나고 불 슬라임만 할 수 있다", () => {
  let state = initialState(1, ["lightning", "fire"]);
  state = actAt(state, "lightning-1", potatoBoxId);
  state = actAt(state, "lightning-1", incineratorId);
  assert.equal(state.incinerators[incineratorId]!.count, 1);

  // 전기는 소각을 못 한다.
  const wrong = actAt(state, "lightning-1", incineratorId);
  assert.ok(wrong.refusal?.message.includes("이글이만"));

  // 불 슬라임은 한 번에 비운다.
  assert.equal(actionCost.burn, 1);
  state = actAt(state, "fire-1", incineratorId);
  assert.equal(state.incinerators[incineratorId]!.count, 0);
});

test("세척대는 용량만큼 그릇을 받고 앞의 것부터 씻는다", () => {
  const base = initialState(1, ["earth", "water"]);
  const dirty = base.dishRacks[dishRackId]!
    .slice(0, dishConfig.washerCapacity + 1)
    .map((dish) => ({ ...dish, status: "dirty" as const }));
  let state: GameState = {
    ...base,
    washers: { ...base.washers, [washerId]: { dishes: dirty.slice(0, -1), progress: 0 } },
    actors: {
      ...base.actors,
      "earth-1": { ...base.actors["earth-1"]!, carrying: [dirty.at(-1)!] },
    },
  };

  // 가득 찬 세척대에는 더 못 넣는다.
  assert.ok(actAt(state, "earth-1", washerId).refusal?.message.includes("가득"));

  // 물 슬라임은 줄 선 순서대로 하나씩 씻는다.
  for (let washed = 1; washed <= dishConfig.washerCapacity; washed += 1) {
    state = actAt(state, "water-1", washerId);
    assert.deepEqual(
      state.washers[washerId]!.dishes.map((dish) => dish.status),
      dirty.slice(0, -1).map((_, index) => (index < washed ? "clean" : "dirty")),
    );
  }
  // 다 씻어도 자리가 나기 전에는 여전히 못 넣는다.
  assert.ok(actAt(state, "earth-1", washerId).refusal?.message.includes("가득"));
  state = actAt(state, "water-1", washerId);
  assert.equal(state.washers[washerId]!.dishes.length, dishConfig.washerCapacity - 1);
  state = actAt(state, "earth-1", washerId);
  assert.deepEqual(state.actors["earth-1"]!.carrying, []);
  assert.equal(state.washers[washerId]!.dishes.length, dishConfig.washerCapacity);
});

test("세척은 물 슬라임만 하고 넣기는 누구나 한다", () => {
  let state = cookAndSubmit(
    initialState(1, ["earth", "water"], oneStage([
      { id: "a", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 },
      { id: "b", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 },
    ], 400, 2)),
  );
  // 제출한 그릇은 반납대에서 집어 온다.
  state = endTurn(state);
  state = actAt(state, "earth-1", "dish-return");
  assert.ok(state.actors["earth-1"]!.carrying.some(
    (carried) => isDish(carried) && carried.status === "dirty",
  ));
  // 더러운 그릇 넣기는 땅 슬라임도 할 수 있다.
  state = actAt(state, "earth-1", washerId);
  assert.equal(state.washers[washerId]!.dishes[0]?.status, "dirty");
  assert.deepEqual(state.actors["earth-1"]!.carrying, []);

  // 땅 슬라임은 세척을 못 한다.
  const wrong = actAt(state, "earth-1", washerId);
  assert.ok(wrong.refusal?.message.includes("퐁당이만"));

  // 물 슬라임이 한 턴에 씻는다.
  assert.equal(actionCost.wash, 1);
  state = actAt(state, "water-1", washerId);
  assert.equal(state.washers[washerId]!.dishes[0]?.status, "clean");
  state = actAt(state, "water-1", washerId);
  assert.ok(state.actors["water-1"]!.carrying.some(
    (carried) => isDish(carried) && carried.status === "clean",
  ));
});

test("씻은 그릇이 없는 세척대는 빈손을 쥐여 주지 않는다", () => {
  // 예전에는 여기서 carrying에 undefined가 들어가 "씻은 그릇을 꺼냈습니다"라고
  // 알렸다. 그 뒤 소지품을 훑는 설비(제출대·테이블)를 누르면 게임이 죽었다.
  let state = initialState(1, ["lightning"]);
  state = actAt(state, "lightning-1", potatoBoxId);
  assert.deepEqual(state.actors["lightning-1"]!.carrying, ["potato"]);
  state = actAt(state, "lightning-1", washerId);
  assert.deepEqual(state.actors["lightning-1"]!.carrying, ["potato"]);
  assert.ok(state.refusal?.message.includes("세척할 더러운 그릇이 없습니다"));
  // 그 뒤 어떤 설비를 눌러도 죽지 않는다.
  for (const station of stationInstances) {
    assert.doesNotThrow(() => interactActor(state, "lightning-1", station.id));
  }

  // 씻은 그릇이 실제로 있으면 낱개 음식을 든 채로도 챙길 수 있다.
  const base = initialState(1, ["lightning"]);
  const clean = base.dishRacks[dishRackId]![0]!;
  let ready: GameState = {
    ...base,
    dishRacks: { ...base.dishRacks, [dishRackId]: base.dishRacks[dishRackId]!.slice(1) },
    washers: { ...base.washers, [washerId]: { dishes: [clean], progress: 0 } },
  };
  ready = actAt(ready, "lightning-1", potatoBoxId);
  ready = actAt(ready, "lightning-1", washerId);
  assert.equal(ready.actors["lightning-1"]!.carrying.length, 2);
  assert.ok(ready.actors["lightning-1"]!.carrying.some(
    (carried) => isDish(carried) && carried.id === clean.id && carried.status === "clean",
  ));
  assert.deepEqual(ready.washers[washerId]!.dishes, []);
});

test("속성 슬라임은 새 ID와 턴당 행동력을 사용한다", () => {
  assert.deepEqual(Object.keys(slimeTypes), ["water", "fire", "lightning", "earth"]);
  assert.deepEqual(
    Object.values(slimeTypes).map(({ name }) => name),
    ["퐁당이", "이글이", "번쩍이", "푸름이"],
  );
  assert.ok(slimeTypes.earth.traits.some((one) => one.id === "chop"));
  // 특징마다 툴팁에 쓸 설명이 있어야 한다.
  for (const type of Object.values(slimeTypes)) {
    assert.ok(type.traits.length > 0);
    for (const one of type.traits) assert.ok(one.name && one.detail.length > 5);
  }
  assert.equal(maxActionPoints("lightning"), 4);
  assert.equal(maxActionPoints("earth"), 2);
  assert.doesNotThrow(() =>
    initialState(1, ["water", "fire", "lightning", "earth"]),
  );
});

test("같은 속성 슬라임을 여러 마리 데려올 수 있다", () => {
  const state = initialState(1, ["water", "water", "fire"]);
  assert.deepEqual(Object.keys(state.actors), ["water-1", "water-2", "fire-1"]);
  assert.notDeepEqual(
    { col: state.actors["water-1"]!.col, row: state.actors["water-1"]!.row },
    { col: state.actors["water-2"]!.col, row: state.actors["water-2"]!.row },
  );
  assert.equal(state.actors["water-1"]!.name, "퐁당이 1호");
  assert.equal(state.actors["water-2"]!.name, "퐁당이 2호");
  assert.equal(state.actors["fire-1"]!.name, "이글이");

  // 한 마리에게 내린 지시가 같은 속성의 다른 마리를 움직이지 않는다.
  const moved = actAt(state, "water-2", "potato-box");
  assert.deepEqual(moved.actors["water-2"]!.carrying, ["potato"]);
  assert.deepEqual(moved.actors["water-1"]!.carrying, []);
  assert.deepEqual(
    { col: moved.actors["water-1"]!.col, row: moved.actors["water-1"]!.row },
    { col: state.actors["water-1"]!.col, row: state.actors["water-1"]!.row },
  );
});

test("CLI는 속성명으로 첫 마리를, ID로 특정 마리를 지목한다", () => {
  const run = simulate([
    "--slimes=water,water",
    "water:potato-box",
    "water-2:carrot-box",
  ]);
  assert.deepEqual(run.final.actors["water-1"]!.carrying, ["potato"]);
  assert.deepEqual(run.final.actors["water-2"]!.carrying, ["carrot"]);
  assert.throws(() => simulate(["--slimes=water", "earth:stove"]));
  assert.throws(() => simulate(["--slimes=water", "TURN:0"]));
});

test("같은 seed와 입력은 같은 식당 상태를 만든다", () => {
  const play = () => {
    let state = initialState(91, ["lightning"]);
    state = actAt(state, "lightning-1", "potato-box");
    return actAt(state, "lightning-1", "trash");
  };
  assert.deepEqual(play(), play());
});

test("CLI는 식당 상호작용을 결정론적으로 재현한다", () => {
  // 양배추를 쓴다. 튜토리얼 스테이지의 주문은 tutorial.ts의 TUTORIAL_FOOD에
  // 묶여 있어 밸런스를 만져도 안 바뀐다.
  const args = [
    "--seed=7",
    "--slimes=earth",
    "earth:cabbage-box",
    "earth:stove",
    "earth:stove",
    "earth:stove",
    "earth:stove",
    "earth:dish-rack",
    "earth:submission",
  ];
  const first = simulate(args);
  assert.deepEqual(first, simulate(args));
  assert.equal(first.final.filled, 1);
  // 턴제라 판이 턴 단위로 흐른다.
  assert.ok(first.turn > 1);
});

test("지도가 쓰는 그림은 모든 상태에서 아틀라스에 들어 있다", () => {
  const atlas = JSON.parse(readFileSync(new URL("../../public/art/kitchen.json", import.meta.url), "utf8")) as { frames: { filename: string }[] };
  const names = new Set(atlas.frames.map(({ filename }) => filename));
  for (const effect of ["fx:lift", "fx:coins", "lantern:glow"]) {
    assert.ok(names.has(`${effect}:0`) && names.has(`${effect}:1`), effect);
  }
  let state = initialState(7, ["water", "fire", "lightning", "earth"]);
  const check = () => {
    for (const station of stationInstances) {
      const clip = stationClip(state, station);
      assert.ok(names.has(`${clip}:0`), clip);
    }
  };
  check();
  for (let count = 1; count <= incineratorConfig.capacity; count += 1) {
    for (const incinerator of Object.values(state.incinerators)) incinerator!.count = count;
    check();
  }
  const blender = stationInstances.find(({ type }) => type === "blender")!;
  for (const fruit of ["banana", "strawberry"] as const) {
    for (const [water, food] of [[false, null], [true, null], [true, `${fruit}-smoothie`]] as const) {
      state = { ...state, blenders: { [blender.id]: { fruit, water, food } } };
      check();
      // 과일만 들면 물, 물까지 차면 전기를 기다린다. 다 되면 아무도 기다리지 않는다.
      assert.equal(waitingFor(state, blender), food ? null : water ? "lightning" : "water");
    }
  }
  for (const typeId of ["water", "fire", "lightning", "earth"]) {
    for (const mood of ["idle", "blink", "walk", "work", "pick", "tired"]) {
      for (const facing of ["down", "side", "up"]) assert.ok(names.has(`slime-${typeId}:${mood}-${facing}:0`));
    }
    assert.ok(names.has(`slime-${typeId}:happy:0`));
  }
});

test("주문표는 날재료부터 순서대로 적고, 이펙트는 바뀐 설비에서만 난다", () => {
  assert.deepEqual(
    stepsFor("salad").map(({ items, station, workers }) => [items.join("+"), station, workers.join()]),
    [
      ["shredded-carrot".replace("shredded-", ""), "stove", "earth"],
      ["cabbage", "stove", "earth"],
      ["shredded-carrot+shredded-cabbage", "table", ""],
    ].sort((one, two) => stepsFor("salad").findIndex(({ items }) => items.join("+") === one[0]) - stepsFor("salad").findIndex(({ items }) => items.join("+") === two[0])),
  );
  const before = initialState(3, ["earth"]);
  const stove = stationInstances.find(({ type }) => type === "stove")!;
  const placed = { ...before, stoves: { ...before.stoves, [stove.id]: ["cabbage" as const] } };
  assert.deepEqual(stationEffects(before, before), []);
  assert.deepEqual(stationEffects(before, placed), [{ id: stove.id, fx: ["place"] }]);
  const done = {
    ...placed,
    stoves: { ...before.stoves, [stove.id]: ["shredded-cabbage" as const] },
    workstations: { ...before.workstations, [stove.id]: { status: "COMPLETE" as const, progress: 0 } },
  };
  assert.deepEqual(stationEffects(placed, done), [{ id: stove.id, work: "work", fx: ["chips", "shine"] }]);
});

test("이야기는 순서대로 한 번씩 나오고, 되돌리면 그때의 판으로 돌아간다", () => {
  let round = openRound("0");
  assert.equal(sceneOf(round)?.id, "opening");
  assert.equal(cueOf(round), null);
  round = finishScene(round);
  assert.equal(cueOf(round)?.id, "SELECT_EARTH");
  round = { ...round, selected: "earth-1" };
  assert.equal(sceneOf(round)?.id, "earth-info");
  round = finishScene(round);
  assert.equal(sceneOf(round), null);
  // 갈 수 없는 칸은 되돌릴 행동이 아니다.
  const refused = act(round, (state) => moveActor(state, "earth-1", { col: 0, row: 0 }));
  assert.equal(acted(round, refused), false);
  const far = moveOptions(round.state, "earth-1").find(({ cost }) => cost === 2)!;
  const moved = act(round, (state) => moveActor(state, "earth-1", far));
  assert.equal(acted(round, moved), true);
  // 첫 턴에 행동력을 다 쓰면 턴을 넘기지 않고 행동력부터 설명한다.
  assert.equal(moved.state.turn, 1);
  assert.equal(sceneOf(moved)?.id, "action-points");
  assert.equal(finishScene(moved).state.turn, 2);
  // 일반 판은 고른 슬라임이 지치면 다음 슬라임으로 넘어간다.
  let shift = finishScene(openRound("1"));
  assert.equal(sceneOf(shift), null);
  shift = passTurn(shift);
  const first = shift.selected!;
  const tired = { ...shift.state, actors: { ...shift.state.actors, [first]: { ...shift.state.actors[first]!, actionPoints: 0 } } };
  assert.notEqual(act({ ...shift, state: tired }, (state) => state).selected, first);
  assert.equal(sceneOf(openRound("1", true)), null);
});

test("그릇은 고유 ID로 생성되고 누구나 하나씩 든다", () => {
  const state = initialState(1, ["earth", "water"]);
  assert.equal(state.dishRacks[dishRackId]!.length, dishConfig.initialCount);
  assert.equal(
    new Set(state.dishRacks[dishRackId]!.map((dish) => dish.id)).size,
    state.dishRacks[dishRackId]!.length,
  );
  // 누구나 한 번에 하나만 든다. 땅 슬라임의 그릇 다중 운반은 없앴다.
  for (const actorId of ["earth-1", "water-1"] as const) {
    const took = actAt(state, actorId, dishRackId);
    assert.equal(took.actors[actorId]!.carrying.length, 1);
    // 한 번 더 눌러도 두 개가 되지는 않는다.
    const again = actAt(took, actorId, dishRackId);
    assert.ok(again.actors[actorId]!.carrying.length <= 1);
  }
});

test("그릇은 조리·제출·오염·세척 동안 ID를 보존한다", () => {
  let state = initialState(1, ["earth", "water"], oneStage([
    { id: "a", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 },
    { id: "b", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 },
  ], 400, 2));
  state = actAt(state, "earth-1", dishRackId);
  const id = (state.actors["earth-1"]!.carrying[0] as { id: string }).id;
  state = actAt(state, "earth-1", potatoBoxId);
  assert.ok(state.actors["earth-1"]!.carrying.some(
    (carried) => isDish(carried) && carried.content === "potato",
  ));
  state = actAt(state, "earth-1", stoveId);
  // 재료를 올리면 그릇은 다시 깨끗해져 손에 남는다.
  assert.ok(state.actors["earth-1"]!.carrying.some(
    (carried) => isDish(carried) && carried.id === id && carried.status === "clean",
  ));
  // 손이 차 있으면 도마를 쓸 수 없다. 빈 테이블에 내려놓고 썬다.
  state = actAt(state, "earth-1", tableId);
  state = actAt(state, "earth-1", stoveId);
  assert.equal(state.workstations[stoveId]!.status, "COMPLETE");
  state = actAt(state, "earth-1", tableId);
  state = actAt(state, "earth-1", stoveId);
  assert.ok(state.actors["earth-1"]!.carrying.some(
    (carried) => isDish(carried) && carried.id === id && carried.content === "shredded-potato",
  ));
  state = actAt(state, "earth-1", "submission");
  assert.equal(state.filled, 1);
  // 제출한 그릇은 손을 떠나 즉시 반납대에 더러운 채로 나온다.
  assert.equal(state.actors["earth-1"]!.carrying.length, 0);
  assert.deepEqual(state.dishReturns[dishReturnId]!.map((dish) => dish.id), [id]);
  state = actAt(state, "earth-1", "dish-return");
  assert.ok(state.actors["earth-1"]!.carrying.some(
    (carried) => isDish(carried) && carried.id === id && carried.status === "dirty",
  ));
  state = actAt(state, "earth-1", washerId);
  // 세척도 한 턴이라 물 슬라임이 한 번 쓰면 끝난다.
  state = actAt(state, "water-1", washerId);
  assert.equal(state.washers[washerId]!.dishes[0]?.id, id);
  assert.equal(state.washers[washerId]!.dishes[0]?.status, "clean");
});

test("라운드 주문 목록을 주입하고 제출마다 진행도가 오른다", () => {
  const orders: Order[] = [
    { id: "a", foodId: "shredded-potato", targetCount: 2, submittedCount: 0 },
    { id: "b", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 },
  ];
  let state = initialState(1, ["earth"], oneStage(orders));
  assert.equal(state.goal, 2);
  assert.deepEqual(activeOrders(state).map((order) => order.id), ["a", "b"]);
  state = cookAndSubmit(state);
  assert.equal(state.orders[0].submittedCount, 1);
  assert.equal(state.filled, 0);
  assert.equal(state.phase, "playing");
  state = cookAndSubmit(state);
  assert.equal(state.filled, 1);
  // 완료된 주문은 활성에서 빠지고 다음 주문이 올라온다.
  assert.deepEqual(activeOrders(state).map((order) => order.id), ["b"]);
  state = cookAndSubmit(state);
  assert.equal(state.filled, 2);
  assert.equal(state.phase, "won");
});

test("주문은 두 개만 노출하고 다음 레시피 하나를 미리 보여 준다", () => {
  const orders: Order[] = ["a", "b", "c", "d", "e"].map((id) => ({
    id,
    foodId: "shredded-potato" as const,
    targetCount: 1,
    submittedCount: 0,
  }));
  const state = initialState(1, ["earth"], oneStage(orders, 400, 3));
  assert.equal(orderConfig.activeOrderCount, 2);
  assert.deepEqual(activeOrders(state).map((order) => order.id), ["a", "b"]);
  assert.deepEqual(upcomingOrders(state).map((order) => order.id), ["c"]);

  // 하나를 처리하면 다음이 올라오고 미리보기도 밀린다.
  const done: GameState = {
    ...state,
    filled: 1,
    orders: state.orders.map((order) =>
      order.id === "a" ? { ...order, submittedCount: 1 } : order,
    ),
  };
  assert.deepEqual(activeOrders(done).map((order) => order.id), ["b", "c"]);
  assert.deepEqual(upcomingOrders(done).map((order) => order.id), ["d"]);
});

test("주문에 없는 음식은 설정대로 처리하고 진행도를 올리지 않는다", () => {
  let state = initialState(1, ["lightning"]);
  state = actAt(state, "lightning-1", dishRackId);
  state = actAt(state, "lightning-1", potatoBoxId);
  const rejected = actAt(state, "lightning-1", "submission");
  assert.ok(rejected.actors["lightning-1"]!.carrying.some(
    (carried) => isDish(carried) && carried.content === "potato",
  ));
  assert.equal(rejected.orders[0].submittedCount, 0);
  assert.equal(rejected.filled, 0);
});

test("스테이지가 정한 세 지점에서 별이 하나씩 오른다", () => {
  const orders: Order[] = ["a", "b", "c", "d", "e", "f"].map((id) => ({
    id,
    foodId: "shredded-potato" as const,
    targetCount: 1,
    submittedCount: 0,
  }));
  // 통과 2건, 별 2개는 4건, 별 3개는 5건인 스테이지.
  const stage: Stage[] = [
    { id: "s", orders, turnLimit: 400, stars: [2, 4, 5] },
  ];
  const base = initialState(1, ["earth"], stage);
  assert.equal(base.goal, 2);
  const at = (filled: number): GameState => ({ ...base, filled });

  assert.equal(roundResult(at(1)), "lost");
  assert.equal(stageRank(at(1)), 0);
  // 통과 지점이 곧 별 1개다.
  assert.equal(roundResult(at(2)), "won");
  assert.equal(stageRank(at(2)), 1);
  assert.equal(stageRank(at(3)), 1);
  assert.equal(stageRank(at(4)), 2);
  assert.equal(stageRank(at(5)), 3);
  assert.equal(stageRank(at(6)), 3);

  // 통과 기준은 주문 수보다 많을 수 없고, 별 기준은 오름차순이어야 한다.
  assert.throws(() => initialState(1, ["water"], oneStage(orders, 400, 7)));
  assert.throws(() => initialState(1, ["water"], oneStage(orders, 0, 2)));
  assert.throws(() =>
    initialState(1, ["water"], [{ ...stage[0]!, stars: [3, 3, 4] }]),
  );
  assert.throws(() =>
    initialState(1, ["water"], [{ ...stage[0]!, stars: [2, 4] }]),
  );
});

test("턴을 다 쓰면 스테이지가 판정으로 끝난다", () => {
  let state = initialState(1, ["water"], oneStage(
    [{ id: "a", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 }],
    3,
  ));
  assert.equal(state.turnsLeft, 3);
  state = endTurn(state);
  state = endTurn(state);
  assert.equal(state.phase, "playing");
  state = endTurn(state);
  assert.equal(state.turnsLeft, 0);
  assert.equal(state.phase, "lost");
  assert.ok(state.lastEvent.includes("영업 종료"));
  // 끝난 판에서는 아무 행동도 받지 않는다.
  assert.equal(endTurn(state), state);
  assert.equal(moveActor(state, "water-1", moveTargets(state, "water-1")[0] ?? spawnTiles.water), state);
});

test("무한 모드는 레시피 묶음을 섞어 반복하고 주문마다 보너스 턴을 준다", () => {
  let state = initialEndlessState(7, ["earth"]);
  const same = initialEndlessState(7, ["earth"]);
  const recipeIds = allRecipes.map(({ foodId }) => foodId).sort();
  const firstBatch = state.orders.map(({ foodId }) => foodId);

  assert.equal(gameModes.find(({ id }) => id === "endless")!.ready, true);
  assert.equal(state.mode, "endless");
  assert.equal(state.turnsLeft, ENDLESS_TURN_LIMIT);
  assert.deepEqual(firstBatch, same.orders.map(({ foodId }) => foodId));
  assert.deepEqual([...firstBatch].sort(), recipeIds);

  const submission = stationInstancesByType.submission[0];
  for (let index = 0; index < firstBatch.length; index += 1) {
    const actor = state.actors["earth-1"]!;
    const food = activeOrders(state)[0]!.foodId;
    state = {
      ...state,
      actors: {
        ...state.actors,
        "earth-1": {
          ...actor,
          col: submission.tiles[0]!.col,
          row: submission.tiles[0]!.row - 1,
          actionPoints: 1,
          carrying: [{ id: `endless-dish-${index}`, status: "filled", content: food }],
        },
      },
    };
    state = interactActor(state, "earth-1", submission.id);
  }

  assert.equal(state.phase, "playing");
  assert.equal(state.filled, firstBatch.length);
  assert.equal(
    state.turnsLeft,
    ENDLESS_TURN_LIMIT + firstBatch.length * ENDLESS_ORDER_TURN_BONUS,
  );
  assert.deepEqual(state.orders.map(({ foodId }) => foodId).sort(), recipeIds);
  assert.ok(state.orders.every(({ submittedCount }) => submittedCount === 0));

  state = endTurn({ ...state, turnsLeft: 1, filled: 0 });
  assert.equal(state.phase, "won");
  assert.equal(state.turnsLeft, 0);
  assert.match(state.lastEvent, /최종 점수 0점/);
});

test("스테이지를 깨면 스쿼드를 이어 다음 스테이지로 넘어간다", () => {
  const stages: Stage[] = [
    {
      id: "1-1",
      orders: [{ id: "a", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 }],
      turnLimit: 400,
      stars: [1, 2, 3],
    },
    {
      id: "1-2",
      orders: [{ id: "b", foodId: "shredded-potato", targetCount: 1, submittedCount: 0 }],
      turnLimit: 120,
      stars: [1, 2, 3],
    },
  ];
  let state = initialState(1, ["earth"], stages);
  assert.equal(currentStage(state).id, "1-1");
  assert.equal(isLastStage(state), false);

  state = cookAndSubmit(state);
  assert.equal(state.phase, "won");
  state = {
    ...state,
    actors: {
      ...state.actors,
      "earth-1": { ...state.actors["earth-1"]!, facing: "left" },
    },
  };

  const second = nextStage(state);
  assert.equal(currentStage(second).id, "1-2");
  assert.equal(second.phase, "playing");
  assert.equal(isLastStage(second), true);
  // 스쿼드는 잇고 주문·턴·설비는 새로 시작한다.
  assert.deepEqual(second.squad, ["earth"]);
  assert.equal(second.filled, 0);
  assert.equal(second.turnsLeft, 120);
  assert.equal(second.turn, 1);
  assert.equal(second.actors["earth-1"]!.facing, "down");
  assert.deepEqual(
    { col: second.actors["earth-1"]!.col, row: second.actors["earth-1"]!.row },
    spawnTiles.earth,
  );
  assert.deepEqual(second.stoves[stoveId], []);

  const cleared = cookAndSubmit(second);
  assert.equal(cleared.phase, "won");
  // 마지막 스테이지에서는 더 넘어가지 않는다.
  assert.equal(nextStage(cleared), cleared);
});

test("플레이테스트 세션은 위조된 요약을 저장 전에 거부한다", () => {
  const valid = {
    seed: 7,
    result: "won" as const,
    booksSubmitted: 3,
    goal: 2,
    elapsedMs: 40,
    voiceCommands: 0,
    buttonCommands: 12,
    voiceFailures: 0,
    avgConfidence: null,
  };
  const parsed = parseSession(valid);
  assert.equal(parsed.ok, true);
  // 통과 기준을 넘긴 판도 받아들인다. 초과분이 랭크가 된다.
  assert.equal(parseSession({ ...valid, booksSubmitted: 2 }).ok, true);
  assert.equal(parseSession({ ...valid, result: "lost" }).ok, false);
  assert.equal(parseSession({ ...valid, booksSubmitted: 1 }).ok, false);
  assert.equal(parseSession({ ...valid, elapsedMs: 10_000 }).ok, false);
  assert.equal(parseSession({ ...valid, seed: -1 }).ok, false);
  assert.equal(parseSession("nope").ok, false);
});

test("옆에 선 슬라임이 쓸 수 없는 설비는 반드시 이유를 남긴다", () => {
  // 화면은 이 메시지를 그대로 토스트로 띄운다. 조용히 거절하는 설비가 하나라도
  // 있으면 플레이어는 왜 안 되는지 알 길이 없다. 거절은 행동력도 쓰지 않는다.
  for (const station of stationInstances) {
    const walked = actAt(initialState(7, ["water", "fire"]), "water-1", station.id);
    if (walked.phase !== "playing") continue;
    // 한 번에 성공했으면 볼 것이 없다.
    if ((walked.refusal?.seq ?? 0) === 0) continue;
    const before = walked.actors["water-1"]!.actionPoints;
    if (before < 1) continue;
    const again = interactActor(walked, "water-1", station.id);
    assert.ok(
      (again.refusal?.message ?? "").trim().length > 0,
      `${station.id}는 거절 이유를 남겨야 한다`,
    );
    assert.equal(again.actors["water-1"]!.actionPoints, before);
  }
});

test("튜토리얼은 첫 양배추 제출까지 한 번에 한 가지만 시킨다", () => {
  const cabbageBoxId = stationInstancesByType["cabbage-box"][0].id;
  const rackId = stationInstancesByType["dish-rack"][0].id;
  const tableId = stationInstancesByType.table[0].id;
  const submissionId = stationInstancesByType.submission[0].id;
  const limit = defaultStages()[0]!.turnLimit;
  const step = (value: GameState, selected: ActorId | null) =>
    tutorialCue(value, selected, limit)?.id ?? null;
  const nextTurn = (value: GameState) => endTurn(value);

  let state = prepareTutorialState(initialState(7, ["earth", "water", "fire", "lightning"]));
  assert.deepEqual(
    { col: state.actors["water-1"]!.col, row: state.actors["water-1"]!.row },
    {
      col: stationInstancesByType["dish-rack"][0].tiles[0].col,
      row: stationInstancesByType["dish-rack"][0].tiles[0].row - 1,
    },
  );
  // 처음에는 땅 슬라임만 나온다. 나머지는 아직 소개하지 않는다.
  assert.deepEqual(activeActorIds(state), ["earth-1"]);
  assert.equal(step(state, null), "SELECT_EARTH");
  assert.equal(step(state, "earth-1"), "MOVE_TO_CABBAGE");
  const firstCue = tutorialCue(state, "earth-1", limit)!;
  const guided = tutorialMoveOptions(state, "earth-1", firstCue);
  const box = stationInstancesByType["cabbage-box"][0];
  const before = Math.min(...box.tiles.map((tile) =>
    Math.abs(state.actors["earth-1"]!.col - tile.col) + Math.abs(state.actors["earth-1"]!.row - tile.row)
  ));
  assert.ok(guided.length > 0);
  assert.ok(guided.every((option) => box.tiles.some((tile) =>
    Math.abs(option.col - tile.col) + Math.abs(option.row - tile.row) < before
  )));
  assert.equal(tutorialAllowsStation(state, firstCue, "earth-1", cabbageBoxId), true);
  assert.equal(tutorialAllowsStation(state, firstCue, "earth-1", stoveId), false);
  const firstMove = moveOptions(state, "earth-1").find(({ col, row }) => col === 3 && row === 3)!;
  const afterFirstMove = moveActor(state, "earth-1", firstMove);
  assert.equal(step(afterFirstMove, "earth-1"), "MOVE_TO_CABBAGE");
  const secondTurn = nextTurn(afterFirstMove);
  const secondMove = moveOptions(secondTurn, "earth-1").find(({ col, row }) => col === 3 && row === 4)!;
  assert.equal(step(moveActor(secondTurn, "earth-1", secondMove), "earth-1"), "PICK_CABBAGE");

  state = actAt(state, "earth-1", cabbageBoxId);
  assert.ok(state.actors["earth-1"]!.carrying.includes("cabbage"));
  state = nextTurn(state);
  assert.equal(step(state, "earth-1"), "MOVE_TO_CUTTING_BOARD");

  // 도마 앞에 설 때 행동력이 하나 남으므로 올리기만 되고, 써는 것은 다음 턴에 배운다.
  const atBoard = {
    ...state,
    actors: { ...state.actors, "earth-1": { ...state.actors["earth-1"]!, col: 3, row: 2, actionPoints: 1 } },
  };
  state = nextTurn(interactActor(atBoard, "earth-1", stoveId));
  assert.equal(step(state, "earth-1"), "CHOP_CABBAGE");
  state = actAt(state, "earth-1", stoveId);
  state = nextTurn(state);
  // 음식이 완성되면 물 슬라임이 나오고, 눈앞의 그릇부터 챙긴다.
  assert.deepEqual(activeActorIds(state).sort(), ["earth-1", "water-1"]);
  assert.equal(step(state, "water-1"), "TAKE_CLEAN_DISH");
  assert.match(tutorialCue(state, "water-1", limit)!.text, /그릇 상자.*퐁당이/);
  const spentWater = {
    ...state,
    actors: {
      ...state.actors,
      "water-1": { ...state.actors["water-1"]!, actionPoints: 0 },
    },
  };
  const dishWait = tutorialCue(spentWater, "water-1", limit)!;
  // 행동력이 없으면 같은 목표를 유지한 채 턴 종료부터 안내한다.
  // 화살표는 `arrowLayoutFor`가 접두어를 벗겨 원래 목표를 짚는다.
  assert.equal(dishWait.id, "END_TURN_TAKE_CLEAN_DISH");
  assert.deepEqual(
    tutorialMoveOptions(spentWater, "earth-1", dishWait),
    moveOptions(spentWater, "earth-1"),
  );
  assert.equal(nextReadyActor(spentWater, activeActorIds(spentWater), "water-1"), "earth-1");
  assert.equal(tutorialAllowsStation(spentWater, dishWait, "earth-1", rackId), false);
  state = actAt(state, "water-1", rackId);
  // 접시를 집으면 안내는 곧장 푸름이의 음식 회수로 넘어간다. 퐁당이를 테이블
  // 앞까지 데려가던 `MOVE_DISH_TO_TABLE` 단계는 2026-08-10 튜토리얼 롤백에서 뺐다.
  assert.equal(step(state, "water-1"), "TAKE_FINISHED_FOOD");
  assert.equal(step(state, "earth-1"), "TAKE_FINISHED_FOOD");
  // 지금 지목된 슬라임이 아니면 안내에 묶이지 않고 자유롭게 움직인다.
  assert.deepEqual(
    tutorialMoveOptions(state, "water-1", tutorialCue(state, "earth-1", limit)),
    moveOptions(state, "water-1"),
  );

  state = actAt(state, "earth-1", stoveId);
  state = nextTurn(state);
  assert.equal(step(state, "earth-1"), "PUT_FOOD_ON_TABLE");
  // 짚어 준 테이블은 걸어가는 동안 바뀌면 안 된다. 슬라임의 지금 위치로
  // 고르면 한 칸 옮길 때마다 하이라이트가 딴 데로 뛴다.
  const pointed = tutorialCue(state, "earth-1", limit)!.station!;
  const target = stationInstances.find((one) => one.id === pointed)!;
  assert.equal(target.type, "table");
  // 행동력을 다 쓰면 "턴을 넘기라"는 안내로 바뀌어 짚는 자리가 없어진다.
  // 자리를 짚는 동안에는 언제나 같은 테이블이어야 한다.
  const pointedWhileWalking = new Set<string>();
  for (const who of ["earth-1", "water-1"] as const) {
    for (const tile of moveOptions(state, who)) {
      const cue = tutorialCue(moveActor(state, who, tile), "earth-1", limit);
      if (cue?.station) pointedWhileWalking.add(cue.station);
    }
  }
  assert.deepEqual([...pointedWhileWalking], [pointed]);
  // 목표 슬라임의 행동력이 없다고 다른 슬라임에게 같은 일을 떠넘기지 않는다.
  // 대신 "턴을 넘기라"는 안내로 바뀌고, 짚는 자리가 사라지며, 기다리는 동안에는
  // 누구든 자유롭게 움직인다.
  const waterOnly = {
    ...state,
    actors: {
      ...state.actors,
      "earth-1": { ...state.actors["earth-1"]!, actionPoints: 0 },
    },
  };
  const handoff = tutorialCue(waterOnly, "earth-1", limit)!;
  assert.equal(handoff.id, "END_TURN_PUT_FOOD_ON_TABLE");
  assert.equal(handoff.endTurn, true);
  assert.equal(handoff.station, undefined);
  // 같은 일이 퐁당이에게 넘어가지 않는다. 원래 목표는 화살표에만 남는다.
  assert.equal(arrowLayoutFor(handoff.id)!.side, arrowLayoutFor("PUT_FOOD_ON_TABLE")!.side);
  assert.deepEqual(
    tutorialMoveOptions(waterOnly, "water-1", handoff),
    moveOptions(waterOnly, "water-1"),
  );
  assert.equal(nextReadyActor(waterOnly, activeActorIds(waterOnly), "earth-1"), "water-1");
  state = actAt(state, "earth-1", tableId);
  state = nextTurn(state);
  assert.equal(step(state, "water-1"), "PLATE_AT_TABLE");
  state = actAt(state, "water-1", tableId);
  state = nextTurn(state);
  assert.equal(step(state, "water-1"), "TAKE_PLATED_FOOD");
  state = actAt(state, "water-1", tableId);
  state = nextTurn(state);
  assert.equal(step(state, "water-1"), "SUBMIT_ORDER");

  state = actAt(state, "water-1", submissionId);
  assert.equal(state.filled, 1);
  assert.equal(tutorialDone(state), true);
  assert.equal(finishTutorial(state).phase, "won");
  // 주문 하나만 채웠어도 튜토리얼을 깼으면 별 3개다.
  assert.equal(stageRank(finishTutorial(state)), 1);
  assert.equal(roundRank(finishTutorial(state)), 3);
  assert.equal(step(state, "water-1"), null);
  // 이글이와 번쩍이는 다음 스테이지 소개 전까지 먼저 나오지 않는다.
  assert.deepEqual(activeActorIds(state).sort(), ["earth-1", "water-1"]);
});

test("다이얼로그는 확정된 음식·도구·슬라임 이름만 구분한다", () => {
  assert.deepEqual(
    dialogueParts("푸름이가 양배추를 도마에 올려요.")
      .filter(({ tone }) => tone)
      .map(({ text, tone }) => [text, tone]),
    [["푸름이", "slime"], ["양배추", "food"], ["도마", "tool"]],
  );
  assert.equal(stageOpeningLines("1").length, 7);
  assert.match(stageOpeningLines("2")[1]!.text, /화덕과 튀김기/);
  assert.match(stageOpeningLines("3")[1]!.text, /과일.*물.*전기/);
  assert.match(finalLines.at(-1)!.text, /무한 모드/);
  // 행동력을 설명하는 앞 두 줄은 짚을 곳이 없다. 자동 턴 넘김만 로스터를,
  // 마지막 줄이 되돌리기 버튼을 짚는다.
  assert.deepEqual(
    actionPointLines.map(({ focus }) => focus),
    [undefined, undefined, "roster", "undo"],
  );
  assert.match(actionPointLines.at(-1)!.text, /되돌리기.*Z/);
});

test("튜토리얼 화살표와 쿠키 진행도는 조절·검증된 값만 쓴다", () => {
  // 푸름이 몸을 가리지 않고 왼쪽 가장자리에서 짚는다.
  const selectEarth = arrowLayoutFor("SELECT_EARTH")!;
  assert.equal(selectEarth.side, "left");
  assert.equal(selectEarth.offsetRow, -0.2);
  assert.equal(selectEarth.bobY, 0);
  assert.equal(arrowLayoutFor("PICK_CABBAGE")!.side, "top");
  assert.equal(arrowLayoutFor("PUT_FOOD_ON_TABLE")!.side, "bottom");
  assert.equal(arrowLayoutFor("TAKE_CLEAN_DISH")!.side, "right");
  assert.equal(arrowLayoutFor("SUBMIT_ORDER")!.side, "left");
  assert.equal(arrowLayoutFor("PLATE_AT_TABLE")!.side, "bottom");
  assert.equal(arrowLayoutFor("PLATE_AT_TABLE")!.offsetCol, 0);
  assert.equal(arrowLayoutFor("TAKE_PLATED_FOOD")!.side, "bottom");
  assert.equal(arrowLayoutFor("TAKE_PLATED_FOOD")!.bobY < 0, true);
  assert.deepEqual(
    sanitizeProgress({
      stars: { "0": 3, "1": 7, nope: 2 },
      resumeStageId: "2",
    }),
    { stars: { "0": 3 } },
  );
  assert.deepEqual(
    sanitizeProgress({ stars: { "1": 2 }, resumeStageId: "nope" }),
    { stars: { "1": 2 } },
  );
});

test("아르바이트 스테이지는 직전 판을 깨야 차례로 열린다", () => {
  assert.equal(stageUnlocked({}, "0"), true);
  assert.equal(stageUnlocked({}, "1"), false);
  assert.equal(stageUnlocked({ "0": 3 }, "1"), true);
  assert.equal(stageUnlocked({ "0": 3 }, "2"), false);
  assert.equal(stageUnlocked({ "0": 3, "1": 1 }, "2"), true);
  assert.equal(stageUnlocked({ "0": 3, "1": 1, "2": 2 }, "3"), true);
});

test("첫 화면이 미리 받는 목록은 public의 그림과 정확히 같다", () => {
  // 그림을 새로 넣고 목록에 안 적으면 그것만 게임 도중에 늦게 뜬다.
  // 손으로 맞추면 반드시 어긋나므로 실제 파일과 대조한다.
  const walk = (dir: URL, base: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory()
        ? walk(new URL(`${entry.name}/`, dir), `${base}${entry.name}/`)
        : /\.(png|svg)$/.test(entry.name) ? [`${base}${entry.name}`] : []);
  const onDisk = walk(new URL("../../public/", import.meta.url), "/")
    .filter((file) => file !== "/og.png")
    .sort();
  assert.deepEqual([...assetManifest], onDisk);
});

// TouchEvent에는 clientX/clientY가 없다. Phaser의 논리 좌표만으로 계산한다.
test("터치 안내는 축소 캔버스·노치 좌표를 반영하고 화면 안에 머문다", () => {
  const size = { width: 2520, height: 1440 };
  const canvas = { left: 240, top: 56, width: 420, height: 240 };
  const frame = { left: 44, top: 0, width: 800, height: 390 };
  assert.deepEqual(pointerToastAnchor({ x: 1260, y: 720 }, size, canvas, frame), { x: 406, y: 168 });
  assert.deepEqual(pointerToastAnchor({ x: 0, y: 0 }, size, { ...canvas, left: 44 }, frame), { x: 170, y: 70 });
  const narrow = pointerToastAnchor({ x: 2520, y: 1440 }, size, canvas, { ...frame, width: 300 });
  assert.equal(narrow.x, 150);
  assert.ok(narrow.y >= 70 && narrow.y <= 320);
});

test("portrait rotation maps screen touches back to landscape game coordinates", () => {
  const canvas = { left: 20, top: 100, width: 200, height: 350 };
  const size = { width: 2520, height: 1440 };
  assert.deepEqual(rotatedPointerPosition({ x: 220, y: 100 }, canvas, size), { x: 0, y: 0 });
  assert.deepEqual(rotatedPointerPosition({ x: 20, y: 450 }, canvas, size), { x: 2520, y: 1440 });
  assert.deepEqual(rotatedPointerPosition({ x: 120, y: 275 }, canvas, size), { x: 1260, y: 720 });
});
