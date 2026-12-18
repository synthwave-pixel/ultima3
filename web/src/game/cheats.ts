/**
 * cheats.ts
 *
 * The cheat menu behind Y on the help screen. Each cheat is a small change
 * to the world; the screen shows the list and applies the chosen one.
 * None of this existed in the original; it is a convenience for testing
 * and for players who want one.
 */

import { World } from './world.ts';
import { Location } from './party.ts';
import { exitToSurface, manaCap } from './turn.ts';
import { PartyShape } from './commands.ts';
import { MapValue } from './tiles.ts';
import { PlayerOffset } from './player.ts';
import type { GameIO } from './io.ts';
import { journalCheck, learnWord } from './journal.ts';

export interface Cheat {
  key: string;
  label: string;
  /** Whether the cheat makes sense right now (e.g. Exit dungeon only in a dungeon). */
  available(world: World): boolean;
  /** Apply it; returns a one-line confirmation (in time, where it asks for something first). */
  apply(world: World, io: GameIO): string | Promise<string>;
}

/** Lord British's doorstep, where a new party starts. */
const HOME_X = 42;
const HOME_Y = 20;

/**
 * Leave a dungeon by asking the dungeon loop to end; the game then returns
 * the party to the surface at `returnX/Y`, which is the dungeon's square
 * unless a cheat moved it.
 */
function leaveDungeon(world: World): void {
  world.dungeon.exit = true;
}

export const CHEATS: Cheat[] = [
  {
    key: 'R',
    label: 'Full restore',
    available: () => true,
    apply(world, io) {
      for (let m = 0; m < 4; m++) {
        if (world.party.memberSlot(m) < 0) continue;
        const p = world.member(m);
        p.status = 'G';
        p.hitPoints = p.maxHitPoints;
        // Magic too, for those whose class has any: filled to the cap it regenerates toward (a fighter has none).
        p.mana = Math.max(p.mana, manaCap(world, p));
      }
      io.updateStats();
      return 'Everyone is whole again.';
    },
  },
  {
    key: 'L',
    label: 'Raise every level',
    available: () => true,
    apply(world, io) {
      // What an audience with Lord British gives, to everyone at once: a level's experience and a hundred more hit points.
      for (let m = 0; m < 4; m++) {
        if (world.party.memberSlot(m) < 0) continue;
        const p = world.member(m);
        const exp = Math.min(9899, p.bytes[30] * 100 + p.bytes[31] + 100);
        p.bytes[30] = Math.floor(exp / 100);
        p.bytes[31] = exp % 100;
        const newMax = Math.min(9950, p.maxHitPoints + 100);
        p.bytes[28] = Math.floor(newMax / 256);
        p.bytes[29] = newMax % 256;
        p.hitPoints = newMax;
      }
      io.updateStats();
      return 'Everyone is a level greater.';
    },
  },
  {
    key: 'X',
    label: 'Exit dungeon',
    available: (world) => world.party.location === Location.Dungeon,
    apply(world) {
      leaveDungeon(world);
      return 'Up and out.';
    },
  },
  {
    key: 'G',
    label: 'Get 100 gold',
    available: () => true,
    apply(world) {
      world.party.gold += 100;
      return `Gold: ${world.party.gold}.`;
    },
  },
  {
    key: 'F',
    label: 'Get 100 food',
    available: () => true,
    apply(world) {
      world.addFood(100);
      return `Food: ${world.party.food}.`;
    },
  },
  {
    key: 'M',
    label: 'Get 10 gems',
    available: () => true,
    apply(world) {
      world.party.gems += 10;
      return `Gems: ${world.party.gems}.`;
    },
  },
  {
    key: 'K',
    label: 'Get 5 keys',
    available: () => true,
    apply(world) {
      world.party.keys += 5;
      return `Keys: ${world.party.keys}.`;
    },
  },
  {
    key: 'T',
    label: 'Get 5 torches',
    available: () => true,
    apply(world) {
      world.party.torches += 5;
      return `Torches: ${world.party.torches}.`;
    },
  },
  {
    key: 'A',
    label: 'Get all marks',
    available: () => true,
    apply(world, io) {
      // The four marks (Force, Fire, Snake, Kings: bits 0x10 to 0x80 of the marks byte), on everyone in the party. The
      // cards (the low four bits) are left as they are.
      for (let m = 0; m < 4; m++) {
        if (world.party.memberSlot(m) < 0) continue;
        world.member(m).bytes[PlayerOffset.Marks] |= 0xf0;
      }
      io.updateStats();
      return 'Everyone bears the four marks.';
    },
  },
  {
    key: 'C',
    label: 'Get all cards',
    available: () => true,
    apply(world, io) {
      // The four cards (Love, Sol, Moons, Death: bits 0x01 to 0x08 of the marks byte), on everyone in the party. The
      // marks (the high four bits) are left as they are.
      for (let m = 0; m < 4; m++) {
        if (world.party.memberSlot(m) < 0) continue;
        world.member(m).bytes[PlayerOffset.Marks] |= 0x0f;
      }
      io.updateStats();
      return 'Everyone holds the four cards.';
    },
  },
  {
    key: 'E',
    label: 'Get exotics',
    available: () => true,
    apply(world, io) {
      // The party's gear is one shared bag (party.ts), so "to everyone" is one exotic weapon and one exotic armour for
      // each member in the party, enough for all of them to ready and wear a set. Nothing is readied or worn for them.
      let members = 0;
      for (let m = 0; m < 4; m++) if (world.party.memberSlot(m) >= 0) members++;
      world.addGear(true, 15, members);
      world.addGear(false, 7, members);
      io.updateStats();
      return `${members} exotic weapons and armour, one set each.`;
    },
  },
  {
    key: 'W',
    label: 'Add word',
    available: () => true,
    async apply(world, io) {
      // A word for Other learnt early, as if heard said (journal.ts learnWord), so a controller's Other offers it: typed
      // on the on-screen keyboard (a keyboard types it in the message area). Only a word Other offers is kept, and the
      // player is told so.
      io.print('\nWord: ');
      const typed = (await io.inputText(8, false)).trim().toUpperCase();
      io.print('\n');
      if (!typed) return 'No word added.';
      const result = learnWord(world, typed);
      if (result === 'unknown') return `Other offers no word ${typed}.`;
      if (result === 'known') return `${typed} is known already.`;
      journalCheck(world, io);
      return `Known now: ${typed}. Other offers it from now on.`;
    },
  },
  {
    key: 'H',
    label: 'Go home (Lord British)',
    available: (world) => world.party.location !== Location.Combat,
    apply(world, io) {
      if (world.party.location === Location.Dungeon) {
        world.returnX = HOME_X;
        world.returnY = HOME_Y;
        leaveDungeon(world);
      } else if (world.inTownOrCastle) {
        // A horse or ship boarded in a town or castle (the one in Lord British's moat) stays there: the place is
        // loaded afresh, with it, when next entered. The party walks out of the gate on foot (issue #23).
        world.party.shape = PartyShape.OnFoot;
        world.returnX = HOME_X;
        world.returnY = HOME_Y;
        exitToSurface(world, io);
      } else {
        // On foot: a horse or ship stays behind where it was, as getting out of it leaves it (commands.ts exit) - on
        // water or grass, the squares that hold one: a horse in the woods is let go, not drawn over the trees.
        const craft = world.party.shape !== PartyShape.OnFoot && world.getXYVal(world.x, world.y) <= MapValue.Grass;
        if (craft) world.putXYVal(world.party.shape * 2, world.x, world.y);
        world.party.shape = PartyShape.OnFoot;
        // From Ambrosia, home is on Sosaria (issue #23): not the same square of Ambrosia, nor Sosaria's way back
        // from the whirlpool set to the gate, on land, where it would leave the party aboard a ship.
        if (world.party.location === Location.Ambrosia) {
          world.returnToSurface();
          world.party.location = Location.Sosaria;
          world.trail = [];
        }
        world.x = world.returnX = world.party.surfaceX = HOME_X;
        world.y = world.returnY = world.party.surfaceY = HOME_Y;
      }
      return 'Back at the castle gate.';
    },
  },
];
