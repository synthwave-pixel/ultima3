/**
 * page.ts
 *
 * The GitHub Pages landing page itself, after Ultima IV's (the owner's, 2026-12-19): the banner, the story, what's
 * new, the thirteen looks and a dungeon corridor on the left; on the right the visitor's download, play in the browser, the
 * other platforms, a note that nothing else is needed, and the sibling games. Drawn in place of the game's canvas;
 * nothing of the game is loaded. The pictures are made by tools/landing-art.sh.
 */

import './landing.css';
import { REPO, downloads, platformOf, type Platform } from './landing.ts';
import { registerSW } from 'virtual:pwa-register';

// The key art's lettering (art/fonts/), here only: the game itself never loads it.
import fell from '../../art/fonts/IMFeENrm28P.ttf?url';
import banner from './img/banner.jpg';
import plate from './img/plate.jpg';
import dungeon from './img/dungeon.jpg';
import remastered from './img/remastered.jpg';
import u32026 from './img/u3-2026.jpg';
import lairware from './img/lairware.jpg';
import pcVga from './img/pc-vga.jpg';
import nintendo from './img/nintendo.jpg';
import pcUltimaV from './img/pc-ultima-v.jpg';
import pcMcga from './img/pc-mcga.jpg';
import appleColor from './img/apple-ii-color.jpg';
import appleMono from './img/apple-ii-mono.jpg';
import macBw from './img/macintosh-b-w.jpg';
import pcEga from './img/pc-ega.jpg';
import pcCga from './img/pc-cga.jpg';
import c64 from './img/commodore-64.jpg';

/** Each platform's name, its note, and its main button's words (the second choice's where it has one). */
const PLATFORMS: Record<Platform, { name: string; note: string; button: string; also?: string }> = {
  windows: { name: 'Windows', note: 'For Windows 10 and 11.', button: 'Download for Windows', also: 'Portable version' },
  mac: { name: 'macOS', note: 'For Macs with Apple Silicon and macOS 13 or later.', button: 'Download for Mac' },
  linux: { name: 'Linux', note: 'For 64-bit Linux desktops.', button: 'Download the AppImage' },
  steamos: { name: 'Steam Deck / SteamOS', note: 'Install it in Desktop Mode, then add it to Steam.', button: 'Install on SteamOS' },
  android: {
    name: 'Android',
    note: 'For Android 6 and later. You install it from the downloaded file.',
    button: 'Download for Android',
  },
  ios: {
    name: 'iPhone & iPad',
    note: 'Play in Safari. To keep it, tap Share and then Add to Home Screen.',
    button: 'Play on iPhone or iPad',
  },
  chromeos: {
    name: 'Chromebook',
    note: 'Play in Chrome. To keep it, install it from the address bar.',
    button: 'Play on your Chromebook',
  },
};

/** The order the other platforms are listed in. */
const ORDER: Platform[] = ['windows', 'mac', 'linux', 'steamos', 'android', 'ios'];

/** The looks, the new ones first. Remastered's picture is shown larger (landing.css). */
const LOOKS: [string, string][] = [
  [remastered, 'Remastered'],
  [u32026, 'U3 2026'],
  [lairware, 'Lairware'],
  [pcVga, 'PC VGA'],
  [pcUltimaV, 'PC Ultima V'],
  [pcMcga, 'PC MCGA'],
  [pcEga, 'PC EGA'],
  [pcCga, 'PC CGA'],
  [appleColor, 'Apple II Color'],
  [appleMono, 'Apple II Mono'],
  [macBw, 'Macintosh B&W'],
  [c64, 'Commodore 64'],
  [nintendo, 'Nintendo'],
];

const WHATS_NEW: [string, string][] = [
  ['Play your way', 'Choose Modern, the easier Story mode, or Classic, which plays just like the original.'],
  ['No commands to memorize', 'Every action is in a menu. It works the same with a gamepad, a keyboard or a touch screen.'],
  ['A map and a journal', 'The map fills in as you explore. The journal gives just enough hints to finish without a guide.'],
  [
    'Less of the grind',
    'One button casts the right heal, opens a chest safely or lights a dungeon. A wandering fight can play out at once.',
  ],
  ['Saves that travel', 'Move a game between your computer, your phone and your Steam Deck.'],
  ['Still Ultima III', 'Not one of the original data files has been changed. The old rules and looks are all still there.'],
];

const GITHUB = `https://github.com/${REPO}`;
const DOC = (file: string): string => `${GITHUB}/blob/main/${file}`;

/** Find out more: the repository's pages a player would want, the issues, and the videos. `base` is the site's path. */
const more = (base: string): [string, string, string][] => [
  ['Report an issue', `${GITHUB}/issues`, "Found a bug, or something that doesn't feel right? Let us know on GitHub."],
  ['More information', DOC('README.md'), 'How to install and play, the settings, and the credits.'],
  ['What changed', DOC('README.md#what-changed'), 'Every change from the original, in full.'],
  ['Every tile set', `${base}tiles.html`, 'Every tile of every look, drawn and animated as the game draws it.'],
  ['Showcase saves', DOC('showcase/README.md'), "Saved games ready at some of Sosaria's sights."],
  [
    'History & Retrospective',
    'https://youtu.be/N_m3u9MZ8NU',
    'How Ultima III began, and how it started Origin Systems. A video retrospective by Majuular.',
  ],
  ['ChangeNode on YouTube', 'https://www.youtube.com/@ChangeNode', 'Video essays on software and game development.'],
];

/** The fonts: the key art's IM Fell English, and the game's own two (public/fonts) under the site's base. */
function loadFonts(base: string): void {
  for (const [family, url] of [
    ['U3 Fell', fell],
    ['U3 Atkinson', `${base}fonts/AtkinsonHyperlegibleMono.ttf`],
    ['U3 Pixel', `${base}fonts/Sixtyfour.ttf`],
  ]) {
    const face = new FontFace(family, `url(${url})`);
    document.fonts.add(face);
    void face.load().catch(() => {});
  }
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/**
 * A returning player's page: the game's service worker, installed when they played, would keep serving the landing of
 * the version they played (the game asks before it updates, main.ts). Here nothing is running to interrupt, so a
 * waiting update is taken at once and the page reloads as the new release. A first visit registers nothing: viewing
 * the page downloads none of the game.
 */
function freshen(): void {
  if (!location.protocol.startsWith('http') || import.meta.env.DEV || !navigator.serviceWorker?.controller) return;
  const update = registerSW({
    onNeedRefresh() {
      void update(true);
    },
  });
}

/** The landing page, drawn in place of the game: `version` the release's (VITE_RELEASE_VERSION), `base` the site's path. */
export function showLanding(
  version: string | undefined = import.meta.env.VITE_RELEASE_VERSION as string | undefined,
  base: string = import.meta.env.BASE_URL,
): void {
  freshen();
  loadFonts(base);
  const here = platformOf(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  const links = downloads(version || undefined, base);
  const p = PLATFORMS[here];
  const plays = links[here].href === '?play';
  // The game's page is fixed and unzoomable for play; the landing reads like any page.
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');
  // The canvas and the boot screen both go (compat.js takes the boot screen's going as the page having started).
  document.getElementById('stage')?.remove();
  document.body.classList.add('landing');
  document.title = 'Ultima III: Exodus';

  const others = ORDER.filter((k) => k !== here)
    .map((k) => `<a href="${esc(links[k].href)}"><b>${PLATFORMS[k].name}</b><span aria-hidden="true">›</span></a>`)
    .join('');
  const intel = here === 'mac' ? ` <a href="?play">Intel Mac? Play in your browser instead.</a>` : '';
  const deck = here === 'linux' ? ` <a href="${esc(links.steamos.href)}">Steam Deck? Use the SteamOS version.</a>` : '';
  // An Android tablet asking for the desktop site looks like Linux, but with touch.
  const tablet =
    here === 'linux' && (navigator.maxTouchPoints ?? 0) > 1
      ? ` <a href="${esc(links.android.href)}">On an Android tablet? Get the Android version.</a>`
      : '';
  const also = links[here].also && p.also ? `<a class="btn secondary" href="${esc(links[here].also.href)}">${p.also}</a>` : '';

  const page = document.createElement('div');
  page.className = 'landing-page';
  page.innerHTML = `
<div class="hero" role="img" aria-label="Exodus: Ultima III, 1983 to 2026, beside the demon from Denis Loubet's box painting" style="background-image:url(${banner})"></div>
<div class="wrap">
  <main>
    <h1 class="visually-hidden">Ultima III: Exodus</h1>
    <img class="plate" src="${plate}" width="960" height="576" alt="">
    <h2>The classic, rebuilt to play today</h2>
    <p>Sosaria is just as you remember it, and so is the hunt for Exodus. What's new is how it plays. You choose what to do from a menu instead of typing commands. A map fills in as you explore, and a journal keeps track of what you learn. You can play with a keyboard, a gamepad or a touch screen. Everything you need comes with it.</p>
    <h2>What's new</h2>
    <div class="cards">${WHATS_NEW.map(([t, d]) => `<div><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
    <h2>Thirteen looks, one game</h2>
    <div class="looks">${LOOKS.map(([src, name]) => `<figure><img src="${src}" loading="lazy" alt="The start of the game in the ${esc(name)} look">${esc(name)}</figure>`).join('')}</div>
    <h2>Below Sosaria</h2>
    <img class="plate" src="${dungeon}" loading="lazy" width="960" height="576" alt="A dungeon corridor in red brick, in the Remastered look">
    <h2>Find out more</h2>
    <div class="cards more-links">${more(base)
      .map(([t, href, d]) => `<div><h3><a href="${esc(href)}">${esc(t)}</a></h3><p>${d}</p></div>`)
      .join('')}</div>
  </main>
  <div class="rail">
    <aside class="side">
      <h2 class="panel-title">Begin thy quest</h2>
      <div class="note">${p.note}${intel}${deck}${tablet}</div>
      <a class="btn primary" href="${esc(links[here].href)}">${p.button}</a>
      ${also}
      ${plays ? '' : '<a class="btn secondary" href="?play">Play in your browser</a>'}
      <div class="list"><div>Other platforms</div>${others}</div>
      <div class="need"><b>Nothing else to buy.</b> The game comes with everything it needs. It is built on LairWare's Macintosh version, which Richard Garriott allowed Leon McNeill to release.</div>
    </aside>
    <div class="more">
      <h2 class="panel-title small">Also try Ultima IV and Ultima V</h2>
      <a href="https://synthwave-pixel.github.io/ultima4/">Ultima IV: Quest of the Avatar <span aria-hidden="true">›</span></a>
      <a href="https://synthwave-pixel.github.io/ultima5/">Ultima V: Warriors of Destiny <span aria-hidden="true">›</span></a>
    </div>
  </div>
</div>
<footer>${version ? `v${esc(version)} · ` : ''}<a href="https://github.com/${REPO}">Source and documentation</a> · Ultima is a trademark of Electronic Arts. This is an independent project and isn't affiliated with or endorsed by Electronic Arts or Origin Systems.</footer>`;
  document.body.prepend(page);
}
