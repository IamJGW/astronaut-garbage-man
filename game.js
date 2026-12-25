'use strict';
// Astronaut Garbage Man: a letters, numbers, shapes, reading and math game for 3-to-6-year-olds. Plain JavaScript,
// nothing to install. What the game shows and says is in content.js.
// Scenes: title -> who is playing -> map -> stop (x3) -> recycle -> map. Every instruction is spoken, since the
// player can't read yet. Each child has their own saved progress, badges and grown-up settings.

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const wait = ms => new Promise(r => setTimeout(r, ms));
// Trouble on a phone can't be seen from the Mac, so the page tells serve.py, which prints it in its window (and log).
const report = msg => { try { navigator.sendBeacon?.('/__log', String(msg).slice(0, 600)); } catch { /* no server to tell */ } };
addEventListener('error', e => report(`error: ${e.message} at ${String(e.filename).split('/').pop()}:${e.lineno}`));
addEventListener('unhandledrejection', e => report('rejected: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));

const app = $('#app');
const ROUNDS = 5; // pieces of trash per stop
const PEEK_MS = 2600; // how long a "peek" lesson shows its answer

// Used when the CSV files can't be loaded (for example when index.html is opened straight from Finder).
let WORDS = parseCSV('word,pic\ncat,🐱\ndog,🐶\nsun,☀️\nhat,🎩\nbus,🚌\npig,🐷\nfox,🦊\negg,🥚\nbed,🛏️\nbox,📦\ncar,🚗\ncow,🐮\ncup,🥤');
let PICTURES = parseCSV('word,pic\napple,🍎\nball,⚽\ncat,🐱\ndog,🐶\nfish,🐟\nhat,🎩\nmoon,🌙\nsun,☀️');
async function loadLists() {
  for (const [file, set] of [['data/words.csv', r => { WORDS = r; }], ['data/pictures.csv', r => { PICTURES = r; }]]) {
    try {
      const rows = parseCSV(await (await fetch(file)).text());
      if (rows.length >= 4) set(rows);
    } catch { /* keep the built-in list */ }
  }
}

// ---------- children, saved settings and progress ----------

const DEFAULT_SETTINGS = () => ({
  letters: ALPHABET.join(''), letterCase: 'upper', choices: 'auto', voice: true, allAreas: false, mix: true, glove: 'big', start: {},
});
const DEFAULT_PROGRESS = () => ({ trips: 0, stickers: [], stats: {}, levels: {}, streaks: {}, badges: {}, strand: 'letters', cur: {}, open: {} });
const readKey = k => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch { return null; } };
const keyOf = (p, what) => `trashrocket.p.${p.id}.${what}`;

// settings and progress belong to whoever is playing; the objects stay the same when the child changes.
const settings = {}, progress = {};
let profile = null;
const replace = (o, vals) => { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, vals); };

// ---------- who plays ----------
// Players are made on this phone or computer: a typed name and a colour. The list and every player's progress stay in
// this browser's own storage; nothing is sent anywhere. A name is only ever put on the page through esc().
const PLAYERS_KEY = 'trashrocket.players';
let PLAYERS = [];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Control characters, angle brackets and extra spaces are dropped (a pasted emoji is not cut in half by the length limit).
const cleanName = s => [...String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
const paintOf = id => PAINTS.find(c => c.id === id) || PAINTS[0];
// A player as the game uses it: what is saved (id, name, color) plus that colour's paints.
const dress = p => { const c = paintOf(p.color); return { id: String(p.id), name: cleanName(p.name) || 'Player', color: c.id, paint: c.paint, paint2: c.paint2, card: c.card }; };
function storePlayers() {
  try { localStorage.setItem(PLAYERS_KEY, JSON.stringify(PLAYERS.map(p => ({ id: p.id, name: p.name, color: p.color })))); } catch { /* private browsing */ }
}
function usePlayers(list) {
  const seen = new Set();
  PLAYERS = (Array.isArray(list) ? list : []).filter(p => p && typeof p === 'object' && typeof p.id === 'string' && /^[a-z0-9-]{1,24}$/.test(p.id) && !seen.has(p.id) && seen.add(p.id))
    .slice(0, MAX_PLAYERS).map(dress);
}
// The saved list. A browser that played the version with a fixed list has none yet: its players are the ones its
// saved games belong to, named from the save (last in the alphabet first: the order and colours that version gave them).
function loadPlayers() {
  const list = readKey(PLAYERS_KEY);
  if (Array.isArray(list)) return usePlayers(list);
  const ids = new Set();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const m = /^trashrocket\.p\.([a-z0-9-]{1,24})\.(?:progress|settings)$/.exec(localStorage.key(i) || '');
      if (m) ids.add(m[1]);
    }
  } catch { /* private browsing */ }
  usePlayers([...ids].sort().reverse().map((id, i) => ({ id, name: id[0].toUpperCase() + id.slice(1), color: PAINTS[i % PAINTS.length].id })));
  if (PLAYERS.length) storePlayers();
}
const freeColor = () => (PAINTS.find(c => !PLAYERS.some(p => p.color === c.id)) || PAINTS[PLAYERS.length % PAINTS.length]).id;
function addPlayer({ id, name, color } = {}) {
  if (PLAYERS.length >= MAX_PLAYERS) return null;
  let n = PLAYERS.length + 1;
  while (!id || PLAYERS.some(p => p.id === id)) id = 'p' + Date.now().toString(36) + (n++).toString(36);
  const p = dress({ id, name: cleanName(name) || `Player ${PLAYERS.length + 1}`, color: color || freeColor() });
  PLAYERS.push(p);
  storePlayers();
  return p;
}
function changePlayer(p, { name, color }) {
  const c = paintOf(color || p.color);
  Object.assign(p, { name: cleanName(name) || p.name, color: c.id, paint: c.paint, paint2: c.paint2, card: c.card });
  storePlayers();
}
// Takes a player off the list and wipes their saved progress and settings. Nobody else's is touched.
function removePlayer(p) {
  PLAYERS = PLAYERS.filter(x => x.id !== p.id);
  storePlayers();
  try { localStorage.removeItem(keyOf(p, 'settings')); localStorage.removeItem(keyOf(p, 'progress')); } catch { /* private browsing */ }
  if (profile && profile.id === p.id) profile = null;
}

// What is saved for a player. The first player also inherits the save from the one-child version of the game.
function stored(p) {
  let s = readKey(keyOf(p, 'settings')), pr = readKey(keyOf(p, 'progress'));
  if (!s && !pr && PLAYERS[0] && p.id === PLAYERS[0].id) {
    const os = readKey('trashrocket.settings'), op = readKey('trashrocket.progress');
    if (os) s = os;
    if (op) pr = { trips: op.trips || 0, stickers: op.stickers || [], stats: op.stats || {}, levels: op.levels || {}, streaks: op.streaks || {} };
  }
  return { settings: { ...DEFAULT_SETTINGS(), ...s }, progress: { ...DEFAULT_PROGRESS(), ...pr } };
}
function loadProfile(p) {
  profile = p;
  const st = stored(p);
  st.settings.start = st.settings.start || {};
  replace(settings, st.settings);
  replace(progress, st.progress);
  save();
  applyGlove();
  window.ART3D?.preload(p);
}
function save() {
  if (!profile) return;
  try {
    localStorage.setItem(keyOf(profile, 'settings'), JSON.stringify(settings));
    localStorage.setItem(keyOf(profile, 'progress'), JSON.stringify(progress));
  } catch { /* private browsing: play without saving */ }
}
replace(settings, DEFAULT_SETTINGS());
replace(progress, DEFAULT_PROGRESS());

// ---------- levels: what is open, what is next ----------

const strandAreas = id => AREAS.filter(a => a.strand === id);
const prevArea = a => AREAS.find(x => x.strand === a.strand && x.level === a.level - 1);
const hasBadge = a => !!progress.badges[a.id];
const startLevel = strand => settings.start[strand] || 1;
function isOpen(a) {
  if (settings.allAreas || a.level === 1 || a.level <= startLevel(a.strand)) return true;
  return hasBadge(prevArea(a));
}
// The level a child should work on next in a subject.
function nextArea(strand) {
  const list = strandAreas(strand);
  return list.find(a => a.level >= startLevel(strand) && isOpen(a) && !hasBadge(a)) || list[list.length - 1];
}
function currentArea() {
  const a = AREAS.find(x => x.id === progress.cur[progress.strand]);
  return a && isOpen(a) ? a : nextArea(progress.strand);
}
const tripOf = a => progress.open[a.id] || (progress.open[a.id] = { done: [], tank: [], right: 0 });
// A stop left half-way (back to the map, or the page closed) starts again from its first piece, so what it had
// loaded comes back out of the truck. Otherwise the truck overfills and the Recycling Star piles off the screen.
function dropHalfStop(trip) {
  const kept = trip.done.length * ROUNDS;
  if (trip.tank.length <= kept) return;
  trip.tank.length = kept;
  trip.right = Math.min(trip.rightDone ?? trip.right, kept);
  save();
}
const badgeCount = pr => Object.keys(pr.badges || {}).length;

// stats key -> { seen, right (first try), miss }. "miss" goes down again with each first-try success.
function record(task, misses, area) {
  const s = progress.stats[task.stat] || (progress.stats[task.stat] = { seen: 0, right: 0, miss: 0 });
  s.seen++;
  if (misses === 0) { s.right++; s.miss = Math.max(0, s.miss - 1); tripOf(area).right++; } else s.miss++;
  // Choices on screen grow from 2 to 4 after three first-try answers in a row, and shrink after a hard one.
  if (!task.count) {
    const level = progress.levels[task.game] || 2;
    const streak = misses === 0 ? (progress.streaks[task.game] || 0) + 1 : 0;
    progress.streaks[task.game] = streak;
    if (streak >= 3 && level < 4) { progress.levels[task.game] = level + 1; progress.streaks[task.game] = 0; }
    if (misses >= 2 && level > 2) progress.levels[task.game] = level - 1;
  }
  save();
}
const choicesFor = game => settings.choices === 'auto' ? (progress.levels[game] || 2) : +settings.choices;

// Picks what to practise next: new and often-missed things come up more, the last one never twice in a row.
function chooseTarget(prefix, pool, last) {
  const weights = pool.map(v => {
    if (v === last && pool.length > 1) return 0;
    const s = progress.stats[prefix + v];
    return s ? 1 + Math.min(s.miss, 4) * 1.5 : 3;
  });
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r < 0) return pool[i]; }
  return pool[pool.length - 1];
}

// ---------- voice and sounds ----------

// Recorded lines (tools/make_voices.py) by "speaker|words"; anything missing is read by the browser's voice.
let recorded = {};
// Loaded again whenever the "who is playing" screen opens, so a tab left open while the voices were being
// re-recorded picks up the new list without a hard refresh.
function loadManifest() {
  return fetch('audio/manifest.json', { cache: 'no-store' }).then(r => (r.ok ? r.json() : {}))
    .then(m => { if (m.lines) recorded = { ...m.lines, ...namedLines }; }).catch(() => {});
}
// A family's own copy can also have audio/names.json: recordings of the few lines that say a child's name, and the
// players that copy starts with. The copy on the web has no such file, so there every name is typed in and stays unspoken.
let namedLines = {};
const homeReady = fetch('audio/names.json', { cache: 'no-store' }).then(r => (r.ok ? r.json() : {})).then(m => {
  if (m.lines) { namedLines = m.lines; recorded = { ...recorded, ...namedLines }; }
  if (Array.isArray(m.players) && !PLAYERS.length && !readKey(PLAYERS_KEY)) {
    usePlayers(m.players);
    if (PLAYERS.length) storePlayers();
  }
}).catch(() => {});
loadManifest();
// The line with the player's name where a recording of it exists, the plain line otherwise.
const named = (withName, plain, who = HERO) => (recorded[`${who}|${withName}`] ? withName : plain);

const LETTER_NAMES = {
  A: 'ay', B: 'bee', C: 'see', D: 'dee', E: 'ee', F: 'eff', G: 'jee', H: 'aitch', I: 'eye', J: 'jay', K: 'kay',
  L: 'el', M: 'em', N: 'en', O: 'oh', P: 'pee', Q: 'cue', R: 'ar', S: 'ess', T: 'tee', U: 'you', V: 'vee',
  W: 'double you', X: 'ex', Y: 'why', Z: 'zee',
};
// Browser voices often read "A" as "uh", so letters are spelled out for them.
const forBrowser = text => text.replace(/\b([A-Z])\b(?!')/g, (m, l) => LETTER_NAMES[l]);

// Every recorded line plays through this one player. iPhones only let a player speak on its own (after a wait, not
// straight from a tap) once that same player has been started by a tap, so a new player per line would go silent.
const player = new Audio();
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';

const voice = {
  chosen: null, current: null, unrecorded: new Set(), player,
  // Call straight from a tap: from then on the player may speak whenever the game asks it to.
  unlock() {
    player.src = SILENCE;
    player.play().catch(() => {});
  },
  choose() {
    if (!('speechSynthesis' in window)) return;
    const all = speechSynthesis.getVoices();
    this.chosen = all.find(v => /Samantha|Google US English/.test(v.name))
      || all.find(v => v.lang === 'en-US') || all.find(v => v.lang.startsWith('en')) || null;
  },
  // Resolves true when the line finishes, false if something else interrupted it.
  say(text, who = HERO) {
    text = String(text);
    this.stop();
    if (!settings.voice) return wait(Math.min(1600, 300 + text.length * 40)).then(() => true);
    return new Promise(resolve => {
      let done = false;
      const handle = {};
      let guard = 0; // moves the game on if the phone never starts, or never finishes, a line
      const finish = ok => {
        if (done) return;
        done = true;
        clearTimeout(guard);
        if (this.current === handle) this.current = null;
        resolve(ok);
      };
      handle.cancel = () => finish(false);
      this.current = handle;
      const speak = () => {
        if (done) return;
        this.unrecorded.add(`${who}|${text}`);
        if (!('speechSynthesis' in window)) return void setTimeout(() => finish(true), 300 + text.length * 40);
        const u = new SpeechSynthesisUtterance(forBrowser(text));
        if (this.chosen) u.voice = this.chosen;
        u.rate = 0.9;
        u.pitch = 1.1;
        u.onend = () => finish(true);
        handle.cancel = () => { speechSynthesis.cancel(); finish(false); };
        speechSynthesis.speak(u);
        setTimeout(() => finish(true), 1200 + text.length * 85); // some browsers never say they finished
      };
      const file = recorded[`${who}|${text}`];
      if (!file) return speak();
      handle.cancel = () => { finish(false); player.pause(); };
      player.onended = () => finish(true);
      player.onerror = () => { report(`voice: could not load ${file} (${player.error && player.error.code})`); speak(); };
      // A line that has not started within 4 seconds is skipped; once it starts it gets its own length plus a little.
      player.onplaying = () => {
        clearTimeout(guard);
        const d = player.duration;
        guard = setTimeout(() => { if (!done) report(`voice: ${file} started but never ended`); finish(true); }, d > 0 && isFinite(d) ? d * 1000 + 1500 : 12000);
      };
      guard = setTimeout(() => { if (!done) report(`voice: ${file} did not start in 4 s`); finish(true); }, 4000);
      player.src = 'audio/' + file;
      const started = player.play();
      if (started && started.catch) started.catch(e => { if (!done) { report(`voice: play refused for ${file}: ${e && e.name}`); speak(); } });
    });
  },
  stop() {
    if (this.current) this.current.cancel();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  },
};
if ('speechSynthesis' in window) { voice.choose(); speechSynthesis.onvoiceschanged = () => voice.choose(); }

let audio;
function tones(freqs, dur = 0.12, type = 'sine') {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume(); // iPhones pause it when the phone locks or another app opens
    let t = audio.currentTime;
    for (const f of freqs) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(audio.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
      t += dur * 0.8;
    }
  } catch { /* no sound is fine */ }
}
const sfx = {
  good: () => tones([660, 880, 1320]),
  oops: () => tones([320, 240], 0.15, 'triangle'),
  gulp: () => tones([220, 150], 0.09, 'square'),
  whoosh: () => tones([200, 300, 450, 650], 0.1, 'sawtooth'),
  fanfare: () => tones([523, 659, 784, 1047, 784, 1047], 0.16, 'triangle'),
};

// ---------- the glowing glove (a big mouse pointer a small child can find) ----------

const GLOVE_SVG = `<svg viewBox="0 0 120 150" aria-hidden="true">
  <defs><radialGradient id="gl" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dfe9f5"/></radialGradient></defs>
  <rect x="38" y="112" width="52" height="30" rx="9" fill="#29b6f6" stroke="#0277bd" stroke-width="3"/>
  <rect x="38" y="124" width="52" height="6" fill="#0277bd" opacity=".35"/>
  <path d="M36 74 C30 92 36 108 44 114 H86 C94 104 98 88 96 70 Z" fill="url(#gl)" stroke="#8fa3b8" stroke-width="3" stroke-linejoin="round"/>
  <rect x="34" y="6" width="22" height="76" rx="11" fill="url(#gl)" stroke="#8fa3b8" stroke-width="3"/>
  <rect x="55" y="48" width="20" height="40" rx="10" fill="url(#gl)" stroke="#8fa3b8" stroke-width="3"/>
  <rect x="73" y="52" width="20" height="38" rx="10" fill="url(#gl)" stroke="#8fa3b8" stroke-width="3"/>
  <rect x="90" y="60" width="18" height="30" rx="9" fill="url(#gl)" stroke="#8fa3b8" stroke-width="3"/>
  <path d="M38 80 C22 74 12 80 12 90 C12 100 24 104 40 100 Z" fill="url(#gl)" stroke="#8fa3b8" stroke-width="3" stroke-linejoin="round"/>
  <path d="M40 18 V60" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>
</svg>`;
const GLOVE = { big: 90, huge: 140 };
const glove = { el: null, x: -300, y: -300, on: false, size: 90 };

function applyGlove() {
  const size = GLOVE[settings.glove];
  glove.size = size || 90;
  glove.on = !!size && !!glove.seen;
  document.documentElement.classList.toggle('glove-on', glove.on);
  if (glove.el) { glove.el.style.setProperty('--g', glove.size + 'px'); glove.el.style.display = glove.on ? '' : 'none'; moveGlove(); }
}
function moveGlove() {
  if (!glove.el) return;
  // The fingertip (45, 6 in the 120-wide drawing) sits exactly on the pointer, so clicks land where the glove points.
  const k = glove.size / 120;
  glove.el.style.transform = `translate3d(${glove.x - 45 * k}px, ${glove.y - 6 * k}px, 0)`;
}
function sparkle(x, y) {
  for (let i = 0; i < 7; i++) {
    const s = document.createElement('div');
    s.className = 'spark';
    s.textContent = pick(['✨', '⭐', '✨']);
    s.style.left = x + 'px';
    s.style.top = y + 'px';
    document.body.appendChild(s);
    const a = (i / 7) * Math.PI * 2 + Math.random(), d = 30 + Math.random() * 40;
    const anim = s.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(1)`, opacity: 0 }],
    { duration: 600, easing: 'ease-out', fill: 'forwards' });
    anim.finished.then(() => s.remove(), () => s.remove());
  }
}
function setupGlove() {
  const el = glove.el = document.createElement('div');
  el.id = 'glove';
  el.innerHTML = GLOVE_SVG;
  el.style.display = 'none';
  document.body.appendChild(el);
  document.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    glove.x = e.clientX;
    glove.y = e.clientY;
    if (!glove.seen) { glove.seen = true; applyGlove(); }
    el.classList.toggle('hide', !!e.target.closest?.('.modal'));
    el.classList.toggle('over', !!e.target.closest?.('button'));
    moveGlove();
  }, { passive: true });
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' || !glove.on) return;
    el.classList.add('press');
    if (!e.target.closest?.('.modal')) sparkle(e.clientX, e.clientY);
  });
  const up = () => el.classList.remove('press');
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
  document.documentElement.addEventListener('mouseleave', () => el.classList.add('hide'));
  document.documentElement.addEventListener('mouseenter', () => el.classList.remove('hide'));
}

// ---------- fingers (phones and tablets) ----------

// A small child presses hard, slides a little, holds on, or rests another finger on the glass; the browser's own "click"
// drops most of those. So the game does its own taps: whatever button the finger landed on is tapped when it lifts,
// as long as it has not wandered far away. The grown-up settings page and the press-and-hold gear are left to the browser.
const SLIDE_OK = 60; // px a finger may drift and still count
function setupTouch() {
  const down = new Map(); // finger id -> { btn, x, y }
  const own = e => !e.target.closest?.('.modal, .gear');
  const release = id => { const d = down.get(id); down.delete(id); if (d) d.btn.classList.remove('pressed'); return d; };
  document.addEventListener('touchstart', e => {
    if (!own(e)) return;
    for (const t of e.changedTouches) {
      sparkle(t.clientX, t.clientY);
      const btn = t.target.closest?.('button');
      if (!btn) continue;
      btn.classList.add('pressed');
      down.set(t.identifier, { btn, x: t.clientX, y: t.clientY });
    }
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!own(e)) return;
    if (e.cancelable) e.preventDefault(); // no second, late click from the browser and no double-tap zoom
    for (const t of e.changedTouches) {
      const d = release(t.identifier);
      if (!d || !d.btn.isConnected) continue;
      const b = d.btn.getBoundingClientRect();
      const inside = t.clientX >= b.left && t.clientX <= b.right && t.clientY >= b.top && t.clientY <= b.bottom;
      if (inside || Math.hypot(t.clientX - d.x, t.clientY - d.y) <= SLIDE_OK) d.btn.click();
    }
  }, { passive: false });
  document.addEventListener('touchcancel', e => { for (const t of e.changedTouches) release(t.identifier); });
  document.addEventListener('gesturestart', e => e.preventDefault()); // Safari's pinch zoom
  // Locking the phone or switching apps: stop talking.
  document.addEventListener('visibilitychange', () => { if (document.hidden) voice.stop(); });
}

// ---------- scenes ----------

let sceneId = 0, sceneName = '';
// An emoji used as a character, a place or a button: in the 3D look its rendered picture takes its place.
const pic = e => window.ART3D?.pic(e) || e;
function newScene(name, html) {
  sceneId++;
  sceneName = name;
  voice.stop();
  app.innerHTML = html;
  window.FX?.sky(app.firstElementChild);
  window.ART3D?.backdrop(app.firstElementChild, name);
  return sceneId;
}
const alive = id => id === sceneId;

// The rocket, with the upgrades from the first `owned` trips. `fresh` is the index of a just-earned part.
function shipSVG(owned = progress.trips, fresh = -1, p = profile) {
  const art = window.ART3D?.ship(owned, fresh, p); // the 3D look, when it is switched on
  if (art) return art;
  const has = id => UPGRADES.findIndex(u => u.id === id) < owned;
  const tag = id => (UPGRADES.findIndex(u => u.id === id) === fresh ? ' class="fresh"' : '');
  const paint = p ? p.paint : '#3aa655', paint2 = p ? p.paint2 : '#2c8545';
  const star = (x, y) => `<path transform="translate(${x} ${y}) scale(.15)" d="M50 6 L62 38 L96 38 L68 58 L79 92 L50 72 L21 92 L32 58 L4 38 L38 38 Z" fill="#ffd54f"/>`;
  const wheel = x => `<circle cx="${x}" cy="110" r="14" fill="${has('gold') ? '#ffb300' : '#3d4352'}" stroke="#1c2347" stroke-width="3.5"/><circle cx="${x}" cy="110" r="5.5" fill="${has('gold') ? '#fff3c4' : '#b9c2d3'}"/>`;
  const ink = '#1c2347'; // one dark outline on every part so the rocket stands out from the sky
  return `<svg class="ship" viewBox="-44 0 250 132" aria-label="The trash rocket" stroke-linejoin="round">
    ${has('boosters') ? `<g${tag('boosters')}><g class="flame"><path d="M2 48 L-44 36 L-32 66 L-44 96 L2 84 Z" fill="#4fc3f7" stroke="${ink}" stroke-width="3"/></g><rect x="-6" y="44" width="16" height="44" rx="8" fill="#78909c" stroke="${ink}" stroke-width="3"/></g>` : ''}
    <g class="flame"><path d="M8 58 Q-20 46 -38 50 Q-26 66 -38 82 Q-20 86 8 74 Z" fill="#ff9d2e" stroke="${ink}" stroke-width="3"/><path d="M8 61 Q-8 58 -18 60 Q-12 66 -18 72 Q-8 74 8 71 Z" fill="#ffe14d"/></g>
    ${has('fins') ? `<g${tag('fins')}><path d="M18 34 Q6 8 8 4 Q36 8 50 32 Z" fill="#e53935" stroke="${ink}" stroke-width="3"/><path d="M106 98 Q94 124 96 128 Q124 124 142 102 Z" fill="#e53935" stroke="${ink}" stroke-width="3"/></g>` : ''}
    <g class="hopper"><rect x="4" y="30" width="98" height="74" rx="22" fill="${paint}" stroke="${ink}" stroke-width="4"/>
      <rect x="16" y="40" width="74" height="12" rx="6" fill="${paint2}"/>
      ${has('stripes') ? `<rect${tag('stripes')} x="6" y="58" width="94" height="9" fill="#ffd54f" stroke="${ink}" stroke-width="2"/>` : ''}
      <circle cx="53" cy="84" r="17" fill="#fff" opacity=".9"/><text x="53" y="94" font-size="26" text-anchor="middle">♻️</text></g>
    ${has('antenna') ? `<g${tag('antenna')}><line x1="168" y1="40" x2="180" y2="8" stroke="${ink}" stroke-width="5" stroke-linecap="round"/><circle class="beacon" cx="180" cy="8" r="8" fill="#ff5252" stroke="${ink}" stroke-width="3"/></g>` : ''}
    <path d="M96 28 h46 c34 0 60 16 60 39 s-26 39 -60 39 h-46 z" fill="#f4f8fc" stroke="${ink}" stroke-width="4"/>
    ${has('stars') ? `<g${tag('stars')}>${star(104, 38)}${star(104, 76)}${star(184, 60)}</g>` : ''}
    <circle cx="150" cy="66" r="29" fill="#8fd3ff" stroke="${ink}" stroke-width="4"/>
    ${heroFace(150, 68, 1)}
    <path d="M130 52 Q137 42 148 40" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".85"/>
    <rect class="beacon" x="112" y="14" width="20" height="16" rx="8" fill="#ffb300" stroke="${ink}" stroke-width="3"/>
    <g${tag('gold')}>${wheel(28)}${wheel(80)}</g>
  </svg>`;
}

// The hero's round, smiling face (drawn, not an emoji). k scales it around (cx, cy).
function heroFace(cx, cy, k) {
  return `<g transform="translate(${cx} ${cy}) scale(${k})">
    <circle r="21" fill="#ffd2a1" stroke="#1c2347" stroke-width="3"/>
    <path d="M-21 -4 Q0 -24 21 -4 Q0 -14 -21 -4 Z" fill="#7a4a24"/>
    <circle cx="-8" cy="-1" r="4.2" fill="#1c2347"/><circle cx="8" cy="-1" r="4.2" fill="#1c2347"/>
    <circle cx="-6.8" cy="-2.4" r="1.4" fill="#fff"/><circle cx="9.2" cy="-2.4" r="1.4" fill="#fff"/>
    <circle cx="-14" cy="7" r="4" fill="#ff8a8a" opacity=".7"/><circle cx="14" cy="7" r="4" fill="#ff8a8a" opacity=".7"/>
    <path d="M-9 8 Q0 19 9 8" stroke="#1c2347" stroke-width="3.2" fill="none" stroke-linecap="round"/>
  </g>`;
}

// The hero standing up: Astronaut Garbage Man waving, with a bag of trash.
function heroSVG(p = null) {
  const art = window.ART3D?.hero();
  if (art) return art;
  const ink = '#1c2347', suit = p ? p.paint : '#3aa655';
  return `<svg class="hero" viewBox="0 0 150 230" aria-label="The Astronaut Garbage Man" stroke-linejoin="round" stroke-linecap="round">
    <path d="M48 150 L40 214 H66 L74 160 Z M102 150 L110 214 H84 L76 160 Z" fill="#e6edf5" stroke="${ink}" stroke-width="4"/>
    <rect x="30" y="206" width="42" height="18" rx="9" fill="${suit}" stroke="${ink}" stroke-width="4"/><rect x="78" y="206" width="42" height="18" rx="9" fill="${suit}" stroke="${ink}" stroke-width="4"/>
    <rect x="34" y="96" width="82" height="70" rx="28" fill="#f4f8fc" stroke="${ink}" stroke-width="4"/>
    <rect x="52" y="112" width="46" height="30" rx="10" fill="${suit}" stroke="${ink}" stroke-width="3"/><text x="75" y="136" font-size="22" text-anchor="middle">♻️</text>
    <path d="M38 112 Q12 128 20 158" fill="none" stroke="${ink}" stroke-width="22"/><path d="M38 112 Q12 128 20 158" fill="none" stroke="#f4f8fc" stroke-width="14"/>
    <circle cx="20" cy="164" r="13" fill="#fff" stroke="${ink}" stroke-width="4"/>
    <path d="M112 112 Q136 92 130 62" fill="none" stroke="${ink}" stroke-width="22"/><path d="M112 112 Q136 92 130 62" fill="none" stroke="#f4f8fc" stroke-width="14"/>
    <circle cx="130" cy="52" r="14" fill="#fff" stroke="${ink}" stroke-width="4"/>
    <path d="M8 170 q-10 -4 -6 -16 q8 -10 24 -6 q8 8 2 20 z" fill="#546e7a" stroke="${ink}" stroke-width="3"/>
    <circle cx="75" cy="52" r="50" fill="#f4f8fc" stroke="${ink}" stroke-width="4"/>
    <circle cx="75" cy="54" r="38" fill="#8fd3ff" stroke="${ink}" stroke-width="4"/>
    ${heroFace(75, 56, 1.4)}
    <path d="M48 40 Q55 24 72 20" stroke="#fff" stroke-width="6" fill="none" opacity=".85"/>
    <rect x="67" y="-2" width="16" height="14" rx="7" fill="#ffb300" stroke="${ink}" stroke-width="3"/>
  </svg>`;
}

// Pieces of trash that float loose (no bag).
const LOOSE = new Set(['shape', 'picture', 'color', 'group', 'size']);
function itemHTML(item, i, loose = true) {
  const c = (i * 3 + rand(BAG_COLORS.length)) % BAG_COLORS.length;
  const style = `--c:${BAG_COLORS[c]}${window.ART3D?.bag(c) || ''};--d:${(-Math.random() * 3).toFixed(2)}s;--tilt:${rand(14) - 7}deg;--lift:${rand(9)}`;
  const label = item.speak.replace(/"/g, '');
  if (loose && LOOSE.has(item.cls)) {
    return `<button class="item loose ${item.cls}" data-ok="${item.ok ? 1 : 0}" style="${style}" aria-label="${label}">
      <span class="bob">${item.label}</span></button>`;
  }
  return `<button class="item bag ${item.cls || ''}" data-ok="${item.ok ? 1 : 0}" style="${style}" aria-label="${label}">
    <span class="bob"><span class="knot"></span><span class="lbl">${item.label}</span></span></button>`;
}
function canHTML() {
  const style = `--d:${(-Math.random() * 3).toFixed(2)}s;--tilt:${rand(30) - 15}deg;--lift:${rand(9)}`;
  return `<button class="item can" data-ok="1" style="${style}" aria-label="can"><span class="bob">${window.ART3D?.can() || '🥫'}</span></button>`;
}

// Sends a tapped item flying into a target (the truck's hopper or the recycler).
function fly(el, target, ms = 650) {
  const a = el.getBoundingClientRect(), b = target.getBoundingClientRect();
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  el.style.pointerEvents = 'none';
  el.style.zIndex = 5;
  try { window.FX?.trail(el, ms); } catch (e) { report('fx trail: ' + e); }
  const anim = el.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${dx * 0.6}px, ${dy * 0.6 - 60}px) scale(.7) rotate(200deg)`, opacity: 1, offset: 0.6 },
    { transform: `translate(${dx}px, ${dy}px) scale(.1) rotate(360deg)`, opacity: 0 },
  ], { duration: ms, easing: 'ease-in', fill: 'forwards' });
  const color = el.style.getPropertyValue('--c') || '';
  // Nothing here may hold the game up: a browser that drops the animation, or an effect that fails, still lets it go on.
  return Promise.race([anim.finished.catch(() => {}), wait(ms + 100)]).then(() => {
    try {
      if (el.isConnected) window.FX?.grab(target, color.trim());
      bump(target.closest('.ship, .machine'));
    } catch (e) { report('fx grab: ' + e); }
  });
}
function bump(el) {
  if (!el) return;
  el.classList.remove('chomp');
  void el.getBoundingClientRect();
  el.classList.add('chomp');
}

function confetti(n = 70) {
  for (let i = 0; i < n; i++) {
    const d = document.createElement('div');
    d.className = 'confetti';
    d.style.left = Math.random() * 100 + 'vw';
    d.style.background = pick(BAG_COLORS.concat('#ffcc33', '#ffffff'));
    app.appendChild(d);
    const anim = d.animate([
      { transform: 'translateY(-5vh) rotate(0deg)' },
      { transform: `translateY(110vh) rotate(${rand(900)}deg)` },
    ], { duration: 1800 + rand(1500), delay: rand(500), easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' });
    anim.finished.then(() => d.remove(), () => {});
  }
}

// ---------- title and who is playing ----------

function showTitle() {
  newScene('title', `<div class="scene title">
    <h1>Astronaut<br>Garbage Man</h1>
    <div class="cast"><div class="hero-wrap">${heroSVG()}</div><div class="ship-wrap">${shipSVG(0, -1, null)}</div></div>
    <button class="play" aria-label="Play">▶</button>
  </div>`);
  $('.play').onclick = () => {
    // The first sound has to start inside a click, or the browser keeps the game silent.
    tones([440], 0.01);
    voice.unlock();
    voice.choose();
    showProfiles();
  };
}

async function showProfiles(quiet = false) {
  loadManifest();
  await homeReady;
  const cards = PLAYERS.map(p => {
    const st = stored(p).progress;
    return `<button class="who-card" data-id="${p.id}" style="--card:${p.card}" aria-label="${esc(p.name)}">
      <div class="who-ship">${shipSVG(st.trips, -1, p)}</div>
      <div class="who-name">${esc(p.name)}</div>
      <div class="who-stats"><span>${pic('🏅')} ${badgeCount(st)}</span><span>${st.stickers.slice(-4).join('')}</span></div></button>`;
  }).join('');
  const more = PLAYERS.length < MAX_PLAYERS ? `<button class="who-add" aria-label="New player"><b>+</b> New player</button>` : '';
  newScene('profiles', `<div class="scene profiles"><h2>${PLAYERS.length ? 'Who is playing?' : 'Who wants to play?'}</h2>
    <div class="who-row${PLAYERS.length > 2 ? ' many' : ''}" style="--n:${PLAYERS.length}">${cards}</div>${more}</div>`);
  $$('.who-card').forEach(btn => btn.onclick = () => {
    const p = PLAYERS.find(x => x.id === btn.dataset.id);
    if (!p) return;
    tones([523, 784], 0.1, 'triangle');
    loadProfile(p);
    showMap(true);
  });
  if ($('.who-add')) $('.who-add').onclick = () => openPlayerForm();
  if (PLAYERS.length) { if (!quiet) voice.say(SAY.who); } else openPlayerForm();
}

// A grown-up types the name (a three-year-old can't): one short line and a colour. Opens by itself when nobody is
// on the list yet. The name stays in this browser.
function openPlayerForm() {
  if ($('.modal')) return;
  voice.stop();
  app.insertAdjacentHTML('beforeend', `<div class="modal"><form class="card player-form" autocomplete="off">
    <h2>New player</h2>
    <label>Name
      <input name="name" maxlength="${NAME_MAX * 2}" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" placeholder="Type a name" enterkeyhint="done">
      <small>Up to ${NAME_MAX} letters. It stays on this phone or computer and is never sent anywhere.</small></label>
    <div class="swatches" role="radiogroup" aria-label="Rocket colour">${swatchesHTML(freeColor())}</div>
    <p class="muted">Each player keeps their own stickers, badges and levels. You can add up to ${MAX_PLAYERS}.</p>
    <div class="buttons"><button type="button" class="cancel">${PLAYERS.length ? 'Cancel' : 'Back'}</button><button type="submit" class="save">Done</button></div>
  </form></div>`);
  const form = $('.modal form');
  form.onsubmit = e => {
    e.preventDefault();
    const f = new FormData(form);
    addPlayer({ name: f.get('name'), color: f.get('color') });
    $('.modal').remove();
    showProfiles();
  };
  $('.cancel', form).onclick = () => { $('.modal').remove(); if (!PLAYERS.length) showTitle(); };
}
const swatchesHTML = cur => PAINTS.map(c => `<label class="swatch" style="--c:${c.paint}" title="${c.label}">
  <input type="radio" name="color" value="${c.id}" ${c.id === cur ? 'checked' : ''} aria-label="${c.label}"><span></span></label>`).join('');

// ---------- map ----------

function tankHTML(trip) {
  const pct = Math.round(100 * trip.tank.length / (ROUNDS * 3));
  return `<div class="tank" aria-label="Truck full: ${pct}%"><span>${pic('🗑️')}</span><div class="bar"><i style="width:${pct}%"></i></div></div>`;
}

function showMap(fromTitle = false) {
  const area = currentArea();
  progress.strand = area.strand;
  progress.cur[area.strand] = area.id;
  const trip = tripOf(area);
  dropHalfStop(trip);
  const stops = [...area.stops, { ...recycleStop, ...SPOTS[3] }];
  const next = trip.done.length;
  const at = next === 0 ? HOME : stops[next - 1];
  const points = [HOME, ...stops];
  const lines = points.slice(1).map((p, i) =>
    `<line x1="${points[i].x}%" y1="${points[i].y}%" x2="${p.x}%" y2="${p.y}%"/>`).join('');
  const nodes = stops.map((s, i) => {
    const state = i < next ? 'done' : i === next ? 'next' : 'later';
    return `<button class="node ${state}" data-i="${i}" style="left:${s.x}%;top:${s.y}%" aria-label="${s.name}">
      <span class="icon">${pic(s.icon)}</span>${state === 'done' ? '<span class="check">✔</span>' : ''}
      <span class="node-label">${s.name}</span></button>`;
  }).join('');
  const tabs = STRANDS.map(s => {
    const n = strandAreas(s.id).filter(hasBadge).length;
    return `<button class="area-tab ${s.id === area.strand ? 'here' : ''}" data-strand="${s.id}" aria-label="${s.name}">
      <span class="icon">${s.icon}</span>${n ? `<span class="count">${n}</span>` : ''}<span class="node-label">${s.short}</span></button>`;
  }).join('');
  const levels = strandAreas(area.strand).map(a => {
    const b = progress.badges[a.id], open = isOpen(a);
    return `<button class="lvl ${a === area ? 'here' : ''} ${b ? 'got' : ''} ${b && b.shiny ? 'shiny' : ''} ${open ? '' : 'locked'}" data-area="${a.id}" aria-label="${a.name}">${b ? a.badge.icon : open ? a.level : '🔒'}</button>`;
  }).join('');
  const id = newScene('map', `<div class="scene map" style="--sky1:${area.sky[0]};--sky2:${area.sky[1]}">
    <svg class="route">${lines}</svg>
    <div class="home" style="left:${HOME.x}%;top:${HOME.y}%">${pic('🏠')}<span class="node-label">Garage</span></div>
    ${nodes}
    <div class="ship-wrap" style="left:${at.x}%;top:${at.y}%">${shipSVG()}</div>
    <div class="hud"><div class="stickers">${progress.stickers.slice(-8).join('')}</div>${tankHTML(trip)}</div>
    <div class="area-name">${area.name}</div>
    <div class="levels">${levels}</div>
    <div class="areas">${tabs}</div>
    <button class="who-chip" aria-label="Who is playing?"><span>🧑‍🚀</span>${esc(profile.name)}</button>
    <button class="badge-btn" aria-label="My badges">${pic('🏅')}<b>${badgeCount(progress)}</b></button>
    <button class="gear" aria-label="Grown-ups: press and hold">${pic('⚙️')}</button>
    <div class="tip">Grown-ups: press and hold</div>
  </div>`);

  let flying = false;
  $$('.node').forEach(btn => btn.onclick = () => {
    if (flying) return;
    const i = +btn.dataset.i;
    if (i < next) return void voice.say(SAY.already(stops[i]));
    if (i > next) return void voice.say(SAY.firstGo(stops[next]));
    flying = true;
    flyTo(id, area, stops[i], i);
  });
  $$('.lvl').forEach(btn => btn.onclick = () => {
    if (flying) return;
    const a = AREAS.find(x => x.id === btn.dataset.area);
    if (!isOpen(a)) return void voice.say(SAY.locked(a, prevArea(a)));
    if (a === area) return void voice.say(SAY.whereNext(stops[next]));
    progress.cur[a.strand] = a.id;
    save();
    showMap();
    voice.say(SAY.welcome(a));
  });
  $$('.area-tab').forEach(btn => btn.onclick = () => {
    if (flying) return;
    if (btn.dataset.strand === area.strand) return void voice.say(SAY.whereNext(stops[next]));
    progress.strand = btn.dataset.strand;
    save();
    showMap();
    voice.say(SAY.welcome(currentArea()));
  });
  $('.who-chip').onclick = () => { if (!flying) showProfiles(); };
  $('.badge-btn').onclick = () => { if (!flying) showBadges(); };
  setupGear();

  if (fromTitle && progress.trips === 0 && next === 0) {
    voice.say(named(SAY.introFor(profile), SAY.intro));
  } else if (fromTitle) {
    voice.say(named(SAY.helloFor(profile), SAY.hello)).then(ok => { if (ok && alive(id)) voice.say(SAY.whereNext(stops[next])); });
  } else if (progress.justWelcome === area.id) {
    delete progress.justWelcome;
    voice.say(SAY.welcome(area)).then(ok => { if (ok && alive(id)) voice.say(SAY.whereNext(stops[next])); });
  } else {
    voice.say(SAY.whereNext(stops[next]));
  }
}

async function flyTo(id, area, stop, i) {
  const ship = $('.map .ship-wrap');
  ship.classList.toggle('flip', stop.x < parseFloat(ship.style.left));
  sfx.whoosh();
  window.FX?.trail($('.flame', ship), 1800, { colors: ['#ffb347', '#ff7a1a', '#fff2a8'], r: 5, life: 0.5 });
  ship.style.left = stop.x + '%';
  ship.style.top = stop.y + '%';
  voice.say(SAY.offTo(stop));
  await wait(1900);
  if (!alive(id)) return;
  const warp = window.ART3D?.warp(profile, progress.trips); // 3D look only: dive through a tunnel of light
  if (warp) {
    sfx.whoosh();
    await warp;
    if (!alive(id)) return;
  }
  if (stop.recycle) showRecycle(area);
  else runStop(area, i);
}

// The case of badges: one medal per level, gold-rimmed when they got almost everything right first time.
function showBadges() {
  const rows = STRANDS.map(s => `<div class="case-row"><div class="case-name">${s.icon} ${s.name}</div>${strandAreas(s.id).map(a => {
    const b = progress.badges[a.id];
    return `<button class="medal-sm ${b ? 'got' : ''} ${b && b.shiny ? 'shiny' : ''}" data-area="${a.id}" aria-label="${a.badge.name}">${b ? a.badge.icon : '·'}</button>`;
  }).join('')}</div>`).join('');
  app.insertAdjacentHTML('beforeend', `<div class="case"><div class="case-card"><h2>${pic('🏅')} ${esc(profile.name)}'s badges</h2>${rows}
    <button class="case-close" aria-label="Close">✖</button></div></div>`);
  $('.case-close').onclick = () => $('.case').remove();
  $$('.medal-sm').forEach(btn => btn.onclick = () => {
    const a = AREAS.find(x => x.id === btn.dataset.area);
    if (progress.badges[a.id]) voice.say(SAY.badge(a.badge));
  });
}

// ---------- a stop: five pieces of trash ----------

// One piece of trash to find (or, for counting, several cans to load). The lessons are in content.js GAMES.
function makeTask(g, last) {
  const game = GAMES[g.type];
  const ctx = { words: WORDS, pictures: PICTURES, letters: letterPool(), letterCase: settings.letterCase,
    emoji: pick(OBJECTS), color: pick(Object.keys(COLORS)) };
  const pool = game.pool ? game.pool(ctx, g) : game.all(g, ctx);
  const v = chooseTarget(g.type + ':', pool, last);
  const want0 = choicesFor(g.type);
  if (game.prep) game.prep(v, g, ctx, want0);
  const task = { key: v, stat: g.type + ':' + v, game: g.type, ref: g.ref || 'show', noref: !!game.noref, ...game.task(v, ctx, g) };
  if (game.count) return Object.assign(task, { count: +v, cans: Math.min(+v + 2, 12) });
  const answer = game.answer ? game.answer(v, ctx, g) : v;
  const others = game.others(v, g, ctx), want = game.fixed ? 99 : want0 - 1;
  let picks;
  if (Array.isArray(others[0])) { // groups of wrong answers (shapes, near numbers): take turns between them
    const groups = others.map(shuffle);
    picks = [];
    for (let k = 0; picks.length < want && groups.some(x => x.length); k++) {
      const grp = groups[k % groups.length];
      if (grp.length) { const x = grp.pop(); if (!picks.includes(x)) picks.push(x); }
    }
  } else picks = shuffle(others).slice(0, want);
  task.items = shuffle([answer, ...picks]).map(x => ({ ...game.item(x, ctx, g), ok: x === answer }));
  task.tank = game.item(answer, ctx, g);
  return task;
}

function letterPool() {
  const chosen = [...new Set(String(settings.letters).toUpperCase().replace(/[^A-Z]/g, ''))];
  return chosen.length ? chosen : ALPHABET;
}

async function runStop(area, i) {
  const stop = area.stops[i];
  dropHalfStop(tripOf(area));
  const id = newScene('stop', `<div class="scene stop" style="--bg1:${stop.bg[0]};--bg2:${stop.bg[1]};--floor:${stop.bg[2]}">
    <div class="topbar">
      <button class="btn-map" aria-label="Back to the map">${pic('🗺️')}</button>
      <div class="dots">${'<span></span>'.repeat(ROUNDS)}</div>
      <button class="btn-say" aria-label="Say it again">${pic('🔊')}</button>
    </div>
    <div class="client"><div class="bubble"></div><div class="alien">${pic(stop.client)}</div><div class="place">${stop.name}</div></div>
    <div class="field"></div>
    <div class="dock">${shipSVG()}</div>
  </div>`);
  let prompt = '';
  $('.btn-map').onclick = () => showMap();
  $('.btn-say').onclick = () => voice.say(prompt, stop.who);

  let last = null;
  for (let r = 0; r < ROUNDS; r++) {
    $$('.dots span').forEach((d, j) => { d.className = j < r ? 'done' : j === r ? 'now' : ''; });
    const task = makeTask(stop.games[r % stop.games.length], last);
    last = task.key;
    prompt = task.prompt;
    await playTask(id, task, stop, area);
    if (!alive(id)) return;
  }
  $$('.dots span').forEach(d => { d.className = 'done'; });
  tripOf(area).done.push(stop.id);
  tripOf(area).rightDone = tripOf(area).right;
  save();
  $('.field').innerHTML = window.ART3D?.star('big') || '';
  $('.bubble').innerHTML = '<span class="pic">💚</span>';
  $('.alien').classList.add('dance');
  sfx.fanfare();
  window.FX?.shake(0.6);
  window.FX?.fireworks(2);
  await voice.say(named(SAY.thanksFor(profile), SAY.thanks, stop.who), stop.who);
  if (!alive(id)) return;
  const ship = $('.dock .ship');
  sfx.whoosh();
  window.FX?.trail($('.flame', ship), 1000, { colors: ['#ffb347', '#ff7a1a', '#fff2a8'], vx: -120, r: 6 });
  await Promise.race([ship.animate([{ transform: 'none' }, { transform: 'translateX(80vw) translateY(-20vh) rotate(-15deg)' }],
    { duration: 1000, easing: 'ease-in', fill: 'forwards' }).finished, wait(1100)]);
  if (alive(id)) showMap();
}

function playTask(id, task, stop, area) {
  return new Promise(resolve => {
    const field = $('.field'), bubble = $('.bubble'), hopper = $('.dock .hopper');
    // The reference: shown, shown for a moment, or not at all (see the notes above AREAS in content.js).
    const hideable = !task.noref && !task.count && (task.ref === 'peek' || task.ref === 'none');
    const showRef = () => { bubble.innerHTML = task.bubble; bump(bubble); };
    if (hideable && task.ref === 'none') bubble.innerHTML = HIDDEN.none; else bubble.innerHTML = task.bubble;
    bump(bubble);
    let peekTimer = null;
    if (hideable && task.ref === 'peek') {
      peekTimer = setTimeout(() => { if (alive(id) && !finished) { bubble.innerHTML = HIDDEN.peek; bump(bubble); } }, PEEK_MS);
    }
    field.className = `field game-${task.game}`;
    field.innerHTML = task.count ? Array.from({ length: task.cans }, canHTML).join('') : task.items.map((it, i) => itemHTML(it, i)).join('');
    let misses = 0, got = 0, finished = false;

    const finish = async tankEntry => {
      finished = true;
      clearTimeout(peekTimer);
      if (!alive(id)) return resolve(); // they went back to the map while the last piece was still flying
      if (hideable) showRef();
      record(task, misses, area);
      tripOf(area).tank.push(tankEntry);
      save();
      $$('.item', field).forEach(el => { if (!el.classList.contains('gone')) el.classList.add('fade'); });
      sfx.good();
      try { await voice.say(task.praise); } catch (e) { report('praise: ' + (e && e.stack || e)); }
      await wait(250);
      resolve();
    };

    $$('.item', field).forEach((el, i) => el.onclick = async () => {
      if (finished || el.classList.contains('gone') || !alive(id)) return;
      if (task.count) {
        got++;
        el.classList.add('gone');
        $$('.count-dots i', bubble)[got - 1]?.classList.add('on');
        sfx.gulp();
        fly(el, hopper);
        if (got < task.count) return void voice.say(got);
        finished = true;
        await voice.say(got);
        await wait(300);
        return finish(task.tank);
      }
      const it = task.items[i];
      if (it.ok) {
        finished = true; // other taps while it flies don't count against them
        el.classList.add('gone');
        el.classList.remove('hint');
        try { await fly(el, hopper); } catch (e) { report('fly: ' + (e && e.stack || e)); }
        return finish(task.tank);
      }
      misses++;
      sfx.oops();
      el.classList.remove('shake');
      void el.offsetWidth;
      el.classList.add('shake');
      if (misses >= 2) {
        $('.item[data-ok="1"]', field).classList.add('hint');
        if (hideable) { clearTimeout(peekTimer); showRef(); } // a second miss brings the answer back
      }
      // Name what they tapped, then ask again.
      if (await voice.say(SAY.thats(it.wrong || it.speak)) && alive(id) && !finished) voice.say(task.prompt, stop.who);
    });

    voice.say(task.prompt, stop.who);
  });
}

// ---------- the Recycling Star: go over everything collected ----------

function showRecycle(area) {
  const trip = tripOf(area), tank = trip.tank;
  const id = newScene('recycle', `<div class="scene recycle">
    <div class="topbar"><span></span><div class="place">Recycling Star</div><span></span></div>
    <div class="pile">${tank.map((t, i) => itemHTML({ ...t, ok: true }, i, false)).join('')}</div>
    <div class="machine"><div class="mouth"></div><div class="sign">♻️</div><div class="lights"><i></i><i></i><i></i></div></div>
  </div>`);
  let left = tank.length;
  $$('.pile .item').forEach((el, i) => el.onclick = async () => {
    if (el.classList.contains('gone') || !alive(id)) return;
    el.classList.add('gone');
    sfx.gulp();
    voice.say(tank[i].speak);
    await fly(el, $('.machine .mouth'));
    if (--left === 0) celebrate(id, area);
  });
  voice.say(SAY.recycle);
  if (!left) celebrate(id, area);
}

async function celebrate(id, area) {
  const trip = tripOf(area);
  const shiny = trip.tank.length > 0 && trip.right >= Math.ceil(trip.tank.length * 0.8); // 12 of 15 first time
  const before = progress.trips;
  const sticker = STICKERS[before % STICKERS.length];
  const upgrade = UPGRADES[before];
  const had = progress.badges[area.id];
  const newBadge = !had || (shiny && !had.shiny);
  const opened = !had ? AREAS.find(a => a.strand === area.strand && a.level === area.level + 1) : null;
  if (newBadge) progress.badges[area.id] = { shiny: shiny || !!(had && had.shiny) };
  progress.trips++;
  progress.stickers.push(sticker);
  progress.open[area.id] = { done: [], tank: [], right: 0 };
  if (opened) progress.cur[area.strand] = opened.id;
  // Move on to the next subject so every subject keeps growing (grown-ups can switch this off).
  if (settings.mix) {
    const n = STRANDS.findIndex(s => s.id === area.strand);
    progress.strand = STRANDS[(n + 1) % STRANDS.length].id;
    progress.justWelcome = currentArea().id;
  } else progress.strand = area.strand;
  save();
  $('.machine').classList.add('shake');
  window.FX?.shake(0.5);
  await wait(900);
  if (!alive(id)) return;
  sfx.fanfare();
  confetti();
  window.FX?.shake(1);
  window.FX?.fireworks(5);
  const badge = newBadge ? area.badge : null;
  app.insertAdjacentHTML('beforeend', `<div class="sticker-pop">
    <div class="prizes"><div class="sticker">${sticker}</div>
      ${badge ? `<div class="medal ${progress.badges[area.id].shiny ? 'shiny' : ''}"><span>${badge.icon}</span></div>` : ''}
      ${upgrade ? `<div class="ship-wrap">${shipSVG(progress.trips, before)}</div>` : ''}</div>
    <button class="play" aria-label="Fly again">▶</button>${window.ART3D?.cheer(profile) || ''}</div>`);
  $('.sticker-pop .play').onclick = () => showMap();
  const lines = [SAY.sticker];
  if (badge) lines.push(SAY.badge(badge));
  if (badge && shiny) lines.push(SAY.shiny);
  if (opened) lines.push(SAY.opened(opened));
  if (upgrade) lines.push(SAY.upgrade(upgrade));
  for (const line of lines) {
    if (!(await voice.say(line)) || !alive(id)) return;
  }
}

// ---------- grown-ups ----------

function setupGear() {
  const gear = $('.gear'), tip = $('.tip');
  let timer = null;
  const cancel = () => { clearTimeout(timer); timer = null; gear.classList.remove('holding'); };
  gear.onpointerdown = e => {
    e.preventDefault();
    gear.classList.add('holding');
    tip.classList.add('show');
    setTimeout(() => tip.classList.remove('show'), 2000);
    timer = setTimeout(() => { cancel(); openSettings(); }, 1500);
  };
  gear.onpointerup = gear.onpointerleave = gear.onpointercancel = cancel;
  gear.oncontextmenu = e => e.preventDefault();
}

function statsHTML() {
  const rows = Object.entries(GAMES).map(([p, game]) => {
    const entries = Object.entries(progress.stats).filter(([k]) => k.startsWith(p + ':'))
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
    if (!entries.length) return '';
    const level = settings.choices === 'auto' && !game.count && !game.fixed ? ` <small class="muted">(${progress.levels[p] || 2} choices now)</small>` : '';
    return `<div class="stat-row"><b>${game.label}</b>${level} ${entries.map(([k, s]) => {
      const good = s.right / s.seen >= 0.8;
      return `<span class="chip ${good ? 'ok' : 'work'}" title="right first time ${s.right} of ${s.seen}">${k.slice(p.length + 1)} <small>${s.right}/${s.seen}</small></span>`;
    }).join('')}</div>`;
  }).join('');
  return rows || '<p class="muted">Nothing yet. Play a trip first.</p>';
}

function openSettings() {
  voice.stop();
  const opt = (v, cur, label) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${label}</option>`;
  const starts = STRANDS.map(s => `<label>${s.icon} ${s.name}: start at <select name="start-${s.id}">
    ${strandAreas(s.id).map(a => opt(a.level, startLevel(s.id), `level ${a.level}: ${a.name}`)).join('')}</select></label>`).join('');
  app.insertAdjacentHTML('beforeend', `<div class="modal"><form class="card">
    <h2>Grown-ups: ${esc(profile.name)}</h2>
    <p class="muted">These settings, the badges and the practice record belong to ${esc(profile.name)} only.</p>
    <label>Player's name
      <input name="playerName" value="${esc(profile.name)}" maxlength="${NAME_MAX * 2}" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false">
      <small>Up to ${NAME_MAX} letters. Changing it keeps all their progress.</small></label>
    <div class="swatches" role="radiogroup" aria-label="Rocket colour">${swatchesHTML(profile.color)}</div>
    <label>Letters to practice
      <input name="letters" value="${settings.letters}" autocomplete="off" autocapitalize="characters">
      <small>Start with the letters in your child's name. The wrong choices still use the whole alphabet.</small></label>
    <label>Letter style at the first letter levels <select name="letterCase">
      ${opt('upper', settings.letterCase, 'Capitals: A B C')}${opt('lower', settings.letterCase, 'Small letters: a b c')}
      ${opt('match', settings.letterCase, 'Matching: shows A, find a')}</select></label>
    <label>Choices on screen <select name="choices">
      ${opt('auto', settings.choices, 'Automatic: starts at 2, grows to 4 as they get it right')}
      ${[2, 3, 4].map(v => opt(v, settings.choices, v)).join('')}</select></label>
    <label>Mouse pointer <select name="glove">
      ${opt('big', settings.glove, 'Big glowing glove')}${opt('huge', settings.glove, 'Extra big glowing glove')}${opt('off', settings.glove, 'Normal pointer')}</select></label>
    ${window.ART3D?.available ? `<label>Pictures <select name="look">
      ${opt('drawn', window.ART3D.look, 'Drawn (the look so far)')}${opt('3d', window.ART3D.look, '3D toy look (a test)')}</select>
      <small>For everyone who plays on this phone or computer. 3D adds a warp between the map and a stop.</small></label>` : ''}
    <label class="row"><input type="checkbox" name="mix" ${settings.mix ? 'checked' : ''}> Switch subject after every trip
      (letters, numbers, shapes, words, math in turn; otherwise stay on the same subject until they pick another)</label>
    <label class="row"><input type="checkbox" name="voice" ${settings.voice ? 'checked' : ''}> Voice on</label>
    <h3>Where to start <small>(each subject is a ladder; a level opens when the one before it is finished)</small></h3>
    ${starts}
    <label class="row"><input type="checkbox" name="allAreas" ${settings.allAreas ? 'checked' : ''}> Open every level now
      (for a child who already knows the basics)</label>
    <h3>How they're doing <small>(green: right first time 4 out of 5 or better)</small></h3>
    ${statsHTML()}
    <p class="muted">Voice check: ${Object.keys(recorded).length} recorded lines loaded. ${voice.unrecorded.size
      ? `${voice.unrecorded.size} line(s) were read by the browser's own voice instead of a recording this visit, for example: “${[...voice.unrecorded].slice(0, 3).map(k => k.split('|')[1]).join('”, “')}”. Reload the page and tell Claude which levels.`
      : 'Every line this visit came from a recording.'}</p>
    <p class="muted">${progress.trips} ${progress.trips === 1 ? 'trip' : 'trips'} finished, ${badgeCount(progress)} of ${AREAS.length} badges.</p>
    <div class="buttons"><button type="button" class="reset">Start ${esc(profile.name)} over</button><button type="submit" class="save">Done</button></div>
    <p class="muted center"><button type="button" class="switch">Switch player or add one</button> <button type="button" class="remove">Remove ${esc(profile.name)}</button></p>
  </form></div>`);
  const form = $('.modal form');
  const apply = () => {
    const f = new FormData(form);
    changePlayer(profile, { name: f.get('playerName'), color: f.get('color') });
    settings.letters = String(f.get('letters')).toUpperCase().replace(/[^A-Z]/g, '') || ALPHABET.join('');
    settings.letterCase = f.get('letterCase');
    settings.choices = f.get('choices');
    settings.glove = f.get('glove');
    if (f.get('look')) window.ART3D?.set(f.get('look'));
    settings.mix = f.get('mix') === 'on';
    settings.allAreas = f.get('allAreas') === 'on';
    settings.voice = f.get('voice') === 'on';
    for (const s of STRANDS) {
      const old = settings.start[s.id] || 1;
      settings.start[s.id] = +f.get('start-' + s.id) || 1;
      // Moving a subject's starting point jumps to the new level.
      if (settings.start[s.id] !== old) delete progress.cur[s.id];
    }
    save();
    applyGlove();
  };
  form.onsubmit = e => {
    e.preventDefault();
    apply();
    showMap();
  };
  $('.switch', form).onclick = () => { apply(); showProfiles(); };
  $('.remove', form).onclick = () => {
    if (!confirm(`Remove ${profile.name} from this phone or computer? Their stickers, badges, rocket upgrades and practice record are wiped and cannot be brought back.`)) return;
    removePlayer(profile);
    $('.modal')?.remove();
    showProfiles(true);
  };
  $('.reset', form).onclick = () => {
    if (!confirm(`Wipe ${profile.name}'s stickers, badges, rocket upgrades and practice record?`)) return;
    replace(progress, DEFAULT_PROGRESS());
    save();
    showMap();
  };
}

// For testing in a browser console: __tr.answer() taps the right piece of trash.
window.__tr = {
  get scene() { return sceneName; },
  get profile() { return profile; },
  settings, progress, voice,
  get players() { return PLAYERS; },
  addPlayer, removePlayer, changePlayer, cleanName,
  // pick a player by id and open the map; for tests, an id nobody has yet makes a player called Sam
  play(id) { loadProfile(PLAYERS.find(p => p.id === id) || addPlayer({ id, name: 'Sam', color: 'purple' }) || PLAYERS[0]); showMap(true); },
  answer() { const el = $('.item[data-ok="1"]:not(.gone)'); if (el) el.click(); return !!el; },
  wrong() { const el = $('.item[data-ok="0"]'); if (el) el.click(); return !!el; },
  tapNext() { const el = $('.node.next'); if (el) el.click(); return !!el; },
  area(id) { const el = $(`.lvl[data-area="${id}"]`); if (el) el.click(); return !!el; },
  strand(id) { const el = $(`.area-tab[data-strand="${id}"]`); if (el) el.click(); return !!el; },
  stop(areaId, i) { runStop(AREAS.find(a => a.id === areaId), i); },
  makeTask(type, ref = 'show', extra = {}) { return makeTask({ type, ref, ...extra }, null); },
};

loadPlayers();
setupGlove();
setupTouch();
loadLists();
showTitle();
