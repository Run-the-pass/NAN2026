// 규칙을 모르는 초보. 설명을 읽지 않은 채 "이 슬라임으로 이 설비를 누르면 어떻게
// 될까"를 부딪혀 가며 배운다(표 기반 Q-학습). 규칙에 막히는 선택도 그대로 할 수
// 있어서, 어떤 규칙이 몇 번을 겪어야 익는지 셀 수 있다.
//
// 사람을 대신하지는 못한다. 그림도 안내도 보지 않으므로 절댓값이 아니라 규칙끼리의
// 상대적인 어려움으로 읽어야 한다.
import {
  blenderStage,
  endTurn,
  interactActor,
  isCookedFood,
  isCooktop,
  isDish,
  stationInstances,
  type ActorState,
  type GameState,
  type RefusalRule,
  type StationId,
  type StationInstance,
} from "../../game/core.js";
import { startOf } from "./train.js";
import { randomFrom } from "./player.js";
import { firstGuess, valueOf, walkToward } from "./world.js";

const heldKind = ({ carrying }: ActorState) => {
  const held = carrying[0];
  if (!held) return "빈손";
  if (isDish(held)) return held.content ? (isCookedFood(held.content) ? "담은 음식" : "담은 재료") : held.status;
  return isCookedFood(held) ? "음식" : held;
};

const stationKind = (state: GameState, { id, type }: StationInstance) => {
  if (isCooktop(type)) return state.stoves[id]![0] ? (isCookedFood(state.stoves[id]![0]!) ? "done" : "raw") : "empty";
  if (type === "blender") return blenderStage(state.blenders[id]!);
  if (type === "table") return state.tables[id]![0] ? "used" : "empty";
  if (type === "washer") return state.washers[id]!.dishes[0]?.status ?? "empty";
  if (type === "dish-return") return state.dishReturns[id]![0] ? "used" : "empty";
  if (type === "trash") return state.incinerators[id]!.count ? "used" : "empty";
  return "";
};

export type RuleRow = { rule: RefusalRule; station: StationId; episode: number };
export type NoviceResult = {
  // 판마다 [시도, 거절, 완료 주문]
  episodes: { tries: number; refused: number; filled: number }[];
  refusals: RuleRow[];
  tries: { station: StationId; episode: number }[];
};

export function learnRules(stage: string, episodes: number, seed: number): NoviceResult {
  const random = randomFrom(seed);
  const table = new Map<string, number>();
  const result: NoviceResult = { episodes: [], refusals: [], tries: [] };
  for (let episode = 0; episode < episodes; episode += 1) {
    let state = startOf(stage, seed + episode);
    const tally = { tries: 0, refused: 0, filled: 0 };
    const explore = Math.max(0.03, 0.5 * (1 - episode / (episodes * 0.7)));
    for (let count = 0; state.phase === "playing" && count < 600; count += 1) {
      const ready = Object.entries(state.actors).filter(([, actor]) => actor!.actionPoints > 0);
      if (!ready.length) {
        state = endTurn(state);
        continue;
      }
      const [actorId, actor] = ready[Math.floor(random() * ready.length)]!;
      // 같은 칸을 여러 관점으로 본다. 특수한 경험이 없으면 일반적인 경험을 쓴다.
      const keysOf = (station: StationInstance) => {
        const held = heldKind(actor!);
        const now = stationKind(state, station);
        return [
          `${actor!.typeId}|${held}|${station.type}|${now}`,
          `${held}|${station.type}|${now}`,
          `${actor!.typeId}|${station.type}|${now}`,
        ];
      };
      const worth = (keys: string[]) => keys.reduce((sum, key) => sum + (table.get(key) ?? 0.02), 0) / keys.length;
      let station = stationInstances[Math.floor(random() * stationInstances.length)]!;
      if (random() >= explore) {
        for (const one of stationInstances) if (worth(keysOf(one)) > worth(keysOf(station)) + 1e-9) station = one;
      }
      const keys = keysOf(station);
      const moved = walkToward(state, actorId, station);
      if (!moved.arrived || moved.state.actors[actorId]!.actionPoints < 1) {
        // 가는 길. 걸음을 다 썼으면 다음 턴에 이어 간다.
        state = moved.walk ? moved.state : endTurn(state);
        continue;
      }
      const before = moved.state;
      const after = interactActor(before, actorId, station.id);
      const refused = after.refusal !== null && after.refusal.seq !== (before.refusal?.seq ?? 0);
      tally.tries += 1;
      result.tries.push({ station: station.type, episode });
      if (refused) {
        tally.refused += 1;
        result.refusals.push({ rule: after.refusal!.rule, station: station.type, episode });
      }
      const gain = refused
        ? -0.15
        : after.filled - before.filled + Math.max(-0.1, 2 * (valueOf(after, firstGuess) - valueOf(before, firstGuess)));
      for (const key of keys) {
        const old = table.get(key) ?? 0.02;
        table.set(key, old + 0.15 * (gain - old));
      }
      state = refused ? { ...after, turnsLeft: after.turnsLeft } : after;
      if (refused && random() < 0.5) state = endTurn(state);
    }
    tally.filled = state.filled;
    result.episodes.push(tally);
  }
  return result;
}
