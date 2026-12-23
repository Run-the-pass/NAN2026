// 잰 결과를 목표와 견준다. 제한 턴과 별 기준은 다시 재지 않고도 바꿔 볼 수 있다.
//
//   npm run qa:advise   지금 값과 목표의 차이, 목표에 가장 가까운 제한 턴과 별 기준
//   npm run qa:check    목표에서 벗어났거나 잰 뒤에 규칙이 바뀌었으면 실패한다
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { defaultStages } from "../../game/core.js";

export type Curves = Record<string, { byLimit: number[][] }>;
export type Setting = { turnLimit: number; stars: number[] };
export type Goals = Record<string, (number | null)[]>;

// 결과를 다시 재야 하는 것들. 제한 턴과 별 기준은 byLimit로 바로 읽으므로 뺀다.
export function fingerprint() {
  const hash = createHash("sha256");
  for (const file of ["balance.json", "recipes.json", "map-data.ts", "rules.ts", "state.ts", "kitchen.ts"]) {
    hash.update(readFileSync(`game/${file}`));
  }
  hash.update(JSON.stringify(defaultStages().map(({ id, orders }) => [id, orders.map(({ foodId }) => foodId)])));
  return hash.digest("hex").slice(0, 16);
}

export const rateOf = (curves: Curves, skill: string, { turnLimit, stars }: Setting, star: number) =>
  curves[skill]!.byLimit[stars[star]! - 1]![turnLimit - 1]!;

// 목표가 적힌 칸마다 지금 값과 바라는 값.
export const compare = (curves: Curves, goals: Goals, setting: Setting) =>
  Object.entries(goals).flatMap(([skill, wants]) => wants.flatMap((want, star) =>
    want === null ? [] : [{ skill, star, want, have: rateOf(curves, skill, setting, star) }]));

// 모든 제한 턴과 별 기준을 넣어 보고 목표에 가까운 순서로 돌려준다. 통과는 두 접시부터고
// 별 셋은 주문을 모두 낸 것이다. 그러지 않으면 아무도 못 볼 주문이 남는다.
export function suggest(curves: Curves, goals: Goals) {
  const { byLimit } = Object.values(curves)[0]!;
  const found: (Setting & { miss: number })[] = [];
  for (let turnLimit = 1; turnLimit <= byLimit[0]!.length; turnLimit += 1) {
    for (let one = 2; one <= byLimit.length - 2; one += 1) {
      for (let two = one + 1; two < byLimit.length; two += 1) {
        const setting = { turnLimit, stars: [one, two, byLimit.length] };
        const miss = Math.sqrt(compare(curves, goals, setting).reduce((sum, { want, have }) => sum + (want - have) ** 2, 0));
        found.push({ ...setting, miss });
      }
    }
  }
  return found.sort((a, b) => a.miss - b.miss);
}

if (process.argv[1]?.endsWith("advise.js")) {
  const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));
  const result = read("tools/qa/result.json") as { fingerprint?: string; stages: { id: string; levels: Curves }[] };
  const targets = read("tools/qa/targets.json") as { tolerance: number; stages: Record<string, Goals> };
  const problems: string[] = [];
  if (result.fingerprint !== fingerprint()) problems.push("잰 뒤에 규칙, 지도, 레시피, 주문이 바뀌었습니다. npm run qa로 다시 재야 합니다.");
  const percent = (value: number) => `${Math.round(value * 100)}%`;
  let before = 1;
  for (const [id, goals] of Object.entries(targets.stages)) {
    const curves = result.stages.find((stage) => stage.id === id)!.levels;
    const { turnLimit, stars } = defaultStages().find((stage) => stage.id === id)!;
    console.log(`스테이지 ${id} · 제한 ${turnLimit}턴 · 별 ${stars.join("/")}건`);
    for (const { skill, star, want, have } of compare(curves, goals, { turnLimit, stars })) {
      const off = Math.abs(want - have) > targets.tolerance;
      console.log(`  ${off ? "✗" : "✓"} ${skill} 별${star + 1} ${percent(have)} (목표 ${percent(want)})`);
      if (off) problems.push(`스테이지 ${id} ${skill} 별${star + 1}: ${percent(have)}, 목표 ${percent(want)}`);
    }
    for (const one of suggest(curves, goals).slice(0, 3)) {
      console.log(`    추천 ${one.turnLimit}턴 · 별 ${one.stars.join("/")}건 · 어긋남 ${one.miss.toFixed(2)} · ${
        compare(curves, goals, one).map(({ skill, star, have }) => `${skill} 별${star + 1} ${percent(have)}`).join(", ")}`);
    }
    const pass = rateOf(curves, "보통", { turnLimit, stars }, 0);
    if (pass >= before) problems.push(`스테이지 ${id}가 앞 스테이지보다 쉽습니다(${percent(pass)}).`);
    before = pass;
  }
  for (const problem of problems) console.log(`확인 필요: ${problem}`);
  if (process.argv.includes("--check")) process.exitCode = problems.length ? 1 : 0;
}
