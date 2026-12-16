import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { startCluster } from '../src/cluster.js';
import { freePorts } from './ports.js';
import { load } from './load.js';
import { performance } from 'node:perf_hooks';

const repeats = Number(process.env.REPEATS ?? 5);
if (!Number.isInteger(repeats) || repeats < 1 || repeats > 30) throw new Error('REPEATS deve estar entre 1 e 30.');
const cluster = await startCluster({ port: 0, workerPorts: await freePorts(), quiet: true });
const results = [];
const config = { requestsPerRound: 240, concurrency: 24, warmupRequests: 36, serviceMs: 30, capacityPerInstance: 4, repeats, healthIntervalMs: 500, timeoutMs: 1200 };
try {
  for (const [name, disabled] of [['uma', ['node-2', 'node-3']], ['tres', []], ['duas', ['node-2']]]) {
    for (const id of ['node-1', 'node-2', 'node-3']) await cluster.control(id, disabled.includes(id) ? 'stop' : 'start');
    await cluster.probe();
    await load(cluster.url, { count: config.warmupRequests, concurrency: config.concurrency });
    for (let repeat = 1; repeat <= repeats; repeat++) {
      const result = await load(cluster.url, { count: config.requestsPerRound, concurrency: config.concurrency });
      results.push({ scenario: name, repeat, ...result });
      console.log(`${name.padEnd(5)} / ${repeat}: ${result.throughput.toFixed(1)} req/s | p95 ${result.p95Ms.toFixed(1)} ms | erros ${result.errors} | ${JSON.stringify(result.distribution)}`);
    }
  }
  for (const id of ['node-1', 'node-2', 'node-3']) await cluster.control(id, 'start');
  await cluster.probe();
  let fault = null;
  const faultStarted = performance.now();
  let failurePromise;
  const duringFailure = await load(cluster.url, { count: 600, concurrency: 24, onProgress: completed => {
    if (completed >= 60 && !failurePromise) {
      fault = { requestedAfterCompletions: completed, requestedAtMs: performance.now() - faultStarted };
      failurePromise = cluster.control('node-2', 'stop').then(() => { fault.processStoppedAtMs = performance.now() - faultStarted; });
    }
  } });
  await failurePromise;
  results.push({ scenario: 'falha_durante_carga', repeat: 1, fault, ...duringFailure });
  await cluster.control('node-2', 'start');
  await cluster.probe();
  const recovery = await load(cluster.url, { count: 60, concurrency: 12 });
  results.push({ scenario: 'recuperacao', repeat: 1, ...recovery });
  const environment = { node: process.version, platform: os.platform(), arch: os.arch(), cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model, memoryGiB: +(os.totalmem() / 2 ** 30).toFixed(1), hostname: 'máquina local (omitido)' };
  const output = { measuredAt: new Date().toISOString(), environment, config, notes: 'I/O sintético limitado por instância; todos os processos no mesmo host. Resultados não generalizam para CPU, rede WAN ou hosts separados.', results };
  await mkdir('results', { recursive: true });
  await writeFile('results/benchmark.json', JSON.stringify(output, null, 2));
  const header = 'scenario,repeat,successes,errors,elapsed_seconds,throughput_req_s,mean_ms,p50_ms,p95_ms,p99_ms,node_1,node_2,node_3';
  const rows = results.map(r => [r.scenario, r.repeat, r.successes, r.errors, r.elapsedSeconds, r.throughput, r.meanMs, r.p50Ms, r.p95Ms, r.p99Ms, ...['node-1', 'node-2', 'node-3'].map(n => r.distribution[n] ?? 0)].join(','));
  await writeFile('results/benchmark.csv', [header, ...rows].join('\n') + '\n');
  console.log('\nMedições e registros brutos salvos em results/.');
} finally { await cluster.shutdown(); }
