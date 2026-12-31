/**
 * The map viewer, for every game. A page's list of things (li[data-x]) is the only source: each gets its pin from
 * there, so what the map shows and what the page says can't part. The look and the secrets switch are remembered for
 * the whole atlas. A look's squares come as a script (WALK.map), so a page opened from a folder works too.
 */
(() => {
  const root = document.documentElement;
  const box = document.querySelector('.map');
  const { game, looks, look: first } = JSON.parse(document.getElementById('atlas').textContent);
  const KEY = `atlas.${game}.`;
  const store = {
    get(k) { try { return localStorage.getItem(KEY + k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(KEY + k, v); } catch { /* private browsing: not remembered */ } },
  };

  // Secrets: off until asked for, or until a link points at one.
  const secrets = document.getElementById('secrets');
  function showSecrets(on, keep = true) {
    root.classList.toggle('secrets', on);
    if (secrets) secrets.checked = on;
    if (keep) store.set('secrets', on ? '1' : '');
    draw();
  }
  secrets?.addEventListener('change', () => showSecrets(secrets.checked));
  for (const b of document.querySelectorAll('.veil button')) b.addEventListener('click', () => showSecrets(true));

  const stage = box?.querySelector('.stage');
  const canvas = stage?.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  const layer = stage?.querySelector('.pins');
  const card = stage?.querySelector('.card');
  const picker = document.getElementById('look');
  let pic = null; // a big map's ready picture { img, px }, shown until someone zooms in further than it is sharp
  let art = null; // { sheet, img, whole, w, h, cells, people, secrets }
  // The floors: dungeon levels, storeys, or the one map. { map, w, h } of each.
  const floors = box ? JSON.parse(box.dataset.floors) : [];
  let floor = 0;
  let size = floors[0] ?? { w: 1, h: 1 };
  // The view: the map square at the stage's middle, and how many times the fitted size it is drawn at.
  const view = { x: size.w / 2, y: size.h / 2, zoom: 1 };

  const asked = new URLSearchParams(location.search).get('look');
  /** Unfolds whatever an element is folded into. */
  const unfold = (el) => { for (let d = el; d; d = d.parentElement) if (d.tagName === 'DETAILS') d.open = true; };
  /** A link to a heading, or to anything in folded text, opens it. */
  function toText() {
    const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!el || el.matches('[data-x]')) return;
    if (el.closest('.secret') && !root.classList.contains('secrets')) showSecrets(true, false);
    unfold(el);
    el.scrollIntoView({ block: 'start' });
  }

  let look = [asked, store.get('look'), first].find((s) => looks.includes(s));
  if (picker) picker.value = look;
  picker?.addEventListener('change', () => { look = picker.value; store.set('look', look); load(); pictures(); });

  const loaded = new Map();
  window.WALK = { map: (l, m, data) => loaded.set(`${l}/${m}`, data) };
  const script = (src) => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => no(new Error(src));
    document.head.append(s);
  });
  /** A map in a look: its sheet's picture, and the cell on each square. */
  async function fetchMap(wanted, id) {
    const key = `${wanted}/${id}`;
    if (!loaded.has(key)) await script(`maps/${wanted}/${id}.js`);
    const d = loaded.get(key);
    if (!d.img) {
      const img = new Image();
      img.src = `maps/${d.file}`;
      await img.decode();
      const raw = atob(d.cells);
      d.grid = Array.from({ length: d.w * d.h }, (_, i) => raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8));
      d.whole = [null, null];
      d.img = img;
    }
    return d;
  }
  async function load() {
    if (!box) return;
    const [wanted, on] = [look, floor];
    const { map, view: ready } = floors[on];
    try {
      const d = await (ready ? fetchPic(wanted, map) : fetchMap(wanted, map));
      if (wanted !== look || on !== floor) return; // another was chosen meanwhile
      forget();
      if (ready) { pic = { img: d, ...ready }; art = null; } else art = d;
      stage.removeAttribute('aria-busy');
      draw();
    } catch (e) {
      say('<h3>The map didn’t load</h3><p>Check your connection, then reload the page.</p>');
      console.error(e);
    }
  }

  const pics = new Map();
  async function fetchPic(wanted, id) {
    const key = `${wanted}-${id}`;
    if (!pics.has(key)) {
      const img = new Image();
      img.src = `maps/${key}-view.webp`;
      await img.decode();
      pics.set(key, img);
    }
    return pics.get(key);
  }
  /** The squares of a map that has a ready picture: asked for once someone zooms in. Until they come, the picture stays. */
  let asking = '';
  async function sharpen() {
    const [wanted, on] = [look, floor];
    const key = `${wanted}/${floors[on].map}`;
    if (asking === key) return;
    asking = key;
    try {
      const d = await fetchMap(wanted, floors[on].map);
      if (wanted === look && on === floor) { art = d; draw(); }
    } catch (e) { console.error(e); } // the next zoom tries again
    if (asking === key) asking = '';
  }
  // Those squares are put together in blocks of 16 by 16, and only the blocks on screen.
  const BLOCK = 16;
  const blocks = new Map();
  function forget() {
    for (const c of blocks.values()) c.width = 0; // gives the memory back at once
    blocks.clear();
  }
  function block(bx, by, px, key) {
    const c = document.createElement('canvas');
    c.width = c.height = BLOCK * px;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = px < art.cell;
    g.imageSmoothingQuality = 'high';
    const [x0, y0] = [bx * BLOCK, by * BLOCK];
    for (const [x, y, n] of shown(x0, y0, x0 + BLOCK - 1, y0 + BLOCK - 1)) g.drawImage(art.img, (n % art.cols) * art.cell, Math.floor(n / art.cols) * art.cell, art.cell, art.cell, (x - x0) * px, (y - y0) * px, px, px);
    blocks.set(key, c);
    return c;
  }
  /** Draws a map that has a ready picture: a square is p pixels, and the map's corner is at ox, oy. */
  function paintBig(p, ox, oy, cw, ch) {
    const on = root.classList.contains('secrets');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const k = pic.px;
    ctx.drawImage(pic.img, 0, 0, size.w * k, size.h * k, ox, oy, size.w * p, size.h * p);
    if (on) pic.secrets.forEach(([x, y], i) => ctx.drawImage(pic.img, (i % size.w) * k, (size.h + Math.floor(i / size.w)) * k, k, k, ox + x * p, oy + y * p, p, p));
    if (p <= k * 1.15) return; // sharp enough
    if (!art) { sharpen(); return; }
    const px = Math.min(p <= 16 ? 16 : 32, art.cell);
    ctx.imageSmoothingEnabled = p < px;
    const b = BLOCK * p;
    const [mx, my] = [(cw / 2 - ox) / b - 0.5, (ch / 2 - oy) / b - 0.5];
    const near = [];
    for (let y = Math.max(0, Math.floor(-oy / b)); y * BLOCK < size.h && oy + y * b < ch; y++)
      for (let x = Math.max(0, Math.floor(-ox / b)); x * BLOCK < size.w && ox + x * b < cw; x++) near.push([x, y, Math.hypot(x - mx, y - my)]);
    near.sort((m, n) => m[2] - n[2]); // the middle first
    // A few at a time, so that moving about stays smooth. The picture shows where one is still to come.
    const until = performance.now() + 10;
    let more = false;
    for (const [x, y] of near) {
      const key = `${px}${on ? 's' : ''}:${x},${y}`;
      let c = blocks.get(key);
      if (c) { blocks.delete(key); blocks.set(key, c); } // the last used go last
      else if (performance.now() < until) c = block(x, y, px, key);
      else { more = true; continue; }
      const [x0, y0, x1, y1] = [ox + x * b, oy + y * b, ox + (x + 1) * b, oy + (y + 1) * b].map(Math.round);
      ctx.drawImage(c, x0, y0, x1 - x0, y1 - y0);
    }
    // Keeps what is on screen, and as much again as 64 MB holds.
    const keep = Math.max(near.length, (64 << 20) / 4 / (BLOCK * px) ** 2);
    for (const [key, c] of blocks) { if (blocks.size <= keep) break; c.width = 0; blocks.delete(key); }
    if (more) draw();
  }

  /** Pictures in the page (canvas.tile[data-n], the nth square of data-tiles), in the look chosen. */
  async function pictures() {
    const wanted = look;
    for (const c of document.querySelectorAll('canvas.tile')) {
      const d = await fetchMap(wanted, c.dataset.tiles);
      if (wanted !== look) return;
      const n = d.grid[+c.dataset.n];
      c.width = c.height = d.cell;
      c.getContext('2d').drawImage(d.img, (n % d.cols) * d.cell, Math.floor(n / d.cols) * d.cell, d.cell, d.cell, 0, 0, d.cell, d.cell);
    }
  }

  /** What the map shows now within these squares, as [x, y, cell]: the ground, then who and what stands on it. */
  function* shown(x0 = 0, y0 = 0, x1 = art.w - 1, y1 = art.h - 1) {
    for (let y = Math.max(0, y0); y <= Math.min(art.h - 1, y1); y++)
      for (let x = Math.max(0, x0); x <= Math.min(art.w - 1, x1); x++) {
        const n = art.grid[y * art.w + x];
        if (n !== 0xffff) yield [x, y, n];
      }
    const inside = ([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    yield* (art.people ?? []).filter(inside);
    if (root.classList.contains('secrets')) yield* (art.secrets ?? []).filter(inside);
  }
  /** The whole map in one picture, for when a square is small: drawing it down in one go leaves no seams. */
  // At most 4096 pixels a side, which every phone can hold.
  const wholePx = () => Math.min(32, art.cell, Math.floor(4096 / Math.max(art.w, art.h)));
  function whole() {
    const which = root.classList.contains('secrets') ? 1 : 0;
    if (art.whole[which]) return art.whole[which];
    const c = document.createElement('canvas');
    const px = wholePx();
    c.width = art.w * px; c.height = art.h * px;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = px < art.cell;
    g.imageSmoothingQuality = 'high';
    for (const [x, y, n] of shown()) g.drawImage(art.img, (n % art.cols) * art.cell, Math.floor(n / art.cols) * art.cell, art.cell, art.cell, x * px, y * px, px, px);
    return (art.whole[which] = c);
  }

  const cellPx = () => Math.min(stage.clientWidth / size.w, stage.clientHeight / size.h) * view.zoom;
  // Close enough at the most to see a square well, whatever the map's size.
  const most = () => Math.max(8, size.w / 8);
  let queued = false;
  function draw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; paint(); });
  }
  function clamp() {
    view.zoom = Math.min(most(), Math.max(1, view.zoom));
    for (const [k, n, px] of [['x', size.w, stage.clientWidth], ['y', size.h, stage.clientHeight]]) {
      const half = px / cellPx() / 2;
      view[k] = half * 2 >= n ? n / 2 : Math.min(n - half, Math.max(half, view[k]));
    }
  }
  function paint() {
    if (!stage?.clientWidth) return;
    clamp();
    const [W, H] = [stage.clientWidth, stage.clientHeight];
    const c = cellPx();
    const left = W / 2 - view.x * c;
    const top = H / 2 - view.y * c;
    const dpr = window.devicePixelRatio || 1;
    const [cw, ch] = [Math.round(W * dpr), Math.round(H * dpr)];
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, cw, ch);
    if (pic) paintBig(c * dpr, left * dpr, top * dpr, cw, ch);
    else if (art) {
      const p = c * dpr;
      const [ox, oy] = [left * dpr, top * dpr];
      ctx.imageSmoothingEnabled = p < art.cell;
      ctx.imageSmoothingQuality = 'high';
      if (p <= Math.max(wholePx(), art.cell < 32 ? 32 : 0) && size.w <= 128 || p <= wholePx()) ctx.drawImage(whole(), ox, oy, size.w * p, size.h * p);
      else for (const [x, y, n] of shown(Math.floor(-ox / p), Math.floor(-oy / p), Math.ceil((cw - ox) / p), Math.ceil((ch - oy) / p))) {
        const [x0, y0, x1, y1] = [ox + x * p, oy + y * p, ox + (x + 1) * p, oy + (y + 1) * p].map(Math.round);
        if (x1 < 0 || y1 < 0 || x0 > cw || y0 > ch) continue;
        ctx.drawImage(art.img, (n % art.cols) * art.cell, Math.floor(n / art.cols) * art.cell, art.cell, art.cell, x0, y0, x1 - x0, y1 - y0);
      }
    }
    layer.style.setProperty('--cell', `${c}px`);
    for (const el of layer.children) {
      const [x, y] = [left + el.at[0] * c, top + el.at[1] * c];
      const mid = el.classList.contains('num') ? c / 2 - 12 : 0;
      el.style.transform = `translate(${x + mid}px, ${y + mid}px)`;
    }
    stage.classList.toggle('zoomed', view.zoom > 1.01);
    stage.classList.toggle('crowded', c < 14);
    for (const b of box.querySelectorAll('[data-do=in]')) b.disabled = view.zoom >= most();
    for (const b of box.querySelectorAll('[data-do=out], [data-do=fit]')) b.disabled = view.zoom <= 1;
  }

  // The pins, from the page's own list.
  const things = box ? [...document.querySelectorAll('[data-x]')] : [];
  const pinOf = new Map();
  for (const li of things) {
    const link = li.dataset.href;
    const pin = document.createElement('a');
    pin.href = link || `#${li.id}`;
    pin.at = [+li.dataset.x, +li.dataset.y];
    if (li.classList.contains('secret')) pin.classList.add('secret');
    const name = li.dataset.name;
    if (li.dataset.kind) {
      pin.className += ` pin place ${li.dataset.kind}`;
      pin.dataset.side = li.dataset.side || 'r';
      const s = document.createElement('span');
      s.textContent = name;
      pin.append(s);
    } else {
      pin.className += ' pin num';
      pin.textContent = li.querySelector('.num').textContent;
      pin.setAttribute('aria-label', name);
      pin.title = name;
    }
    if (li.hasAttribute('data-box')) { pin.classList.replace('num', 'box'); pin.textContent = ''; }
    pin.draggable = false;
    // The address may already be this one, when the hash wouldn't change.
    if (!link) pin.addEventListener('click', () => location.hash === `#${li.id}` && follow());
    pin.floor = +(li.dataset.floor ?? 0);
    pinOf.set(li.id, pin);
    layer.append(pin);
    // The same thing on other squares: each a pin of its own that tells the same.
    for (const xy of li.dataset.also?.split(' ') ?? []) {
      const twin = pin.cloneNode(true);
      twin.at = xy.split(',').map(Number);
      twin.floor = pin.floor;
      twin.classList.add('also');
      twin.tabIndex = -1;
      twin.addEventListener('click', (e) => { e.preventDefault(); history.replaceState(null, '', `#${li.id}`); choose(li, twin.at, twin); });
      layer.append(twin);
    }
  }
  let spot = null;
  // Opened in the list, a thing is marked on the map too.
  for (const li of things) li.querySelector('details')?.querySelector('summary').addEventListener('click', (e) => {
    if (!e.currentTarget.parentElement.open) choose(li, [+li.dataset.x, +li.dataset.y], pinOf.get(li.id), true);
    else if (li.classList.contains('on')) hush();
  });

  // Floors: the list and the pins are those of the one shown.
  const tabs = [...document.querySelectorAll('[data-go]')];
  function goFloor(n) {
    const changed = n !== floor;
    floor = n;
    size = floors[n];
    for (const t of tabs) t.setAttribute('aria-pressed', String(+t.dataset.go === n));
    for (const el of document.querySelectorAll('[data-floor]')) el.hidden = +el.dataset.floor !== n;
    for (const p of layer.children) p.hidden = (p.floor ?? n) !== n;
    if (changed) { art = pic = null; forget(); view.zoom = 1; stage.setAttribute('aria-busy', 'true'); load(); draw(); }
  }
  for (const t of tabs) t.addEventListener('click', () => { hush(); goFloor(+t.dataset.go); history.replaceState(null, '', floor ? `#${floor + 1}` : location.pathname + location.search); });

  function say(html, y = 0) {
    card.innerHTML = `<button class="x" type="button" aria-label="Close">×</button>${html}`;
    card.classList.toggle('top', y > view.y); // away from what it tells of
    card.hidden = false;
    card.querySelector('.x').addEventListener('click', hush);
  }
  function hush() {
    card.hidden = true;
    spot?.remove(); spot = null;
    for (const el of document.querySelectorAll('.on')) el.classList.remove('on');
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }

  /** Goes where the address points: #healer, a thing in the list; #48,10, a square; #3, a floor; #3:9,11, a square there. */
  function follow() {
    const hash = decodeURIComponent(location.hash.slice(1));
    const [, level, square0] = /^(?:(\d+)(?::|$))?(?:(\d+,\d+)$)?/.exec(hash);
    if (level && floors[level - 1]) goFloor(level - 1);
    const square = /^(\d+),(\d+)$/.exec(square0 ?? '');
    const li = square ? null : things.find((t) => t.id === hash);
    if (!square && !li) return;
    if (li) goFloor(+(li.dataset.floor ?? 0));
    choose(li, square ? [+square[1], +square[2]] : [+li.dataset.x, +li.dataset.y], li && pinOf.get(li.id));
  }
  /** Marks a thing or a square, and brings it to the middle. `quiet`: from the list, where its text has just opened. */
  function choose(li, [x, y], pin, quiet = false) {
    for (const el of document.querySelectorAll('.on')) el.classList.remove('on');
    spot?.remove(); spot = null;
    if (x >= size.w || y >= size.h) return;
    if (li?.classList.contains('secret') && !root.classList.contains('secrets')) showSecrets(true, false);
    view.x = x + 0.5; view.y = y + 0.5;
    if (!quiet) view.zoom = Math.max(view.zoom, size.w / 26);
    clamp();
    if (li) {
      li.classList.add('on');
      pin.classList.add('on');
      if (quiet) card.hidden = true;
      else {
        const text = li.querySelector('.text, .about');
        unfold(li.querySelector('details') ?? li);
        say(`${li.dataset.kind ? '' : li.querySelector('h3').outerHTML}${text?.innerHTML ?? ''}`, y);
      }
    } else {
      spot = document.createElement('div');
      spot.className = 'spot';
      spot.at = [x, y];
      layer.append(spot);
    }
    const r = stage.getBoundingClientRect();
    if (!quiet && (r.top < 0 || r.bottom > innerHeight)) box.scrollIntoView({ block: 'start' });
    draw();
  }
  addEventListener('hashchange', toText);
  if (!box) { showSecrets(store.get('secrets') === '1', false); pictures(); toText(); return; }
  addEventListener('hashchange', follow);

  // Moving about: drag, pinch, buttons, keys, and the wheel with Ctrl or Command (alone it scrolls the page).
  function zoomAt(k, px = stage.clientWidth / 2, py = stage.clientHeight / 2) {
    const [dx, dy] = [px - stage.clientWidth / 2, py - stage.clientHeight / 2];
    const before = cellPx();
    view.zoom = Math.min(most(), Math.max(1, view.zoom * k));
    const after = cellPx();
    view.x += dx / before - dx / after;
    view.y += dy / before - dy / after;
    draw();
  }
  const touches = new Map();
  let moved = 0;
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.card') || e.button) return;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 1) moved = 0;
  });
  addEventListener('pointermove', (e) => {
    const was = touches.get(e.pointerId);
    if (!was) return;
    const now = [e.clientX, e.clientY];
    const [dx, dy] = [now[0] - was[0], now[1] - was[1]];
    moved += Math.abs(dx) + Math.abs(dy);
    if (touches.size === 2) {
      const other = [...touches].find(([k]) => k !== e.pointerId)[1];
      const far = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
      const r = stage.getBoundingClientRect();
      zoomAt(far(now) / far(was), (now[0] + other[0]) / 2 - r.left, (now[1] + other[1]) / 2 - r.top);
    } else if (moved > 4) {
      stage.classList.add('dragging');
      view.x -= dx / cellPx(); view.y -= dy / cellPx();
      draw();
    }
    touches.set(e.pointerId, now);
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => {
    touches.delete(e.pointerId);
    if (!touches.size) stage.classList.remove('dragging');
  });
  // A drag that ends on a pin isn't a click on it.
  stage.addEventListener('click', (e) => { if (moved > 4 && !e.target.closest('.card')) { e.preventDefault(); e.stopPropagation(); } }, true);
  stage.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey && !box.classList.contains('full')) return;
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  stage.addEventListener('dblclick', (e) => {
    if (e.target.closest('.card, .pin')) return;
    const r = stage.getBoundingClientRect();
    zoomAt(2, e.clientX - r.left, e.clientY - r.top);
  });
  const full = box.querySelector('[data-do=full]');
  function expand(on) {
    box.classList.toggle('full', on);
    document.body.style.overflow = on ? 'hidden' : '';
    full.textContent = on ? 'Close' : 'Full screen';
    draw();
  }
  const DO = { in: () => zoomAt(1.6), out: () => zoomAt(1 / 1.6), fit: () => { view.zoom = 1; draw(); }, full: () => expand(!box.classList.contains('full')) };
  for (const b of box.querySelectorAll('[data-do]')) b.addEventListener('click', DO[b.dataset.do]);
  stage.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step && view.zoom > 1) { view.x += step[0] * 3; view.y += step[1] * 3; draw(); }
    else if (e.key === '+' || e.key === '=') zoomAt(1.6);
    else if (e.key === '-') zoomAt(1 / 1.6);
    else return;
    e.preventDefault();
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!card.hidden) hush();
    else if (box.classList.contains('full')) expand(false);
  });

  new ResizeObserver(draw).observe(stage);
  showSecrets(store.get('secrets') === '1', false);
  if (floors.length > 1) goFloor(0);
  load();
  pictures();
  follow();
  toText();
})();

// ChangeNode's playlist. Closed, it stays closed on every atlas page until the browser is: a cookie with no date, and
// this tab's own store where there are no cookies (a page opened from disk).
(() => {
  const box = document.querySelector('.playlist');
  if (!box || document.documentElement.classList.contains('no-playlist')) return;
  const screen = box.querySelector('.screen');
  if (location.protocol === 'file:') {
    // YouTube won't play in a page that has no address.
    screen.innerHTML = '<a class="btn" href="https://www.youtube.com/playlist?list=' + box.dataset.list + '">Watch on YouTube</a>';
  } else {
    const player = document.createElement('iframe');
    player.title = 'Ultima videos from ChangeNode';
    player.loading = 'lazy';
    player.allow = 'encrypted-media; picture-in-picture; fullscreen';
    player.allowFullscreen = true;
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    player.src = 'https://www.youtube-nocookie.com/embed/videoseries?list=' + box.dataset.list;
    screen.append(player);
  }
  box.querySelector('.x').addEventListener('click', () => {
    document.cookie = 'atlas.playlist=off; path=/; SameSite=Lax';
    try { sessionStorage.setItem('atlas.playlist', 'off'); } catch { /* no store: hidden on this page only */ }
    document.documentElement.classList.add('no-playlist');
    screen.replaceChildren(); // and stops playing
  });
})();
