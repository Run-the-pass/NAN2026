// 한 정책이 네 마리를 지휘한다. 길이가 다른 합법 행동 목록에 같은 작은 신경망을
// 적용해 점수를 얻는다. 목록 바깥의 행동은 수집과 재학습 모두 확률이 0이다.
import type { Random } from "../player.js";

export type Model = { actor: number[]; critic: number[] };
export type Sample = {
  choices: number[][];
  state: number[];
  action: number;
  oldLog: number;
  value: number;
  reward: number;
  advantage: number;
  target: number;
};
export const gamma = 0.995;
const hidden = 8;

// 은닉 노드별 [입력 가중치들, 바이어스, 출력 가중치]와 마지막 출력 바이어스.
export function initialise(inputs: number, random: Random) {
  const weights = Array.from({ length: (inputs + 2) * hidden }, () =>
    (random() * 2 - 1) * Math.sqrt(3 / inputs));
  return [...weights, 0];
}

export function forward(w: number[], x: number[], cache?: Float64Array, offset = 0) {
  let y = w[w.length - 1], at = 0;
  for (let h = 0; h < hidden; h++) {
    let z = 0;
    for (let j = 0; j < x.length; j++) z += x[j] * w[at++];
    const a = Math.tanh(z + w[at++]);
    if (cache) cache[offset + h] = a;
    y += w[at++] * a;
  }
  return y;
}

function backward(w: number[], x: number[], g: number[], dy: number, cache: Float64Array, offset = 0) {
  let at = 0;
  for (let h = 0; h < hidden; h++) {
    const a = cache[offset + h];
    const dz = dy * w[at + x.length + 1] * (1 - a * a);
    for (let j = 0; j < x.length; j++) g[at++] += dz * x[j];
    g[at++] += dz;
    g[at++] += dy * a;
  }
  g[at] += dy;
}

export function probabilities(w: number[], choices: number[][], cache?: Float64Array) {
  const p = choices.map((x, i) => forward(w, x, cache, i * hidden));
  const max = Math.max(...p);
  let sum = 0;
  for (let i = 0; i < p.length; i++) sum += p[i] = Math.exp(p[i] - max);
  for (let i = 0; i < p.length; i++) p[i] /= sum;
  if (!Number.isFinite(p[0])) throw new Error("행동 확률 계산 실패");
  return p;
}

// 한 판씩 역산한다. 마지막은 실제 종료 상태이고 다음 판의 가치가 섞이지 않는다.
export function finishEpisode(episode: Sample[]) {
  let value = 0, advantage = 0;
  for (let i = episode.length - 1; i >= 0; i--) {
    const s = episode[i];
    const delta = s.reward + gamma * value - s.value;
    advantage = delta + gamma * 0.95 * advantage;
    s.advantage = advantage;
    s.target = s.value + advantage;
    value = s.value;
  }
}

// PPO-Clip의 최대화 방향. 이득이 양수이면 위쪽, 음수이면 아래쪽에서만 자른다.
export function surrogate(ratio: number, advantage: number) {
  return (advantage > 0 ? ratio > 1.2 : ratio < 0.8) ? 0 : ratio * advantage;
}

export function actorGradient(w: number[], s: Sample, gradient: number[], entropy: number) {
  const cache = new Float64Array(hidden * s.choices.length);
  const p = probabilities(w, s.choices, cache);
  const ratio = Math.exp(Math.log(p[s.action]) - s.oldLog);
  const gain = surrogate(ratio, s.advantage);
  let h = 0;
  for (const q of p) h -= q * Math.log(q);
  for (let i = 0; i < p.length; i++) {
    const d = gain * (Number(i === s.action) - p[i]) - entropy * p[i] * (Math.log(p[i]) + h);
    backward(w, s.choices[i], gradient, d, cache, i * hidden);
  }
}

function adam(w: number[]) {
  const m = w.map(() => 0), v = w.map(() => 0), g = w.map(() => 0);
  let step = 0;
  return {
    g,
    apply(size: number, rate: number) {
      step++;
      const scale = 1 / Math.max(size, Math.sqrt(g.reduce((sum, x) => sum + x * x, 0)) / 0.5);
      for (let i = 0; i < w.length; i++) {
        const x = g[i] * scale;
        m[i] = 0.9 * m[i] + 0.1 * x;
        v[i] = 0.999 * v[i] + 0.001 * x * x;
        w[i] += rate * (m[i] / (1 - 0.9 ** step)) / (Math.sqrt(v[i] / (1 - 0.999 ** step)) + 1e-8);
        g[i] = 0;
      }
    },
  };
}

export function trainer(model: Model, random: Random) {
  const actor = adam(model.actor), critic = adam(model.critic);
  const cache = new Float64Array(hidden);
  return (data: Sample[], progress: number) => {
    const mean = data.reduce((sum, s) => sum + s.advantage, 0) / data.length;
    const sd = Math.sqrt(data.reduce((sum, s) => sum + (s.advantage - mean) ** 2, 0) / data.length + 1e-8);
    for (const s of data) s.advantage = (s.advantage - mean) / sd;
    for (let epoch = 0; epoch < 4; epoch++) {
      for (let i = data.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [data[i], data[j]] = [data[j], data[i]];
      }
      for (let start = 0; start < data.length; start += 128) {
        const end = Math.min(data.length, start + 128);
        for (let i = start; i < end; i++) {
          const s = data[i];
          if (s.choices.length > 1) actorGradient(model.actor, s, actor.g, 0.003 - 0.002 * progress);
          const error = s.target - forward(model.critic, s.state, cache);
          backward(model.critic, s.state, critic.g, error, cache);
        }
        actor.apply(end - start, 0.003 * (1 - 0.85 * progress));
        critic.apply(end - start, 0.004 * (1 - 0.7 * progress));
      }
    }
  };
}
