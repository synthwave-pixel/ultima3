/**
 * boot.ts
 *
 * The GitHub Pages build's entry (VITE_LANDING=1 swaps index.html's game script for this one: tools/landing.ts): the
 * landing page on the site's address, else the game exactly as every other build starts it - from ?play (the Play
 * button's and the installed app's start_url) or when the page runs as an installed app. The landing loads nothing of
 * the game. After Ultima IV's landing (the owner's, 2026-12-19).
 */

import { shouldLand } from './landing.ts';

/** Whether the page runs as an installed app (a PWA's window, or an iPhone home-screen app). */
function installed(): boolean {
  const media = (q: string): boolean => typeof matchMedia === 'function' && matchMedia(q).matches;
  return (
    media('(display-mode: standalone)') ||
    media('(display-mode: fullscreen)') ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

if (shouldLand(location.search, installed())) void import('./page.ts').then((m) => m.showLanding());
else void import('../main.ts');
