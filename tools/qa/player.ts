// 정책으로 판을 두는 에이전트. 앞을 내다보는 깊이와 실수율로 실력을 나눈다.
import type { GameState } from "../../game/core.js";
import { optionsFor, valueOf, type Decision, type Policy } from "./world.js";

export type Random = () => number;
export function randomFrom(seed: number): Random {
  let at = seed >>> 0;
  return () => {
    at = (at + 0x6d2b79f5) >>> 0;
    let mix = Math.imul(at ^ (at >>> 15), 1 | at);
    mix = (mix + Math.imul(mix ^ (mix >>> 7), 61 | mix)) ^ mix;
    return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296;
  };
}

export type Skill = {
  // 몇 턴 앞까지 내다보는가.
  ahead: number;
  // 견주어 보는 계획 수.
  width: number;
  // 생각 없이 아무 일이나 하는 비율.
  slip: number;
};

export type Step = { before: GameState; decision: Decision; after: GameState };

// 턴마다 나은 상황 여럿을 살려 두며 앞을 내다보고 가장 나은 길을 돌려준다.
// 최적임을 증명하지는 않는다. "적어도 이만큼은 된다"는 하한으로 읽는다.
export function search(start: GameState, policy: Policy, width: number, ahead = Infinity): Step[] {
  type Line = { state: GameState; path: Step[]; score: number };
  const keep = (lines: Map<string, Line>) =>
    [...lines.values()].sort((one, two) => two.score - one.score).slice(0, width);
  // 순서만 다르고 결과가 같은 계획은 하나만 남긴다.
  const add = (lines: Map<string, Line>, state: GameState, path: Step[]) => {
    const score = state.filled + valueOf(state, policy);
    const key = score.toFixed(9);
    if (!lines.has(key)) lines.set(key, { state, path, score });
  };
  let turns: Line[] = [{ state: start, path: [], score: 0 }];
  let best: Line | null = null;
  for (let turn = 0; turn < ahead && turns.length; turn += 1) {
    const next = new Map<string, Line>();
    for (const line of turns) {
      const ends = new Map<string, Line>();
      let beam = [line];
      while (beam.length) {
        const more = new Map<string, Line>();
        for (const one of beam) {
          for (const { decision, after } of optionsFor(one.state)) {
            const over = decision.kind === "end" || after.phase !== "playing";
            add(over ? ends : more, after, [...one.path, { before: one.state, decision, after }]);
          }
        }
        beam = keep(more);
      }
      for (const one of keep(ends)) {
        if (one.state.phase === "playing") add(next, one.state, one.path);
        else if (!best || one.score > best.score) best = one;
      }
    }
    turns = keep(next);
  }
  if (turns[0] && (!best || turns[0].score > best.score)) best = turns[0];
  return best!.path;
}

// 한 판을 끝까지 둔다. 같은 정책·실력·난수면 언제나 같은 판이 나온다.
export function play(
  start: GameState,
  policy: Policy,
  skill: Skill,
  random: Random,
  watch?: (step: Step) => void,
  maxDecisions = 1200,
) {
  let state = start;
  let planned: Step[] = [];
  let best = -Infinity;
  let stale = 0;
  for (let count = 0; state.phase === "playing" && count < maxDecisions; count += 1) {
    let step: Step;
    // 두 턴째 나아진 게 없으면 서로 길을 막았거나 헛돌고 있다. 사람처럼 이것저것 해 본다.
    if (random() < (stale >= 2 ? Math.max(0.5, skill.slip) : skill.slip)) {
      const options = optionsFor(state);
      step = { before: state, ...options[Math.floor(random() * options.length)]! };
      planned = [];
    } else {
      if (!planned.length) {
        planned = search(state, policy, skill.width, skill.ahead);
        // 다음 턴은 그때 다시 생각한다.
        const end = planned.findIndex(({ decision }) => decision.kind === "end");
        if (end >= 0) planned.length = end + 1;
      }
      step = planned.shift()!;
    }
    watch?.(step);
    state = step.after;
    if (step.decision.kind === "end") {
      const now = state.filled + valueOf(state, policy);
      stale = now > best + 0.01 ? 0 : stale + 1;
      best = Math.max(best, now);
    }
  }
  return state;
}
