// 정책 탐색 강화학습(cross-entropy method). 정책을 여럿 흔들어 실제로 판을 두게
// 하고, 성적이 좋은 쪽으로 분포를 옮긴다. 판마다 난수 씨앗이 정해져 있어 같은
// 씨앗이면 언제나 같은 정책이 나온다.
import {
  allElements,
  allRecipes,
  defaultStages,
  initialEndlessState,
  initialState,
  type GameState,
  type ItemId,
  type Stage,
} from "../../game/core.js";
import { play, randomFrom, type Random } from "./player.js";
import { firstGuess, spread, type Policy } from "./world.js";

export function startOf(id: string, seed: number, stages = defaultStages()): GameState {
  if (id === "endless") return initialEndlessState(seed, [...allElements]);
  return initialState(seed, [...allElements], stages, stages.findIndex((stage) => stage.id === id));
}

export const ordersOf = (foods: ItemId[]) => foods.map((foodId, index) => ({
  id: `order-${index + 1}`, foodId, targetCount: 1, submittedCount: 0,
}));

// 무작위 주문서. 실제 스테이지만 외우면 스테이지를 고칠 때마다 다시 배워야 한다.
function practiceStage(random: Random): Stage {
  const foods: ItemId[] = Array.from({ length: 3 + Math.floor(random() * 4) }, () =>
    allRecipes[Math.floor(random() * allRecipes.length)]!.foodId);
  return {
    id: "practice",
    turnLimit: 14 + Math.floor(random() * 16),
    stars: [1, 2, 3],
    orders: ordersOf(foods),
  };
}

// 한 판의 보상. 낸 주문마다 1점에, 일찍 낼수록 조금 더 준다.
function rewardOf(start: GameState, policy: Policy, seed: number) {
  let reward = 0;
  play(start, policy, { ahead: 1, width: 3, slip: 0 }, randomFrom(seed), ({ before, after }) => {
    reward += (after.filled - before.filled) * (1 + 0.5 * (before.turnsLeft / start.turnsLeft));
  });
  return reward / start.orders.length;
}

const STAGE_IDS = ["1", "2", "3"];
const PRACTICE = 9;
// 그릇이 모자라 설거지를 해야 하는 판은 무한 모드뿐이다.
const BOARDS = STAGE_IDS.length + PRACTICE + 1;

function boardsFor(generation: number): GameState[] {
  const random = randomFrom(0xb0a2d ^ (generation * 7919));
  return [
    ...STAGE_IDS.map((id) => startOf(id, 1)),
    ...Array.from({ length: PRACTICE }, (_, index) =>
      initialState(generation * 100 + index, [...allElements], [practiceStage(random)], 0)),
    startOf("endless", generation),
  ];
}

export function gradePolicy(policy: Policy, generation: number) {
  const boards = boardsFor(generation);
  return boards.reduce((sum, board, index) => sum + rewardOf(board, policy, index), 0) / boards.length;
}

const POPULATION = 45;
const ELITE = 9;

export type Generation = { generation: number; games: number; mean: number; best: number; policy: Policy };

// 배운 뒤 고르는 데만 쓰는 판. 학습에 쓴 세대 번호와 겹치지 않는다.
const EXAMS = Array.from({ length: 12 }, (_, index) => 10_001 + index);
// 견주어 볼 마지막 세대 수.
const FINALISTS = 12;

// 세대마다 판이 달라 보상이 들쭉날쭉하므로, 마지막 세대라고 가장 나은 것이 아니다.
// 후보를 모두 같은 판에서 재고 가장 나은 것을 고른다.
export async function pickBest(candidates: Policy[], grade: Grade) {
  const rewards = await grade(candidates.flatMap((policy) => EXAMS.map((generation) => ({ policy, generation }))));
  const scores = candidates.map((_, at) =>
    rewards.slice(at * EXAMS.length, (at + 1) * EXAMS.length).reduce((sum, one) => sum + one, 0) / EXAMS.length);
  const best = scores.indexOf(Math.max(...scores));
  return { best, policy: candidates[best]!, scores };
}

type Grade = (jobs: { policy: Policy; generation: number }[]) => Promise<number[]>;

export async function train(
  generations: number,
  seed: number,
  grade: Grade,
  onGeneration: (one: Generation) => void,
  // 지금 쓰는 정책. 새로 배운 것이 더 나을 때만 바꾼다.
  known: Policy[] = [],
) {
  const random = randomFrom(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  let centre = [...firstGuess];
  let width = [...spread];
  const finalists: Policy[] = [];
  for (let generation = 1; generation <= generations; generation += 1) {
    // 지금 중심도 후보에 넣어 한 세대가 통째로 나빠지는 일을 막는다.
    const crowd = Array.from({ length: POPULATION }, (_, index) =>
      index === 0 ? centre : centre.map((value, at) => value + width[at]! * gauss()));
    const rewards = await grade(crowd.map((policy) => ({ policy, generation })));
    const elite = crowd
      .map((policy, index) => ({ policy, reward: rewards[index]! }))
      .sort((one, two) => two.reward - one.reward)
      .slice(0, ELITE);
    const before = centre;
    centre = before.map((value, at) =>
      0.3 * value + 0.7 * (elite.reduce((sum, { policy }) => sum + policy[at]!, 0) / ELITE));
    // 너무 일찍 굳지 않게 폭의 하한을 천천히 낮춘다.
    const floor = 0.3 * (1 - generation / generations);
    width = width.map((_, at) => {
      const deviation = Math.sqrt(
        elite.reduce((sum, { policy }) => sum + (policy[at]! - centre[at]!) ** 2, 0) / ELITE);
      return Math.max(deviation, floor * spread[at]!);
    });
    if (generation > generations - FINALISTS) finalists.push(centre);
    onGeneration({
      generation,
      games: generation * POPULATION * BOARDS,
      mean: rewards.reduce((sum, one) => sum + one, 0) / POPULATION,
      best: elite[0]!.reward,
      policy: centre,
    });
  }
  return pickBest([...known, ...finalists], grade);
}
