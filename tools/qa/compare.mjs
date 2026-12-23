// npm run qa로 컴파일한 코어와 정책으로 실전 제한 턴에서 학습 전후를 비교한다.
// 기존 300판과 시드가 겹치지 않도록 301부터 시작한다. 원본 결과는 건드리지 않는다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultStages } from "../../.qa-dist/game/core.js";
import { firstGuess } from "../../.qa-dist/tools/qa/world.js";
import { openPool } from "../../.qa-dist/tools/qa/pool.js";

const { policy } = JSON.parse(readFileSync(new URL("./policy.json", import.meta.url), "utf8"));
const normal = { ahead: 1, width: 3, slip: 0.12 };
const seeds = Array.from({ length: 3000 }, (_, i) => i + 301);
assert.equal(policy.length, firstGuess.length);
const pool = openPool();
try {
  for (const { id, stars, turnLimit } of defaultStages().filter(stage => stage.id !== "0")) {
    // 기존 보고서는 40턴까지 돌린 뒤 원래 마감 시점의 제출 건수를 센다.
    for (const [label, weights, limit] of [["학습 전", firstGuess, null], ["학습 후", policy, null], ["보고서 방식", policy, 40]]) {
      const games = await pool.map("measureGame", seeds.map(seed => [id, limit, weights, normal, seed]));
      assert.equal(games.length, seeds.length);
      const counts = stars.map(goal => games.filter(game => game.servedAt[goal - 1] <= turnLimit).length);
      console.log(id, label, games.length, counts);
    }
  }
} finally {
  await pool.close();
}
