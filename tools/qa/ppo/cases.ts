import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import map from "../../../game/map-data.js";
import recipes from "../../../game/recipes.json" with { type: "json" };
import balance from "../../../game/balance.json" with { type: "json" };
import stages from "../../../game/stages.json" with { type: "json" };
import { validateKitchenMap } from "../../../game/kitchen.js";
import { randomFrom } from "../player.js";

export type Design = {
  name: string;
  swaps?: string[];
  salad?: "carrot" | "cabbage"; // 이 채소 대신 채썬 감자를 쓴다.
  reverse?: boolean;
  shift?: boolean;
  aisle?: boolean;
  plates?: number;
  extraTurns?: number;
  limits?: number[]; // 본편 1·2·3의 제한 턴을 이 값으로 바꾼다.
  equalAP?: boolean;
  only?: string; // 모든 주문을 이 음식으로 바꾼다. 음식마다 드는 품을 잴 때 쓴다.
};

export const original: Design = { name: "base" };
export const training: Design[] = [
  original,
  { name: "train-1", swaps: ["PY", "AB"] },
  { name: "train-2", swaps: ["AR", "UB"], salad: "cabbage" },
  { name: "train-3", swaps: ["UP", "RY"], shift: true },
];

// 한 가지만 바꾼 것 전부와, 서로 겹치지 않는 무작위 조합 60개. 같은 코드면 언제나 같은 목록이다.
export function candidates(): Design[] {
  const movable = [...new Set(map.rows.join(""))]
    .filter(c => /[A-Z]/.test(c) && map.rows.join("").split(c).length === 2).sort();
  const swaps = movable.flatMap((a, i) => movable.slice(i + 1).map(b => a + b));
  const singles: Design[] = [
    original,
    ...swaps.map(pair => ({ name: "swap-" + pair, swaps: [pair] })),
    { name: "salad-carrot", salad: "carrot" }, { name: "salad-cabbage", salad: "cabbage" },
    { name: "reverse", reverse: true }, { name: "shift", shift: true }, { name: "aisle", aisle: true },
    { name: "equal-ap", equalAP: true },
    ...[2, 3, 4].map(plates => ({ name: "plates-" + plates, plates })),
    ...[-3, -2, -1, 1, 2, 3, 4].map(extraTurns => ({ name: "turns" + (extraTurns > 0 ? "+" : "") + extraTurns, extraTurns })),
  ];
  const random = randomFrom(20261223);
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]!;
  const list = [...singles], seen = new Set(list.map(d => JSON.stringify(snapshot(d))));
  while (list.length < singles.length + 60) {
    const mix: Design = {
      name: "mix-" + (list.length - singles.length + 1),
      swaps: Array.from({ length: 1 + Math.floor(random() * 3) }, () => pick(swaps)),
      salad: pick([undefined, undefined, "carrot", "cabbage"] as const),
      reverse: random() < 0.25, shift: random() < 0.25, aisle: random() < 0.25,
    };
    const key = JSON.stringify(snapshot(mix));
    if (!seen.has(key)) list.push(mix);
    seen.add(key);
  }
  return list;
}

export const foods = (): Design[] => recipes.recipes.map(({ foodId }) => ({ name: foodId, only: foodId }));

// 모듈을 읽을 때 거리와 레시피를 캐시하기 때문에 후보별로 컴파일 산출물을 분리한다.
// 원본에는 쓰지 않고 각 후보도 다른 후보의 데이터를 읽지 않는다.
export const dist = fileURLToPath(new URL("../../../", import.meta.url));
export function snapshot(d: Design) {
  const kitchen = structuredClone(map);
  const rows = kitchen.rows.map(row => row.split(""));
  for (const pair of d.swaps ?? []) {
    const [a, b] = pair;
    if (!/^[PRABYUMOXND]{2}$/.test(pair) || a === b ||
        [a, b].some(c => rows.flat().filter(tile => tile === c).length !== 1)) throw Error(pair);
    for (const row of rows) for (let i = 0; i < row.length; i++) {
      row[i] = row[i] === a ? b : row[i] === b ? a : row[i];
    }
  }
  if (d.aisle) {
    if (rows[3][5] !== "T" || rows[3][8] !== "T") throw Error("테이블 위치 확인 필요");
    rows[3][5] = rows[3][8] = ".";
  }
  const spawnTiles = kitchen.spawnTiles;
  if (d.shift) Object.assign(spawnTiles, { earth: spawnTiles.lightning, lightning: spawnTiles.earth });
  const layout = { rows: rows.map(row => row.join("")), spawnTiles };
  const errors = validateKitchenMap(layout);
  if (errors.length) throw Error(errors.join(" "));
  const menu = structuredClone(recipes);
  if (d.salad) {
    const salad = menu.recipes.find(recipe => recipe.foodId === "salad")!;
    if (!Array.isArray(salad.ingredient) || !salad.ingredient.includes("shredded-" + d.salad)) throw Error(d.name);
    salad.ingredient = salad.ingredient.map(id => id === "shredded-" + d.salad ? "shredded-potato" : id);
  }
  const levels = structuredClone(stages);
  for (const [i, stage] of levels.stages.filter(s => s.id !== "0").entries()) {
    if (d.reverse) stage.orders.reverse();
    if (d.only) stage.orders.fill(d.only);
    stage.turnLimit = (d.limits?.[i] ?? stage.turnLimit) + (d.extraTurns ?? 0);
  }
  const rules = structuredClone(balance);
  if (d.plates !== undefined) rules.dish.initialCount = d.plates;
  if (d.equalAP) rules.actionPointsPerTurn.lightning = rules.actionPointsPerTurn.fire;
  return { layout, menu, levels, rules };
}

export function install(root: string, d: Design) {
  const dir = mkdtempSync(join(root, "env-"));
  const { layout, menu, levels, rules } = snapshot(d);
  for (const sub of ["game", "tools/qa"]) cpSync(join(dist, sub), join(dir, sub), { recursive: true });
  writeFileSync(join(dir, "game/map-data.js"), "export default " + JSON.stringify(layout));
  for (const [name, data] of Object.entries({ recipes: menu, stages: levels, balance: rules })) {
    writeFileSync(join(dir, "game", name + ".json"), JSON.stringify(data));
  }
  return dir;
}
