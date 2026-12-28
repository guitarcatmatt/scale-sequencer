const T = window.Theory;
const $ = id => document.getElementById(id);

const PRESETS = [
  ['Straight scale', '1', 1],
  ['Groups of 3', '1 2 3', 1],
  ['Groups of 4', '1 2 3 4', 1],
  ['Groups of 5', '1 2 3 4 5', 1],
  ['Groups of 6', '1 2 3 4 5 6', 1],
  ['Skip a note (thirds)', '1 3', 1],
  ['Skip two notes (fourths)', '1 4', 1],
  ['Every other note (triads)', '1 3 5', 1],
  ['Down in threes', '3 2 1', 1],
  ['There and back', '1 2 3 2', 1],
  ['Skip and fill', '1 3 2 4', 1],
];

// The pattern each system starts on: the one with its root on the lowest string.
const ROOT_SHAPE = { caged: 'E', '3nps': '1', berklee: '1' };

const DEFAULTS = {
  root: 'C', scale: 'Major (Ionian)', tuning: 'Standard',
  layout: 'caged', shape: 'E', fret: 7, lowString: 0, highString: 5, range: 'all',
  pattern: '1 2 3 4', shift: 1, direction: 'up', alternate: false,
  tempo: 80, perBeat: 1, loop: false, click: false,
  labels: 'name', lefty: false, arrows: true, edits: [], version: 3,
};

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
}

// Sequences saved by the first version had a checkbox where the range menu is now.
function restore(old) {
  const { startOnRoot, ...rest } = old;
  if (rest.layout && rest.shape === undefined) rest.shape = '';
  if (startOnRoot !== undefined && !rest.range) rest.range = startOnRoot ? 'root' : 'all';
  return { ...DEFAULTS, ...rest, version: DEFAULTS.version };
}

// Sixteenth notes used to be the default, so a rhythm left over from then moves to the new one.
const last = load('ss.state', {});
if (!last.version && last.perBeat === 4) last.perBeat = DEFAULTS.perBeat;
// Switching systems used to land on whichever pattern was nearest, so start afresh from the root one.
if ((last.version || 1) < 3 && ROOT_SHAPE[last.layout] && last.shape !== ROOT_SHAPE[last.layout]) {
  Object.assign(last, { shape: ROOT_SHAPE[last.layout], edits: [] });
}
let state = restore(last);
let saved = load('ss.saved', []);
let view = { fingering: [], notes: [], cells: [], cellOf: [], shapes: [], shape: 0 };
let group = -1; // the group shown on the main fretboard, or -1 for the whole scale

const pretty = s => s.replace(/#/g, '♯').replace(/b/g, '♭');

// ---------- controls ----------
const fill = (el, options) => el.replaceChildren(...options.map(([v, t]) => new Option(t, v)));
fill($('titleRoot'), T.ROOTS.map(r => [r, pretty(r)]));
fill($('titleScale'), Object.keys(T.SCALES).map(s => [s, s]));
fill($('tuning'), Object.keys(T.TUNINGS).map(s => [s, s]));
fill($('preset'), [...PRESETS.map((p, i) => [i, p[0]]), ['', 'Custom']]);

function fillStrings() {
  const open = T.TUNINGS[state.tuning];
  const options = open.map((m, i) => [i, `${open.length - i} (${T.SHARPS[m % 12]})`]);
  fill($('lowString'), options);
  fill($('highString'), options);
}

// Name the movement by interval, with the real starting notes as an example.
function fillShift() {
  const names = [...T.scaleMap(state.root, state.scale).values()].map(n => pretty(n.name));
  const size = names.length;
  const seven = ['2nds', '3rds', '4ths', '5ths', '6ths', '7ths', 'Octaves'];
  fill($('shift'), Array.from({ length: Math.max(7, size) }, (_, i) => {
    const by = i + 1;
    const label = size === 7 ? seven[i] : by === size ? 'Octaves' : `${by} scale note${by > 1 ? 's' : ''}`;
    return [by, `${label} (${[0, 1, 2].map(k => names[(k * by) % size]).join(', ')}…)`];
  }));
}

const SYSTEM_WORDS = { caged: 'Shape', '3nps': 'Pattern', berklee: 'Position' };
const SYSTEM_TITLES = { caged: 'CAGED shapes', '3nps': '3-note-per-string patterns', berklee: 'Berklee positions' };
const isSystem = () => T.SYSTEMS.includes(state.layout);

function shapeName(s) {
  return state.layout === 'caged' ? `${s.id} shape` : `${s.id}, from ${pretty(s.first.name)}`;
}

function syncShapes() {
  for (const o of $('layout').options) {
    const problem = T.systemProblem(o.value, state.scale, state.tuning);
    o.dataset.name ||= o.textContent;
    o.disabled = !!problem;
    o.textContent = problem ? `${o.dataset.name}: ${problem}` : o.dataset.name;
  }
  $('shapeBox').hidden = !isSystem();
  $('fretBox').hidden = isSystem();
  $('allShapes').hidden = !isSystem();
  view.shapes = isSystem() ? T.systemShapes(state.layout, state) : [];
  if (!isSystem()) return;
  const now = T.currentShape(state);
  view.shape = view.shapes.findIndex(s => s.id === now.id && s.min === now.min);
  $('shapeWord').textContent = SYSTEM_WORDS[state.layout];
  fill($('shape'), view.shapes.map((s, i) => [i, `${shapeName(s)}, frets ${s.min}–${s.max}`]));
  $('shape').value = view.shape;
  $('prevShape').disabled = view.shape === 0;
  $('nextShape').disabled = view.shape === view.shapes.length - 1;
  $('shapeHelp').textContent = now.detail;
  $('shapeHelp').hidden = !now.detail;
}

function useShape(i) {
  const s = view.shapes[i];
  if (s) update({ shape: s.id, fret: s.min, edits: [] });
}

function syncControls() {
  fillStrings();
  fillShift();
  document.querySelectorAll('[data-key]').forEach(el => {
    if (el.type === 'checkbox') el.checked = state[el.dataset.key];
    else if (el !== document.activeElement || el.tagName === 'SELECT') el.value = state[el.dataset.key];
  });
}

document.querySelectorAll('[data-key]').forEach(el => {
  el.addEventListener('input', () => {
    const key = el.dataset.key;
    let value = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.type === 'number') value = Number(value);
    if (key === 'tempo' && !(value >= 30 && value <= 260)) return;
    const change = { [key]: value };
    if (key === 'tuning') {
      change.lowString = 0;
      change.highString = T.TUNINGS[value].length - 1;
    }
    if (key === 'layout') change.shape = ROOT_SHAPE[value] || '';
    // Hand-picked notes belong to one fingering, so a new fingering starts clean.
    if (['root', 'scale', 'tuning', 'layout', 'fret', 'lowString', 'highString'].includes(key)) change.edits = [];
    update(change);
  });
});
document.querySelector('[data-key=tempo]').addEventListener('blur', e => { e.target.value = state.tempo; });

$('shape').addEventListener('change', e => useShape(Number(e.target.value)));
$('prevShape').onclick = () => useShape(view.shape - 1);
$('nextShape').onclick = () => useShape(view.shape + 1);
$('preset').addEventListener('change', e => {
  if (e.target.value === '') { $('pattern').focus(); return; }
  const [, pattern, shift] = PRESETS[e.target.value];
  update({ pattern, shift });
});
$('keys').append(...[1, 2, 3, 4, 5, 6, 7, 8, 'Undo', 'Clear'].map(k => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = k;
  b.onclick = () => {
    const now = T.parsePattern(state.pattern) || [];
    const next = k === 'Clear' ? [] : k === 'Undo' ? now.slice(0, -1) : [...now, k];
    update({ pattern: next.join(' ') });
  };
  return b;
}));
const reorder = dir => {
  const p = T.parsePattern(state.pattern);
  if (p) update({ pattern: T.permute(p, dir).join(' ') });
};
$('prevVar').onclick = () => reorder(-1);
$('nextVar').onclick = () => reorder(1);
$('resetEdits').onclick = () => update({ edits: [] });
$('print').onclick = () => window.print();
$('print').hidden = window.self !== window.top; // the shared page runs in a frame, where printing is blocked
$('copy').onclick = async () => {
  const text = `${pretty(state.root)} ${state.scale}\nPattern ${state.pattern}, ${view.cells.length} groups\n${[...$('groups').children].map(li => li.textContent).join(' | ')}\n\n` +
    T.tabText(T.layoutTab(view.notes, state.tuning, state.perBeat, 4, 80));
  let ok = true;
  try { await navigator.clipboard.writeText(text); } catch { ok = false; }
  $('copy').textContent = ok ? 'Copied' : 'Copy was blocked';
  setTimeout(() => { $('copy').textContent = 'Copy tab'; }, 1500);
};

// ---------- links ----------
// Links always point to the public app, since other people can't open a copy on this computer.
// The sequence goes after the #, which browsers don't send to the website.
const PUBLIC_APP = 'https://guitarcatmatt.github.io/scale-sequencer/';

$('copyLink').onclick = async () => {
  const link = `${PUBLIC_APP}#${T.toLink(state)}`;
  let ok = true;
  try { await navigator.clipboard.writeText(link); } catch { ok = false; }
  // If the browser won't copy, show the link so it can be copied by hand.
  $('linkText').hidden = ok;
  $('linkText').value = link;
  if (!ok) $('linkText').select();
  $('copyLink').textContent = ok ? 'Link copied' : 'Copy the link below';
  setTimeout(() => { $('copyLink').textContent = 'Copy link'; }, 2000);
};

let mine = null; // what was on screen before a link was opened

// Take the sequence out of the address, if there is one. It is then an ordinary sequence, so
// changes made to it survive a reload.
function openLink(hadOwn) {
  if (!/[#&]seq=/.test(location.hash)) return;
  const linked = T.fromLink(location.hash);
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* leave it */ }
  // After several links in a row, Back to mine still means the player's own.
  const before = $('linkNote').hidden || !mine ? state : mine;
  if (linked) update({ ...linked, version: DEFAULTS.version });
  if (linked) mine = hadOwn ? before : null;
  $('linkNote').hidden = !!linked && !hadOwn;
  $('linkNote').firstElementChild.textContent = linked
    ? 'This sequence came from a link.'
    : 'That link is incomplete or damaged, so it couldn’t be opened. Try copying the whole link again.';
  $('linkBack').hidden = !linked || !mine;
}
$('linkBack').onclick = () => {
  update(mine);
  $('linkNote').hidden = true;
};
window.addEventListener('hashchange', () => openLink(true));

// ---------- saved sequences ----------
// Every sequence is kept in this browser. On the shared web page it is also kept in the
// viewer's own private storage, so the list follows them between devices.
// `synced`: the account has it. `gone`: deleted here, but the account hasn't been told yet.
let cloud = null;
const sending = new Set();

saved = saved.map((item, i) => ({ id: newId(), at: i, ...item }));
store('ss.saved', saved);

function newId() {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
function keepSaved() {
  saved.sort((a, b) => a.at - b.at);
  store('ss.saved', saved);
  renderSaved();
}
function renderSaved() {
  $('saved').replaceChildren(...saved.filter(item => !item.gone).map(item => {
    const li = document.createElement('li');
    const open = document.createElement('button');
    open.type = 'button';
    open.textContent = item.name;
    open.onclick = () => update(restore(item.state));
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = 'Delete';
    del.setAttribute('aria-label', `Delete ${item.name}`);
    del.onclick = () => {
      const now = saved.find(s => s.id === item.id);
      if (!now) return;
      // An item still on its way to the account has to be deleted there too.
      if (now.synced || sending.has(now.id)) now.gone = true;
      else saved = saved.filter(s => s !== now);
      keepSaved();
      sendSaved();
    };
    li.append(open, del);
    return li;
  }));
}
$('save').onclick = () => {
  const name = $('saveName').value.trim() || `${state.root} ${state.scale}, ${state.pattern}`;
  saved.push({ id: newId(), at: Date.now(), name, state: structuredClone(state) });
  $('saveName').value = '';
  keepSaved();
  sendSaved();
};

function syncNote(text) {
  $('syncNote').hidden = !text;
  $('syncNote').textContent = text;
}
const NOTE = {
  on: 'Saved to your Claude account, so they show up on your other devices.',
  local: 'Saved on this device only.',
  waiting: 'Can’t reach your account right now. Changes are kept on this device and sync when it’s back.',
};

// Send whatever the account doesn't have yet. One write at a time per sequence.
async function sendSaved() {
  if (!cloud) return;
  await Promise.all(saved.filter(s => (s.gone || !s.synced) && !sending.has(s.id)).map(async item => {
    const { id, gone } = item;
    sending.add(id);
    let ok = false;
    try {
      if (gone) await cloud.doc(id).delete();
      else await cloud.doc(id).set({ name: item.name, state: item.state, at: item.at });
      ok = true;
    } catch (e) {
      // People with view-only access can't store anything.
      syncNote(e?.code === 'invalid_argument' ? NOTE.local : NOTE.waiting);
    }
    sending.delete(id);
    if (!ok) return;
    syncNote(NOTE.on);
    const now = saved.find(s => s.id === id);
    if (!now) return;
    if (gone) saved = saved.filter(s => s !== now);
    else now.synced = true;
    keepSaved();
    if (now.gone && !gone) sendSaved(); // deleted while it was being saved
  }));
}

// The account's list replaces this one, apart from changes made here that it hasn't heard about.
function receiveSaved(snap) {
  if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
  const mine = new Map(saved.map(s => [s.id, s]));
  const theirs = snap.docs.map(d => ({ ...d.data(), id: d.id, synced: true })).filter(s => s.name && s.state);
  const ids = new Set(theirs.map(s => s.id));
  saved = [
    ...theirs.map(s => (mine.get(s.id)?.gone ? { ...s, gone: true } : s)),
    ...saved.filter(s => !ids.has(s.id) && !s.synced && (!s.gone || sending.has(s.id))),
  ];
  keepSaved();
  syncNote(NOTE.on);
  sendSaved();
}

async function connectSaved() {
  if (!window.claude?.use) return; // opened from a folder: this browser only
  const slow = setTimeout(() => syncNote(NOTE.waiting), 10000);
  const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]).catch(() => []);
  const id = db && await user?.id();
  if (!id) {
    clearTimeout(slow);
    syncNote(NOTE.local);
    return;
  }
  cloud = db.collection(`data/users/${id}/lists/sequences`);
  cloud.onSnapshot(snap => {
    if (!snap.metadata.fromCache) clearTimeout(slow);
    receiveSaved(snap);
  }, () => {
    clearTimeout(slow);
    cloud = null;
    syncNote(NOTE.waiting);
  });
}
window.addEventListener('online', sendSaved);

// ---------- drawing ----------
const SVG = 'http://www.w3.org/2000/svg';
function el(name, attrs = {}, parent, text) {
  const node = document.createElementNS(SVG, name);
  for (const k in attrs) node.setAttribute(k, attrs[k]);
  if (text !== undefined) node.textContent = text;
  if (parent) parent.append(node);
  return node;
}

function dot(parent, x, y, r, label, isRoot, cls = '') {
  const g = el('g', { class: `dot ${cls}` }, parent);
  if (isRoot) el('rect', { x: x - r, y: y - r, width: r * 2, height: r * 2, rx: 2 }, g);
  else el('circle', { cx: x, cy: y, r }, g);
  el('text', { x, y: y + 4 }, g, label);
  return g;
}

function drawNeck() {
  const open = T.TUNINGS[state.tuning];
  const map = T.scaleMap(state.root, state.scale);
  const used = new Map(view.fingering.map(n => [`${n.string}:${n.fret}`, n]));
  const inGroup = new Set((view.cells[group] || []).map(i => `${view.fingering[i].string}:${view.fingering[i].fret}`));
  const frets = Math.min(T.MAX_FRET, Math.max(15, ...view.fingering.map(n => n.fret + 1)));
  const FW = 56, SH = 30, left = 44, top = 18;
  const W = left + frets * FW + 8, H = top * 2 + (open.length - 1) * SH + 20;
  const flip = x => (state.lefty ? W - x : x);
  const y = s => top + (open.length - 1 - s) * SH;
  const mid = f => (f === 0 ? left / 2 : left + (f - 0.5) * FW);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Fretboard with the notes of the scale' });
  const bottom = y(0);

  for (const f of [3, 5, 7, 9, 12, 15, 17, 19, 21, 24]) {
    if (f > frets) break;
    const c = (top + bottom) / 2;
    for (const cy of f % 12 ? [c] : [c - SH, c + SH]) el('circle', { cx: flip(mid(f)), cy, r: 6, class: 'inlay' }, svg);
  }
  for (let f = 0; f <= frets; f++) {
    const x = flip(left + f * FW);
    el('line', { x1: x, x2: x, y1: top, y2: bottom, class: f ? 'fretline' : 'nut' }, svg);
    el('text', { x: flip(mid(f)), y: H - 4, class: 'num' }, svg, f);
  }
  open.forEach((m, s) => el('line', {
    x1: flip(left), x2: flip(left + frets * FW), y1: y(s), y2: y(s),
    class: 'string', 'stroke-width': 1 + (open.length - 1 - s) * 0.35,
  }, svg));

  open.forEach((m, s) => {
    for (let f = 0; f <= frets; f++) {
      const key = `${s}:${f}`;
      const x = flip(mid(f));
      const width = f ? FW : left;
      const hit = el('rect', { x: x - width / 2, y: y(s) - SH / 2, width, height: SH, class: 'hit' }, svg);
      hit.addEventListener('click', () => toggleNote(key));
      const note = used.get(key);
      if (!note && !map.has(T.mod(m + f, 12))) continue;
      const info = note || T.describe(m + f, state.root, map);
      const g = dot(svg, x, y(s), 12, pretty(info[state.labels]), info.degree === '1',
        !note ? 'ghost' : inGroup.size && !inGroup.has(key) ? 'rest' : '');
      g.dataset.note = key;
    }
  });
  $('neck').replaceChildren(svg);
}

// Show one group on the main fretboard; -1 shows the whole scale.
function showGroup(index) {
  group = index >= 0 && index < view.cells.length ? index : -1;
  const cell = view.cells[group];
  $('wholeScale').setAttribute('aria-pressed', !cell);
  $('playGroup').hidden = !cell;
  $('prevGroup').disabled = $('nextGroup').disabled = !view.cells.length;
  $('groupName').textContent = cell
    ? `${group + 1} of ${view.cells.length}: ${cell.map(i => pretty(view.fingering[i][state.labels])).join(' ')}`
    : '';
  document.querySelectorAll('#cells .cell').forEach((c, i) => c.setAttribute('aria-current', i === group));
  drawNeck();
  if (!view.fingering.length) return;
  // On a narrow screen, bring the group (or the whole shape) into view.
  const neck = $('neck');
  const box = neck.getBoundingClientRect();
  const xs = (cell ? cell.map(i => view.fingering[i]) : view.fingering).map(n => {
    const r = neck.querySelector(`[data-note="${n.string}:${n.fret}"]`).getBoundingClientRect();
    return r.left + r.width / 2;
  });
  if (Math.min(...xs) > box.left + 12 && Math.max(...xs) < box.right - 12) return;
  neck.scrollLeft += (Math.min(...xs) + Math.max(...xs)) / 2 - (box.left + box.width / 2);
}

function stepGroup(by) {
  const count = view.cells.length;
  if (!count) return;
  stop();
  showGroup(group < 0 ? (by > 0 ? 0 : count - 1) : T.mod(group + by, count));
}

function playGroup() {
  stop();
  const at = view.cellOf.indexOf(group);
  if (at >= 0) start(at, at + view.cells[group].length, false);
}

function toggleNote(key) {
  const edits = new Set(state.edits);
  edits.has(key) ? edits.delete(key) : edits.add(key);
  update({ edits: [...edits] });
}

// The whole sequence as a line: left to right is playing order, up is higher in the scale.
function drawContour() {
  const box = $('contour');
  const steps = view.cells.flat();
  $('contourBox').hidden = !steps.length;
  if (!steps.length) return;
  const low = Math.min(...steps), high = Math.max(...steps);
  const left = 30, SH = Math.max(7, Math.min(14, 150 / Math.max(1, high - low))), top = 12;
  const W = Math.max(box.clientWidth, left + steps.length * 11 + 12);
  const gap = Math.min(28, (W - left - 12) / steps.length);
  const H = top * 2 + (high - low) * SH;
  const x = i => left + (i + 0.5) * gap;
  const y = step => top + (high - step) * SH;
  const right = left + steps.length * gap;
  const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Contour of the sequence' });
  for (let s = low; s <= high; s++) {
    const isRoot = view.fingering[s].degree === '1';
    el('line', { x1: left, x2: right, y1: y(s), y2: y(s), class: isRoot ? 'root-line' : 'step-line' }, svg);
    if (isRoot) el('text', { x: 4, y: y(s) + 4, class: 'root-name' }, svg, pretty(view.fingering[s][state.labels]));
  }
  let at = 0;
  for (const cell of [...view.cells, []]) {
    el('line', { x1: left + at * gap, x2: left + at * gap, y1: top - 6, y2: H - top + 6, class: 'group-line' }, svg);
    at += cell.length;
  }
  el('polyline', { points: steps.map((s, i) => `${x(i)},${y(s)}`).join(' '), class: 'line' }, svg);
  steps.forEach((s, i) => { el('circle', { cx: x(i), cy: y(s), r: 4, class: 'point' }, svg).dataset.point = i; });
  box.replaceChildren(svg);
}

// The small contour beside the number sequence: a few groups at a time, the first one bold.
// While playing it turns the page to keep up.
let miniFrom = 0, miniSize = 1;
function drawMini(from = 0) {
  const cells = view.cells;
  $('mini').hidden = !cells.length;
  if (!cells.length) return;
  miniSize = Math.max(1, Math.min(4, Math.floor(24 / cells[0].length)));
  miniFrom = Math.floor(from / miniSize) * miniSize;
  const shown = cells.slice(miniFrom, miniFrom + miniSize);
  const steps = shown.flat();
  const low = Math.min(...steps), high = Math.max(...steps);
  const W = 260, H = 100, pad = 9;
  // Always leave room for a full page, so the last few groups keep the same spacing.
  const gap = (W - pad * 2) / Math.max(1, miniSize * cells[0].length - 1);
  const x = i => pad + i * gap;
  const y = s => (high === low ? H / 2 : pad + (high - s) * (H - pad * 2) / (high - low));
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Contour of the groups named above' });
  for (let s = low; s <= high; s++) {
    if (view.fingering[s].degree === '1') el('line', { x1: 0, x2: W, y1: y(s), y2: y(s), class: 'root-line' }, svg);
  }
  const points = steps.map((s, i) => `${x(i)},${y(s)}`);
  el('polyline', { points: points.join(' '), class: 'line' }, svg);
  if (miniFrom === 0) el('polyline', { points: points.slice(0, shown[0].length).join(' '), class: 'line strong' }, svg);
  const offset = cells.slice(0, miniFrom).flat().length;
  steps.forEach((s, i) => {
    el('circle', { cx: x(i), cy: y(s), r: steps.length > 24 ? 2.5 : 4, class: 'point' }, svg).dataset.point = offset + i;
  });
  $('miniGraph').replaceChildren(svg);
  const end = miniFrom + shown.length;
  $('miniName').textContent = `Contour, ${shown.length > 1 ? `groups ${miniFrom + 1}–${end}` : `group ${end}`} of ${cells.length}`;
}

function drawMatches() {
  const pattern = T.parsePattern(state.pattern);
  // Reversing every other group breaks the loop, so there is nothing to match.
  const show = pattern && pattern.length > 1 && !state.alternate && view.cells.length > 0;
  $('matchBox').hidden = !show;
  if (!show) return;
  const all = T.sameMovement(pattern, state.shift);
  const now = T.normalize(pattern).join(' ');
  const size = pattern.length;
  const loop = [0, 1, 2, 3].flatMap(g => all[0].map(n => n + g * state.shift));
  const low = Math.min(...loop), high = Math.max(...loop);
  const down = state.direction === 'down';
  const x = i => 8 + i * 144 / (loop.length - 1);
  const y = n => 10 + (down ? n - low : high - n) * 60 / Math.max(1, high - low);
  const seen = new Set();
  $('matches').replaceChildren(...all.flatMap((cell, k) => {
    const text = cell.join(' ');
    if (seen.has(text)) return [];
    seen.add(text);
    const svg = el('svg', { viewBox: '0 0 160 80', 'aria-hidden': 'true' });
    const points = loop.map((n, i) => `${x(i)},${y(n)}`);
    el('polyline', { points: points.join(' '), class: 'line' }, svg);
    el('polyline', { points: points.slice(k, k + size).join(' '), class: 'line strong' }, svg);
    loop.forEach((n, i) => el('circle', {
      cx: x(i), cy: y(n), r: i >= k && i < k + size ? 5 : 3, class: i >= k && i < k + size ? 'point' : 'point quiet',
    }, svg));
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cell match';
    button.setAttribute('aria-current', text === now);
    const name = document.createElement('b');
    name.textContent = text;
    const top = Math.max(...cell) + 1;
    const played = document.createElement('div');
    played.textContent = down ? `Played as ${cell.map(n => top - n).join(' ')}` : '';
    button.append(name, played, svg);
    button.style.whiteSpace = 'normal';
    button.onclick = () => {
      update({ pattern: text });
      $('matches').querySelector('[aria-current=true]')?.focus();
      if (view.cells.length) start(0, view.cells.slice(0, 3).flat().length, false);
    };
    return [button];
  }));
}

// ---------- standard notation ----------
const SP = 8; // distance between two staff lines

// Signs are drawn rather than typed, because many phones have no font with a clef in it.
// They are drawn around (0, 0): the line a clef is named after, or the middle of an accidental.
function drawClef(parent, x, y, bass) {
  const g = el('g', { transform: `translate(${x} ${y})` }, parent);
  if (bass) {
    el('circle', { cx: 2.6, cy: 0, r: 2.8 }, g);
    el('path', { d: 'M0.4 -1C0.4 -6 4 -8.2 8 -8.2C13.5 -8.2 16.2 -4.6 16.2 0.6C16.2 9 9 15 0.4 19.4C7.5 14 12 8.5 12 0.8C12 -4 10.8 -7 7.4 -7C4.4 -7 2.2 -5 2 -1.6Z' }, g);
    for (const cy of [-4, 4]) el('circle', { cx: 20, cy, r: 1.6 }, g);
    return;
  }
  el('path', { d: 'M9 3.2C5.5 0.5 7 -5.4 11.6 -5.6C16.4 -5.8 18.8 -2.4 18.6 1.2C18.4 5.6 15 8 10.8 8C4.4 8 0.6 3.6 0.8 -2.4C1 -10 7 -14.4 11 -19C14.4 -23 15.4 -27 14.8 -31C14.4 -34.2 13 -35.6 11.8 -34.6C9.2 -32.4 8 -28 8.8 -23L13.4 13.6C14 18.6 11.4 21 8.4 20.6C6.4 20.4 5 19 5.2 17', class: 'thin', 'stroke-width': 1.4 }, g);
  el('path', { d: 'M10.8 8C4.4 8 0.6 3.6 0.8 -2.4C1 -10 7 -14.4 11 -19C14.4 -23 15.4 -27 14.8 -31C14.6 -27.6 13 -24.6 10 -21.4C6 -17 -1.4 -11 -1.4 -2.6C-1.4 4.6 4 9.4 10.8 8Z' }, g);
  el('path', { d: 'M9 3.2C5.5 0.5 7 -5.4 11.6 -5.6C16.4 -5.8 18.8 -2.4 18.6 1.2C17.4 -1.6 15 -3.4 12 -3.2C8.4 -3 7.4 0.4 9 3.2Z' }, g);
  el('circle', { cx: 7.4, cy: 17.4, r: 2.5 }, g);
}

function drawSign(parent, x, y, sign) {
  const g = el('g', { transform: `translate(${x} ${y})` }, parent);
  const thin = d => el('path', { d, class: 'thin' }, g);
  const thick = d => el('path', { d, class: 'thick' }, g);
  const flat = 'M-2.6 -13V4.6C0.6 2.6 3 0.6 3 -1.6C3 -4 -0.4 -4 -2.6 -1';
  if (sign === 1) { thin('M-1.4 -10V11M1.7 -11V10'); thick('M-3.2 -3L3.4 -5M-3.2 5L3.4 3'); }
  if (sign === 0) { thin('M-2.2 -11V5M2.2 -5V11'); thick('M-2 -3.6L2 -4.8M-2 4.8L2 3.6'); }
  if (sign === -1) thin(flat);
  if (sign === -2) { thin(flat); el('path', { d: flat, class: 'thin', transform: 'translate(-6 0)' }, g); }
  if (sign === 2) thick('M-2.6 -2.6L2.6 2.6M-2.6 2.6L2.6 -2.6');
}

// How far the tab moves right to leave room for the clef, key signature and 4/4.
const staffIndent = signature => 32 + Math.abs(signature) * 7;

// One line of music, spaced so that every note sits above its number in the tab below.
function drawStaff(sys, places, signature, cw) {
  const bass = Math.max(...T.TUNINGS[state.tuning]) < 50;
  const topStep = bass ? 26 : 38; // the letter on the top line
  const per = state.perBeat, perBar = per * 4, barChars = perBar * 3 + 2;
  const indent = staffIndent(signature);
  const count = sys.to - sys.from;
  const x = i => indent + (4.75 + (i - sys.from) * 3 + 2 * Math.floor((i - sys.from) / perBar)) * cw;
  const y = step => (topStep - step) * SP / 2;
  const mid = 2 * SP;
  const bars = Math.ceil(count / perBar);
  const barX = k => indent + (k * perBar >= count
    ? 3 + (bars - 1) * barChars + 1 + (count - (bars - 1) * perBar) * 3 + 0.5
    : 3 + k * barChars - 0.5) * cw;
  const end = barX(bars);

  let min = -20, max = 4 * SP + 16;
  const reach = v => { min = Math.min(min, v - 4); max = Math.max(max, v + 4); };
  const svg = el('svg', { class: 'staff', role: 'img', 'aria-label': 'Standard notation' });
  for (let l = 0; l < 5; l++) el('line', { x1: 0, x2: end, y1: l * SP, y2: l * SP, class: 'staff-line' }, svg);
  for (let k = 1; k <= bars; k++) el('path', { d: `M${barX(k)} 0V${4 * SP}`, class: 'thin' }, svg);

  drawClef(svg, 4, bass ? SP : 3 * SP, bass);
  const spots = signature > 0 ? [38, 35, 39, 36, 33, 37, 34] : [34, 37, 33, 36, 32, 35, 31];
  spots.slice(0, Math.abs(signature)).forEach((step, i) =>
    drawSign(svg, 33 + i * 7, y(bass ? step - 14 : step), Math.sign(signature)));
  if (sys.from === 0) {
    const tx = 38 + Math.abs(signature) * 7;
    el('text', { x: tx, y: 2 * SP - 1, class: 'time' }, svg, 4);
    el('text', { x: tx, y: 4 * SP - 1, class: 'time' }, svg, 4);
  }

  for (let from = sys.from; from < sys.to; from += per) {
    const beat = [];
    for (let i = from; i < Math.min(from + per, sys.to); i++) beat.push({ i, x: x(i), y: y(places[i].step), ...places[i] });
    const highest = Math.min(...beat.map(n => n.y)), lowest = Math.max(...beat.map(n => n.y));
    const up = lowest - mid > mid - highest;
    const dir = up ? -1 : 1;
    const stemX = n => n.x + (up ? 4.6 : -4.6);
    const last = beat[beat.length - 1];
    // The beam follows the line of the notes, but never leans by more than one space.
    const width = last.x - beat[0].x;
    const lean = Math.max(-SP, Math.min(SP, (last.y - beat[0].y) / 2));
    const slope = width ? lean / width : 0;
    // Push the beam out until every stem is long enough and reaches the middle line.
    const need = beat.map(n => {
      const tip = n.y + dir * 3.25 * SP;
      return (up ? Math.min(tip, mid) : Math.max(tip, mid)) - slope * (n.x - beat[0].x);
    });
    const base = up ? Math.min(...need) : Math.max(...need);
    const beamY = n => base + slope * (n.x - beat[0].x);

    for (const n of beat) {
      const g = el('g', {}, svg);
      g.dataset.staff = n.i;
      for (let s = topStep + 2; s <= n.step; s += 2) el('line', { x1: n.x - 8, x2: n.x + 8, y1: y(s), y2: y(s), class: 'staff-line' }, g);
      for (let s = topStep - 10; s >= n.step; s -= 2) el('line', { x1: n.x - 8, x2: n.x + 8, y1: y(s), y2: y(s), class: 'staff-line' }, g);
      el('ellipse', { cx: n.x, cy: n.y, rx: 5.2, ry: 3.7, transform: `rotate(-20 ${n.x} ${n.y})` }, g);
      el('path', { d: `M${stemX(n)} ${n.y}V${beamY(n)}`, class: 'thin' }, g);
      if (n.sign !== null) drawSign(g, n.x - 11, n.y, n.sign);
      reach(n.y);
      reach(beamY(n));
    }
    const beams = per === 1 ? 0 : per < 4 ? 1 : 2;
    for (let b = 0; b < beams; b++) {
      const off = -dir * b * 6;
      const a = stemX(beat[0]), ay = beamY(beat[0]) + off;
      if (beat.length === 1) {
        // A note left over on its own gets flags.
        el('path', { d: `M${a} ${ay}q1 ${-dir * 5} 5 ${-dir * 8}q3 ${-dir * 3} 1 ${-dir * 8}`, class: 'thin' }, svg);
        continue;
      }
      const z = stemX(last), zy = beamY(last) + off, h = -dir * 4;
      el('path', { d: `M${a - 0.6} ${ay}L${z + 0.6} ${zy}V${zy + h}L${a - 0.6} ${ay + h}Z` }, svg);
    }
    if (per % 3 === 0) {
      const ty = (beamY(beat[0]) + beamY(last)) / 2 + (up ? -5 : 13);
      el('text', { x: (stemX(beat[0]) + stemX(last)) / 2, y: ty, class: 'tuplet' }, svg, per);
      reach(ty + (up ? -10 : 0));
    }
  }
  const W = Math.ceil(end + 1), H = Math.ceil(max - min);
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.setAttribute('viewBox', `0 ${min} ${W} ${H}`);
  return svg;
}

function drawTab() {
  const box = $('tab');
  const probe = document.createElement('pre');
  probe.textContent = '0'.repeat(50);
  box.replaceChildren(probe);
  const cw = probe.getBoundingClientRect().width / 50;
  const signature = T.keySignature(state.root, state.scale);
  const places = T.staffNotes(view.notes, signature, state.perBeat * 4);
  const indent = staffIndent(signature);
  const chars = Math.floor((box.clientWidth - indent) / cw);
  const systems = T.layoutTab(view.notes, state.tuning, state.perBeat, 4, chars);
  box.replaceChildren(...systems.map(sys => {
    const line = document.createElement('div');
    line.className = 'system';
    const pre = document.createElement('pre');
    pre.style.paddingLeft = `${indent}px`;
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = sys.count.map(c => c.t).join('') + '\n';
    pre.append(count);
    for (const row of sys.rows) {
      for (const c of row) {
        if (c.i === undefined) { pre.append(c.t); continue; }
        const digits = c.t.replace(/-/g, '');
        const span = document.createElement('span');
        span.className = 'n';
        span.dataset.i = c.i;
        span.textContent = digits;
        pre.append(span, c.t.slice(digits.length));
      }
      pre.append('\n');
    }
    line.append(drawStaff(sys, places, signature, cw), pre);
    return line;
  }));
}

// A curved arrow from one dot to the next. It tries several curves and keeps the one that
// stays clearest of the other dots and of the arrows already drawn.
function arrow(svg, a, b, r, dots, drawn, height) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (!d) return;
  const others = dots.filter(p => Math.hypot(p.x - a.x, p.y - a.y) > 1 && Math.hypot(p.x - b.x, p.y - b.y) > 1);
  const base = Math.min(9, d * 0.2);
  let best = null;
  for (const bow of [base, -base, 16, -16, 24, -24, 32, -32, 42, -42]) {
    const c = { x: (a.x + b.x) / 2 + dy / d * bow, y: (a.y + b.y) / 2 - dx / d * bow };
    const curve = [];
    for (let t = 0.1; t < 0.95; t += 0.05) {
      const u = 1 - t;
      curve.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y });
    }
    const near = (list, gap) => curve.filter(p => list.some(q => Math.hypot(p.x - q.x, p.y - q.y) < gap)).length;
    const outside = curve.filter(p => p.y < 2 || p.y > height - 18 || p.x < 1 || p.x > 159).length;
    const score = near(others, r + 2) * 10 + outside * 10 + near(drawn, 3) * 3 + Math.abs(bow) * 0.25;
    if (!best || score < best.score) best = { score, c, curve };
  }
  const c = best.c;
  drawn.push(...best.curve);
  const toward = (p, q, by) => {
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    return { x: p.x + (q.x - p.x) / l * by, y: p.y + (q.y - p.y) / l * by };
  };
  const from = toward(a, c, r + 1), tip = toward(b, c, r + 1), neck = toward(b, c, r + 6);
  const side = { x: (neck.y - tip.y) / 5 * 3, y: (tip.x - neck.x) / 5 * 3 };
  el('path', { d: `M${from.x} ${from.y}Q${c.x} ${c.y} ${neck.x} ${neck.y}`, class: 'arrow' }, svg);
  el('path', {
    d: `M${tip.x} ${tip.y}L${neck.x + side.x} ${neck.y + side.y}L${neck.x - side.x} ${neck.y - side.y}Z`,
    class: 'arrowhead',
  }, svg);
}

function miniNeck(notes, arrows = false) {
  const open = T.TUNINGS[state.tuning];
  const lowest = Math.min(...notes.map(n => n.fret));
  const highest = Math.max(...notes.map(n => n.fret));
  const from = Math.max(0, Math.min(lowest, T.MAX_FRET - 3));
  const span = Math.max(4, highest - from + 1);
  const FW = 144 / span, SH = arrows ? 26 : 19, left = 8, top = arrows ? 18 : 12, r = arrows ? 8 : 9;
  const W = 160, bottom = top + (open.length - 1) * SH, H = bottom + 28;
  const flip = x => (state.lefty ? W - x : x);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
  for (let f = 0; f <= span; f++) {
    const x = flip(left + f * FW);
    el('line', { x1: x, x2: x, y1: top, y2: bottom, class: 'fretline' }, svg);
    if (f < span) el('text', { x: flip(left + (f + 0.5) * FW), y: H - 5, class: 'num' }, svg, from + f);
  }
  open.forEach((m, s) => {
    const y = top + (open.length - 1 - s) * SH;
    el('line', { x1: left, x2: W - left, y1: y, y2: y, class: 'string' }, svg);
  });
  const at = n => ({ x: flip(left + (n.fret - from + 0.5) * FW), y: top + (open.length - 1 - n.string) * SH });
  if (arrows) {
    const spots = [...new Set(notes)].map(at);
    const drawn = [];
    notes.slice(1).forEach((n, i) => arrow(svg, at(notes[i]), at(n), r, spots, drawn, H));
  }
  for (const n of new Set(notes)) {
    dot(svg, at(n).x, at(n).y, r, pretty(n[state.labels]), n.degree === '1')
      .dataset.note = `${n.string}:${n.fret}`;
  }
  return svg;
}

// One diagram for each shape in the chosen system, at its lowest place on the neck.
function drawShapes() {
  const map = T.scaleMap(state.root, state.scale);
  const seen = new Set();
  const lowest = view.shapes.map((s, i) => [s, i]).filter(([s]) => !seen.has(s.id) && seen.add(s.id));
  $('allTitle').textContent = isSystem() ? `All ${lowest.length} ${SYSTEM_TITLES[state.layout]}` : '';
  const strip = $('shapes');
  const scrolled = strip.scrollLeft;
  strip.replaceChildren(...lowest.map(([s, i]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cell';
    button.setAttribute('aria-current', view.shapes[view.shape].id === s.id);
    button.append(shapeName(s), miniNeck(s.notes.map(n => ({ ...n, ...T.describe(n.midi, state.root, map) }))));
    button.onclick = () => useShape(i);
    return button;
  }));
  // Keep the strip where it was, moving only if the shape in use would be out of sight.
  strip.scrollLeft = scrolled;
  const now = strip.querySelector('[aria-current=true]');
  if (!now) return;
  const a = strip.getBoundingClientRect(), b = now.getBoundingClientRect();
  if (b.left < a.left || b.right > a.right) strip.scrollLeft += (b.left + b.right - a.left - a.right) / 2;
}

function drawCells() {
  $('cells').replaceChildren(...view.cells.map((cell, ci) => {
    const notes = cell.map(i => view.fingering[i]);
    const svg = miniNeck(notes, state.arrows);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cell';
    button.dataset.cell = ci;
    button.append(`${ci + 1}. ${notes.map(n => pretty(n[state.labels])).join(' ')}`, svg);
    button.style.whiteSpace = 'normal';
    button.onclick = () => { stop(); showGroup(ci); playGroup(); };
    return button;
  }));
}

function update(change = {}) {
  if (Object.keys(change).some(k => !['loop', 'click', 'tempo'].includes(k))) stop();
  state = { ...state, ...change };
  $('linkText').hidden = true;
  const problem = T.systemProblem(state.layout, state.scale, state.tuning);
  $('layoutNote').hidden = !problem;
  if (problem) {
    $('layoutNote').textContent = `Switched to One position. ${{ caged: 'CAGED', '3nps': '3NPS', berklee: 'The Berklee system' }[state.layout]} ${
      problem === 'needs standard tuning' ? 'needs standard tuning intervals.' : 'has no shapes for this scale.'}`;
    state.layout = 'position';
  }
  // Hold on to the shape in use, so changing key or scale doesn't jump to another one.
  if (isSystem()) state.shape = T.currentShape(state).id;
  store('ss.state', state);
  syncControls();
  syncShapes();
  $('fretOut').textContent = state.fret === 0 ? 'open' : state.fret;
  const preset = PRESETS.findIndex(p => p[1] === state.pattern.trim() && p[2] === state.shift);
  $('preset').value = preset < 0 ? '' : preset;

  const pattern = T.parsePattern(state.pattern);
  const built = T.buildFingering(state);
  view.fingering = built.notes;
  view.cells = pattern ? T.buildCells(built.notes.length, pattern, state.shift, state.direction, state.alternate, built.start) : [];
  view.notes = view.cells.flat().map(i => view.fingering[i]);
  view.cellOf = view.cells.flatMap((c, i) => c.map(() => i));

  const help = $('patternHelp');
  help.classList.toggle('bad', !pattern);
  help.textContent = pattern
    ? '1 is the note each group starts on, 2 is the next scale note, and so on.'
    : 'Tap numbers above, or type up to 32 numbers from 1 to 24 with spaces between them, such as 1 3 2 4.';

  const summary = [];
  if (pattern && !view.cells.length) summary.push(`This pattern needs ${Math.max(...pattern)} notes, but the fingering has only ${built.notes.length}. Use more strings or a shorter pattern.`);
  if (built.short) summary.push(`This fingering doesn’t cover the full ${state.range === '1' ? 'octave' : '2 octaves'} from its lowest root. Try another starting fret or more strings.`);
  if (built.truncated) summary.push('This fingering runs off the neck, so some strings are left out. Try another starting fret or fingering.');
  $('summary').textContent = summary.join(' ');
  $('summary').hidden = !summary.length;
  $('title').setAttribute('aria-label', `${pretty(state.root)} ${state.scale}`);
  $('groupsLabel').textContent = state.labels === 'name' ? 'Note names in each group' : 'Intervals in each group';
  $('groups').replaceChildren(...view.cells.map(cell => {
    const li = document.createElement('li');
    li.textContent = cell.map(i => pretty(view.fingering[i][state.labels])).join(' ');
    return li;
  }));
  $('resetEdits').hidden = !state.edits.length;
  $('copyLink').disabled = !pattern;
  $('play').disabled = $('copy').disabled = !view.notes.length;

  drawMini();
  drawContour();
  drawMatches();
  drawTab();
  drawCells();
  drawShapes();
  showGroup(group);
}

// ---------- sound ----------
let audio, playing = null;
const plucks = new Map();

// Karplus-Strong: a burst of noise through a decaying delay sounds like a plucked string.
function pluck(midi) {
  if (plucks.has(midi)) return plucks.get(midi);
  const rate = audio.sampleRate;
  const period = Math.round(rate / (440 * 2 ** ((midi - 69) / 12)));
  const buffer = audio.createBuffer(1, rate * 1.5, rate);
  const d = buffer.getChannelData(0);
  for (let i = 0; i < period; i++) d[i] = Math.random() * 2 - 1;
  for (let i = period; i < d.length; i++) d[i] = 0.498 * (d[i - period] + d[Math.max(0, i - period - 1)]);
  plucks.set(midi, buffer);
  return buffer;
}

function sound(midi, when, length) {
  const src = audio.createBufferSource();
  const gain = audio.createGain();
  src.buffer = pluck(midi);
  gain.gain.setValueAtTime(0.5, when);
  gain.gain.setTargetAtTime(0, when + length, 0.03);
  src.connect(gain).connect(audio.destination);
  src.start(when);
  src.stop(when + length + 0.3);
  return src;
}

function tick(when, accent) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = accent ? 1600 : 1100;
  gain.gain.setValueAtTime(0.15, when);
  gain.gain.exponentialRampToValueAtTime(0.001, when + 0.04);
  osc.connect(gain).connect(audio.destination);
  osc.start(when);
  osc.stop(when + 0.05);
  return osc;
}

function start(from = 0, to = view.notes.length, canLoop = true) {
  if (!view.notes.length) return;
  // Lets iPhones play sound with the silent switch on, where the browser supports it.
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  audio ||= new AudioContext();
  audio.resume();
  const run = { next: from, step: 0, time: audio.currentTime + 0.08, queue: [], sources: [], follow: canLoop, line: null };
  playing = run;
  $('play').textContent = 'Stop';

  run.timer = setInterval(() => {
    // Schedule a little ahead so timing stays steady.
    while (run.time < audio.currentTime + 0.15) {
      if (run.next >= to) {
        if (!(canLoop && state.loop)) break;
        run.next = from;
        run.step = 0;
      }
      const length = 60 / state.tempo / state.perBeat;
      run.sources.push(sound(view.notes[run.next].midi, run.time, length));
      if (state.click && run.step % state.perBeat === 0) {
        run.sources.push(tick(run.time, run.step % (state.perBeat * 4) === 0));
      }
      run.sources = run.sources.slice(-24);
      run.queue.push({ i: run.next, time: run.time });
      run.next++;
      run.step++;
      run.time += length;
    }
    let now;
    while (run.queue.length && run.queue[0].time <= audio.currentTime) now = run.queue.shift();
    if (now) highlight(now.i);
    if (!run.queue.length && run.next >= to && audio.currentTime >= run.time) stop();
  }, 20);
}

function stop() {
  if (!playing) return;
  clearInterval(playing.timer);
  playing.sources.forEach(s => { try { s.stop(); } catch { /* already ended */ } });
  playing = null;
  highlight(-1);
  $('play').textContent = 'Play';
}

function highlight(i) {
  document.querySelectorAll('.live').forEach(n => n.classList.remove('live'));
  const note = view.notes[i];
  if (!note) {
    if (miniFrom) drawMini();
    return;
  }
  const at = view.cellOf[i];
  if (at < miniFrom || at >= miniFrom + miniSize) drawMini(at);
  // While stepping through groups, the fretboard follows the music.
  if (group >= 0 && group !== view.cellOf[i]) showGroup(view.cellOf[i]);
  const key = `${note.string}:${note.fret}`;
  const mini = document.querySelector(`#cells [data-cell="${view.cellOf[i]}"] [data-note="${key}"]`);
  const marks = [
    mini,
    document.querySelector(`#tab [data-i="${i}"]`),
    document.querySelector(`#tab [data-staff="${i}"]`),
    document.querySelector(`#mini [data-point="${i}"]`),
    document.querySelector(`#neck [data-note="${key}"]`),
    document.querySelector(`#cells [data-cell="${view.cellOf[i]}"]`),
  ];
  const point = document.querySelector(`#contour [data-point="${i}"]`);
  if (point) {
    // On a narrow screen, keep the note being played in view.
    const box = $('contour');
    const px = Number(point.getAttribute('cx'));
    if (px < box.scrollLeft + 20 || px > box.scrollLeft + box.clientWidth - 20) box.scrollLeft = px - 40;
    marks.push(point);
  }
  marks.forEach(m => m && m.classList.add('live'));
  if (playing?.follow) followTab(document.querySelector(`#tab [data-staff="${i}"]`)?.closest('.system'));
  // A small pop, so a note played twice in a row still shows as two notes.
  if (mini && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    mini.parentNode.append(mini);
    mini.animate([{ transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 160, easing: 'ease-out' });
  }
}

// On a big screen the fretboard stays put while the music scrolls under it. Each time playback
// reaches a new line, bring that line up, unless the player is looking at another part of the page.
function followTab(line) {
  if (!line || line === playing.line) return;
  playing.line = line;
  if (getComputedStyle($('neckBox')).position !== 'sticky') return;
  const top = document.querySelector('.transport').offsetHeight + $('neckBox').offsetHeight;
  const tab = $('tab').getBoundingClientRect(), box = line.getBoundingClientRect();
  if (tab.top > innerHeight || tab.bottom < top) return;
  if (box.top >= top && box.bottom <= innerHeight) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollBy({ top: box.top - top - 8, behavior: calm ? 'auto' : 'smooth' });
}

$('wholeScale').onclick = () => showGroup(-1);
$('prevGroup').onclick = () => stepGroup(-1);
$('nextGroup').onclick = () => stepGroup(1);
$('playGroup').onclick = playGroup;
document.addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest('input, select')) return;
  e.preventDefault();
  stepGroup(e.key === 'ArrowRight' ? 1 : -1);
});
$('play').onclick = () => (playing ? stop() : start());
document.addEventListener('keydown', e => {
  if (e.code !== 'Space' || e.target.closest('input, select, button, summary')) return;
  e.preventDefault();
  $('play').click();
});

// Folding sections stay the way the player left them.
const folds = load('ss.folds', {});
document.querySelectorAll('details').forEach(d => {
  if (d.id in folds) d.open = folds[d.id];
  d.addEventListener('toggle', () => {
    folds[d.id] = d.open;
    store('ss.folds', folds);
    // These two are laid out to fit the space they have, which is none while folded.
    if (d.open && d.id === 'contourFold') drawContour();
    if (d.open && d.id === 'shapesFold') drawShapes();
  });
});

document.querySelectorAll('[data-fold]').forEach(button => {
  const id = button.dataset.fold;
  const show = open => {
    $(id).hidden = !open;
    button.setAttribute('aria-expanded', open);
  };
  button.setAttribute('aria-controls', id);
  show(!!folds[id]);
  button.onclick = () => {
    folds[id] = $(id).hidden;
    show(folds[id]);
    store('ss.folds', folds);
  };
});

let resizeTimer;
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { drawContour(); drawTab(); }, 150);
});

renderSaved();
update();
openLink(Object.keys(last).length > 0);
connectSaved();
