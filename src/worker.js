import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { json, readJson, listen, sleep } from './http.js';

export function createWorker({ id = 'node-1', capacity = 4, serviceMs = 30 } = {}) {
  let active = 0;
  const queue = [];
  // Controle de concorrência é estado operacional, não sessão de cliente.
  async function acquire() {
    if (active >= capacity) await new Promise(resolve => queue.push(resolve));
    else active++;
  }
  function release() {
    const next = queue.shift();
    if (next) next();
    else active--;
  }
  const server = http.createServer(async (req, res) => {
    const headers = { 'x-instance-id': id };
    try {
      let url;
      try { url = new URL(req.url, 'http://localhost'); }
      catch { return json(res, 400, { error: 'URL inválida.' }, headers); }
      if (req.method === 'GET' && url.pathname === '/health') {
        return json(res, 200, { status: 'ok', instanceId: id, active, queued: queue.length }, headers);
      }
      if (req.method === 'GET' && url.pathname === '/api/info') {
        return json(res, 200, { service: 'API stateless', instanceId: id, pid: process.pid, session: false }, headers);
      }
      if (req.method === 'GET' && url.pathname === '/api/work') {
        await acquire();
        try {
          // Espera de I/O sintética limitada por instância; não é benchmark de CPU.
          await sleep(serviceMs);
          const input = url.searchParams.get('input') ?? 'sistemas distribuídos';
          if (input.length > 512) return json(res, 400, { error: 'input deve ter até 512 caracteres.' }, headers);
          return json(res, 200, { instanceId: id, input, result: input.toUpperCase(), serviceMs, session: false }, headers);
        } finally { release(); }
      }
      if (req.method === 'POST' && url.pathname === '/api/calculate') {
        const { operation, values } = (await readJson(req)) ?? {};
        if (!['sum', 'mean', 'max'].includes(operation) || !Array.isArray(values) || !values.length || values.length > 1000 || !values.every(Number.isFinite)) {
          return json(res, 400, { error: 'Use operation sum, mean ou max e values com 1 a 1000 números finitos.' }, headers);
        }
        const sum = values.reduce((a, b) => a + b, 0);
        const result = operation === 'sum' ? sum : operation === 'mean' ? sum / values.length : Math.max(...values);
        if (!Number.isFinite(result)) return json(res, 400, { error: 'Resultado fora do intervalo numérico.' }, headers);
        return json(res, 200, { instanceId: id, operation, result, session: false }, headers);
      }
      json(res, 404, { error: 'Rota não encontrada.' }, headers);
    } catch (error) {
      if (!res.headersSent && !res.destroyed) json(res, error.status ?? 500, { error: error.status ? error.message : 'Erro interno.' }, headers);
    }
  });
  server.requestTimeout = 15000;
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createWorker({ id: process.env.INSTANCE_ID ?? 'node-1', capacity: Number(process.env.CAPACITY ?? 4), serviceMs: Number(process.env.SERVICE_MS ?? 30) });
  listen(server, Number(process.env.PORT ?? 3001), process.env.HOST ?? '127.0.0.1')
    .then(url => console.log(`Instância ${process.env.INSTANCE_ID ?? 'node-1'} em ${url}`))
    .catch(error => { console.error(error.message); process.exit(1); });
  const shutdown = () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
