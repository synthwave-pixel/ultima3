/**
 * padNotice.ts
 *
 * A word on the page when the controller played is lost, and when one is back (menus.ts GamepadReader, #40), as the
 * Ultima V port says it: a small banner at the top, over the game but not in its way - nothing to close, no key taken,
 * the game going on (the keyboard still works). Lost, it says so for a while and goes - a pad that sleeps after
 * idling, or one unplugged to carry on at the keyboard, is no error to keep over the game; back, it says so a moment
 * and goes. Said to a screen reader too.
 */

const STYLE = `
.u3-pad-notice { position: fixed; top: max(8px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%);
  max-width: calc(100% - 32px); box-sizing: border-box; z-index: 15; pointer-events: none;
  background: #000; color: #fff; border: 2px solid #55f; padding: 6px 14px;
  font: 14px/1.4 ui-monospace, Menlo, Consolas, monospace; text-align: center; }
.u3-pad-notice[hidden] { display: none; }
`;

/** How long "Controller connected" stays, and "Controller lost". */
const BACK_MS = 2500;
const LOST_MS = 12000;

/** The text said when the pad is lost, and when one is back. */
export const PAD_LOST = 'Controller lost: reconnect it, or switch it off and on. The keyboard still works.';
export const PAD_BACK = 'Controller connected.';

/** The banner's element, made when first needed; its timer. */
let banner: HTMLDivElement | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function bannerEl(): HTMLDivElement {
  if (banner) return banner;
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.appendChild(style);
  banner = document.createElement('div');
  banner.className = 'u3-pad-notice';
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');
  banner.hidden = true;
  document.body.appendChild(banner);
  return banner;
}

/** Say the controller is lost (`lost`), or back. */
export function padNotice(lost: boolean): void {
  if (typeof document === 'undefined') return;
  const el = bannerEl();
  if (timer) clearTimeout(timer);
  el.textContent = lost ? PAD_LOST : PAD_BACK;
  el.hidden = false;
  timer = setTimeout(
    () => {
      el.hidden = true;
      timer = null;
    },
    lost ? LOST_MS : BACK_MS,
  );
}
