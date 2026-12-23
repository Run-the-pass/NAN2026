// 일을 여러 스레드에 나눠 주고 순서대로 돌려받는다. 결과는 일의 내용에만 달려
// 있어서 스레드 수나 끝나는 순서가 달라도 같다.
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { gradePolicy } from "./train.js";
import { learnRules } from "./novice.js";
import { measureExpert, measureGame } from "./measure.js";

const jobs = { gradePolicy, learnRules, measureExpert, measureGame };
type Jobs = typeof jobs;
type Name = keyof Jobs;

if (!isMainThread && parentPort) {
  parentPort.on("message", ({ name, args }: { name: Name; args: unknown[] }) =>
    parentPort!.postMessage((jobs[name] as (...given: unknown[]) => unknown)(...args)));
}

export function openPool() {
  const workers = Array.from(
    { length: Math.max(1, availableParallelism() - 1) },
    () => new Worker(fileURLToPath(import.meta.url)),
  );
  const ask = (worker: Worker, message: unknown) =>
    new Promise((resolve, reject) => {
      worker.once("error", reject);
      worker.once("message", (result) => {
        worker.off("error", reject);
        resolve(result);
      });
      worker.postMessage(message);
    });
  return {
    async map<N extends Name>(name: N, list: Parameters<Jobs[N]>[]): Promise<ReturnType<Jobs[N]>[]> {
      const results: ReturnType<Jobs[N]>[] = new Array(list.length);
      let next = 0;
      await Promise.all(workers.map(async (worker) => {
        while (next < list.length) {
          const at = next;
          next += 1;
          results[at] = await ask(worker, { name, args: list[at] }) as ReturnType<Jobs[N]>;
        }
      }));
      return results;
    },
    close: () => Promise.all(workers.map((worker) => worker.terminate())),
  };
}
