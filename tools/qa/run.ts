// 밸런스 QA. 정책을 배우고(또는 배워 둔 것을 불러) 스테이지마다 실력별로 판을 둔다.
//
//   npm run qa                 배워 둔 정책으로 지금 밸런스를 잰다
//   npm run qa -- --train 40   규칙이나 레시피가 바뀌었을 때 정책을 다시 배운다
//   npm run qa -- --games 60   빨리 훑어볼 때
import { readFileSync, writeFileSync } from "node:fs";
import { defaultStages } from "../../game/core.js";
import { train, type Generation } from "./train.js";
import { openPool } from "./pool.js";
import { firstGuess, type Policy } from "./world.js";
import { byLimitOf, skills, spendings, type Game } from "./measure.js";
import { fingerprint } from "./advise.js";

const option = (name: string, otherwise: number) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? otherwise : Number(process.argv[at + 1]);
};
// 300판이면 비율이 ±6%p까지 흔들려 스테이지 순서가 뒤집혀 보인다. 1200판이면 ±3%p다.
const games = option("games", 1200);
const generations = option("train", 0);
const POLICY = "tools/qa/policy.json";
const RESULT = "tools/qa/result.json";

const round = (value: number, digits = 3) => Number(value.toFixed(digits));
// 판마다 센 횟수를 이름별 평균으로 모은다.
const averages = (counts: Record<string, number | undefined>[]) =>
  Object.fromEntries([...new Set(counts.flatMap(Object.keys))].sort().map((name) =>
    [name, round(mean(counts.map((count) => count[name] ?? 0)), 2)]));
const mean = (list: number[]) => list.reduce((sum, one) => sum + one, 0) / (list.length || 1);
const quantile = (list: number[], at: number) =>
  [...list].sort((one, two) => one - two)[Math.min(list.length - 1, Math.floor(at * list.length))]!;

function describe(results: Game[], turnLimit: number, orders: number, longest: number) {
  const within = results.map(({ servedAt }) => servedAt.filter((turn) => turn <= turnLimit).length);
  const spent = Object.fromEntries(Object.keys(results[0]!.spent).map((element) => {
    const totals = spendings.map((name) => mean(results.map((game) => game.spent[element as "fire"][name])));
    const all = totals.reduce((sum, one) => sum + one, 0);
    return [element, Object.fromEntries(spendings.map((name, index) => [name, round(totals[index]! / all)]))];
  }));
  return {
    // 제한 턴 안에 낸 접시가 k개 이상인 비율.
    reach: Array.from({ length: orders }, (_, k) => round(mean(within.map((count) => Number(count > k))))),
    // k번째 접시까지 걸린 턴. 끝내 못 낸 판은 가장 긴 턴으로 센다.
    servedAt: Array.from({ length: orders }, (_, k) => {
      const turns = results.map(({ servedAt }) => servedAt[k] ?? longest + 1);
      return { p25: quantile(turns, 0.25), p50: quantile(turns, 0.5), p75: quantile(turns, 0.75) };
    }),
    byLimit: byLimitOf(results, orders, longest).map((rates) => rates.map((rate) => round(rate))),
    spent,
    uses: averages(results.map(({ uses }) => uses)),
    steps: averages(results.map(({ steps }) => steps)),
  };
}

const pool = openPool();
const began = Date.now();
const clock = () => `${((Date.now() - began) / 1000).toFixed(0)}초`;
try {
  let policy: Policy = firstGuess;
  let history: Omit<Generation, "policy">[] = [];
  if (generations > 0) {
    const known: Policy = JSON.parse(readFileSync(POLICY, "utf8")).policy;
    const chosen = await train(generations, 1, (jobs) =>
      pool.map("gradePolicy", jobs.map(({ policy: one, generation }) => [one, generation])),
    ({ generation, games: played, mean: average, best }) => {
      history.push({ generation, games: played, mean: round(average), best: round(best) });
      console.log(`학습 ${generation}/${generations} · 평균 보상 ${average.toFixed(3)} · ${clock()}`);
    }, [firstGuess, known]);
    const label = ["초기값", "지금 정책"][chosen.best] ?? `${generations - (chosen.scores.length - 1 - chosen.best)}세대`;
    console.log(`같은 판에서 견준 보상 ${chosen.scores.map((score) => score.toFixed(3)).join(" ")} → ${label}`);
    policy = chosen.policy.map((value) => round(value, 5));
    writeFileSync(POLICY, `${JSON.stringify({ policy, history }, null, 1)}\n`);
  } else {
    ({ policy, history } = JSON.parse(readFileSync(POLICY, "utf8")));
  }

  const stages = [];
  for (const stage of defaultStages()) {
    // 튜토리얼 스테이지는 제한이 100턴이라 더 늘려 볼 필요가 없다.
    const longest = Math.max(stage.turnLimit, 40);
    const [expert] = await pool.map("measureExpert", [[stage.id, Math.min(longest, 40), policy, 12]]);
    const levels: Record<string, ReturnType<typeof describe>> = {};
    for (const [name, skill] of Object.entries(skills)) {
      const results = await pool.map("measureGame",
        Array.from({ length: games }, (_, seed) => [stage.id, Math.min(longest, 40), policy, skill, seed + 1]));
      levels[name] = describe(results, stage.turnLimit, stage.orders.length, Math.min(longest, 40));
    }
    // 규칙 익히기는 판을 이어서 배우므로 표본 하나가 여러 판이다.
    const lessons = await pool.map("learnRules",
      Array.from({ length: 24 }, (_, seed) => [stage.id, 60, seed + 1]));
    stages.push({
      id: stage.id,
      turnLimit: stage.turnLimit,
      stars: stage.stars,
      orders: stage.orders.map(({ foodId }) => foodId),
      best: expert!.servedAt,
      levels,
      lessons: summariseLessons(lessons),
    });
    console.log(`스테이지 ${stage.id} · 탐색 ${expert!.servedAt.join(", ")}턴 · ${
      Object.entries(levels).map(([name, { reach }]) =>
        `${name} 별1 ${Math.round(reach[stage.stars[0] - 1]! * 100)}% 별3 ${Math.round(reach[stage.stars[2] - 1]! * 100)}%`).join(" · ")
    } · ${clock()}`);
  }
  // 무한 모드는 제한 턴이 주문마다 늘어나므로 규칙 그대로 두고 어디서 끝나는지만 본다.
  const endless: Record<string, unknown> = {};
  for (const [name, skill] of Object.entries(skills)) {
    const results = await pool.map("measureGame",
      Array.from({ length: Math.ceil(games / 3) }, (_, seed) => ["endless", null, policy, skill, seed + 1]));
    const filled = results.map((game) => game.filled);
    endless[name] = {
      filled: { p10: quantile(filled, 0.1), p50: quantile(filled, 0.5), p90: quantile(filled, 0.9) },
      uses: averages(results.map(({ uses }) => uses)),
    };
    console.log(`무한 · ${name} ${quantile(filled, 0.5)}접시 · ${clock()}`);
  }
  writeFileSync(RESULT, `${JSON.stringify({ fingerprint: fingerprint(), games, history, stages, endless }, null, 1)}\n`);
  console.log(`${RESULT}에 저장했습니다. ${clock()}`);
} finally {
  await pool.close();
}

function summariseLessons(lessons: ReturnType<typeof import("./novice.js").learnRules>[]) {
  const episodes = lessons[0]!.episodes.length;
  const tries: Record<string, number> = {};
  const refusals: Record<string, Record<string, number>> = {};
  for (const lesson of lessons) {
    for (const { station } of lesson.tries) tries[station] = (tries[station] ?? 0) + 1;
    for (const { rule, station } of lesson.refusals) {
      refusals[rule] ??= {};
      refusals[rule][station] = (refusals[rule][station] ?? 0) + 1;
    }
  }
  return {
    // 판이 거듭될수록 거절이 얼마나 줄어드는가.
    refusedRate: Array.from({ length: episodes }, (_, at) =>
      round(mean(lessons.map(({ episodes: list }) => list[at]!.refused / Math.max(1, list[at]!.tries))))),
    tries,
    refusals,
  };
}
