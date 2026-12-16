import { performance } from 'node:perf_hooks';
import { request } from '../src/http.js';

export async function load(url, { count = 240, concurrency = 24, onProgress } = {}) {
  const records = [];
  let cursor = 0;
  const started = performance.now();
  await Promise.all(Array.from({ length: Math.min(count, concurrency) }, async () => {
    while (cursor < count) {
      const sequence = cursor++;
      const begin = performance.now();
      let status = 0, instanceId = null, attempts = 0;
      try {
        const response = await request(`${url}/api/work?input=orbit`, { timeout: 15000 });
        status = response.status;
        instanceId = response.headers['x-instance-id'] ?? null;
        attempts = Number(response.headers['x-attempts'] ?? 0);
      } catch {}
      records.push({ sequence, startMs: begin - started, latencyMs: performance.now() - begin, status, instanceId, attempts });
      onProgress?.(records.length);
    }
  }));
  const elapsedSeconds = (performance.now() - started) / 1000;
  const success = records.filter(r => r.status === 200);
  const times = records.map(r => r.latencyMs).sort((a, b) => a - b);
  const pct = p => times[Math.ceil(times.length * p) - 1] ?? 0;
  const distribution = {};
  for (const r of success) distribution[r.instanceId] = (distribution[r.instanceId] ?? 0) + 1;
  return {
    count, concurrency, elapsedSeconds, successes: success.length, errors: count - success.length,
    throughput: success.length / elapsedSeconds, meanMs: times.reduce((a, b) => a + b, 0) / count,
    p50Ms: pct(.5), p95Ms: pct(.95), p99Ms: pct(.99), distribution, records,
  };
}
