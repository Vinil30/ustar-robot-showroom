import { createEngine, ROBOTS, REAL, fmt } from '../engine.js?v=14';
const $ = id => document.getElementById(id);
const cm = m => Math.round(m * 100);
const GROUPS = { quadruped: 'Robot dogs', humanoid: 'Humanoids', wheeled: 'Service robots', delivery: 'Service robots', cleaner: 'Service robots' };

const eng = createEngine({ onSelect, onAct });
let activeCat = '';

const cats = [...new Set(ROBOTS.map(r => GROUPS[r.model.type]))];
const firstOf = cat => ROBOTS.find(r => GROUPS[r.model.type] === cat).id;
cats.forEach(cat => {
  const t = document.createElement('button'); t.className = 'tab'; t.textContent = cat;
  t.onclick = () => { showCat(cat); eng.select(firstOf(cat)); };
  $('tabs').append(t);
});

function showCat(cat) {
  activeCat = cat;
  $('tabs').querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.textContent === cat));
  const box = $('strip'); box.innerHTML = '';
  ROBOTS.filter(r => GROUPS[r.model.type] === cat).forEach(r => {
    const b = document.createElement('button'); b.className = 'thumb'; b.dataset.id = r.id;
    b.innerHTML = `<b>${r.name.replace('AGIBOT ', '')}</b><span>${r.category}</span>`;
    b.onclick = () => { eng.select(r.id); b.scrollIntoView({ inline: 'center', behavior: 'smooth' }); };
    box.append(b);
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
  $('strip').querySelectorAll('.thumb').forEach(b => b.classList.toggle('on', b.dataset.id === r.id));
  curId = r.id;
  const hasPhoto = PHOTOS.has(r.id);
  $('viewToggle').hidden = !hasPhoto;
  if (!hasPhoto) setPhotoMode(false);
  else if (photoMode) $('photoImg').src = 'photos/' + r.id + '.webp';
}

function onAct(aid) {
  $('actions').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.a === aid));
}

$('arBtn').onclick = () => eng.startAR();
$('intro').onclick = () => eng.introduce();
$('recenter').onclick = () => eng.resetView();
$('specsToggle').onclick = () => { $('panel').hidden = !$('panel').hidden; };
$('panelClose').onclick = () => { $('panel').hidden = true; };

const PHOTOS = new Set(['agibot-a2-ultra', 'agibot-a2-lite', 'agibot-x2', 'agibot-x2-ultra', 'agibot-g2', 'agibot-c5', 'agibot-d1-ultra', 'agibot-d1-edu', 'agibot-d1-edu-pro', 'agibot-d1-max', 'agibot-d1-maxpro']);
let photoMode = false, curId = '';
function setPhotoMode(on) {
  photoMode = on && PHOTOS.has(curId);
  document.body.classList.toggle('photo-mode', photoMode);
  $('photoView').hidden = !photoMode;
  $('viewToggle').textContent = photoMode ? '3D view' : 'Photo';
  if (photoMode) $('photoImg').src = 'photos/' + curId + '.webp';
}
$('viewToggle').onclick = () => setPhotoMode(!photoMode);

// Frame the robot in the free space between the header and the bottom controls, measured live (Safari's toolbars and
// wrapped buttons change both), and step the camera back when that space is short.
let lastView = '';
const applyView = () => {
  const h = innerHeight, m = innerWidth < 760;
  const topB = $('top').getBoundingClientRect().bottom, botT = $('titlebar').getBoundingClientRect().top;
  const frac = Math.max(0.25, (botT - topB) / h);
  const zoom = +Math.max(m ? 1.35 : 1, 0.6 / frac).toFixed(2), inset = Math.round((h - topB - botT) / 2);
  const key = zoom + '|' + inset; if (key === lastView) return; lastView = key;
  eng.setZoom(zoom); eng.setInset(0, inset);
};
addEventListener('resize', applyView);
const ro = new ResizeObserver(() => applyView()); ro.observe($('top')); ro.observe($('bottom'));
eng.select(location.hash.slice(1) || 'agibot-d1-ultra');
