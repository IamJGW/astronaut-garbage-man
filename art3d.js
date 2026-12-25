// Astronaut Garbage Man: the 3D look (a test, off unless chosen). The pictures in art3d/ were rendered in Blender by
// tools/make_art.sh: the rocket (every upgrade, each player colour), the hero waving and cheering, trash bags, a can,
// a turning gold star and a warp tunnel.
// The switch is for the whole device, not one child: grown-up settings, "Pictures", or add ?look=3d (or ?look=drawn)
// to the address. Off, nothing here is loaded or shown and the game looks exactly as before.
// game.js asks ART3D for each picture and draws its own when the answer is empty; if this file is missing it still runs.
const ART3D = (() => {
  const D = window.ART3D_DATA || null; // art3d/manifest.js: what was rendered
  const KEY = 'trashrocket.look', DIR = 'art3d/';
  const asked = new URLSearchParams(location.search).get('look');
  let look = 'drawn';
  try { look = localStorage.getItem(KEY) || 'drawn'; } catch { /* private browsing */ }
  if (asked === '3d' || asked === 'drawn') look = asked;
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const on = () => !!D && look === '3d';
  const box = b => `left:${b[0]}%;top:${b[1]}%;width:${b[2]}%;height:${b[3]}%`;
  // rockets are rendered per colour (PAINTS in content.js); a player's colour picks theirs
  const who = p => (p && D.ships.who.includes(p.color) ? p.color : D.ships.who[0]);
  const known = p => !p || D.ships.who.includes(p.color); // a colour with no 3D rocket yet stays drawn

  // Fetch the pictures ahead of time so nothing pops in late. Each is asked for once.
  const loaded = {};
  function need(name) {
    if (!loaded[name]) { loaded[name] = new Image(); loaded[name].src = DIR + name + '.webp'; }
    return loaded[name];
  }
  const ready = name => { const i = need(name); return i.complete && i.naturalWidth > 0; };
  function preload(p) {
    if (!on()) return;
    ['flame', 'flame-blue', 'can', 'star', 'tunnel', 'hero-wave', 'ground'].forEach(need);
    for (let i = 0; i < D.bags; i++) need('bag-' + i);
    if (p && known(p)) need('hero-cheer-' + p.color);
  }
  function apply() {
    document.documentElement.classList.toggle('look3d', on());
    preload();
  }
  function set(v) {
    look = v === '3d' ? '3d' : 'drawn';
    try { localStorage.setItem(KEY, look); } catch { /* private browsing */ }
    apply();
  }

  // The rocket with the upgrades from the first `owned` trips. The flame and the hopper are boxes laid over the picture,
  // so the game's sparks and flying trash find them just as they do on the drawn rocket.
  function ship(owned, fresh, p) {
    if (!on() || !known(p)) return '';
    const n = Math.max(0, Math.min(D.ships.stages - 1, owned));
    const name = `ship-${who(p)}-${n}`;
    need(name);
    need(`ship-back-${who(p)}-${n}`); // the same rocket from behind, ready for the warp
    const blue = n >= 4 ? [D['flame-blue-2'], D['flame-blue']].map(b =>
      `<i class="flame" style="${box(b)};background-image:url(${DIR}flame-blue.webp)"></i>`).join('') : '';
    return `<div class="ship ship3d${fresh >= 0 ? ' fresh3d' : ''}" role="img" aria-label="The trash rocket">${blue}
      <i class="flame" style="${box(D.flame)};background-image:url(${DIR}flame.webp)"></i>
      <img src="${DIR}${name}.webp" alt="" draggable="false">
      <i class="hopper" style="${box(D.hopper)}"></i></div>`;
  }
  // A strip of frames played over and over (the hero waving, the star turning).
  const strip = (cls, name, label) => { need(name);
    return `<div class="${cls} strip3d" style="background-image:url(${DIR}${name}.webp)"${label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'}></div>`; };
  const hero = () => (on() ? strip('hero hero3d', 'hero-wave', 'The Astronaut Garbage Man') : '');
  const star = (cls = '') => (on() ? strip('star3d ' + cls, 'star') : '');
  // The end of a trip: the hero jumps for joy in a corner and two gold stars turn above.
  const cheer = p => (on() && p && known(p) ? strip('cheer3d', 'hero-cheer-' + p.color) + star('left') + star('right') : '');
  const bag = i => (on() ? `;--bag:url(${DIR}bag-${i % D.bags}.webp)` : '');
  const can = () => (on() ? `<img class="can3d" src="${DIR}can.webp" alt="" draggable="false">` : '');

  // An emoji the game uses as a character, a place or a button, as its rendered picture. It is sized like the emoji was
  // (by the text size around it), so every layout stays as it is.
  const pic = e => (on() && D.pics && D.pics[e] ? `<img class="pic3d" src="${DIR}pic-${D.pics[e]}.webp" alt="" draggable="false">` : '');

  // Things in the sky behind a screen: two soft clouds of colour, a big planet and a small one that drift a little, and
  // rocks that tumble slowly across. Which ones, and where, is picked from the screen's own colours, so a place always
  // looks the same. Everything only moves or turns (cheap for a phone) and sits behind the game.
  const SKY = ['sky-ringed', 'sky-blue', 'sky-purple', 'sky-moon'];
  const SPOTS3D = [[[62, 4, 34], [24, 20, 12]], [[-6, 30, 36], [70, 10, 13]], [[36, -6, 30], [82, 34, 14]], [[70, 36, 38], [14, 8, 12]]];
  const CLOUDS = ['#ff5d8f', '#5ef2ff', '#b98cff', '#ffcc33', '#3ecf6e', '#4f8dff'];
  function backdrop(el, name) {
    if (!on() || !D.scenery || !el || el.querySelector(':scope > .bg3d')) return;
    const key = name + (el.getAttribute('style') || '');
    let h = 7;
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    // On the map and at a stop the planets keep to the gaps, clear of the places, the trash and the rocket.
    const spot = name === 'map' ? [[39, 58, 24], [73, 5, 10]] : name === 'stop' ? [[[66, 3, 22], [20, 6, 10]], [[15, 2, 20], [72, 10, 11]]][h % 2]
      : SPOTS3D[h % SPOTS3D.length], big = SKY[(h >>> 3) % SKY.length], little = SKY[((h >>> 3) + 1 + (h >>> 7) % 3) % SKY.length];
    // On the map only the blue and purple planets are used: a moon or a ringed planet there would look like a place to tap.
    const [far, near] = name === 'map' ? (h % 2 ? ['sky-blue', 'sky-purple'] : ['sky-purple', 'sky-blue']) : [big, little];
    const c1 = CLOUDS[(h >>> 5) % CLOUDS.length], c2 = CLOUDS[((h >>> 5) + 2) % CLOUDS.length];
    const img = (cls, file, [x, y, w], extra = '') =>
      `<img class="${cls}" src="${DIR}${file}.webp" alt="" style="left:${x}%;top:${y}%;width:${w}vmin;${extra}">`;
    const rocks = [0, 1].map(i => `<img class="rock r${i}" src="${DIR}sky-rock-${(h + i) % 2}.webp" alt="" style="top:${12 + ((h >>> (9 + i * 3)) % 45)}%;animation-delay:-${(h >>> (4 + i * 5)) % 60}s">`).join('');
    el.classList.add('has-bg3d');
    el.insertAdjacentHTML('afterbegin', `<div class="bg3d ${name}" aria-hidden="true">
      <i class="cloud a" style="--cc:${c1}"></i><i class="cloud b" style="--cc:${c2}"></i>
      ${img('far', far, spot[0])}${img('near', near, spot[1])}${rocks}</div>`);
  }

  // The warp between the map and a stop: the rocket dives into a tunnel of light, the screen flashes, the stop appears.
  // Returns nothing when there is no warp to play (3D look off, less motion asked for, pictures not here yet).
  // Otherwise the promise ends at the flash: change the scene then, and the flash fades off the new one.
  function warp(p, owned) {
    if (!on() || !known(p) || reduced()) return null;
    const back = `ship-back-${who(p)}-${Math.max(0, Math.min(D.ships.stages - 1, owned))}`;
    if (!ready('tunnel') || !ready(back)) return null; // next time
    const el = document.createElement('div');
    el.className = 'warp3d';
    el.innerHTML = `<div class="tunnel strip3d" style="background-image:url(${DIR}tunnel.webp)"></div><div class="glow"></div>
      <img class="rocket" src="${DIR}${back}.webp" alt=""><div class="flash"></div>`;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('out'), 950);
    setTimeout(() => el.remove(), 1400);
    return new Promise(done => setTimeout(done, 950));
  }

  apply();
  return { get available() { return !!D; }, get on() { return on(); }, get look() { return look; }, set, preload,
    ship, hero, star, cheer, bag, can, warp, ready, need, pic, backdrop };
})();
window.ART3D = ART3D;
