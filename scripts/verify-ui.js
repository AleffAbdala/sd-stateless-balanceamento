/** Verificação opcional do painel via Chrome headless e protocolo CDP nativo. */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { startCluster } from '../src/cluster.js';
import { freePorts } from './ports.js';
import { sleep } from '../src/http.js';

const executable = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const app = await startCluster({ port: 0, workerPorts: await freePorts(), quiet: true });
await mkdir('tmp/chrome-review', { recursive: true });
await mkdir('output/preview', { recursive: true });
let chrome, socket;
const errors = [];
try {
  const endpoint = await new Promise((resolveEndpoint, reject) => {
    chrome = spawn(executable, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=0', `--user-data-dir=${resolve('tmp/chrome-review')}`, 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    const timer = setTimeout(() => reject(new Error('Chrome não iniciou. Defina CHROME_PATH.')), 15000);
    chrome.on('error', error => { clearTimeout(timer); reject(error); });
    let output = '';
    chrome.stderr.on('data', chunk => {
      output += chunk;
      const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); resolveEndpoint(match[1]); }
    });
  });
  const port = new URL(endpoint).port;
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, j) => { socket.onopen = r; socket.onerror = j; });
  let sequence = 0;
  const pending = new Map();
  socket.onmessage = event => {
    const data = JSON.parse(event.data);
    if (data.method === 'Runtime.exceptionThrown') errors.push(data.params.exceptionDetails.text);
    if (data.id && pending.has(data.id)) {
      const { resolve: ok, reject: fail, timer } = pending.get(data.id); pending.delete(data.id); clearTimeout(timer);
      if (data.error) fail(new Error(data.error.message)); else ok(data.result);
    }
  };
  const command = (method, params = {}) => new Promise((ok, fail) => {
    const id = ++sequence; const timer = setTimeout(() => { pending.delete(id); fail(new Error(`CDP timeout: ${method}`)); }, 15000);
    pending.set(id, { resolve: ok, reject: fail, timer }); socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const r = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value;
  };
  const waitFor = async expression => {
    for (let i = 0; i < 150; i++) { if (await evaluate(expression)) return; await sleep(50); }
    throw new Error(`UI não convergiu: ${expression}`);
  };
  await command('Page.enable'); await command('Runtime.enable');
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await command('Page.navigate', { url: app.url });
  await waitFor(`document.getElementById('available')?.textContent==='3'`);
  await evaluate(`document.getElementById('load-form').requestSubmit()`);
  await waitFor(`document.getElementById('result').textContent.includes('12/12')`);
  assert.deepEqual(await evaluate(`['dist-a','dist-b','dist-c'].map(id=>document.getElementById(id).textContent)`), ['4', '4', '4']);
  const screenshot = async file => { const r = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }); await writeFile(file, Buffer.from(r.data, 'base64')); };
  await screenshot('output/preview/painel-desktop.png');
  await evaluate(`document.querySelectorAll('.node-toggle')[1].click()`);
  await waitFor(`document.getElementById('available').textContent==='2'`);
  await evaluate(`document.getElementById('load-form').requestSubmit()`);
  await waitFor(`!document.getElementById('run-button').disabled && document.getElementById('result').textContent.includes('12/12')`);
  assert.equal(await evaluate(`document.getElementById('dist-b').textContent`), '0');
  await screenshot('output/preview/painel-falha.png');
  await evaluate(`document.querySelectorAll('.node-toggle')[1].click()`);
  await waitFor(`document.getElementById('available').textContent==='3'`);
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(200);
  assert.ok(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'Overflow horizontal em tela móvel.');
  await screenshot('output/preview/painel-mobile.png');
  await command('Page.navigate', { url: `${app.url}/presentation` });
  await waitFor(`document.querySelector('h1')?.textContent.includes('Servidores stateless')`);
  assert.ok(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'Overflow no guia móvel.');
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await screenshot('output/preview/guia-apresentacao.png');
  assert.deepEqual(errors, []);
  const summary = { checkedAt: new Date().toISOString(), checks: ['desktop 1440px', '12 respostas distribuídas em 4/4/4', 'kill real pelo botão', '12 respostas após falha, zero em B', 'reinício pelo botão', 'mobile 390px sem overflow', 'guia de apresentação sem overflow', 'nenhuma exceção JavaScript'], status: 'passed' };
  await writeFile('results/ui-verification.json', JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
} finally {
  socket?.close(); chrome?.kill(); await app.shutdown();
}
