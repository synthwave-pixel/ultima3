/**
 * page.ts
 *
 * The GitHub Pages landing page itself, after Ultima IV's (the owner's, 2026-12-19): the banner, the story, what's
 * new, the thirteen looks and a dungeon corridor on the left; on the right the visitor's download, play in the browser, the
 * other platforms, a note that the game files come with it, and the sibling games. Drawn in place of the game's canvas;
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
  windows: {
    name: 'Windows',
    note: 'Windows 10 or 11. If SmartScreen stops it, choose More info, then Run anyway.',
    button: 'Download for Windows',
    also: 'Portable version',
  },
  mac: { name: 'macOS', note: 'Apple Silicon, macOS 13 or later.', button: 'Download for Mac' },
  linux: { name: 'Linux', note: '64-bit AppImage. Make it executable, then run it.', button: 'Download the AppImage' },
  steamos: { name: 'Steam Deck / SteamOS', note: 'Install it in Desktop Mode, then add it to Steam.', button: 'Install on SteamOS' },
  android: {
    name: 'Android',
    note: 'Android 6 or later. Open the APK and allow the install when Android asks.',
    button: 'Download for Android',
  },
  ios: {
    name: 'iPhone & iPad',
    note: 'Safari deletes your saves if you stay away for a week. To keep them, tap Share, then Add to Home Screen, and play from there.',
    button: 'Play on iPhone or iPad',
  },
  chromeos: {
    name: 'Chromebook',
    note: 'Runs in Chrome. The install button in the address bar makes it an app.',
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
  [
    'Three sets of rules',
    "Modern is the recommended one: poison and hunger can't kill, and the turn timer is slower. Story also turns off hunger and the timer. Classic keeps the Apple II's rules.",
  ],
  [
    'Menus for commands',
    "Press A or Enter for a menu of what you can do where you stand. If you'd rather type letters, keyboard mode has the Apple II's commands.",
  ],
  [
    'A map and a journal',
    "The map shows what your party has seen, in each town and on each dungeon level. The journal keeps the clues you've heard and has a hint for each step of the quest.",
  ],
  [
    'Less of the grind',
    'One menu item casts the right heal, opens a chest safely or lights a dungeon. With Quick fights on, auto combat fights wandering monsters for you.',
  ],
  ['Portable saves', 'Export a save to a text file (JSON) and import it to another platform to keep playing.'],
  [
    'The original data files',
    "LairWare's data files are unchanged. Choose Classic rules and keyboard mode to play by the Apple II's rules and commands.",
  ],
];

const GITHUB = `https://github.com/${REPO}`;
const DOC = (file: string): string => `${GITHUB}/blob/main/${file}`;

/** Find out more: the repository's pages a player would want, the issues, the atlas, and the videos. `base` is the site's path. */
const more = (base: string): [string, string, string][] => [
  ['Report an issue', `${GITHUB}/issues`, 'Bugs and suggestions, on GitHub.'],
  ['More information', DOC('README.md'), 'Install steps for each platform, controls and credits.'],
  ['What changed', DOC('README.md#what-changed'), "Each change from LairWare's version, by area. It's long."],
  ['Every tile set', `${base}tiles.html`, "Each look's tiles, animated as in the game."],
  ['Showcase saves', DOC('showcase/README.md'), "Saves to import, from the opening to Exodus's castle."],
  ['Atlas & Guide', `${base}atlas/`, 'Maps of every town, castle and dungeon in Sosaria, with guides to quests, spells and monsters.'],
  ['History & Retrospective', 'https://youtu.be/N_m3u9MZ8NU', "Majuular's video about Ultima III."],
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
  const intel = here === 'mac' ? ` <a href="?play">On an Intel Mac, play in your browser.</a>` : '';
  const deck = here === 'linux' ? ` <a href="${esc(links.steamos.href)}">For a Steam Deck, get the SteamOS version.</a>` : '';
  // An Android tablet asking for the desktop site looks like Linux, but with touch.
  const tablet =
    here === 'linux' && (navigator.maxTouchPoints ?? 0) > 1
      ? ` <a href="${esc(links.android.href)}">For an Android tablet, get the Android version.</a>`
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
    <h2>Ultima III on a new engine</h2>
    <p>This is Ultima III rewritten in TypeScript from LairWare's Macintosh version. The game files come with it, and it runs on Windows, Mac, Linux, Steam Deck and Android, or in your browser.</p>
    <p>The maps, the dialogue and the quest come from LairWare's data files. The new code adds menus for the commands, a map that fills in as you explore, a quest journal and two new looks. You can play with a controller, a keyboard or a touch screen.</p>
    <h2>What's new</h2>
    <div class="cards">${WHATS_NEW.map(([t, d]) => `<div><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
    <h2>Thirteen looks</h2>
    <p>You can switch between them at any time from the Pause menu, under Visuals.</p>
    <div class="looks">${LOOKS.map(([src, name]) => `<figure><img src="${src}" loading="lazy" alt="The start of the game in the ${esc(name)} look">${esc(name)}</figure>`).join('')}</div>
    <h2>Dungeons</h2>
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
      <div class="need"><b>The game files are included.</b> It is built on Leon McNeill's LairWare version for the Macintosh, which Richard Garriott gave him permission to release.</div>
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
