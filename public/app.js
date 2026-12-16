const $ = id => document.getElementById(id);
const number = (value, digits = 0) => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: digits });
const labels = ['A', 'B', 'C'];
$('entrypoint').textContent = window.location.host;
let previousNodes = '';
let metricsBusy = false;
let localEvents = [];
function addEvent(message, type = 'traffic') {
  localEvents.unshift({ at: new Date().toISOString(), message, type });
  localEvents = localEvents.slice(0, 25);
}
async function api(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
  return data;
}
function renderEvents(remote) {
  const list = [...remote, ...localEvents].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
  $('events').replaceChildren(...list.map(entry => {
    const row = document.createElement('div'); row.className = `event ${entry.type}`;
    const time = document.createElement('time'); time.textContent = new Date(entry.at).toLocaleTimeString('pt-BR');
    const message = document.createElement('span'); message.className = 'event-message';
    const mark = document.createElement('i'); mark.textContent = entry.type === 'failure' ? '×' : '↳';
    message.append(mark, document.createTextNode(entry.message)); row.append(time, message); return row;
  }));
}
async function refresh() {
  if (metricsBusy) return;
  metricsBusy = true;
  try {
    const m = await api('/metrics');
    $('connection').textContent = 'Cluster conectado'; $('connection-dot').style.background = 'var(--mint)';
    $('available').textContent = m.nodes.filter(n => n.healthy).length;
    $('requests').textContent = number(m.successes); $('p95').textContent = number(m.p95, 1); $('retries').textContent = number(m.retries);
    const signature = JSON.stringify(m.nodes.map(n => [n.healthy, m.controlEnabled]));
    if (signature !== previousNodes) {
      previousNodes = signature;
      $('nodes').replaceChildren(...m.nodes.map((node, index) => {
        const row = document.createElement('article'); row.className = `node ${node.healthy ? '' : 'down'}`;
        row.innerHTML = `<div class="node-avatar">${labels[index]}</div><div class="node-detail"><strong>Instância ${labels[index]}</strong><small>:${new URL(node.url).port} / stateless</small></div><span class="node-status">${node.healthy ? 'online' : 'offline'}</span>`;
        if (m.controlEnabled) {
          const button = document.createElement('button'); button.className = 'node-toggle'; button.textContent = node.healthy ? 'Desligar' : 'Iniciar';
          button.title = `${node.healthy ? 'Desligar' : 'Iniciar'} instância ${labels[index]}`; button.setAttribute('aria-label', button.title);
          button.onclick = async () => {
            button.disabled = true;
            try { await api('/admin/control', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: node.id, action: node.healthy ? 'stop' : 'start' }) }); }
            catch (error) { addEvent(error.message, 'failure'); }
            finally { button.disabled = false; await refresh(); }
          };
          row.append(button);
        }
        return row;
      }));
    }
    renderEvents(m.events);
  } catch {
    $('connection').textContent = 'Sem conexão'; $('connection-dot').style.background = 'var(--red)';
  } finally { metricsBusy = false; }
}
$('load-form').addEventListener('submit', async event => {
  event.preventDefault();
  const count = Number($('count').value); const button = $('run-button'); button.disabled = true;
  $('result').textContent = `Enviando ${count} requisições ao balanceador…`;
  const begin = performance.now(); let index = 0; let errors = 0; const times = []; const distribution = [0, 0, 0];
  await Promise.all(Array.from({ length: Math.min(count, 12) }, async () => {
    while (index++ < count) {
      const start = performance.now();
      try { const result = await api('/api/work?input=orbit'); distribution[Number(result.instanceId.split('-')[1]) - 1]++; times.push(performance.now() - start); }
      catch { errors++; }
    }
  }));
  const seconds = (performance.now() - begin) / 1000; times.sort((a, b) => a - b);
  const success = distribution.reduce((a, b) => a + b, 0); const p95 = times.length ? times[Math.ceil(times.length * .95) - 1] : 0;
  $('result').replaceChildren(); const symbol = document.createElement('span'); symbol.className = 'result-symbol'; symbol.textContent = errors ? '!' : '✓';
  const text = document.createElement('div'); text.textContent = `${success}/${count} sucessos · ${number(success / seconds, 1)} req/s`;
  const small = document.createElement('small'); small.textContent = `p95 do cliente: ${number(p95, 1)} ms · ${number(seconds, 2)} s · ${errors} erros`;
  text.append(small); $('result').append(symbol, text);
  $('round-total').textContent = `${count} chamadas`;
  $('distribution').replaceChildren(...distribution.map((value, i) => { const span = document.createElement('span'); span.className = `color-${['a', 'b', 'c'][i]}`; span.style.width = `${success ? value / success * 100 : 0}%`; return span; }));
  distribution.forEach((v, i) => $(`dist-${['a', 'b', 'c'][i]}`).textContent = v);
  addEvent(`Rodada: ${success} sucessos, ${errors} erros; A/B/C = ${distribution.join('/')}.`);
  button.disabled = false; await refresh();
});
refresh(); setInterval(refresh, 1000);
