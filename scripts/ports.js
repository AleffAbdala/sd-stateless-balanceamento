import net from 'node:net';
export async function freePorts(count = 3) {
  const servers = [];
  try {
    for (let i = 0; i < count; i++) {
      const server = net.createServer();
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
      servers.push(server);
    }
    return servers.map(s => s.address().port);
  } finally { await Promise.all(servers.map(s => new Promise(resolve => s.close(resolve)))); }
}
