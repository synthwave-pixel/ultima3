/**
 * save.ts
 *
 * Saving and restoring a game. The original wrote the party, roster and
 * "current Sosaria" back into its resource file. Here the same data becomes
 * a JSON object (binary fields base64-encoded) that the browser keeps in
 * localStorage.
 *
 * As in the original, a game saved inside a town or castle resumes on
 * Sosaria at the square the party entered from: towns are never persisted.
 */

import { World, blockExodusApproach, RULES, STARVATION_MODES, TIMER_MODES, type Rules, type Starvation, type Timer } from './world.ts';
import { Location } from './party.ts';
import { ROSTER_SIZE } from './player.ts';
import { MapId } from '../data/resources.ts';
import { type JournalState, JOURNAL_FLAGS, emptyJournal, upgradeJournal } from './journal.ts';
import { type Appearance, validAppearance } from './appearance.ts';

/**
 * Version 2 pools gold and food in the party record, version 3 weapons and
 * armour, version 4 gems, keys, powders and torches, version 5 adds the
 * quest journal, version 6 the moongates the party has come out of;
 * older saves are
 * migrated on load.
 */
export const SAVE_VERSION = 6;
export const SAVE_KEY = 'ultima3.save';

export interface SaveData {
  version: number;
  party: string;
  roster: string;
  surfaceTiles: string;
  surfaceMonsters: string;
  whirlpool: { x: number; y: number; dx: number; dy: number };
  x: number;
  y: number;
  moonPhase: [number, number];
  moonTimer: [number, number];
  windDirection: number;
  /** The quest journal (version 5 on; older saves start it empty). */
  journal?: JournalState;
  /** Moongates come out of, 0..7 (version 6 on). */
  moongates?: number[];
  /** Whether the game has pointed to Tips; a save without it (from before Tips) has. */
  tipsNudged?: boolean;
  /**
   * What the party has seen, for the maps (automap.ts `toText`). A save without it, from before the map was saved
   * with the game, keeps the map the browser kept apart (localSave.read).
   */
  automap?: string;
  /** Each roster entry's look in the Remastered tiles, by slot (appearance.ts); a save without it has none chosen. */
  looks?: (Appearance | null)[];
  /** The surface's chests that fights left, by key, with their monster HP ratio (World.monsterChests); a save without it has none. */
  monsterChests?: [string, number][];
  /** The game's own settings (SavedSettings); a save from before them changes none. */
  settings?: Partial<SavedSettings>;
}

/**
 * A game's own settings, kept with its save and taken up with it when the game is resumed or imported (after the
 * Ultima IV port): the rules and Gameplay's lines that go with them, so a Classic game stays Classic on another
 * device. What belongs to the device stays as the player set it there: input, Max input, battery saver, audio, and the
 * look (Visuals).
 */
export interface SavedSettings {
  rules: Rules;
  poisonKills: boolean;
  starvation: Starvation;
  balancedXp: boolean;
  shipHelp: boolean;
  snapTargets: boolean;
  timer: Timer;
  autoCombat: boolean;
  quickFights: boolean;
  weightedLoot: boolean;
}

function savedSettings(world: World): SavedSettings {
  const { rules, poisonKills, starvation, balancedXp, shipHelp, snapTargets, timer, autoCombat, quickFights, weightedLoot } = world;
  return { rules, poisonKills, starvation, balancedXp, shipHelp, snapTargets, timer, autoCombat, quickFights, weightedLoot };
}

/** Take up a save's settings, each only where it is one the game knows; says so (onRulesChange) where any changed. */
function takeSettings(world: World, s: Partial<SavedSettings> | undefined): void {
  if (!s || typeof s !== 'object') return;
  const before = JSON.stringify(savedSettings(world));
  if (RULES.includes(s.rules as Rules)) world.rules = s.rules as Rules;
  if (STARVATION_MODES.includes(s.starvation as Starvation)) world.starvation = s.starvation as Starvation;
  if (TIMER_MODES.includes(s.timer as Timer)) world.timer = s.timer as Timer;
  for (const flag of ['poisonKills', 'balancedXp', 'shipHelp', 'snapTargets', 'autoCombat', 'quickFights', 'weightedLoot'] as const) {
    if (typeof s[flag] === 'boolean') world[flag] = s[flag];
  }
  if (JSON.stringify(savedSettings(world)) !== before) world.onRulesChange?.();
}

/** Where the map was kept, apart from the save, before it went into it: read once into a save without one. */
export const LEGACY_AUTOMAP_KEY = 'ultima3.automap';

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** A journal from a save, checked field by field; anything missing or odd starts empty. */
function restoreJournal(j: unknown): JournalState {
  const out = emptyJournal();
  if (!j || typeof j !== 'object') return out;
  const r = j as Record<string, unknown>;
  for (const flag of JOURNAL_FLAGS) out[flag] = r[flag] === true;
  for (const list of ['clues', 'words', 'goals', 'seen'] as const) {
    if (Array.isArray(r[list])) out[list] = (r[list] as unknown[]).filter((s): s is string => typeof s === 'string');
  }
  return out;
}

/** Capture the world. Position is the surface position even when in a town. */
export function serialize(world: World): SaveData {
  const onSurface = world.party.location === Location.Sosaria;
  return {
    version: SAVE_VERSION,
    party: toBase64(world.party.bytes),
    roster: toBase64(world.roster.bytes),
    surfaceTiles: toBase64(world.surface.tiles),
    surfaceMonsters: toBase64(world.surface.monsters.bytes),
    whirlpool: { ...world.whirlpool },
    x: onSurface ? world.x : world.returnX,
    y: onSurface ? world.y : world.returnY,
    moonPhase: [...world.moonPhase],
    moonTimer: [...world.moonTimer],
    windDirection: world.windDirection,
    journal: {
      ...world.journal,
      clues: [...world.journal.clues],
      words: [...world.journal.words],
      goals: [...world.journal.goals],
      seen: [...world.journal.seen],
    },
    moongates: [...world.gatesKnown],
    tipsNudged: world.tipsNudged,
    automap: world.autoMap.toText(),
    looks: [...world.looks],
    monsterChests: [...world.monsterChests].filter(([key]) => key.startsWith(`${MapId.Sosaria}:`)),
    settings: savedSettings(world),
  };
}

/**
 * Restore a world from `data`. Returns false (leaving the world untouched) if the data is unusable. `settings`: take up
 * the game's own settings with it (SavedSettings) - not for "Try again from last save", where the player's choices
 * since the save stand.
 */
export function restore(world: World, data: SaveData, settings = true): boolean {
  if (!Number.isInteger(data.version) || data.version < 1 || data.version > SAVE_VERSION) return false;
  try {
    const party = fromBase64(data.party);
    const roster = fromBase64(data.roster);
    const tiles = fromBase64(data.surfaceTiles);
    const monsters = fromBase64(data.surfaceMonsters);
    if (party.length !== 64 || roster.length !== 1280 || monsters.length !== 256) return false;
    const surface = world.loadMapState(MapId.Sosaria);
    if (tiles.length !== surface.tiles.length) return false;

    world.party.bytes.set(party);
    world.roster.bytes.set(roster);
    surface.tiles.set(tiles);
    blockExodusApproach(surface, world.diagonalMoves); // the save may have been made with the other setting
    surface.monsters.bytes.set(monsters);
    world.surface = surface;
    world.current = surface;
    world.whirlpool = { ...data.whirlpool };
    world.party.location = Location.Sosaria;
    world.x = world.returnX = world.party.surfaceX = data.x;
    world.y = world.returnY = world.party.surfaceY = data.y;
    world.moonPhase = [data.moonPhase[0], data.moonPhase[1]];
    world.moonTimer = [data.moonTimer[0], data.moonTimer[1]];
    world.windDirection = data.windDirection;
    if (data.version < 2) world.poolPurses(); // members' purses become the party's
    if (data.version < 3) world.poolGear(); // members' bags become the party's
    if (data.version < 4) world.poolSupplies(); // and their gems, keys, powders and torches
    world.journal = restoreJournal(data.journal);
    // A journal from before words and goals were recorded has them worked out from what it has (journal.ts).
    if (data.journal && !Array.isArray((data.journal as Partial<JournalState>).words)) upgradeJournal(world);
    world.gatesKnown = Array.isArray(data.moongates)
      ? data.moongates.filter((g): g is number => Number.isInteger(g) && g >= 0 && g < 8)
      : [];
    world.tipsNudged = data.tipsNudged !== false;
    if (typeof data.automap === 'string') world.autoMap.fromText(data.automap);
    world.looks = Array.from({ length: ROSTER_SIZE }, (_, slot) => (Array.isArray(data.looks) ? validAppearance(data.looks[slot]) : null));
    world.monsterChests = new Map(
      Array.isArray(data.monsterChests)
        ? data.monsterChests.filter(
            ([key, monsterHpRatio]) =>
              typeof key === 'string' && key.startsWith(`${MapId.Sosaria}:`) && Number.isFinite(monsterHpRatio) && monsterHpRatio >= 1,
          )
        : [],
    );
    if (settings) takeSettings(world, data.settings);
    return true;
  } catch {
    return false;
  }
}

/** localStorage wrapper. Every call is guarded: storage may be unavailable or full. */
export const localSave = {
  /** A page that is to save nothing over the player's game (?peek, in development): every write is refused. */
  off: false,
  write(world: World): boolean {
    if (this.off) return false;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(serialize(world)));
      localStorage.removeItem(LEGACY_AUTOMAP_KEY); // the save holds the map now
      return true;
    } catch {
      return false;
    }
  },
  /** The save into `world`; `settings` as `restore`'s. */
  read(world: World, settings = true): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw) as SaveData;
      // A save from before the map went into it: the map the browser kept apart, until the next save takes it in.
      if (typeof data.automap !== 'string') data.automap = localStorage.getItem(LEGACY_AUTOMAP_KEY) ?? undefined;
      return restore(world, data, settings);
    } catch {
      return false;
    }
  },
  /**
   * A setting changed: the stored save's settings (SavedSettings) follow, the game left as it was saved, so the change
   * is not undone by the save when the game is next resumed.
   */
  keepSettings(world: World): void {
    if (this.off) return;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as SaveData;
      data.settings = savedSettings(world);
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* ignore */
    }
  },
  clear(): void {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
  },
};

// ---------------------------------------------------------------------------
// Export and import (this port): the save, the map within it, as one piece
// of JSON text, carried through the clipboard or a file between browsers.
// ---------------------------------------------------------------------------

export const EXPORT_FORMAT = 1;

export interface ExportedGame {
  game: 'ultima3';
  format: number;
  /** When it was exported, ISO 8601. */
  exported: string;
  save: SaveData;
  /** The map as text, as in the save too: for a version from before the save held it. */
  automap: string | null;
}

/** The current game as text for the clipboard. */
export function exportGame(world: World): string {
  const save = serialize(world);
  const out: ExportedGame = {
    game: 'ultima3',
    format: EXPORT_FORMAT,
    exported: new Date().toISOString(),
    save,
    automap: save.automap ?? null,
  };
  return JSON.stringify(out);
}

/**
 * Put an exported game in place of the world's (parseExport's): the save, and its map - beside the save, in an
 * export from before the save held it; none, where it has neither. False if the save does not fit.
 */
export function restoreExported(world: World, parsed: { save: SaveData; automap: string | null }): boolean {
  if (!restore(world, parsed.save)) return false;
  if (typeof parsed.save.automap !== 'string') world.autoMap.fromText(parsed.automap);
  return true;
}

/**
 * Read exported text back. Throws an Error whose message says, in a few
 * words fit for the screen, why the text is not an exported game. The save
 * inside is checked for shape only; `restore` checks its content.
 */
export function parseExport(text: string): { save: SaveData; automap: string | null } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('not JSON');
  }
  if (!raw || typeof raw !== 'object') throw new Error('not a game');
  const o = raw as Record<string, unknown>;
  if (o.game !== 'ultima3' || typeof o.format !== 'number') throw new Error('not an Ultima III game');
  if (o.format > EXPORT_FORMAT) throw new Error('from a newer version');
  const save = o.save;
  if (!save || typeof save !== 'object') throw new Error('no save inside');
  const sv = save as Partial<SaveData>;
  if (typeof sv.version !== 'number' || sv.version < 1 || sv.version > SAVE_VERSION) throw new Error('save version unknown');
  for (const k of ['party', 'roster', 'surfaceTiles', 'surfaceMonsters'] as const)
    if (typeof sv[k] !== 'string') throw new Error('save incomplete');
  return { save: sv as SaveData, automap: typeof o.automap === 'string' ? o.automap : null };
}
