import { createEngine, ROBOTS, REAL, fmt } from '../engine.js';
const $ = id => document.getElementById(id);
const cm = m => Math.round(m * 100);

const eng = createEngine({ onSelect, onAct });

for (const r of ROBOTS) {
  const b = document.createElement('button'); b.className = 'thumb'; b.dataset.id = r.id;
  b.innerHTML = `<b>${r.name.replace('AGIBOT ', '')}</b><span>${r.category}</span>`;
  b.onclick = () => { eng.select(r.id); b.scrollIntoView({ inline: 'center', behavior: 'smooth' }); };
  $('strip').append(b);
}

function onSelect(r, actions) {
  $('cat').textContent = r.category;
  $('name').textContent = r.name;
  $('summary').textContent = r.summary;
  $('link').href = r.url;
  $('buy').textContent = fmt(r.buy_usd);
  $('lease').textContent = r.lease_usd_month ? fmt(r.lease_usd_month) + '/mo' : '—';
  const rz = REAL[r.id];
  const sizeRow = rz ? `<dt>Real size</dt><dd>${rz.l ? `${cm(rz.l)} × ${cm(rz.w)} × ${cm(rz.h)} cm` : `${cm(rz.h)} cm tall`}</dd>` : '';
  $('specs').innerHTML = sizeRow + Object.entries(r.specs || {}).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  const box = $('actions'); box.innerHTML = '';
  actions.forEach(([aid, label]) => {
    const b = document.createElement('button'); b.textContent = label; b.dataset.a = aid;
    b.onclick = () => eng.setAction(aid); box.append(b);
  });
  document.querySelectorAll('.thumb').forEach(b => b.classList.toggle('on', b.dataset.id === r.id));
}

function onAct(aid) {
  $('actions').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.a === aid));
}

$('arBtn').onclick = () => eng.startAR();
$('intro').onclick = () => eng.introduce();
$('specsToggle').onclick = () => { $('panel').hidden = !$('panel').hidden; };
$('panelClose').onclick = () => { $('panel').hidden = true; };

eng.setInset(0, 64);
eng.select(location.hash.slice(1) || 'agibot-d1-ultra');
