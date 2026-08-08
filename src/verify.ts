// Optional reachability probe for URLs that only exist in the newer sitemap.
// Uses the global fetch that ships with Node 22, so nothing is installed.

export type Probe = {
  loc: string;
  status: number | null;
  ok: boolean;
};

const DEFAULT_CONCURRENCY = 4;
const DEFAULT_TIMEOUT_MS = 5000;

async function probeOne(loc: string, timeoutMs: number): Promise<Probe> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(loc, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
    });
    return { loc, status: response.status, ok: response.ok };
  } catch {
    return { loc, status: null, ok: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function probeUrls(
  locs: string[],
  concurrency = DEFAULT_CONCURRENCY,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<Probe[]> {
  const queue = [...locs];
  const results: Probe[] = [];
  const workers: Promise<void>[] = [];
  const workerCount = Math.max(1, Math.min(concurrency, queue.length));

  for (let i = 0; i < workerCount; i += 1) {
    workers.push((async () => {
      for (;;) {
        const next = queue.shift();
        if (next === undefined) {
          return;
        }
        results.push(await probeOne(next, timeoutMs));
      }
    })());
  }

  await Promise.all(workers);
  results.sort((a, b) => a.loc.localeCompare(b.loc));
  return results;
}
