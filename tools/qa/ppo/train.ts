import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isMainThread, Worker, workerData } from "node:worker_threads";
import { randomFrom } from "../player.js";
import { dist, install, training } from "./cases.js";
import { fresh } from "./env.js";
import { trainer, type Sample } from "./network.js";

async function train(seed: number, limit: number, folder: string, dirs: string[]) {
  const envs = await Promise.all(dirs.map(async dir =>
    await import(pathToFileURL(join(dir, "tools/qa/ppo/env.js")).href) as typeof import("./env.js")));
  const model = fresh(seed);
  const random = randomFrom(seed + 1000);
  const update = trainer(model, random);
  const history = [];
  let steps = 0, episodes = 0, updates = 0;
  const start = performance.now();
  while (steps < limit) {
    const batch: Sample[] = [];
    let filled = 0, wins = 0, games = 0;
    while (batch.length < 2048) {
      const env = envs[Math.floor(random() * envs.length)];
      const stage = Math.floor(random() * 3);
      const initial = env.start(stage, seed * 1000000 + episodes, random() < 0.25);
      const end = env.episode(model, initial, random, batch);
      filled += end.filled;
      wins += Number(end.phase === "won");
      episodes++;
      games++;
    }
    steps += batch.length;
    update(batch, Math.min(1, steps / limit));
    history.push({ steps, games, wins, filled });
    updates++;
    if (updates % 25 === 0 || steps >= limit || updates === 1) {
      const name = join(folder, "seed-" + seed + ".json");
      writeFileSync(name + ".tmp", JSON.stringify({ seed, steps, episodes, training, model, history }));
      renameSync(name + ".tmp", name);
      const last = history.slice(-25);
      const total = (key: "games" | "wins" | "filled") => last.reduce((a, b) => a + b[key], 0);
      console.log(seed, steps, episodes, (100 * total("wins") / total("games")).toFixed(1) + "%",
        (total("filled") / total("games")).toFixed(2), Math.round(steps * 1000 / (performance.now() - start)) + " steps/s");
    }
  }
}

if (!isMainThread) {
  const { seed, limit, folder, dirs } = workerData;
  await train(seed, limit, folder, dirs);
} else {
  const [folder, count = "1000000", seeds = "1"] = process.argv.slice(2);
  const limit = Number(count), ids = seeds.split(",").map(Number);
  if (!folder || !Number.isSafeInteger(limit) || limit < 1 || new Set(ids).size !== ids.length ||
      !ids.every(s => Number.isSafeInteger(s) && s > 0 && s <= 1000) || ids.length > 8) {
    throw Error("train.js 새결과폴더 결정수 시드목록(예: 1,2,3)");
  }
  mkdirSync(folder);
  const root = mkdtempSync(join(dist, "train-"));
  try {
    const dirs = training.map(d => install(root, d));
    const jobs = ids.map(seed => new Promise<void>((resolve, reject) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { seed, limit, folder, dirs } });
      w.once("error", reject);
      w.once("exit", code => code ? reject(Error("worker " + code)) : resolve());
    }));
    const results = await Promise.allSettled(jobs);
    for (const job of results) if (job.status === "rejected") throw job.reason;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
