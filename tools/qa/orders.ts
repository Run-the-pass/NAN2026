// 제한 턴과 별만으로 목표에 맞출 수 없을 때, 주문이 나오는 순서까지 바꿔 보며 찾는다.
// 찾은 것을 보여 주기만 하고 스테이지 파일은 고치지 않는다.
//
//   npm run qa:orders -- 1                        지금 주문의 순서를 모두 바꿔 본다
//   npm run qa:orders -- 1 salad,shredded-carrot  적은 주문으로 순서를 바꿔 본다
import { readFileSync } from "node:fs";
import { allRecipes, defaultStages, type ItemId } from "../../game/core.js";
import { compare, suggest, type Curves, type Goals } from "./advise.js";
import { byLimitOf, skills } from "./measure.js";
import { openPool } from "./pool.js";

const LONGEST = 34;

export const permutations = (foods: ItemId[]): ItemId[][] =>
  foods.length < 2 ? [foods] : [...new Set(foods)].flatMap((first) => {
    const rest = [...foods];
    rest.splice(rest.indexOf(first), 1);
    return permutations(rest).map((tail) => [first, ...tail]);
  });

if (process.argv[1]?.endsWith("orders.js")) {
  const [, , id = "", list] = process.argv;
  const goals = (JSON.parse(readFileSync("tools/qa/targets.json", "utf8")).stages as Record<string, Goals>)[id];
  const stage = defaultStages().find((one) => one.id === id);
  const foods = list?.split(",") ?? stage?.orders.map(({ foodId }) => foodId) ?? [];
  if (!stage || !goals || foods.length < 4 || foods.some((food) => !allRecipes.some(({ foodId }) => foodId === food))) {
    throw new Error("스테이지 번호와, 레시피에 있는 요리를 넷 이상 적어 주세요.");
  }
  const { policy } = JSON.parse(readFileSync("tools/qa/policy.json", "utf8"));
  const pool = openPool();
  const measure = async (orders: ItemId[], games: number, seed: number) => {
    const curves: Curves = {};
    // 스레드는 한 번에 한 묶음만 받으므로 실력별로 차례대로 잰다.
    for (const skill of Object.keys(goals)) {
      const results = await pool.map("measureGame", Array.from({ length: games }, (_, at) =>
        [id, LONGEST, policy, skills[skill]!, seed + at, orders]));
      curves[skill] = { byLimit: byLimitOf(results, orders.length, LONGEST) };
    }
    return { orders, curves, best: suggest(curves, goals)[0]! };
  };
  try {
    // 적은 판으로 훑고, 나은 것만 다른 판으로 다시 잰다. 훑은 점수는 운이 섞여 있어 쓰지 않는다.
    const rough = [];
    for (const orders of permutations(foods as ItemId[])) rough.push(await measure(orders, 40, 1_001));
    rough.sort((a, b) => a.best.miss - b.best.miss);
    const sure = [];
    for (const { orders } of rough.slice(0, 5)) sure.push(await measure(orders, 300, 2_001));
    sure.sort((a, b) => a.best.miss - b.best.miss);
    console.log(`스테이지 ${id} · 순서 ${rough.length}가지`);
    for (const { orders, curves, best } of sure) {
      console.log(`  어긋남 ${best.miss.toFixed(2)} · ${best.turnLimit}턴 · 별 ${best.stars.join("/")}건 · ${orders.join(", ")}`);
      console.log(`    ${compare(curves, goals, best).map(({ skill, star, want, have }) =>
        `${skill} 별${star + 1} ${Math.round(have * 100)}% (목표 ${Math.round(want * 100)}%)`).join(" · ")}`);
    }
  } finally {
    await pool.close();
  }
}
