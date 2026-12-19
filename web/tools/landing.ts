/**
 * The GitHub Pages landing page's switch, after Ultima IV's (the owner's, 2026-12-19). With VITE_LANDING=1 - set by
 * the release run's site job and "Redeploy the latest release" alone - index.html's game script becomes
 * src/landing/boot.ts, which shows the landing page on the site's address and starts the game from ?play or an
 * installed app; and the installed app starts at ?play. Without it the build is as it always was.
 */

import type { Plugin } from 'vite';

/** Whether this build is the Pages site's, with its landing page. */
export const LANDING = process.env.VITE_LANDING === '1';

const GAME_SCRIPT = '<script type="module" src="/src/main.ts"></script>';
const BOOT_SCRIPT = '<script type="module" src="/src/landing/boot.ts"></script>';

/** index.html's game script swapped for the landing's boot, in the Pages build only. */
export function pagesLanding(): Plugin {
  return {
    name: 'pages-landing',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (!LANDING || !/(^|\/)index\.html$/.test(ctx.filename)) return html;
        if (!html.includes(GAME_SCRIPT)) throw new Error("pages-landing: index.html's game script is not where the landing expects it");
        return html.replace(GAME_SCRIPT, BOOT_SCRIPT);
      },
    },
  };
}

/** The manifest's start, in the Pages build: the game, never the landing (an installed copy plays). */
export const landingManifest = (): { start_url?: string } => (LANDING ? { start_url: './?play' } : {});
