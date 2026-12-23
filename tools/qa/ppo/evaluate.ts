// 학습한 PPO와 동결한 CEM에게 같은 설계를 맡겨 견준다. 방법은 wiki/plan-ppo-2026-12.md.
//
//   evaluate.js compare 모델폴더 결과.json [판수]              본편에서 정책끼리 비교
//   evaluate.js screen  모델폴더 결과.json [판수]              설계 후보 전체 훑기
//   evaluate.js confirm 모델폴더 결과.json [판수] 후보,후보 [첫 시드]   새 시드로 다시 재기
//   evaluate.js foods   모델폴더 결과.json [판수]              한 음식만 주문받아 음식마다 드는 품 재기
//   evaluate.js turns   모델폴더 결과.json [판수] 후보,후보    제한 턴을 -4~+4 바꾼 통과율 곡선 재기
//   evaluate.js rank    결과.json                              잰 결과를 난이도 순서로 줄 세우기
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { randomFrom, type Skill, type Step } from "../player.js";
import { candidates, dist, foods, install, original, type Design } from "./cases.js";
import { fresh } from "./env.js";
import type { Model } from "./network.js";

type Bot = { name: string; models?: Model[]; slip?: number; policy?: number[]; skill?: Skill };
type Job = { dir: string; stage: number; bot: Bot; from: number; games: number };
type Tally = {
  games: number;
  // 접시를 k개 이상 낸 판, 그 접시를 낸 턴의 합.
  reach: number[]; turns: number[];
  // 슬라임마다 행동력을 어디에 썼는가.
  spent: Record<string, Record<string, number>>;
  walk: number; detour: number; decisions: number;
};

function add(into: Tally | undefined, one: Tally): Tally {
  if (!into) return one;
  for (const key of ["games", "walk", "detour", "decisions"] as const) into[key] += one[key];
  for (const key of ["reach", "turns"] as const) one[key].forEach((value, k) => { into[key][k] += value; });
  for (const [who, uses] of Object.entries(one.spent)) {
    for (const [use, value] of Object.entries(uses)) into.spent[who]![use]! += value;
  }
  return into;
}

async function run({ dir, stage, bot, from, games }: Job) {
  const load = (file: string) => import(pathToFileURL(join(dir, "tools/qa", file)).href);
  const { episode, start } = await load("ppo/env.js") as typeof import("./env.js");
  const { play } = await load("player.js") as typeof import("../player.js");
  const { summarise } = await load("measure.js") as typeof import("../measure.js");
  const { walkTo } = await load("world.js") as typeof import("../world.js");
  let tally: Tally | undefined;
  for (let seed = from; seed < from + games; seed++) {
    const path: Step[] = [];
    const watch = (step: Step) => { path.push(step); };
    const begin = start(stage, seed);
    if (bot.models) episode(bot.models[seed % bot.models.length]!, begin, randomFrom(seed), undefined, watch, bot.slip);
    else play(begin, bot.policy!, bot.skill!, randomFrom(seed), watch);
    const { servedAt, spent } = summarise(path);
    let walk = 0, detour = 0;
    for (const { before, after, decision: d } of path) {
      if (d.kind === "end") continue;
      walk += d.walk;
      // 벽만 있을 때의 최단 거리보다 더 걸은 칸. 다른 슬라임을 피해 돈 만큼이다.
      detour += d.walk - (walkTo(before.actors[d.actorId]!, d.station) - walkTo(after.actors[d.actorId]!, d.station));
    }
    const orders = begin.orders.length;
    tally = add(tally, {
      games: 1, walk, detour, spent, decisions: path.length,
      reach: Array.from({ length: orders }, (_, k) => Number(k < servedAt.length)),
      turns: Array.from({ length: orders }, (_, k) => servedAt[k] ?? 0),
    });
  }
  return tally!;
}

async function map(jobs: Job[]) {
  const out: Tally[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, async () => {
    const worker = new Worker(new URL(import.meta.url));
    try {
      while (next < jobs.length) {
        const at = next++;
        out[at] = await new Promise<Tally>((resolve, reject) => {
          worker.once("error", reject);
          worker.once("message", result => { worker.off("error", reject); resolve(result); });
          worker.postMessage(jobs[at]);
        });
      }
    } finally {
      await worker.terminate();
    }
  }));
  return out;
}

const share = (value: number, total: number) => Number((value / (total || 1)).toFixed(4));
function describe(t: Tally, stars: number[]) {
  const total = (uses: Record<string, number>) => Object.values(uses).reduce((a, b) => a + b, 0);
  const all = Object.values(t.spent).reduce((sum, uses) => sum + total(uses), 0);
  const part = (name: string) => share(Object.values(t.spent).reduce((sum, uses) => sum + uses[name]!, 0), all);
  return {
    games: t.games,
    pass: stars.map(goal => share(t.reach[goal - 1]!, t.games)),
    reach: t.reach.map(n => share(n, t.games)),
    // 그 접시를 낸 판만 모은 평균 턴.
    turn: t.turns.map((sum, k) => share(sum, t.reach[k]!)),
    empty: part("빈손 이동"), carry: part("운반"), wasted: part("못 쓰고 버림"),
    detour: share(t.detour, t.walk), decisions: share(t.decisions, t.games),
    // 받은 행동력 가운데 실제로 쓴 비율. 노는 슬라임이 드러난다.
    busy: Object.fromEntries(Object.entries(t.spent).map(([who, uses]) =>
      [who, share(total(uses) - uses["못 쓰고 버림"]!, total(uses))])),
  };
}
export type Row = ReturnType<typeof describe> & { design: string; bot: string; stage: string };

// 설계마다 사본을 만들고 봇·스테이지·시드를 잘게 나눠 돌린다. 나누는 크기는 결과에 영향을 주지 않는다.
export async function evaluate(designs: Design[], bots: Bot[], from: number, games: number, chunk = 60) {
  const root = mkdtempSync(join(dist, "eval-"));
  try {
    const plan = designs.flatMap(design => {
      const dir = install(root, design);
      const { stages } = JSON.parse(readFileSync(join(dir, "game/stages.json"), "utf8")) as
        { stages: { id: string; stars: number[] }[] };
      return stages.filter(({ id }) => id !== "0").flatMap(({ id, stars }, stage) => bots.map(bot => ({
        design: design.name, bot, id, stars,
        jobs: Array.from({ length: Math.ceil(games / chunk) }, (_, i): Job =>
          ({ dir, stage, bot, from: from + i * chunk, games: Math.min(chunk, games - i * chunk) })),
      })));
    });
    const done = await map(plan.flatMap(({ jobs }) => jobs));
    return plan.map(({ design, bot, id, stars, jobs }): Row => ({
      design, bot: bot.name, stage: id,
      ...describe(done.splice(0, jobs.length).reduce<Tally | undefined>(add, undefined)!, stars),
    }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// 통과율이 1 > 2 > 3으로 내려가는가. 두 봇에서 잰 이웃한 차이 가운데 가장 작은 값이 점수다.
export function rank(rows: Row[]) {
  return [...new Set(rows.map(({ design }) => design))].map(design => {
    const bots = [...new Set(rows.map(({ bot }) => bot))].map(bot => ({
      bot, pass: rows.filter(row => row.design === design && row.bot === bot).map(({ pass }) => pass[0]!),
    }));
    const score = Math.min(...bots.flatMap(({ pass: [one, two, three] }) => [one! - two!, two! - three!]));
    return { design, score, playable: bots.every(({ pass }) => Math.min(...pass) >= 0.1), bots };
  }).sort((a, b) => Number(b.playable) - Number(a.playable) || b.score - a.score);
}

if (!isMainThread && parentPort) {
  parentPort.on("message", async (job: Job) => parentPort!.postMessage(await run(job)));
} else if (process.argv[1]?.endsWith("evaluate.js")) {
  const [mode, folder, output, count, names, seed] = process.argv.slice(2);
  if (mode === "rank" && folder) {
    for (const { design, score, playable, bots } of rank(JSON.parse(readFileSync(folder, "utf8")).rows)) {
      console.log(design, score.toFixed(3), playable ? "" : "너무 어려움", ...bots.map(({ bot, pass }) => bot + " " + pass.join("/")));
    }
    process.exit();
  }
  if (!["compare", "screen", "confirm", "foods", "turns"].includes(mode!) || !folder || !output) throw Error("evaluate.js compare|screen|confirm|foods|turns 모델폴더 결과.json [판수] [후보들]");
  const saved = readdirSync(folder).filter(name => /^seed-\d+\.json$/.test(name)).sort()
    .map(name => JSON.parse(readFileSync(join(folder, name), "utf8")) as { seed: number; model: Model });
  if (!saved.length) throw Error("모델이 없습니다: " + folder);
  const models = saved.map(({ model }) => model);
  const { policy } = JSON.parse(readFileSync(new URL("../../../../tools/qa/policy.json", import.meta.url), "utf8"));
  const ppo = (name: string, slip: number, list = models): Bot => ({ name, models: list, slip });
  const cem = (name: string, ahead: number, width: number, slip: number): Bot => ({ name, policy, skill: { ahead, width, slip } });
  const pair = [ppo("PPO", 0.12), cem("CEM", 1, 3, 0.12)];
  const named = (list: string) => candidates().filter(({ name }) => list.split(",").includes(name));
  const setup: Record<string, [Design[], Bot[], number, number]> = {
    compare: [[original], [
      ppo("무작위", 1), ppo("PPO 학습 전", 0, saved.map(({ seed }) => fresh(seed))),
      ...saved.map(({ seed, model }) => ppo("PPO 시드 " + seed, 0, [model])),
      ppo("PPO", 0), ppo("PPO 실수 12%", 0.12), ppo("PPO 실수 24%", 0.24),
      cem("CEM", 1, 3, 0), cem("CEM 실수 12%", 1, 3, 0.12), cem("CEM 실수 24%", 1, 3, 0.24), cem("CEM 숙련", 2, 4, 0.02),
    ], 20_000_000, 1000],
    screen: [candidates(), pair, 30_000_000, 300],
    foods: [foods(), pair, 50_000_000, 1000],
    confirm: [named(original.name + "," + (names ?? "")), pair, 40_000_000, 3000],
    turns: [named(names ?? original.name).flatMap(design => [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(extraTurns =>
      ({ ...design, name: `${design.name}@${extraTurns}`, extraTurns }))), pair, 60_000_000, 1000],
  };
  const [designs, bots, first, games] = setup[mode!]!;
  const from = Number(seed ?? first);
  const began = performance.now();
  const rows = await evaluate(designs, bots, from, Number(count ?? games));
  writeFileSync(output, JSON.stringify({ mode, folder, from, designs, rows }, null, 1) + "\n");
  console.log(`${designs.length}개 설계, ${rows.reduce((sum, row) => sum + row.games, 0)}판, ${((performance.now() - began) / 1000).toFixed(0)}초`);
  if (mode === "compare") for (const row of rows) console.log(row.stage, row.bot, row.pass.join(" "), row.detour, row.wasted);
}
