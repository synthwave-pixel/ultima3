import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Key } from '../src/game/io.ts';
import { HOLD_FIRST_MS, HOLD_UNSEEN_MS, INPUT_PACES, Keyboard, losesKeyUps, STALE_KEY_MS } from '../src/ui/input.ts';

describe('keyboard queue', () => {
  const setup = () => {
    let t = 0;
    const keyboard = new Keyboard(new EventTarget(), () => t);
    return { keyboard, at: (ms: number) => (t = ms) };
  };

  it('keeps fast type-ahead in order', async () => {
    const { keyboard, at } = setup();
    at(0);
    keyboard.push('a');
    at(100);
    keyboard.push('b');
    at(200);
    expect(await keyboard.nextKey()).toBe('a');
    expect(await keyboard.nextKey()).toBe('b');
  });

  it('drops presses that went stale while the game was busy', async () => {
    const { keyboard, at } = setup();
    at(0);
    keyboard.push('x');
    keyboard.push('y');
    at(STALE_KEY_MS + 50);
    keyboard.push('z');
    at(STALE_KEY_MS + 100);
    expect(await keyboard.nextKey()).toBe('z');
    expect(keyboard.waiting).toBe(false);
  });

  it('keeps a clock that stands still while paused', () => {
    const { keyboard, at } = setup();
    at(1000);
    const start = keyboard.activeTime();
    at(1400);
    keyboard.pause();
    at(9000);
    expect(keyboard.activeTime() - start).toBe(400); // paused: the clock waits
    keyboard.resume();
    at(9100);
    expect(keyboard.activeTime() - start).toBe(500);
  });

  it('remembers what the last press came from, so the menu knows what the player is holding', async () => {
    const target = new EventTarget();
    const keyboard = new Keyboard(target, () => 0);
    expect(keyboard.lastSource).toBe('keyboard');
    keyboard.push(Key.A, 'touch');
    expect(keyboard.lastSource).toBe('touch');
    keyboard.push(Key.Up, 'gamepad');
    expect(keyboard.lastSource).toBe('gamepad');
    keyboard.push(Key.Pause); // the game's own, when a window loses focus: the player's last still stands
    expect(keyboard.lastSource).toBe('gamepad');
    target.dispatchEvent(Object.assign(new Event('keydown'), { key: 'a', repeat: false }));
    expect(keyboard.lastSource).toBe('keyboard');
  });

  it('repeats a held key it is not told to drop, and never one it is', async () => {
    vi.useFakeTimers();
    try {
      const target = new EventTarget();
      const keyboard = new Keyboard(target, () => Date.now());
      keyboard.dropRepeat = (key) => key === 'x'; // x stands in for the B button
      const keydown = (key: string, code: string) =>
        target.dispatchEvent(Object.assign(new Event('keydown'), { key, code, repeat: false }));
      keydown('x', 'KeyX');
      keydown('ArrowUp', 'ArrowUp');
      expect(await keyboard.nextKey()).toBe('x');
      expect(await keyboard.nextKey()).toBe(Key.Up);
      const next = keyboard.nextKey();
      await vi.advanceTimersByTimeAsync(HOLD_FIRST_MS);
      expect(await next).toBe(Key.Up); // a held direction still walks; the held button gave nothing more
      expect(keyboard.waiting).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('hands a press straight to a waiting game', async () => {
    const { keyboard, at } = setup();
    at(0);
    const next = keyboard.nextKey();
    expect(keyboard.waiting).toBe(true);
    at(5000);
    keyboard.push('q');
    expect(await next).toBe('q');
  });
});

describe('a held key', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    const target = new EventTarget();
    const keyboard = new Keyboard(target, () => Date.now());
    const pressed: string[] = [];
    // The game, waiting for key after key, as the field loop does.
    const read = async () => {
      for (;;) pressed.push(await keyboard.nextKey());
    };
    void read();
    const key = (type: 'keydown' | 'keyup', repeat = false) =>
      target.dispatchEvent(Object.assign(new Event(type), { key: 'ArrowRight', code: 'ArrowRight', repeat }));
    return { keyboard, pressed, key };
  };

  it("repeats at the game's pace, not the system's, until let go", async () => {
    const { keyboard, pressed, key } = setup();
    key('keydown');
    await vi.advanceTimersByTimeAsync(0);
    expect(pressed).toEqual([Key.Right]);
    for (let i = 0; i < 20; i++) key('keydown', true); // the system's own repeats count for nothing
    await vi.advanceTimersByTimeAsync(HOLD_FIRST_MS);
    expect(pressed).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(keyboard.pace * 4);
    expect(pressed).toHaveLength(6);
    key('keyup');
    await vi.advanceTimersByTimeAsync(1000);
    expect(pressed).toHaveLength(6);
  });

  it('where a key-up may be lost (Android), repeats only while the system says the key is down (#25)', async () => {
    expect(losesKeyUps('Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36')).toBe(true);
    expect(losesKeyUps('Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/605.1.15')).toBe(false);
    const { keyboard, pressed, key } = setup();
    keyboard.vouched = true;
    key('keydown');
    await vi.advanceTimersByTimeAsync(HOLD_FIRST_MS);
    expect(pressed).toHaveLength(1); // no system repeat yet: not taken for held
    key('keydown', true);
    await vi.advanceTimersByTimeAsync(keyboard.pace);
    expect(pressed.length).toBeGreaterThan(1);
    // The key-up is lost: the system's repeats stop, and so does the key.
    const before = pressed.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(pressed.length - before).toBeLessThanOrEqual(4);
    // A press the system never repeats is let go, not held for ever.
    const after = pressed.length;
    key('keydown');
    await vi.advanceTimersByTimeAsync(HOLD_UNSEEN_MS + 5000);
    expect(pressed.length - after).toBe(1);
  });

  it('elsewhere repeats a held key with no system repeat at all', async () => {
    const { keyboard, pressed, key } = setup();
    keyboard.vouched = false;
    key('keydown');
    await vi.advanceTimersByTimeAsync(HOLD_FIRST_MS + keyboard.pace * 4);
    expect(pressed).toHaveLength(6);
  });

  it('repeats at the Max input pace chosen', async () => {
    const { keyboard, pressed, key } = setup();
    keyboard.pace = INPUT_PACES.slow;
    key('keydown');
    await vi.advanceTimersByTimeAsync(HOLD_FIRST_MS + INPUT_PACES.slow * 5);
    expect(pressed).toHaveLength(1 + 1 + 5);
  });

  it('stops at a new scene, with what was queued, until pressed again', async () => {
    const { keyboard, pressed, key } = setup();
    key('keydown');
    await vi.advanceTimersByTimeAsync(HOLD_FIRST_MS);
    expect(pressed).toHaveLength(2);
    keyboard.breakHold(); // a fight begins
    key('keydown', true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(pressed).toHaveLength(2);
    key('keyup');
    key('keydown');
    await vi.advanceTimersByTimeAsync(0);
    expect(pressed).toHaveLength(3);
  });

  it('does not queue repeats while the game is busy', async () => {
    const target = new EventTarget();
    const keyboard = new Keyboard(target, () => Date.now());
    keyboard.hold('touch', Key.Up, 'touch'); // held, with the game busy: nobody is waiting for a key
    await vi.advanceTimersByTimeAsync(2000);
    expect(keyboard.waiting).toBe(false);
    const next = keyboard.nextKey(); // the game asks: a repeat comes, and only the one
    await vi.advanceTimersByTimeAsync(20);
    expect(await next).toBe(Key.Up);
    keyboard.letGo('touch');
  });
});

describe('the pad stand-ins by place', () => {
  const press = (target: EventTarget, key: string, code: string) =>
    target.dispatchEvent(Object.assign(new Event('keydown'), { key, code, repeat: false, preventDefault() {} }));

  it("read an AZERTY keyboard's Z Q S D as W A S D in Controller input, and leave typing alone otherwise", async () => {
    const target = new EventTarget();
    const keyboard = new Keyboard(target, () => 0);
    let controller = true;
    keyboard.byPlace = () => controller;
    press(target, 'z', 'KeyW'); // AZERTY: Z where a US keyboard has W
    press(target, 'q', 'KeyA');
    press(target, 'w', 'KeyZ');
    press(target, 'm', 'Semicolon'); // not a stand-in: as typed
    expect([await keyboard.nextKey(), await keyboard.nextKey(), await keyboard.nextKey(), await keyboard.nextKey()]).toEqual([
      'w',
      'a',
      'z',
      'm',
    ]);
    controller = false; // Keyboard input: the letters as typed, for the commands
    press(target, 'z', 'KeyW');
    expect(await keyboard.nextKey()).toBe('z');
  });
});

describe('the Keyboard setting', () => {
  it("names a place as the browser says (Auto), the US name where it cannot say or says what the letters can't draw", async () => {
    const { keyLabel, learnLayout } = await import('../src/ui/keyPlaces.ts');
    await learnLayout({});
    expect(keyLabel('auto', 'KeyW')).toBe('W');
    await learnLayout({
      keyboard: {
        getLayoutMap: async () =>
          new Map([
            ['KeyW', 'z'],
            ['BracketLeft', 'ü'],
          ]),
      },
    });
    expect(keyLabel('auto', 'KeyW')).toBe('Z');
    expect(keyLabel('auto', 'BracketLeft')).toBe('['); // ü: not one of the game's letters
    await learnLayout({ keyboard: { getLayoutMap: () => Promise.reject(new Error('in a frame')) } });
    expect(keyLabel('auto', 'KeyW')).toBe('W');
    expect(keyLabel('azerty', 'BracketRight')).toBe('$');
    expect(keyLabel('qwerty', 'KeyA')).toBe('A');
  });

  it("reads AZERTY's ^ and $ keys, ^ a dead key, as [ and ] in Controller input", async () => {
    const target = new EventTarget();
    const keyboard = new Keyboard(target, () => 0);
    keyboard.byPlace = () => true;
    for (const [key, code] of [
      ['Dead', 'BracketLeft'],
      ['$', 'BracketRight'],
    ])
      target.dispatchEvent(Object.assign(new Event('keydown'), { key, code, repeat: false, preventDefault() {} }));
    expect([await keyboard.nextKey(), await keyboard.nextKey()]).toEqual(['[', ']']);
  });
});
