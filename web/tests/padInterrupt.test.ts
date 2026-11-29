// A pad frozen with a way held, stopped by the player's next key or tap; and a pad lost, said and let go (#40), as
// the Ultima V port's gamepad.ts does it.
import { describe, expect, it } from 'vitest';
import { GamepadReader, interruptedBy } from '../src/ui/menus.ts';
import { Key } from '../src/game/io.ts';

const pad = (down: number[], axes: number[] = [0, 0]) =>
  ({
    index: 0,
    id: 'pad',
    connected: true,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i) })),
    axes,
  }) as unknown as Gamepad;

/** A reader on a clock of the test's, its pad list the test's to change, what it pushes and says of losses. */
function rig() {
  let t = 0;
  let pads: Gamepad[] = [];
  const pushed: string[] = [];
  const said: boolean[] = [];
  const r = new GamepadReader(
    { push: (k: string) => pushed.push(k), waiting: true },
    () => {},
    () => t,
    () => pads,
    () => true,
    (lost) => said.push(lost),
  );
  /** Read every 50 ms for `ms`. */
  const run = (ms: number) => {
    for (const end = t + ms; t < end; t += 50) r.poll();
  };
  return {
    r,
    pushed,
    said,
    run,
    set: (p: Gamepad[]) => (pads = p),
    at: () => t,
  };
}

describe('a pad frozen holding a way', () => {
  it('repeats no more after a key or a tap, until it is let go and pressed again', () => {
    const g = rig();
    g.set([pad([12])]); // the d-pad's up, held (or frozen so)
    g.run(1000);
    const walked = g.pushed.length;
    expect(walked).toBeGreaterThan(3);
    g.r.interrupt(g.at());
    g.run(2000);
    expect(g.pushed.length).toBe(walked);
    // Let go and pressed again: it counts, and repeats.
    g.set([pad([])]);
    g.run(100);
    g.set([pad([12])]);
    g.run(1000);
    expect(g.pushed.length).toBeGreaterThan(walked + 3);
    expect(g.pushed.every((k) => k === Key.Up)).toBe(true);
  });

  it('takes a key in the same moment as a change on the pad for the same press (Steam layouts send both)', () => {
    const g = rig();
    g.set([pad([])]);
    g.run(100);
    g.set([pad([12])]);
    g.run(50); // the press read
    g.r.interrupt(g.at()); // a key sent along with it
    g.run(1000);
    expect(g.pushed.length).toBeGreaterThan(3);
  });

  it('is stopped though its stick drifts about the middle, which is no change', () => {
    const g = rig();
    g.set([pad([12], [0, 0])]);
    g.run(1000);
    const walked = g.pushed.length;
    // The stick wobbles within the dead zone every frame, and a key comes.
    let flip = 1;
    const wobble = () => {
      flip = -flip;
      g.set([pad([12], [0.1 * flip, 0.05 * flip])]);
    };
    for (let i = 0; i < 10; i++) {
      wobble();
      g.run(50);
    }
    const atKey = g.pushed.length;
    expect(atKey).toBeGreaterThan(walked); // still walking while it wobbled
    g.r.interrupt(g.at());
    for (let i = 0; i < 40; i++) {
      wobble();
      g.run(50);
    }
    expect(g.pushed.length).toBe(atKey);
  });
});

describe('a pad lost', () => {
  it('is said once when the pad played goes from the list, and again when one is played; the press that brings it back counts', () => {
    const g = rig();
    g.set([pad([12])]);
    g.run(500);
    expect(g.said).toEqual([]);
    g.set([]); // gone mid-hold: it will send no release
    g.run(500);
    expect(g.said).toEqual([true]);
    const before = g.pushed.length;
    // Listed again only once a button is pressed: that very press, the way it held as it went, counts.
    g.set([pad([12])]);
    g.run(50);
    expect(g.said).toEqual([true, false]);
    expect(g.pushed.length).toBe(before + 1);
  });

  it('says nothing for a pad connected and never played', () => {
    const g = rig();
    g.set([pad([])]);
    g.run(200);
    g.set([]);
    g.run(200);
    expect(g.said).toEqual([]);
  });
});

describe('interruptedBy', () => {
  it("spends the pad's hold at a key's first press or a tap, not at the system's repeats", () => {
    const target = new EventTarget();
    let count = 0;
    const stop = interruptedBy(target, { interrupt: () => count++ });
    const key = (repeat: boolean) => Object.assign(new Event('keydown'), { repeat });
    target.dispatchEvent(key(false));
    target.dispatchEvent(key(true));
    target.dispatchEvent(new Event('pointerdown'));
    expect(count).toBe(2);
    stop();
    target.dispatchEvent(key(false));
    expect(count).toBe(2);
  });
});
