import { createEngine, ROBOTS, REAL, fmt } from '../engine.js';
const $ = id => document.getElementById(id);
const cm = m => Math.round(m * 100);
const GROUPS = { quadruped: 'Robot dogs', humanoid: 'Humanoids', wheeled: 'Service robots', delivery: 'Service robots', cleaner: 'Service robots' };

const eng = createEngine({ onSelect, onAct });
let activeCat = '';
let drawerOpen = true;

const cats = [...new Set(ROBOTS.map(r => GROUPS[r.model.type]))];
cats.forEach(cat => {
  const t = document.createElement('button'); t.className = 'tab'; t.textContent = cat;
  t.onclick = () => { showCat(cat); eng.select(ROBOTS.find(r => GROUPS[r.model.type] === cat).id); };
  $('tabs').append(t);
});

function showCat(cat) {
  activeCat = cat;
  $('tabs').querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.textContent === cat));
  const box = $('chips'); box.innerHTML = '';
  ROBOTS.filter(r => GROUPS[r.model.type] === cat).forEach(r => {
    const b = document.createElement('button'); b.className = 'rchip'; b.dataset.id = r.id; b.textContent = r.name.replace('AGIBOT ', '');
    b.onclick = () => eng.select(r.id); box.append(b);
  });
}

function onSelect(r, actions) {
  if (GROUPS[r.model.type] !== activeCat) showCat(GROUPS[r.model.type]);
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
  $('chips').querySelectorAll('.rchip').forEach(b => b.classList.toggle('on', b.dataset.id === r.id));
}

function onAct(aid) {
  $('actions').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.a === aid));
}

function setDrawer(open) {
  drawerOpen = open;
  document.body.classList.toggle('drawer-closed', !open);
  eng.setInset(open ? 170 : 0, 0);
}
$('drawerToggle').onclick = () => setDrawer(!drawerOpen);
$('arBtn').onclick = () => eng.startAR();
$('intro').onclick = () => eng.introduce();

setDrawer(true);
eng.select(location.hash.slice(1) || 'agibot-d1-ultra');
