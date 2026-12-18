import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { json, readJson, request, listen } from './http.js';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/presentation', ['presentation.html', 'text/html']],
]);

export function createBalancer({ upstreams, healthInterval = 500, timeout = 1200, control } = {}) {
  if (!upstreams?.length) throw new Error('Configure pelo menos um upstream.');
  const nodes = upstreams.map((url, i) => ({ id: `node-${i + 1}`, url, healthy: false, successes: 0, failures: 0, inFlight: 0 }));
  let cursor = 0;
  let probing = false;
  let stopped = false;
  const started = performance.now();
  const metrics = { requests: 0, successes: 0, errors: 0, retries: 0, latencies: [], events: [] };
  function event(type, message) {
    metrics.events.unshift({ at: new Date().toISOString(), type, message });
    metrics.events.length = Math.min(metrics.events.length, 60);
  }
  function health(node, value) {
    if (node.healthy !== value) event(value ? 'recovery' : 'failure', `${node.id} ${value ? 'disponível' : 'indisponível'}`);
    node.healthy = value;
  }
  async function probe() {
    if (probing || stopped) return;
    probing = true;
    try {
      await Promise.all(nodes.map(async node => {
        try { health(node, (await request(`${node.url}/health`, { timeout: Math.min(timeout, 400) })).status === 200); }
        catch { health(node, false); }
      }));
    } finally { probing = false; }
  }
  function next(excluded) {
    // A escolha e o avanço são síncronos: nenhum await divide a seção crítica.
    for (let step = 0; step < nodes.length; step++) {
      const node = nodes[cursor];
      cursor = (cursor + 1) % nodes.length;
      if (node.healthy && !excluded.has(node.id)) return node;
    }
    return undefined;
  }
  function snapshot() {
    const sorted = [...metrics.latencies].sort((a, b) => a - b);
    const percentile = p => sorted.length ? sorted[Math.ceil(sorted.length * p) - 1] : 0;
    return {
      algorithm: 'Round Robin', uptimeSeconds: (performance.now() - started) / 1000,
      nodes: nodes.map(n => ({ ...n })),
      requests: metrics.requests, successes: metrics.successes, errors: metrics.errors, retries: metrics.retries,
      p50: percentile(0.5), p95: percentile(0.95), sampleCount: sorted.length,
      events: metrics.events, controlEnabled: Boolean(control),
    };
  }
  const server = http.createServer(async (req, res) => {
    try {
      let url;
      try { url = new URL(req.url, 'http://localhost'); }
      catch { return json(res, 400, { error: 'URL inválida.' }); }
      if (assets.has(url.pathname) && req.method === 'GET') {
        const [file, mime] = assets.get(url.pathname);
        const content = await readFile(new URL(`../public/${file}`, import.meta.url));
        res.writeHead(200, { 'content-type': `${mime}; charset=utf-8`, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
        return res.end(content);
      }
      if (url.pathname === '/health' && req.method === 'GET') {
        const available = nodes.filter(n => n.healthy).length;
        return json(res, available ? 200 : 503, { status: available ? 'ok' : 'unavailable', available });
      }
      if (url.pathname === '/metrics' && req.method === 'GET') return json(res, 200, snapshot());
      if (url.pathname === '/admin/control' && req.method === 'POST') {
        if (!control) return json(res, 403, { error: 'Controle disponível apenas na demonstração local.' });
        // O supervisor escuta só em loopback. Bloqueia comandos originados em outros sites.
        if (req.headers['sec-fetch-site'] === 'cross-site' || (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`)) {
          return json(res, 403, { error: 'Origem não permitida.' });
        }
        const { id, action } = (await readJson(req)) ?? {};
        if (!nodes.some(n => n.id === id) || !['start', 'stop'].includes(action)) return json(res, 400, { error: 'Instância ou ação inválida.' });
        await control(id, action);
        await probe();
        event('control', `${id}: ${action === 'stop' ? 'processo encerrado' : 'processo iniciado'}`);
        return json(res, 200, { ok: true });
      }
      if (!url.pathname.startsWith('/api/')) return json(res, 404, { error: 'Rota não encontrada.' });
      if (!['GET', 'POST'].includes(req.method)) return json(res, 405, { error: 'Método não permitido.' }, { allow: 'GET, POST' });
      const body = req.method === 'POST' ? Buffer.from(JSON.stringify(await readJson(req))) : undefined;
      const begin = performance.now();
      const requestId = randomUUID();
      const attempted = new Set();
      metrics.requests++;
      // GET é seguro; calculate é função pura expressamente autorizada para retry.
      const retrySafe = req.method === 'GET' || (req.method === 'POST' && url.pathname === '/api/calculate');
      const finish = (status, payload, headers = {}) => {
        const elapsed = performance.now() - begin;
        metrics.latencies.push(elapsed);
        if (metrics.latencies.length > 5000) metrics.latencies.shift();
        if (status >= 200 && status < 400) metrics.successes++;
        else metrics.errors++;
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers, 'x-request-id': requestId, 'x-attempts': String(attempted.size), 'x-response-time-ms': elapsed.toFixed(2) });
        res.end(payload);
      };
      while (attempted.size < nodes.length) {
        const node = next(attempted);
        if (!node) break;
        if (attempted.size) metrics.retries++;
        attempted.add(node.id);
        node.inFlight++;
        try {
          const upstream = await request(`${node.url}${url.pathname}${url.search}`, {
            method: req.method, body, timeout,
            headers: { 'content-type': 'application/json', 'x-request-id': requestId },
          });
          if (upstream.status >= 500) {
            node.failures++;
            health(node, false);
            if (retrySafe) continue;
          } else if (upstream.status < 400) node.successes++;
          return finish(upstream.status, upstream.body, { 'x-instance-id': node.id });
        } catch {
          node.failures++;
          health(node, false);
          if (!retrySafe) break;
        } finally { node.inFlight--; }
      }
      finish(503, JSON.stringify({ error: 'Nenhuma instância conseguiu atender.', requestId }), { 'retry-after': '1' });
    } catch (error) {
      if (!res.headersSent && !res.destroyed) json(res, error.status ?? 500, { error: error.status ? error.message : 'Erro interno.' });
    }
  });
  server.requestTimeout = 15000;
  const timer = setInterval(probe, healthInterval);
  timer.unref();
  server.on('close', () => { stopped = true; clearInterval(timer); });
  return { server, probe, snapshot };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const upstreams = (process.env.UPSTREAMS ?? 'http://127.0.0.1:3001,http://127.0.0.1:3002,http://127.0.0.1:3003').split(',');
  const app = createBalancer({ upstreams });
  await app.probe();
  await listen(app.server, Number(process.env.PORT ?? 8080), process.env.HOST ?? '127.0.0.1');
  console.log('Balanceador pronto.');
  const shutdown = () => { app.server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); };
  process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
}
