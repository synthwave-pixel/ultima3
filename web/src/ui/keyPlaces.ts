/**
 * keyPlaces.ts
 *
 * The keyboard as a controller (Controller input) is a cluster of keys under the left hand - W A S D, Z X B C V Y, and
 * [ and ] for the shoulders - and it is the cluster's place that matters, not what its keys print: a French AZERTY
 * keyboard types Z Q S D where a US one types W A S D, and ^ and $ where it types [ and ]; a German QWERTZ swaps Y and
 * Z. So in Controller input those keys are read by KeyboardEvent.code - the key's place, named for what it types on a
 * US keyboard (input.ts) - and every layout has the same cluster. After the Ultima V port (its issue #98).
 *
 * What Help calls those keys is the other half: the Keyboard setting (Auto, QWERTY, AZERTY) names each place as that
 * keyboard prints it. Auto asks the browser (navigator.keyboard.getLayoutMap: Chromium's, the desktop app's), again
 * whenever the window comes back, a layout being something a player may switch on the fly; where there is no asking
 * (Firefox, Safari, a phone), the US names.
 */

/** The Keyboard setting: the browser's layout where it says (Auto), or one named. */
export type KeyboardLayout = 'auto' | 'qwerty' | 'azerty';
export const KEYBOARDS: readonly KeyboardLayout[] = ['auto', 'qwerty', 'azerty'];
export const KEYBOARD_NAMES: Record<KeyboardLayout, string> = { auto: 'Auto', qwerty: 'QWERTY', azerty: 'AZERTY' };

/**
 * The controller's stand-in keys by place, each the character a US keyboard types there - what the controller's
 * mapping (menus.ts controllerKeyFor, snap.ts SNAP_KEYS) was written for. The arrows, Enter and Escape are named alike
 * in every layout and need none of this.
 */
const PAD_PLACES: Readonly<Record<string, string>> = {
  KeyW: 'w',
  KeyA: 'a',
  KeyS: 's',
  KeyD: 'd',
  KeyZ: 'z',
  KeyX: 'x',
  KeyB: 'b',
  KeyC: 'c',
  KeyV: 'v',
  KeyY: 'y',
  BracketLeft: '[',
  BracketRight: ']',
};

/** The US character at a stand-in's place, or undefined for a key that is none of them. */
export function placedKey(code: string): string | undefined {
  return PAD_PLACES[code];
}

/** A French AZERTY keyboard's stand-in places that print otherwise than a US keyboard's. */
const AZERTY: Readonly<Record<string, string>> = {
  KeyQ: 'a',
  KeyW: 'z',
  KeyA: 'q',
  KeyZ: 'w',
  BracketLeft: '^',
  BracketRight: '$',
};

/** What the browser last said each place types (Auto), or null where it cannot say. */
let learned: ReadonlyMap<string, string> | null = null;

/** Enough of `navigator` to ask it the layout: the Keyboard API, where the browser has it. */
export interface LayoutSource {
  keyboard?: { getLayoutMap?: () => Promise<ReadonlyMap<string, string>> };
}

/**
 * Ask the browser what each key types, for Auto's names; called at start and whenever the window has the focus again.
 * No API, or one that refuses (a page in a frame), leaves the US names.
 */
export async function learnLayout(from: LayoutSource): Promise<void> {
  try {
    const map = await from.keyboard?.getLayoutMap?.();
    learned = map ? new Map(map) : null;
  } catch {
    learned = null;
  }
}

/** Whether the game's letters draw `c`: one printable ASCII character. */
const drawn = (c: string | undefined): c is string => c !== undefined && /^[\x21-\x7e]$/.test(c);

/**
 * The name of the key at place `code` on keyboard `layout`, as its keycap prints it (upper case): AZERTY's KeyW is Z.
 * Auto, the browser's word for it where it gave one the game can draw; else the US name.
 */
export function keyLabel(layout: KeyboardLayout, code: string): string {
  const us = PAD_PLACES[code] ?? '';
  const said = layout === 'azerty' ? AZERTY[code] : layout === 'auto' ? learned?.get(code) : undefined;
  return (drawn(said) ? said : us).toUpperCase();
}
