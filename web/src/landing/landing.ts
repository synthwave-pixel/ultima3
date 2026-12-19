/**
 * landing.ts
 *
 * The GitHub Pages landing page's logic, after Ultima IV's (the owner's, 2026-12-19): whether the page lands or plays,
 * which platform the visitor is on, and where each platform's download is. Pure, so it is tested without a page
 * (tests/landing.test.ts). The page itself is page.ts; boot.ts decides between the two.
 */

/** The repository the releases and the source are in. */
export const REPO = 'synthwave-pixel/ultima3';
/** The Flatpak's name on the site (desktop/flatpak-repo.sh). */
const GAME_ID = 'ultima3';
/** What the release's files start with (desktop/package.json's artifactName). */
const ARTIFACT = 'Ultima-III';
/** The AppImage, which keeps one name from release to release so it updates in place. */
const APP_IMAGE = 'Ultima-III-x86_64.AppImage';

export type Platform = 'windows' | 'mac' | 'linux' | 'steamos' | 'android' | 'ios' | 'chromeos';

/** A platform's download: where its button goes, and a second choice beside it where there is one. */
export interface Download {
  href: string;
  also?: { href: string };
}

/**
 * Whether the page shows the landing: on the site's own address, every visit (the owner's), but never with `play` in
 * the address (the Play button's, and the installed app's start) nor when the page runs as an installed app.
 */
export function shouldLand(search: string, standalone: boolean): boolean {
  if (standalone) return false;
  return !new URLSearchParams(search).has('play');
}

/** The visitor's platform, from the browser's user agent (an iPad asking for the desktop site has touch points). */
export function platformOf(ua: string, touchPoints: number): Platform {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  // A Chromebook (CrOS) runs no Linux build a player could install: it plays in the browser.
  if (/CrOS/.test(ua)) return 'chromeos';
  if (/Windows/.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/.test(ua)) return 'mac';
  if (/Linux|X11/.test(ua)) return 'linux';
  return 'windows';
}

/**
 * Each platform's download for release `version` (the build's VITE_RELEASE_VERSION), the release's own files; without
 * a version, the latest release's page (the AppImage keeps one name, so its latest is a file). The Flatpak is the
 * site's own repository, under `base`. iPhone and iPad, and Chromebooks, play in the browser.
 */
export function downloads(version: string | undefined, base: string): Record<Platform, Download> {
  const releases = `https://github.com/${REPO}/releases`;
  const file = (name: string): string => (version ? `${releases}/download/v${version}/${name}` : `${releases}/latest`);
  return {
    windows: {
      href: file(`${ARTIFACT}-${version}-win-x64-setup.exe`),
      also: { href: file(`${ARTIFACT}-${version}-win-x64-portable.exe`) },
    },
    mac: { href: file(`${ARTIFACT}-${version}-mac-arm64.dmg`) },
    linux: { href: version ? file(APP_IMAGE) : `${releases}/latest/download/${APP_IMAGE}` },
    steamos: { href: `${base}flatpak/${GAME_ID}.flatpakref` },
    android: { href: file(`${ARTIFACT}-${version}-android.apk`) },
    ios: { href: '?play' },
    chromeos: { href: '?play' },
  };
}
