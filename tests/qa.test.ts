import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { compare, suggest } from "../tools/qa/advise.js";
import { permutations } from "../tools/qa/orders.js";
import { optionsFor } from "../tools/qa/world.js";
import { randomFrom, type Step } from "../tools/qa/player.js";
import { candidates, dist, install, snapshot } from "../tools/qa/ppo/cases.js";
import { rank, type Row } from "../tools/qa/ppo/evaluate.js";
import { episode, fresh, legal, start } from "../tools/qa/ppo/env.js";
import { actorGradient, finishEpisode, gamma, initialise, probabilities, trainer, type Sample } from "../tools/qa/ppo/network.js";

const sample = (over: Partial<Sample>): Sample =>
  ({ choices: [], state: [1], action: 0, oldLog: 0, value: 0, reward: 0, advantage: 1, target: 0, ...over });

test("PPO는 코어가 받아 주는 행동만 고른다", () => {
  const random = randomFrom(7);
  let state = start(2, 7), seen = 0;
  while (state.phase === "playing") {
    const list = legal(state);
    assert.ok(list.every(({ after }) => !after.refusal));
    // 줄인 것은 같은 칸으로 가는 중복뿐이다. 설비에 닿는 행동은 모두 남는다.
    const reached = (options: typeof list) => options.filter(({ decision: d }) => d.kind === "end" || d.reached).length;
    assert.equal(reached(list), reached(optionsFor(state)));
    const p = probabilities(fresh(1).actor, list.map(() => Array.from({ length: 26 }, () => random())));
    assert.equal(p.length, list.length);
    assert.ok(Math.abs(p.reduce((a, b) => a + b) - 1) < 1e-9);
    state = list[Math.floor(random() * list.length)]!.after;
    seen++;
  }
  assert.ok(seen > 20);
});

test("PPO 기울기는 수치 미분과 같고, 범위를 벗어난 이득은 잘린다", () => {
  const random = randomFrom(3);
  const choices = Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => random() * 2 - 1));
  const w = initialise(5, random);
  const chosen = Math.log(probabilities(w, choices)[2]!);
  const entropy = 0.01;
  for (const [advantage, oldLog, clipped] of [[1.5, chosen, false], [-0.7, chosen + 0.05, false], [1, chosen - 1, true], [-1, chosen + 1, true]] as const) {
    const objective = (v: number[]) => {
      const p = probabilities(v, choices), ratio = Math.exp(Math.log(p[2]!) - oldLog);
      const cut = Math.min(1.2, Math.max(0.8, ratio));
      return Math.min(ratio * advantage, cut * advantage) - entropy * p.reduce((sum, q) => sum + q * Math.log(q), 0);
    };
    const g = w.map(() => 0);
    actorGradient(w, sample({ choices, action: 2, oldLog, advantage }), g, entropy);
    for (let i = 0; i < w.length; i++) {
      const up = [...w], down = [...w];
      up[i]! += 1e-5; down[i]! -= 1e-5;
      assert.ok(Math.abs(g[i]! - (objective(up) - objective(down)) / 2e-5) < 1e-6, `가중치 ${i}`);
    }
    if (clipped) {
      const only = w.map(() => 0);
      actorGradient(w, sample({ choices, action: 2, oldLog: chosen, advantage: 0 }), only, entropy);
      g.forEach((value, i) => assert.ok(Math.abs(value - only[i]!) < 1e-12));
    }
  }
});

test("이득은 한 판 안에서만 거꾸로 쌓인다", () => {
  const one = [sample({ reward: 1, value: 0.5 }), sample({ reward: 2, value: 0.25 })];
  finishEpisode(one);
  assert.ok(Math.abs(one[1]!.advantage - 1.75) < 1e-12);
  assert.ok(Math.abs(one[0]!.advantage - (1 + gamma * 0.25 - 0.5 + gamma * 0.95 * 1.75)) < 1e-12);
  assert.ok(Math.abs(one[0]!.target - one[0]!.advantage - 0.5) < 1e-12);
});

test("업데이트하면 보상받은 행동의 확률이 오른다", () => {
  const random = randomFrom(5);
  const model = { actor: initialise(2, random), critic: initialise(1, random) };
  const choices = [[1, 0], [0, 1]];
  const learn = trainer(model, random);
  for (let round = 0; round < 20; round++) {
    const p = probabilities(model.actor, choices);
    learn(Array.from({ length: 256 }, () => {
      const action = Number(random() > p[0]!);
      return sample({ choices, action, oldLog: Math.log(p[action]!), advantage: action, target: action });
    }), 0);
  }
  assert.ok(probabilities(model.actor, choices)[1]! > 0.95);
});

test("같은 시드는 같은 판과 같은 가중치를 만들고, 저장한 모델은 똑같이 둔다", () => {
  const once = () => {
    const model = fresh(4), batch: Sample[] = [], path: string[] = [];
    const watch = ({ decision }: Step) => { path.push(JSON.stringify(decision)); };
    episode(model, start(0, 4), randomFrom(4), batch, watch);
    trainer(model, randomFrom(9))(batch, 0);
    const saved = JSON.parse(JSON.stringify(model)) as typeof model;
    const ends = [model, saved].map(one => JSON.stringify(episode(one, start(1, 8), randomFrom(8))));
    assert.equal(ends[0], ends[1]);
    return JSON.stringify([model, path, ends]);
  };
  assert.equal(once(), once());
  assert.notDeepEqual(fresh(4), fresh(5));
});

test("후보는 두 봇 모두에서 난이도 순서가 맞아야 앞선다", () => {
  const rows = (design: string, one: number[], two: number[]) => [["PPO", one], ["CEM", two]].flatMap(([bot, pass]) =>
    (pass as number[]).map((value, i) => ({ design, bot, stage: String(i + 1), pass: [value] }))) as unknown as Row[];
  const order = rank([
    ...rows("한 봇만", [0.9, 0.5, 0.2], [0.4, 0.9, 0.5]), ...rows("불가능", [0.9, 0.5, 0.05], [0.9, 0.5, 0.05]),
    ...rows("맞음", [0.9, 0.7, 0.5], [0.8, 0.7, 0.4]),
  ]);
  assert.deepEqual(order.map(({ design }) => design), ["맞음", "한 봇만", "불가능"]);
  assert.ok(Math.abs(order[0]!.score - 0.1) < 1e-9);
});

test("설계 후보는 모두 유효하고, 사본에서만 바뀐다", async () => {
  const list = candidates();
  assert.ok(list.length >= 100);
  assert.equal(new Set(list.map(({ name }) => name)).size, list.length);
  assert.equal(new Set(list.map(one => JSON.stringify(snapshot(one)))).size, list.length);
  assert.deepEqual(candidates(), list);
  assert.throws(() => snapshot({ name: "없는 설비", swaps: ["CC"] }));
  assert.deepEqual(snapshot({ name: "턴", limits: [22, 15, 17] }).levels.stages.map(({ turnLimit }) => turnLimit), [100, 22, 15, 17]);

  const files = ["game/map-data.js", "game/recipes.json", "game/stages.json", "game/balance.json"];
  const read = () => files.map(file => readFileSync(join(dist, file), "utf8")).join();
  const before = read();
  const root = mkdtempSync(join(dist, "test-"));
  try {
    const load = async (dir: string) => await import(pathToFileURL(join(dir, "game/core.js")).href) as typeof import("../game/core.js");
    const [plain, changed] = [install(root, list[0]!), install(root, { name: "시험", swaps: ["RU"], plates: 2, extraTurns: 3 })];
    const [a, b] = [await load(plain), await load(changed)];
    const place = (core: typeof a) => core.stationInstancesByType["carrot-box"][0]!.id;
    assert.notEqual(place(a), place(b));
    assert.equal(b.defaultStages()[1]!.turnLimit, a.defaultStages()[1]!.turnLimit + 3);
    assert.equal(b.defaultStages()[0]!.turnLimit, a.defaultStages()[0]!.turnLimit);
    assert.equal(read(), before);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("주문 순서는 빠짐없이, 겹치지 않게 늘어놓는다", () => {
  assert.equal(permutations(["salad", "salad", "fried-potato", "banana-smoothie"]).length, 12);
  assert.equal(new Set(permutations(["salad", "salad", "fried-potato"]).map(String)).size, 3);
});

test("추천은 목표에 가장 가까운 제한 턴과 별 기준을 고른다", () => {
  // k번째 접시를 2k턴부터 낼 수 있고 한 턴 늘 때마다 10%p씩 오르는 곡선.
  const byLimit = [1, 2, 3, 4].map((k) => Array.from({ length: 30 }, (_, t) => Math.min(1, Math.max(0, (t + 1 - 2 * k) / 10))));
  const curves = { 보통: { byLimit } };
  const goals = { 보통: [0.8, 0.6, null] };
  const [best] = suggest(curves, goals);
  assert.deepEqual([best!.turnLimit, best!.stars], [12, [2, 3, 4]]);
  assert.ok(best!.miss < 1e-9);
  assert.deepEqual(compare(curves, goals, { turnLimit: 12, stars: [1, 2, 3] }).map(({ have }) => have), [1, 0.8]);
});
