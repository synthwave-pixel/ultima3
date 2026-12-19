import { describe, expect, it } from 'vitest';
import { downloads, platformOf, shouldLand } from '../src/landing/landing.ts';

/**
 * The GitHub Pages landing page, after Ultima IV's (the owner's, 2026-12-19): shown on the site's address every visit;
 * the game from ?play or an installed app; the visitor's platform first.
 */
describe('the landing page', () => {
  it('lands unless the address asks to play or the page runs as an installed app', () => {
    expect(shouldLand('', false)).toBe(true);
    expect(shouldLand('?utm=x', false)).toBe(true);
    expect(shouldLand('?play', false)).toBe(false);
    expect(shouldLand('?play=1', false)).toBe(false);
    expect(shouldLand('?a=1&play', false)).toBe(false);
    expect(shouldLand('?player=1', false)).toBe(true); // only "play" itself
    expect(shouldLand('', true)).toBe(false);
  });

  it('knows the visitor’s platform from the browser', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
    expect(platformOf(mac, 0)).toBe('mac');
    expect(platformOf(mac, 5)).toBe('ios'); // an iPad asks for the desktop site
    expect(platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15', 5)).toBe('ios');
    expect(platformOf('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36', 5)).toBe('android');
    expect(platformOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 0)).toBe('windows');
    expect(platformOf('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36', 0)).toBe('linux');
    expect(platformOf('', 0)).toBe('windows');
    // A Chromebook can't run the Linux build: it plays in the browser.
    expect(platformOf('Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36', 0)).toBe('chromeos');
  });

  it('links each platform to the release’s own files, and the releases page without a version', () => {
    const d = downloads('1.0.94', '/ultima3/');
    const R = 'https://github.com/synthwave-pixel/ultima3/releases/download/v1.0.94/';
    expect(d.windows.href).toBe(R + 'Ultima-III-1.0.94-win-x64-setup.exe');
    expect(d.windows.also?.href).toBe(R + 'Ultima-III-1.0.94-win-x64-portable.exe');
    expect(d.mac.href).toBe(R + 'Ultima-III-1.0.94-mac-arm64.dmg');
    expect(d.linux.href).toBe(R + 'Ultima-III-x86_64.AppImage');
    expect(d.android.href).toBe(R + 'Ultima-III-1.0.94-android.apk');
    expect(d.steamos.href).toBe('/ultima3/flatpak/ultima3.flatpakref');
    expect(d.ios.href).toBe('?play');
    expect(d.chromeos.href).toBe('?play');
    const none = downloads(undefined, '/ultima3/');
    expect(none.windows.href).toBe('https://github.com/synthwave-pixel/ultima3/releases/latest');
    expect(none.linux.href).toBe('https://github.com/synthwave-pixel/ultima3/releases/latest/download/Ultima-III-x86_64.AppImage');
    expect(none.ios.href).toBe('?play');
  });
});
