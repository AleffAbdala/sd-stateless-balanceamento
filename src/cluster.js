import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';
import { createBalancer } from './balancer.js';
import { listen, close, request, sleep } from './http.js';

export async function startCluster({ port = 8080, workerPorts = [3001, 3002, 3003], serviceMs = 30, capacity = 4, healthInterval = 500, quiet = false } = {}) {
  const children = new Map();
  const upstreams = workerPorts.map(p => `http://127.0.0.1:${p}`);
  const pending = new Set();
  async function start(id) {
    if (children.get(id)?.exitCode === null) return;
    const index = Number(id.split('-')[1]) - 1;
    const child = spawn(process.execPath, [fileURLToPath(new URL('./worker.js', import.meta.url))], {
      env: { ...process.env, INSTANCE_ID: id, PORT: String(workerPorts[index]), HOST: '127.0.0.1', SERVICE_MS: String(serviceMs), CAPACITY: String(capacity) },
      stdio: quiet ? 'ignore' : ['ignore', 'inherit', 'inherit'], windowsHide: true,
    });
    children.set(id, child);
    let spawnError;
    child.on('error', error => { spawnError = error; });
    for (let i = 0; i < 100; i++) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) throw new Error(`${id} encerrou: porta ${workerPorts[index]} ocupada ou configuração inválida.`);
      try {
        const reply = await request(`${upstreams[index]}/health`, { timeout: 150 });
        if (reply.status === 200 && JSON.parse(reply.body).instanceId === id) {
          await sleep(30);
          if (child.exitCode !== null) throw new Error('Porta ocupada.');
          return;
        }
      } catch {}
      await sleep(40);
    }
    throw new Error(`Timeout iniciando ${id}.`);
  }
  async function stop(id) {
    const child = children.get(id);
    if (!child || child.exitCode !== null) return;
    await new Promise(resolve => { child.once('exit', resolve); child.kill('SIGKILL'); });
    children.delete(id);
  }
  async function control(id, action) {
    if (pending.has(id)) throw Object.assign(new Error('Operação já em andamento.'), { status: 409 });
    pending.add(id);
    try { await (action === 'stop' ? stop(id) : start(id)); }
    finally { pending.delete(id); }
  }
  const app = createBalancer({ upstreams, control, healthInterval });
  let closed = false;
  async function shutdown() {
    if (closed) return;
    closed = true;
    await close(app.server);
    await Promise.all([...children.keys()].map(stop));
  }
  try {
    for (let i = 0; i < workerPorts.length; i++) await start(`node-${i + 1}`);
    await app.probe();
    const url = await listen(app.server, port);
    return { ...app, url, upstreams, control, shutdown, children };
  } catch (error) { await shutdown(); throw error; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const app = await startCluster({ port: Number(process.env.PORT ?? 8080) });
    console.log(`\n  Servidores stateless com balanceamento de carga\n  Painel: ${app.url}\n  Guia da apresentação: ${app.url}/presentation\n  Ctrl+C encerra todos os processos.\n`);
    const shutdown = async () => { await app.shutdown(); process.exit(0); };
    process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
