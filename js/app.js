// King & Queen Towers · interactive residence explorer
// Everything on screen is a photo-real render: stills for the towers and the open floor, 360° pictures for the rooms.
import * as THREE from 'three';

const $ = (s, p = document) => p.querySelector(s), $$ = (s, p = document) => [...p.querySelectorAll(s)];
const A = 'assets/', R = A + 'r/', W = 1920, H = 1080, TIMES = ['day', 'dusk', 'night'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), sleep = ms => new Promise(r => setTimeout(r, ms));
const body = document.body, stage = $('#stage'), labels = $('#labels'), veil = $('#veil'), tip = $('#tip');
let apt, data, mode = 'loading', view = null, hour = 16.5, room = 0, busy = false;

/* ------------------------------------------------------------------ pictures */
const cache = new Map();
const load = src => cache.get(src) || cache.set(src, new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => { cache.delete(src); no(new Error('missing ' + src)); }; i.src = src; })).get(src);
const still = (v, t) => `${R}${v}_${t}.jpg`;
const loadView = v => Promise.all(TIMES.map(t => load(still(v, t))));

/* weights of the three key times for an hour of the day (sunrise borrows the golden picture) */
function mix(h) {
  const s = (a, b) => ease(clamp((h - a) / (b - a), 0, 1));
  if (h < 12) { const d = s(6, 7.75); return { day: d, dusk: 1 - d, night: 0 }; }
  const k = s(16.6, 18.3), n = s(18.5, 20.1);
  return { day: 1 - k, dusk: k * (1 - n), night: n };
}

/* a plate is one full-screen picture: three time layers and a drawing layer on top */
class Plate {
  constructor() {
    this.el = document.createElement('div'); this.el.className = 'plate';
    this.img = TIMES.map(() => this.el.appendChild(Object.assign(document.createElement('img'), { alt: '', draggable: false })));
    this.svg = this.el.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg')); this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`); this.svg.setAttribute('preserveAspectRatio', 'none');
    stage.appendChild(this.el); this.view = null; this.fit();
  }
  async show(v) { const im = await loadView(v); this.view = v; im.forEach((i, k) => { this.img[k].src = i.src; }); this.time(); this.svg.replaceChildren(); }
  time() { const m = mix(hour); this.img[1].style.opacity = clamp(m.dusk / Math.max(1e-4, m.day + m.dusk), 0, 1); this.img[2].style.opacity = m.night; }
  fit() { const vw = innerWidth, vh = innerHeight, w = Math.max(vw, vh * W / H), h = w * H / W; this.box = { x: (vw - w) / 2, y: (vh - h) / 2, w, h }; Object.assign(this.el.style, { left: this.box.x + 'px', top: this.box.y + 'px', width: w + 'px', height: h + 'px' }); }
  toScreen(p) { return [this.box.x + p[0] * this.box.w, this.box.y + p[1] * this.box.h]; }
  toImage(x, y) { return [(x - this.box.x) / this.box.w, (y - this.box.y) / this.box.h]; }
}
let front, back;

/* ------------------------------------------------------------------ small helpers */
/* next frame; a timer backs it up so nothing stalls while the page is in a background tab */
const tick = cb => { let ran = false; const f = () => { if (!ran) { ran = true; cb(performance.now()); } }; requestAnimationFrame(f); setTimeout(f, 80); };
function tween(ms, fn, e = ease) { return new Promise(done => { const t0 = performance.now(); (function step(now) { const t = clamp((now - t0) / ms, 0, 1); fn(e(t)); t < 1 ? tick(step) : done(); })(t0); }); }
const fade = (to, ms = 450) => { const from = +veil.style.opacity || 0; return tween(ms, t => { veil.style.opacity = lerp(from, to, t); }); };
function setMode(m) { mode = m; body.className = 'mode-' + m + (mix(hour).night > .5 ? ' is-night' : ''); $$('.nav-links button').forEach(b => b.classList.toggle('on', b.dataset.go === (m === 'inside' ? 'residence' : m))); drawLabels(); }
const fmtHour = h => { const m = Math.round(h * 60), hh = Math.floor(m / 60), mm = m % 60; return `${(hh + 11) % 12 + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`; };

/* ------------------------------------------------------------------ labels placed on the picture */
let marks = [];
function addMark(cls, html, at, click) { const el = document.createElement('div'); el.className = cls; el.innerHTML = html; if (click) el.addEventListener('click', e => { e.stopPropagation(); click(); }); labels.appendChild(el); marks.push({ el, at }); return el; }
function clearMarks() { marks.forEach(m => m.el.remove()); marks = []; }
function drawLabels() {
  for (const m of marks) {
    const p = typeof m.at === 'function' ? m.at() : front.toScreen(m.at);
    m.el.style.display = p ? '' : 'none'; if (!p) continue;
    if (m.el.classList.contains('tag')) { const max = innerWidth - m.el.offsetWidth - 24; m.el.classList.toggle('flat', p[0] > max); p[0] = Math.min(p[0], max); }      // keep the gold label on screen on a phone
    m.el.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
  }
}

/* ------------------------------------------------------------------ towers: pick a floor */
const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const centre = poly => poly.reduce((s, q) => [s[0] + q[0] / poly.length, s[1] + q[1] / poly.length], [0, 0]);
const NAMES = { K: 'King Tower', Q: 'Queen Tower' };
let bandEl = null;
function pickBand(x, y) {
  const v = data.views[view]; if (!v || !v.towers) return null; const p = front.toImage(x, y);
  /* floor outlines overlap in perspective: the gold level wins, then the floor whose middle is nearest */
  const home = v.towers.K?.bands?.[apt.level]; if (home && inside(p, home)) return { k: 'K', l: apt.level, poly: home };
  for (const [k, t] of Object.entries(v.towers).sort((a, b) => a[1].dist - b[1].dist)) {
    let best = null, gap = 9;
    for (const [l, poly] of Object.entries(t.bands)) if (inside(p, poly)) { const g = Math.abs(centre(poly)[1] - p[1]); if (g < gap) { gap = g; best = { k, l: +l, poly }; } }
    if (best) return best;
  }
  return null;
}
const polyEl = (poly, cls) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'polygon'); e.setAttribute('points', poly.map(q => (q[0] * W).toFixed(1) + ',' + (q[1] * H).toFixed(1)).join(' ')); e.setAttribute('class', cls); return e; };
function dressTowers() {
  const b = data.views[view]?.towers?.K?.bands?.[apt.level]; if (!b) return;
  front.svg.appendChild(polyEl(b, 'band home')); bandEl = null;
  const c = centre(b), right = b.reduce((m, q) => Math.max(m, q[0]), 0);
  addMark('tag', `<b>${apt.code}</b> ${apt.name} · Available`, [right, c[1]], () => go('residence'));
}
function onHover(e) {
  if (mode !== 'exterior' || busy) return;
  const h = pickBand(e.clientX, e.clientY);
  if (bandEl) { bandEl.remove(); bandEl = null; }
  stage.style.cursor = h ? 'pointer' : '';
  if (!h) { tip.style.opacity = 0; return; }
  const home = h.k === 'K' && h.l === apt.level; bandEl = front.svg.appendChild(polyEl(h.poly, 'band' + (home ? ' on' : '')));
  tip.innerHTML = `<b>${h.k}${h.l}</b><i>${home ? apt.name : NAMES[h.k]}</i><span>Level ${h.l} · ${home ? apt.interior + ' m² · Available · Click to open' : 'Coming soon'}</span>`;
  tip.style.opacity = 1; tip.style.transform = `translate(${Math.min(e.clientX + 22, innerWidth - 230)}px,${Math.max(e.clientY - 40, 90)}px)`;
}

/* ------------------------------------------------------------------ moving between the still views */
async function swap(v, origin, zoom = 1.6, ms = 1100) {
  await back.show(v);
  front.el.style.transformOrigin = origin ? `${(origin[0] * 100).toFixed(1)}% ${(origin[1] * 100).toFixed(1)}%` : '50% 50%'; back.el.style.transformOrigin = '50% 50%';
  back.el.style.zIndex = 2; front.el.style.zIndex = 1; back.el.style.opacity = 0; back.el.style.display = '';
  await tween(ms, t => { front.el.style.transform = `scale(${lerp(1, zoom, t)})`; back.el.style.opacity = clamp(t * 1.5 - .25, 0, 1); back.el.style.transform = `scale(${lerp(1.12, 1, t)})`; });
  front.el.style.display = 'none'; front.el.style.transform = ''; back.el.style.transform = ''; [front, back] = [back, front]; view = v;
}
async function cut(v) { await front.show(v); front.el.style.display = ''; front.el.style.transform = ''; front.el.style.opacity = 1; view = v; }
async function go(target) {
  if (busy || mode === target) return; busy = true; tip.style.opacity = 0; clearMarks();
  const from = mode;
  try {
    if (from === 'inside') { await fade(1, 350); pano.hide(); }
    if (target === 'exterior') {
      from === 'inside' ? await cut('towers') : await swap('towers', null, 1.25);
      setMode('exterior'); dressTowers();
    } else if (target === 'arrival') {
      from === 'inside' ? await cut('arrival') : await swap('arrival', [.52, .8], 1.8);
      setMode('arrival');
    } else {
      const b = data.views[view]?.towers?.K?.bands?.[apt.level];
      from === 'inside' ? await cut('cutaway') : await swap('cutaway', b ? centre(b) : null, b ? 3.2 : 1.4, 1300);
      setMode('residence'); const pins = data.views.cutaway.pins;
      apt.rooms.forEach((r, i) => addMark('pin', `<span>${String(i + 1).padStart(2, '0')}</span><b>${r.name}</b>`, pins[r.id], () => enter(i)));
    }
    drawLabels(); if (from === 'inside') await fade(0, 450);
  } catch (e) { console.error(e); veil.style.opacity = 0; } finally { busy = false; }
}

/* ------------------------------------------------------------------ inside: 360° rooms */
const pano = (() => {
  const canvas = $('#c'); let renderer, scene, cam, mat, lon = 0, lat = 0, fov = 78, dirty = true, live = false, tex = {}, current = null;
  const P = (p, c) => new THREE.Vector3(p[0] - c[0], p[2] - c[2], -(p[1] - c[1]));          // model metres -> viewer axes
  function init() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(fov, 1, .1, 100);
    mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthTest: false, uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D a, b; uniform float k; varying vec3 d;
        void main(){ vec3 n = normalize(d); vec2 uv = vec2(atan(n.x, -n.z) / 6.2831853 + .5, asin(clamp(n.y, -1., 1.)) / 3.14159265 + .5);
          vec4 c = texture2D(a, uv); if (k > .001) c = mix(c, texture2D(b, uv), k); gl_FragColor = c;
          #include <colorspace_fragment>
        }`,
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat)); size();
  }
  function size() { if (!renderer) return; renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); dirty = true; }
  async function texture(id, t) {
    const key = id + '_' + t; if (tex[key]) return tex[key];
    let img = await load(`${R}pano_${id}_${t}.jpg`); const max = renderer.capabilities.maxTextureSize;
    if (img.width > max) { const c = document.createElement('canvas'); c.width = max; c.height = max / 2; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img = c; }
    const x = new THREE.Texture(img); x.colorSpace = THREE.SRGBColorSpace; x.generateMipmaps = false; x.minFilter = x.magFilter = THREE.LinearFilter; x.wrapS = THREE.RepeatWrapping; x.needsUpdate = true; return tex[key] = x;
  }
  /* which two pictures to blend for the hour, and how far */
  function blend() {
    const m = mix(hour), has = data.panoTimes || ['day', 'night'];
    if (has.includes('dusk')) return m.night > 0 ? ['dusk', 'night', m.night] : ['day', 'dusk', m.dusk];
    return ['day', 'night', clamp(m.night + m.dusk * .38, 0, 1)];
  }
  async function time() {
    if (!current) return; const [ta, tb, k] = blend(), id = current.id;
    const a = await texture(id, ta), b = k > .001 ? await texture(id, tb) : null; if (!current || current.id !== id) return;
    mat.uniforms.a.value = a; if (b) mat.uniforms.b.value = b; mat.uniforms.k.value = b ? k : 0; dirty = true;
  }
  function look(r) { const d = P(r.look, r.cam).normalize(); lon = Math.atan2(d.x, -d.z); lat = clamp(Math.asin(d.y) * .6, -.2, .09); fov = 78; }      // start close to level so walls and columns stand upright
  async function open(r) {
    if (!renderer) init(); const [ta, tb, k] = blend(); await texture(r.id, ta); if (k > .001) await texture(r.id, tb);
    for (const key of Object.keys(tex)) if (!key.startsWith(r.id + '_')) { tex[key].dispose(); delete tex[key]; }
    current = r; look(r); await time(); canvas.style.display = 'block'; if (!live) { live = true; tick(frame); }
    (data.panoTimes || ['day', 'night']).forEach(t => load(`${R}pano_${r.id}_${t}.jpg`).catch(() => {}));
  }
  function hide() { live = false; canvas.style.display = 'none'; current = null; }
  function frame() {
    if (!live) return; tick(frame); if (!dirty) return; dirty = false;
    lat = clamp(lat, -1.1, 1.1); cam.fov = fov; cam.updateProjectionMatrix(); cam.rotation.set(lat, -lon, 0, 'YXZ'); cam.updateMatrixWorld(); renderer.render(scene, cam); drawLabels();
  }
  /* where a point of the model appears on screen from the current room */
  function project(p) { if (!current) return null; const v = P(p, current.cam).project(cam); return v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05 ? null : [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, lon, lat }; canvas.setPointerCapture(e.pointerId); $('#lookHint').classList.remove('show'); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; const s = fov / 78 * .0042; lon = drag.lon - (e.clientX - drag.x) * s; lat = drag.lat + (e.clientY - drag.y) * s; dirty = true; });
  canvas.addEventListener('pointerup', () => { drag = null; }); canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); fov = clamp(fov + e.deltaY * .03, 38, 95); dirty = true; }, { passive: false });
  return { open, hide, time, size, project, zoom: (a, b, ms) => tween(ms, t => { fov = lerp(a, b, t); dirty = true; }), get fov() { return fov; }, get state() { return { lon, lat, fov, room: current && current.id }; } };
})();

async function enter(i) {
  if (busy) return; busy = true; const first = mode !== 'inside', r = apt.rooms[i]; room = i; tip.style.opacity = 0;
  try {
    if (first) { const p = data.views.cutaway.pins[r.id]; front.el.style.transformOrigin = `${p[0] * 100}% ${p[1] * 100}%`; tween(650, t => { front.el.style.transform = `scale(${lerp(1, 2.6, t)})`; }); await fade(1, 600); }
    else { pano.zoom(pano.fov, pano.fov - 22, 380); await fade(1, 360); }
    clearMarks(); await pano.open(r); front.el.style.transform = '';
    if (first) setMode('inside');
    $('#counter b').textContent = String(i + 1).padStart(2, '0'); $('#counter span').textContent = `of ${String(apt.rooms.length).padStart(2, '0')} · Inside ${apt.code}`;
    $('#roomTitle small').textContent = `${apt.tower} · Level ${apt.level}`; $('#roomTitle h1').textContent = r.name; $('#roomTitle p').textContent = `${r.note} · ${r.area} m²`;
    $$('#roomTabs button').forEach((b, k) => b.classList.toggle('on', k === i));
    apt.rooms.forEach((o, k) => { if (k !== i && Math.hypot(o.cam[0] - r.cam[0], o.cam[1] - r.cam[1]) < 30) addMark('hot', o.name, () => pano.project([o.pin[0], o.pin[1], apt.floorZ + 1.1]), () => enter(k)); });
    pano.zoom(96, 78, 900); await fade(0, 520);
  } catch (e) { console.error(e); veil.style.opacity = 0; } finally { busy = false; }
  if (first) { const h = $('#lookHint'); h.classList.add('show'); setTimeout(() => h.classList.remove('show'), 3200); }
}

/* ------------------------------------------------------------------ controls */
function setHour(h) {
  hour = h; const r = $('#timeRange'), o = $('#timeLabel'); o.textContent = fmtHour(h); o.style.left = ((h - r.min) / (r.max - r.min) * 100) + '%';
  front.time(); back.time(); if (mode === 'inside') pano.time(); body.classList.toggle('is-night', mix(h).night > .5);
}
$('#timeRange').addEventListener('input', e => setHour(+e.target.value));
$$('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
$('#closeInside').addEventListener('click', () => go('residence'));
$('#prevRoom').addEventListener('click', () => enter((room + apt.rooms.length - 1) % apt.rooms.length));
$('#nextRoom').addEventListener('click', () => enter((room + 1) % apt.rooms.length));
stage.addEventListener('pointermove', onHover); stage.addEventListener('pointerleave', () => { tip.style.opacity = 0; if (bandEl) { bandEl.remove(); bandEl = null; } });
stage.addEventListener('click', e => { if (mode !== 'exterior' || busy) return; const h = pickBand(e.clientX, e.clientY); if (h && h.k === 'K' && h.l === apt.level) go('residence'); });
addEventListener('resize', () => { front.fit(); back.fit(); pano.size(); drawLabels(); });
addEventListener('keydown', e => {
  if (!$('#modal').hidden) { if (e.key === 'Escape') closeBook(); return; }
  if (mode === 'inside') {
    if (e.key === 'ArrowRight') $('#nextRoom').click(); else if (e.key === 'ArrowLeft') $('#prevRoom').click(); else if (e.key === 'Escape') go('residence');
  } else if (e.key === 'Escape' && mode !== 'exterior') go('exterior');
});

/* booking (demonstration only: nothing leaves the page) */
const modal = $('#modal'), closeBook = () => { modal.hidden = true; };
$$('[data-book]').forEach(b => b.addEventListener('click', () => { modal.hidden = false; $('#bookNote').textContent = 'This is a demonstration. No information is sent or stored.'; }));
$$('[data-close]').forEach(b => b.addEventListener('click', closeBook)); modal.addEventListener('click', e => { if (e.target === modal) closeBook(); });
$('#bookForm').addEventListener('submit', e => { e.preventDefault(); $('#bookNote').textContent = 'Thank you. Your viewing request is noted (demonstration only, nothing was sent).'; setTimeout(closeBook, 2200); });

/* ------------------------------------------------------------------ start */
async function start() {
  const bar = $('#bar'); bar.style.width = '15%';
  [apt, data] = await Promise.all([fetch(A + 'apartment.json').then(r => r.json()), fetch(A + 'views.json').then(r => r.json())]); bar.style.width = '35%';
  front = new Plate(); back = new Plate(); back.el.style.display = 'none';
  $('#sInt').innerHTML = `${apt.interior} <small>m²</small>`; $('#sTer').innerHTML = `${apt.terrace} <small>m²</small>`; $('#sBed').textContent = apt.bedrooms; $('#sCeil').innerHTML = `${apt.height.toFixed(1)} <small>m</small>`;
  apt.rooms.forEach((r, i) => {
    const n = String(i + 1).padStart(2, '0');
    const li = document.createElement('li'); li.innerHTML = `<small>${n}</small>${r.name}`; li.addEventListener('click', () => enter(i)); $('#resRooms').appendChild(li);
    const b = document.createElement('button'); b.innerHTML = `<small>${n}</small>${r.name}`; b.addEventListener('click', () => enter(i)); $('#roomTabs').appendChild(b);
  });
  let done = 0; TIMES.forEach(t => load(still('towers', t)).then(() => { bar.style.width = 35 + ++done * 21 + '%'; }));
  await front.show('towers'); view = 'towers'; bar.style.width = '100%';
  setMode('exterior'); setHour(+$('#timeRange').value); dressTowers(); drawLabels();
  await sleep(250); $('#loader').classList.add('done'); loadView('cutaway').then(() => loadView('arrival')).catch(() => {});
  window.tour = { go, enter, setHour, pano, get mode() { return mode; } };
}
start().catch(e => { console.error(e); $('#loadMsg').textContent = 'Could not load the tour. Please refresh the page.'; });
