/**
 * quickFights.ts
 *
 * Quick fights (Gameplay, off by default), after the Ultima IV and V ports': a wandering monster's fight - one that came
 * at the party, or one walked into, out on Sosaria on foot or horseback, or one met in a dungeon's corridor - played out
 * at once, unseen, where it would only be a chore. The game is copied (trialWorld), and in the copy the fight is played
 * by auto combat (autocombat.ts) to its end, on an IO with no screen, no sound and no time (UnseenIO).
 *
 * Its result is kept only where the party came out of it whole: every foe gone, no member fallen, newly poisoned nor
 * brought below a quarter of their hit points, and all within a bound of waits, so a fight going nowhere ends. Kept, the
 * copy's party and roster, the map, the dungeon and the journal become the real game's, and the message area says what
 * was fought and the experience. Turned down, the copy is thrown away, nothing of it kept, and the fight begins on the
 * combat screen as it always has.
 *
 * Never the player's Attack command, a fight in a town or a castle, at sea, nor one with pirates (their ship is taken on
 * the field): the callers ask for one only where it may be.
 */

import { wrapWords } from './updateOffer.ts';
import { combat, monsterName, showBall } from './combat.ts';
import { Key, Sound, type GameIO, type MenuOption } from './io.ts';
import { Location } from './party.ts';
import { Roster } from './player.ts';
import { PartyShape } from './commands.ts';
import type { World } from './world.ts';

/** How many waits (a key asked, a pause) a trial may take before it is given up (the Ultima V port's). */
export const QUICK_BOUND = 20_000;
/** The pirates' shape: their fight, and their ship, are always the player's. */
const PIRATE_SHAPE = 0x1e;

/** A trial given up: the copy thrown away (quickFight). */
class GivenUp extends Error {}

/**
 * The IO a trial is played on: nothing drawn, nothing sounded, no time taken, no key ever pressed but auto combat's
 * own. A prompt with no key of auto combat's to answer it is a question only the player can answer: the trial is given
 * up. Every wait counts toward the bound.
 */
export class UnseenIO implements GameIO {
  private macro: string[] = [];
  private waits = 0;
  /** How many foes the fight began with, read from the arena when it is first drawn. */
  foes = 0;
  /** The copy fought in, for `foes`. */
  world: World | null = null;
  readonly showsMenus = false;
  readonly lastSource = 'keyboard' as const;

  constructor(private readonly bound = QUICK_BOUND) {}

  /** One more wait: past the bound, the trial is given up. */
  private wait(): void {
    if (++this.waits > this.bound) throw new GivenUp('bound');
  }
  /** Auto combat's next key, or the trial given up. */
  private next(): string {
    this.wait();
    const key = this.macro.shift();
    if (key === undefined) throw new GivenUp('asked');
    return key;
  }
  private asked(): never {
    throw new GivenUp('asked');
  }

  print(): void {}
  printMessage(): void {}
  prompt(): void {}
  async waitKey(): Promise<string> {
    return this.next();
  }
  /** Auto combat's moment to be interrupted: never. */
  async waitKeyOrTimeout(): Promise<string | null> {
    this.wait();
    return this.macro.shift() ?? null;
  }
  flushKeys(): void {}
  queueKeys(keys: string[]): void {
    this.macro = [...keys];
  }
  async waitCommand(): Promise<string | null> {
    return this.next();
  }
  async chooseMember(): Promise<number> {
    const key = this.next();
    return key === Key.Escape ? 0 : key.charCodeAt(0) - '0'.charCodeAt(0);
  }
  async chooseDirection(): Promise<string | null> {
    const key = this.next();
    return key === Key.Escape ? null : key;
  }
  async aimSnap(): Promise<string> {
    const key = this.next();
    if (key === Key.Enter) return 'cast';
    if (key === Key.Escape) return 'cancel';
    if (key === '[' || key === ']') return key === '[' ? 'prev' : 'next';
    return key;
  }
  async chooseOption(options: MenuOption[]): Promise<string> {
    const key = this.next().toUpperCase();
    if (key === Key.Escape) return '';
    return options.some((o) => o.key === key) ? key : this.asked();
  }
  async chooseListed(options: MenuOption[]): Promise<string> {
    return this.chooseOption(options);
  }
  async chooseFromList(options: MenuOption[]): Promise<string> {
    return this.chooseOption(options);
  }
  showSettings = async (): Promise<void> => this.asked();
  showPause = async (): Promise<string | null> => this.asked();
  showJournal = async (): Promise<void> => this.asked();
  showMap = async (): Promise<void> => this.asked();
  showText = async (): Promise<void> => this.asked();
  allocatePoints = async (): Promise<number[] | null> => this.asked();
  adjustRows = async (): Promise<number[] | null> => this.asked();
  inputText = async (): Promise<string> => this.asked();
  inputTextAt = async (): Promise<string> => this.asked();
  playEnding = async (): Promise<void> => this.asked();

  sound(): void {}
  music(): void {}
  fadeMusic(): void {}
  redrawMap(): void {
    const c = this.world?.combat;
    if (c && !this.foes) this.foes = c.monsters.filter((m) => m.hp > 0).length;
  }
  async flashTiles(): Promise<void> {}
  async flashSpell(): Promise<void> {}
  async flashMember(): Promise<void> {}
  flashMembers(): void {}
  highlightMember(): void {}
  updateStats(): void {}
  showWind(): void {}
  showMoons(): void {}
  clearTiles(): void {}
  showImage(): void {}
  async showMiniMap(): Promise<void> {}
  async showMiniDungeon(): Promise<void> {}
  async pause(): Promise<void> {
    this.wait();
  }
  showTitle(): void {}
  showGameFrame(): void {}
  showSheet(): void {}
  customisable(): boolean {
    return false;
  }
  drawCharacter(): void {}
  clearBottom(): void {}
  textAt(): void {}
  centreText(): void {}
}

/**
 * Whether a fight about to begin may be a quick one, by the setting and the place: on Sosaria on foot or horseback (not
 * aboard, not in a town or a castle), or in a dungeon (the caller's own: a corridor's chance meeting).
 */
export function mayFightQuickly(world: World): boolean {
  if (!world.quickFights || world.combat) return false;
  if (world.party.location === Location.Dungeon) return true;
  return world.onSurface && (world.party.shape === PartyShape.OnFoot || world.party.shape === PartyShape.Horse);
}

/**
 * Why the last fight asked for was not a quick one ('a member fell', 'a member badly hurt', 'given up: asked' ...), 'not
 * tried' where it was not a place for one, or null where it was kept. For the tests, never said to the player.
 */
export let lastQuickWhy: string | null = null;

/** The members' state the trial is judged by, and the experience told from. */
interface Before {
  xp: number[];
  status: string[];
  hp: number[];
}
function before(world: World): Before {
  const m = Array.from({ length: world.party.size }, (_, i) => world.member(i));
  return { xp: m.map((p) => p.totalExperience), status: m.map((p) => p.status), hp: m.map((p) => p.hitPoints) };
}

/** Why the trial's fight is turned down, or null to keep it: the rule at the head of this file. */
function judged(h: World, was: Before): string | null {
  if (h.resurrecting || h.combat) return 'lost';
  for (let m = 0; m < h.party.size; m++) {
    const p = h.member(m);
    if (p.status === 'D' || p.status === 'A') return was.status[m] === p.status ? 'fallen' : 'a member fell';
    if (p.status === 'P' && was.status[m] !== 'P') return 'a member poisoned';
    // Brought below a quarter by this fight: one already so low, and no lower for it, does not hold every fight back.
    if (p.hitPoints * 4 < p.maxHitPoints && p.hitPoints < was.hp[m]) return 'a member badly hurt';
  }
  return null;
}

/**
 * A copy of `value`, deep, keeping its classes and what it shares within itself (the surface that is also the current
 * map). A roster's records are views of its one buffer: copied as a roster.
 */
function copied<T>(value: T, memo = new Map<unknown, unknown>()): T {
  if (value === null || typeof value !== 'object') return value;
  if (memo.has(value)) return memo.get(value) as T;
  let out: unknown;
  if (value instanceof Roster) out = new Roster(value.bytes.slice());
  else if (ArrayBuffer.isView(value)) out = (value as unknown as Uint8Array).slice();
  else if (Array.isArray(value)) {
    const list: unknown[] = [];
    memo.set(value, list);
    for (const v of value) list.push(copied(v, memo));
    return list as T;
  } else if (value instanceof Set) out = new Set([...(value as Set<unknown>)].map((v) => copied(v, memo)));
  else if (value instanceof Map) out = new Map([...(value as Map<unknown, unknown>)].map(([k, v]) => [k, copied(v, memo)]));
  else {
    const obj = Object.create(Object.getPrototypeOf(value) as object) as Record<string, unknown>;
    memo.set(value, obj);
    for (const [k, v] of Object.entries(value)) obj[k] = copied(v, memo);
    return obj as T;
  }
  memo.set(value, out);
  return out as T;
}

/** What is shared with the copy rather than copied: what never changes, the dice, and the maps the party has seen. */
const SHARED = new Set(['resources', 'rng', 'autoMap']);

/**
 * The copy a trial is fought in: the game as it stands, copied whole, but for what it shares (SHARED), with no hooks
 * to the page (a setting changed, a tip given) and auto combat on. The dice are the real game's.
 */
export function trialWorld(world: World): World {
  const memo = new Map<unknown, unknown>();
  const h = Object.create(Object.getPrototypeOf(world) as object) as Record<string, unknown>;
  for (const [k, v] of Object.entries(world)) h[k] = SHARED.has(k) ? v : typeof v === 'function' ? null : copied(v, memo);
  const trial = h as unknown as World;
  trial.autoCombat = true;
  return trial;
}

/** What a fight changes, taken from the trial when it is kept: never a setting, a tip, the music. */
const KEPT = ['party', 'roster', 'surface', 'current', 'dungeon', 'journal', 'lastSpell', 'timeNegate', 'ageTimer', 'spellFlags'] as const;

/**
 * `from`'s state put into `into` in place, so whatever holds one of its parts (the dungeon's loop its state, the
 * roster's records) sees the change: bytes copied over bytes, objects field by field; a value new to it taken as is.
 */
function putInto(into: unknown, from: unknown): unknown {
  if (from === null || typeof from !== 'object' || into === null || typeof into !== 'object') return from;
  if (Object.getPrototypeOf(into) !== Object.getPrototypeOf(from)) return from;
  if (ArrayBuffer.isView(from)) {
    const [t, s] = [into as Uint8Array, from as Uint8Array];
    if (t.length !== s.length) return from;
    t.set(s);
    return t;
  }
  if (Array.isArray(from) || from instanceof Set || from instanceof Map) return from;
  const target = into as Record<string, unknown>;
  const source = from as Record<string, unknown>;
  // A party, a roster, a monster table: their bytes are what they are.
  if (source.bytes instanceof Uint8Array && target.bytes instanceof Uint8Array) {
    putInto(target.bytes, source.bytes);
    return target;
  }
  for (const [k, v] of Object.entries(source)) target[k] = putInto(target[k], v);
  return target;
}

function commit(world: World, trial: World): void {
  const w = world as unknown as Record<string, unknown>;
  const t = trial as unknown as Record<string, unknown>;
  for (const k of KEPT) w[k] = putInto(w[k], t[k]);
}

/** The experience the fight earned: "40 XP each" (or "40 XP" for one), else each member's that earned any. */
function xpEarned(world: World, was: Before): string {
  const gains = was.xp.map((xp, m) => world.member(m).totalExperience - xp);
  if (gains.every((n) => n === gains[0])) return gains[0] > 0 ? `${gains[0]} XP${gains.length > 1 ? ' each' : ''}.` : '';
  const each = gains.flatMap((n, m) => (n > 0 ? [`${world.member(m).name.trim()} ${n}`] : []));
  return each.length ? `XP: ${each.join(', ')}.` : '';
}

/**
 * A quick fight won, shown before it is told: a blow and its landing heard, and out on Sosaria the monster's square
 * flashed - the monster, then the hit - where it stood (map square `at`).
 */
async function showWon(world: World, io: GameIO, shape: number, at?: { x: number; y: number }): Promise<void> {
  io.sound(Sound.Attack);
  io.sound(Sound.Hit);
  if (!at || !world.onSurface) return;
  await showBall(world, io, at.x, at.y, shape);
  await showBall(world, io, at.x, at.y, shape, true);
}

/**
 * The fight with `shape` (taken off the map already, at map square `at` on Sosaria) played in a copy of the game,
 * unseen, and its result kept where the party came out of it whole (the head of this file): true, the real game now as
 * the copy left it and the message area told; or false, the real game untouched and the fight still to be fought.
 */
export async function quickFight(
  world: World,
  io: GameIO,
  shape: number,
  variant: number,
  at?: { x: number; y: number },
  bound = QUICK_BOUND,
): Promise<boolean> {
  if (!mayFightQuickly(world) || shape === PIRATE_SHAPE) {
    lastQuickWhy = 'not tried';
    return false;
  }
  const unseen = new UnseenIO(bound);
  const was = before(world);
  let trial: World | null = null;
  let why: string | null;
  try {
    trial = trialWorld(world);
    unseen.world = trial;
    await combat(trial, unseen, shape, variant);
    why = judged(trial, was);
  } catch (e) {
    // Given up - or anything else gone wrong in the copy, which is no reason to stop the real game: the fight is the
    // player's, as ever.
    why = `given up: ${e instanceof GivenUp ? e.message : (e as Error).message}`;
  }
  lastQuickWhy = why;
  if (why !== null || !trial) return false;
  await showWon(world, io, shape, at);
  commit(world, trial);
  // Told in the message area's sixteen columns, a word never broken.
  const say = (line: string) => line && io.print(`${wrapWords(line, 16).join('\n')}\n`);
  const many = unseen.foes;
  say(`Quick fight: ${monsterName(world, shape, variant, many > 1)}${many > 1 ? ` x${many}` : ''}.`);
  say(xpEarned(world, was));
  io.updateStats(true);
  io.redrawMap();
  return true;
}
