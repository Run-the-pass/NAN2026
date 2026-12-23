import { allElements, allRecipes, currentStage, defaultStages, initialState, stationType,
  type GameState, type StationId } from "../../../game/core.js";
import { optionsFor, viewOf, walkTo, type Option, type View } from "../world.js";
import { randomFrom, type Random, type Step } from "../player.js";
import { finishEpisode, forward, gamma, initialise, probabilities, type Model, type Sample } from "./network.js";

const stages = defaultStages().filter(stage => stage.id !== "0");
export function start(index: number, seed: number, practice = false) {
  const stage = stages[index];
  if (!practice) return initialState(seed, allElements, stages, index);
  const r = randomFrom(seed);
  const orders = stage.orders.map(order => ({
    ...order, foodId: allRecipes[Math.floor(r() * allRecipes.length)].foodId,
  }));
  return initialState(seed, allElements, [{ ...stage, orders }], 0);
}

// 한 이동으로 같은 곳에 도착하는 목적지가 여럿이어도 확률 질량을 중복 배정하지 않는다.
export function legal(state: GameState) {
  const moved = new Set<string>();
  return optionsFor(state).filter(({ decision: d, after }) => {
    if (after.refusal) throw new Error("마스크에 거절된 행동이 있습니다");
    if (d.kind === "end" || d.reached) return true;
    const { col, row } = after.actors[d.actorId]!;
    const key = [d.actorId, col, row].join("/");
    if (moved.has(key)) return false;
    moved.add(key);
    return true;
  });
}

// 코어에서 한 번 실행한 결과를 관찰한다. 기존 CEM과 같은 거리·남은 일
// 추정치를 입력으로 공유하지만 CEM 점수나 학습 가중치는 쓰지 않는다.
function observe(state: GameState, view: View) {
  const features: number[] = [];
  let potential = 0;
  for (const [i, left] of view.orders.entries()) {
    const work = left ? left.steps / 10 : 0;
    const walk = left ? Math.min(60, left.walk) / 20 : 0;
    const progress = left ? Math.exp(-1.2 * work - 1.1 * walk) : 0;
    features.push(work, walk, progress);
    potential += progress * (i < 2 ? 1 : 0.4);
  }
  const turns = state.turnsLeft / currentStage(state).turnLimit;
  features.push(...view.globals, turns, (state.goal - state.filled) / 3, state.filled / state.orders.length);
  return { features, potential: state.phase === "playing" ? potential : 0 };
}
type Observation = ReturnType<typeof observe>;

function actionVector(before: GameState, option: Option, from: Observation, to: Observation) {
  const { decision: d, after } = option;
  const x = from.features, y = to.features;
  const use = d.kind === "use";
  const actor = use ? before.actors[d.actorId]! : null;
  const type: StationId | null = use ? stationType(d.station) : null;
  const served = after.filled - before.filled;
  const out = [served * 3, +!use, Number(use && d.reached), use ? d.walk / 4 : 0,
    use ? walkTo(actor!, d.station) / 10 : 0, (actor?.actionPoints ?? 0) / 4,
    actor?.carrying.length ?? 0, Number(type === "table"), Number(type === "dish-rack"),
    Number(type === "trash"), Number(type?.endsWith("-box") ?? false),
    x[12], x[18], x[19]];
  // 제출하면 다음 주문들이 앞으로 당겨져 슬롯끼리 뺄 수 없다.
  for (let i = 0; i < 9; i += 3) {
    out.push(served ? 0 : (x[i] - y[i]) * 8,
      served ? 0 : (x[i + 1] - y[i + 1]) * 6, served ? 0 : (y[i + 2] - x[i + 2]) * 12);
  }
  for (let i = 9; i < 12; i++) out.push(y[i] - x[i]);
  return out;
}

export function fresh(seed: number): Model {
  const random = randomFrom(seed);
  const s = start(0, seed);
  const obs = observe(s, viewOf(s));
  return { actor: initialise(actionVector(s, legal(s)[0], obs, obs).length, random),
    critic: initialise(obs.features.length, random) };
}

function choose(p: number[], random: Random) {
  let pick = random();
  for (let i = 0; i < p.length - 1; i++) {
    pick -= p[i];
    if (pick < 0) return i;
  }
  return p.length - 1;
}

export function episode(model: Model, initial: GameState, random: Random, collect?: Sample[],
  watch?: (step: Step) => void, slip = 0) {
  let state = initial, from = observe(state, viewOf(state));
  const samples: Sample[] = [];
  while (state.phase === "playing") {
    const options = legal(state);
    const next = options.map(({ after }) => observe(after, viewOf(after)));
    const choices = options.map((option, i) => actionVector(state, option, from, next[i]));
    const p = probabilities(model.actor, choices);
    const action = slip > 0 && random() < slip ? Math.floor(random() * p.length) : choose(p, random);
    const { after, decision } = options[action];
    const to = next[action];
    if (collect) {
      const served = after.filled - state.filled;
      const passed = state.filled < state.goal && after.filled >= state.goal;
      const reward = served + Number(passed) * 0.5 + gamma * to.potential - from.potential;
      samples.push({ choices, state: from.features, action, oldLog: Math.log(p[action]),
        value: forward(model.critic, from.features), reward, target: 0, advantage: 0 });
    }
    watch?.({ before: state, decision, after });
    from = to;
    state = after;
  }
  if (collect) {
    finishEpisode(samples);
    collect.push(...samples);
  }
  return state;
}
