import { startCluster } from '../src/cluster.js';
import { request } from '../src/http.js';
import { freePorts } from './ports.js';
const app = await startCluster({ port: 0, workerPorts: await freePorts(), quiet: true });
async function sequence(count) {
  const ids = [];
  for (let i = 0; i < count; i++) {
    const r = await request(`${app.url}/api/info`);
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    ids.push(JSON.parse(r.body).instanceId);
  }
  console.log(ids.join(' → '));
}
try {
  console.log('\n1. Round Robin com três processos:'); await sequence(9);
  console.log('\n2. Encerrando de verdade o processo node-2:'); await app.control('node-2', 'stop');
  console.log('Chamadas imediatamente após a falha (retry transparente):'); await sequence(6);
  console.log('\n3. Recriando node-2 e reintegrando pelo health check:'); await app.control('node-2', 'start'); await app.probe(); await sequence(9);
  console.log('\n4. Mesma operação completa em réplicas diferentes:');
  for (let i = 0; i < 3; i++) {
    const r = await request(`${app.url}/api/calculate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operation: 'sum', values: [10, 20, 30] }) });
    console.log(r.body.toString());
  }
  console.log('\n5. Todos os processos encerrados:');
  for (const id of ['node-1', 'node-2', 'node-3']) await app.control(id, 'stop');
  await app.probe(); const r = await request(`${app.url}/api/info`); console.log(`HTTP ${r.status}: ${r.body}`);
} finally { await app.shutdown(); }
