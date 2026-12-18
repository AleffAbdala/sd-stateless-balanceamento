import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createWorker } from '../src/worker.js';
import { createBalancer } from '../src/balancer.js';
import { startCluster } from '../src/cluster.js';
import { listen, close, request, sleep } from '../src/http.js';
import { freePorts } from '../scripts/ports.js';

async function fixture(t, options = {}) {
  const workers = Array.from({ length: 3 }, (_, i) => createWorker({ id: `node-${i + 1}`, serviceMs: 5 }));
  const urls = await Promise.all(workers.map(w => listen(w)));
  // O teste de distribuição usa o mesmo timeout do sistema real. Os testes
  // específicos de timeout definem explicitamente um prazo menor.
  const app = createBalancer({ upstreams: urls, healthInterval: 60000, timeout: 1200, ...options });
  await app.probe(); const url = await listen(app.server);
  t.after(async () => { await close(app.server); await Promise.all(workers.filter(w => w.listening).map(close)); });
  return { ...app, workers, urls, url };
}
const get = async (url, path = '/api/info') => { const r = await request(url + path); return { ...r, data: JSON.parse(r.body) }; };

test('Round Robin exato: A, B, C por três ciclos', async t => {
  const app = await fixture(t); const ids = [];
  for (let i = 0; i < 9; i++) ids.push((await get(app.url)).data.instanceId);
  assert.deepEqual(ids, ['node-1', 'node-2', 'node-3', 'node-1', 'node-2', 'node-3', 'node-1', 'node-2', 'node-3']);
});
test('90 chamadas concorrentes: distribuição uniforme sem perda', async t => {
  const app = await fixture(t);
  const responses = await Promise.all(Array.from({ length: 90 }, () => get(app.url, '/api/work')));
  assert.ok(responses.every(r => r.status === 200));
  for (const id of ['node-1', 'node-2', 'node-3']) assert.equal(responses.filter(r => r.data.instanceId === id).length, 30);
});
test('POST puro é independente da réplica, sem cookie de sessão', async t => {
  const app = await fixture(t); const ids = new Set();
  for (let i = 0; i < 3; i++) {
    const r = await request(`${app.url}/api/calculate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operation: 'sum', values: [10, 20, 30] }) });
    const data = JSON.parse(r.body); assert.equal(data.result, 60); assert.equal(data.session, false); assert.equal(r.headers['set-cookie'], undefined); ids.add(data.instanceId);
  }
  assert.equal(ids.size, 3);
});
test('falha antes do próximo probe: retry na mesma chamada e remoção do nó', async t => {
  const app = await fixture(t); await get(app.url); await close(app.workers[1]);
  const r = await get(app.url); assert.equal(r.status, 200); assert.equal(r.headers['x-attempts'], '2'); assert.equal(r.data.instanceId, 'node-3');
  assert.equal(app.snapshot().retries, 1); assert.equal(app.snapshot().nodes[1].healthy, false);
});
test('nenhuma instância saudável: 503 com Retry-After', async t => {
  const app = await fixture(t); await Promise.all(app.workers.map(close)); await app.probe();
  const r = await get(app.url); assert.equal(r.status, 503); assert.equal(r.headers['retry-after'], '1'); assert.equal(app.snapshot().errors, 1);
});
test('health check periódico detecta falha e recuperação', async t => {
  const worker = createWorker(); const workerUrl = await listen(worker); const port = worker.address().port;
  const app = createBalancer({ upstreams: [workerUrl], healthInterval: 20, timeout: 50 }); const url = await listen(app.server);
  let replacement;
  t.after(async () => { await close(app.server); if (worker.listening) await close(worker); if (replacement?.listening) await close(replacement); });
  async function until(predicate) { for (let i = 0; i < 100; i++) { if (predicate()) return; await sleep(10); } assert.fail('Health check não convergiu.'); }
  await until(() => app.snapshot().nodes[0].healthy);
  await close(worker); await until(() => !app.snapshot().nodes[0].healthy);
  replacement = createWorker(); await listen(replacement, port); await until(() => app.snapshot().nodes[0].healthy);
  assert.equal((await get(url)).status, 200);
});
test('upstream travado respeita timeout e permite failover', async t => {
  const hanging = http.createServer((req, res) => { if (req.url === '/health') { res.end('{}'); } });
  const worker = createWorker({ id: 'node-2' });
  const urls = [await listen(hanging), await listen(worker)];
  const app = createBalancer({ upstreams: urls, timeout: 60, healthInterval: 60000 }); await app.probe(); const url = await listen(app.server);
  t.after(async () => { await close(app.server); await close(hanging); await close(worker); });
  const r = await get(url); assert.equal(r.status, 200); assert.equal(r.data.instanceId, 'node-2'); assert.equal(r.headers['x-attempts'], '2');
});
test('erro 5xx tenta outra réplica, erro 4xx não remove réplica', async t => {
  const failing = http.createServer((req, res) => { res.writeHead(req.url === '/health' ? 200 : 500); res.end('{}'); });
  const worker = createWorker({ id: 'node-2' });
  const app = createBalancer({ upstreams: [await listen(failing), await listen(worker)], timeout: 100, healthInterval: 60000 }); await app.probe(); const url = await listen(app.server);
  t.after(async () => { await close(app.server); await close(failing); await close(worker); });
  const r = await get(url); assert.equal(r.status, 200); assert.equal(r.headers['x-attempts'], '2');
  const missing = await get(url, '/api/missing'); assert.equal(missing.status, 404); assert.equal(app.snapshot().nodes[1].healthy, true);
});
test('POST arbitrário não é repetido automaticamente', async t => {
  const failing = http.createServer((req, res) => { if (req.url === '/health') res.end('{}'); else req.socket.destroy(); });
  const worker = createWorker({ id: 'node-2' });
  const app = createBalancer({ upstreams: [await listen(failing), await listen(worker)], healthInterval: 60000 }); await app.probe(); const url = await listen(app.server);
  t.after(async () => { await close(app.server); await close(failing); await close(worker); });
  const r = await request(`${url}/api/mutate`, { method: 'POST', body: '{}' }); assert.equal(r.status, 503); assert.equal(r.headers['x-attempts'], '1'); assert.equal(app.snapshot().retries, 0);
});
test('validação: JSON nulo ou malformado, operação inválida, overflow e método', async t => {
  const app = await fixture(t);
  for (const url of [app.urls[0], app.url]) {
    const r = await request(url + '/api/calculate', { method: 'POST', body: 'null' });
    assert.equal(r.status, 400);
  }
  assert.equal(app.snapshot().retries, 0);
  assert.ok(app.snapshot().nodes.every(n => n.healthy));
  assert.equal((await get(app.url)).status, 200);
  for (const body of ['{', JSON.stringify({ operation: 'delete', values: [1] }), JSON.stringify({ operation: 'sum', values: [1e308, 1e308] })]) {
    const r = await request(`${app.url}/api/calculate`, { method: 'POST', body }); assert.equal(r.status, 400);
  }
  assert.equal((await request(`${app.url}/api/info`, { method: 'DELETE' })).status, 405);
  assert.ok(app.snapshot().nodes.every(n => n.healthy));
});
test('corpo maior que 64 KiB retorna 413 no proxy e no worker', async t => {
  const app = await fixture(t);
  const body = JSON.stringify({ operation: 'sum', values: [1], extra: 'a'.repeat(70000) });
  for (const url of [app.url, app.urls[0]]) {
    const r = await request(`${url}/api/calculate`, { method: 'POST', body });
    assert.equal(r.status, 413);
  }
  assert.equal((await get(app.url)).status, 200);
});
test('painel, apresentação e métricas não entram na contagem da API', async t => {
  const app = await fixture(t);
  for (const path of ['/', '/style.css', '/app.js', '/presentation', '/metrics']) assert.equal((await request(app.url + path)).status, 200);
  assert.equal(app.snapshot().requests, 0);
  assert.equal((await request(`${app.url}/admin/control`, { method: 'POST', body: '{}' })).status, 403);
});
test('integração: três PIDs independentes, kill real e reinício sem sessão', async t => {
  const app = await startCluster({ port: 0, workerPorts: await freePorts(), quiet: true, healthInterval: 60000 });
  t.after(() => app.shutdown());
  const pids = new Set(); for (let i = 0; i < 3; i++) pids.add((await get(app.url)).data.pid);
  assert.equal(pids.size, 3); assert.ok(!pids.has(process.pid));
  await app.control('node-2', 'stop'); await app.probe();
  for (let i = 0; i < 6; i++) assert.notEqual((await get(app.url)).data.instanceId, 'node-2');
  await app.control('node-2', 'start'); await app.probe();
  const ids = new Set(); for (let i = 0; i < 6; i++) ids.add((await get(app.url)).data.instanceId);
  assert.equal(ids.size, 3);
  const crossSite = await request(`${app.url}/admin/control`, { method: 'POST', headers: { origin: 'https://example.org' }, body: JSON.stringify({ id: 'node-1', action: 'stop' }) });
  assert.equal(crossSite.status, 403);
  const invalid = await request(app.url + '/admin/control', { method: 'POST', body: 'null' });
  assert.equal(invalid.status, 400);
  assert.ok(app.snapshot().nodes.every(n => n.healthy));
});
