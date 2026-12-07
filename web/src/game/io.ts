/**
 * io.ts
 *
 * The boundary between game logic and the browser. Game code talks to the
 * screen, keyboard and speaker only through this interface, so the logic can
 * be unit-tested with a fake and the renderer can be swapped.
 *
 * The original was written in a blocking style (`WaitKeyMouse()` spun until a
 * key arrived). A browser cannot block, so every wait is a Promise and every
 * game routine that might wait is `async`.
 */

/** Single-character key codes used throughout the game logic. */
import type { Appearance } from './appearance.ts';

export const Key = {
  Left: '\x1c',
  Right: '\x1d',
  Up: '\x1e',
  Down: '\x1f',
  Enter: '\r',
  Backspace: '\b',
  Escape: '\x1b',
  Space: ' ',
  /** Controller buttons (also produced by Enter/Escape/Z/X/C/V in controller mode). */
  A: '\x01',
  B: '\x02',
  X: '\x03',
  Y: '\x04',
  /** The controller's system buttons (View and Menu), the touch pad's pause button, and a window that loses focus. */
  Pause: '\x05',
  /** The controller's shoulder buttons (Snap targets: the foe before, and the next). */
  LB: '\x06',
  RB: '\x07',
} as const;

/** One choice in a menu or a letter prompt. */
/**
 * Where a controller-mode menu window should go when the screen has text
 * laid out for it (the title screens): its top row and the title to show.
 * The window replaces the text at those rows. Keyboard mode ignores it.
 */
export interface MenuPlacement {
  row: number;
  title: string;
  /** Item to highlight first (default 0). */
  cursor?: number;
  /** The column the window's left edge is at (default: centred). */
  column?: number;
}

/** A row of `adjustRows`: its label, and the values left and right step through. */
export interface AdjustRow {
  label: string;
  values: string[];
}

export interface MenuOption {
  /** The key the keyboard user presses (a letter, digit or Y/N). */
  key: string;
  /** What controller users see in the menu. */
  label: string;
  /** Accepted from the keyboard but not shown in the menu (e.g. an item the member does not own). */
  hidden?: boolean;
  /** A line shown under the menu while this item is highlighted, where there is no party panel for a card (the title's). */
  hint?: string;
  /** Draw the hint in this colour (a CSS colour); e.g. a shop's verdict, green for better and red for worse. */
  hintColour?: string;
  /** Shown greyed and not selectable (possible in principle, but e.g. nothing to use it with). */
  disabled?: boolean;
  /** To no purpose here and now (a spell: spells.ts spellWhyNot): greyed, and listed last on a controller's menu. */
  pointless?: boolean;
  /** Draw the label in this colour (a CSS colour); e.g. a member's state. */
  colour?: string;
  /** Shown over the party panel, in place of the four members, while this item is highlighted (in controller mode). */
  card?: Card;
}

/** How a card's line reads: better than what the member has (green), worse (red), by the way (grey), or plain. */
export type CardTone = 'better' | 'worse' | 'dim';

/**
 * A card over the party panel while a list is open (after the Ultima V port's): an armament weighed against what the
 * member has, or a spell. The title goes on the panel's top border; each line is at most CARD_WIDTH letters, and
 * there are at most CARD_ROWS of them.
 */
export interface Card {
  title: string;
  lines: { text: string; tone?: CardTone }[];
}

/** A card's width and height in letters: the party panel's, its four boxes made one. */
export const CARD_WIDTH = 15;
export const CARD_ROWS = 11;

/** Where a top-level command is being read; decides which command menu a controller sees. */
export type CommandScope = 'field' | 'combat' | 'dungeon';

/** Music tracks, numbered as `gSongNext` was in the C source. */
export const Music = {
  None: 0,
  Sosaria: 1,
  Town: 2,
  Castle: 3,
  Dungeon: 4,
  Combat: 5,
  Shop: 6,
  ExodusCastle: 7,
  LordBritish: 8,
  Shrine: 10,
  Ambrosia: 11,
} as const;

/** Where a spell's flash lands: the caster's square, the recipient's square, or the whole view. */
export type SpellFlash = 'caster' | 'target' | 'window';

export interface GameIO {
  /** Print to the scrolling message area. `\n` starts a new line. (`UPrintWin`) */
  print(text: string): void;
  /** Print entry `n` (1-based, as in the C source) of the Messages table. (`UPrintMessage`) */
  printMessage(n: number): void;
  /** Draw the command prompt on the bottom line and move the cursor after it. (`DrawPrompt`) */
  prompt(): void;

  /** Wait for the next key press. (`WaitKeyMouse`) */
  waitKey(): Promise<string>;
  /** Wait for a key, or resolve `null` after `ms` milliseconds. Used for the idle "Pass". */
  waitKeyOrTimeout(ms: number): Promise<string | null>;
  /** Discard any queued key presses. (`FlushEvents`) */
  flushKeys(): void;
  /**
   * Replace the scripted keys. They are read before any real input, as the
   * Apple II keys they are, whatever the input mode. Auto-combat uses this
   * to "type" a member's turn. (`Macro[]` / `AddMacro`)
   */
  queueKeys(keys: string[]): void;

  // --- Semantic prompts ----------------------------------------------------
  // Game logic says what kind of answer it needs; the UI decides how to get
  // it. With a keyboard these read a key as the Apple II did. With a
  // controller they show a menu.

  /**
   * Read the next top-level command: a movement key, a command letter, or
   * null when `timeoutMs` passes with no input (the turn then passes).
   * Without a limit it waits for a key (the timer setting Off). A command
   * menu closed without a choice is no answer: the wait goes on, with the
   * time that was left.
   */
  waitCommand(scope: CommandScope, timeoutMs?: number): Promise<string | null>;
  /**
   * After a "whom?" prompt: 1..4, or 0 when cancelled. Echoes the answer.
   * `only` (0-based members) limits what the controller menu lists, say to
   * the members who hold a gem; a keyboard still accepts any digit. The
   * selection starts on `preferred` (0-based), where given: the member
   * the command most likely wants (whom.ts). `spell`: a spell's "whom?" - in a fight the member the choice is on is
   * marked on the field, as the Ultima V port marks them. (`GetChar`)
   */
  chooseMember(only?: number[], preferred?: number, spell?: boolean): Promise<number>;
  /**
   * After a "Direction-" prompt: a movement key (arrows or keypad digits), the
   * space bar when `allowNone`, or null when cancelled.
   */
  chooseDirection(allowNone: boolean, allowDiagonal: boolean): Promise<string | null>;
  /**
   * A bolt spell's aim (spells.ts aimBolt), the foe marked (CombatState.snapShown): 'cast' (A or X, Enter), 'cancel'
   * (B, Escape), 'prev' or 'next' (LB and RB, [ and ]), or a direction key, the bolt sent that way instead.
   */
  aimSnap(): Promise<string>;
  /**
   * Pick one option. Resolves with the option's key, or '' when cancelled.
   * `echo` says whether to print the chosen key ('none'), the key ('key'),
   * or the key and a newline ('line'), matching what the original printed.
   */
  chooseOption(options: MenuOption[], echo: 'none' | 'key' | 'line', place?: MenuPlacement): Promise<string>;
  /**
   * Pick one of a list the player cannot see otherwise (a shop's wares, the
   * bag's weapons, a book of spells): a menu in either input mode, its keys
   * still typed as the original read them. Resolves and echoes as
   * `chooseOption`; `title` heads the window. A controller's menu leaves out
   * the labels' leading letters ("D Sling" reads "Sling"), and their echo.
   */
  chooseListed(options: MenuOption[], echo: 'none' | 'key' | 'line', title: string): Promise<string>;
  /**
   * Whether `chooseOption` shows its options as a menu (a controller) rather
   * than reading a key.
   */
  readonly showsMenus: boolean;
  /** What the player last pressed: a keyboard, a controller or the touch pad (a tip's wording: snap.ts combatTip). */
  readonly lastSource?: 'keyboard' | 'gamepad' | 'touch';
  /** The Settings menu (input mode, tiles, scanlines, difficulty, sound, music, help). Returns when closed. */
  showSettings(): Promise<void>;
  /**
   * The Pause menu: the game stops (idle timers, combat turn timers and the
   * music with it) and the settings are shown, until Resume. No turn passes.
   * Resolves with a command key the player chose there to run now ('Q',
   * quit and save), or null.
   */
  showPause(): Promise<string | null>;
  /** The quest journal (J): a page over the map. No turn passes. */
  showJournal(): Promise<void>;
  /** The map of what the party has seen (worldMap.ts), over the whole screen until closed. No turn passes. */
  showMap(): Promise<void>;
  /**
   * Text over the view a page at a time, `title` on the page's top border, until the last page is turned or it is
   * closed (a release's notes, What's new: menu.ts). Each line of `text` is wrapped to the page; an empty one is a
   * blank line.
   */
  showText(title: string, text: string[]): Promise<void>;
  /**
   * Pick from a list shown as a menu in every input mode (the title and
   * party screens, where there is no Apple II key to press). Resolves with
   * the option's key, or '' when cancelled.
   */
  chooseFromList(options: MenuOption[], place?: MenuPlacement): Promise<string>;
  /**
   * Share `total` points among `labels.length` attributes, each between
   * `min` and `max`, on a screen where left and right adjust a row and OK
   * is accepted once every point is spent. Resolves with the values, or
   * null when cancelled.
   */
  allocatePoints(labels: string[], total: number, min: number, max: number, place: MenuPlacement): Promise<number[] | null>;
  /**
   * Choose a value for each of `rows` (indices into its `values`, from `start`) on a screen where left and right step
   * a row through its values, round and round, and `changed` is told each change; then OK. `surprise`, where given,
   * is a row before OK that picks them all at once; each of `actions` a row before that, which runs its `act` with the
   * values as they stand (the window closed meanwhile; the act draws what it needs to again). The values chosen, or
   * null if cancelled.
   */
  adjustRows(
    rows: AdjustRow[],
    start: number[],
    place: MenuPlacement,
    changed: (values: number[]) => void,
    surprise?: () => number[],
    actions?: { label: string; act: (values: number[]) => Promise<void> }[],
  ): Promise<number[] | null>;
  /**
   * Read a line of text at the cursor with a blinking cursor, echoing each
   * character. Backspace edits; Enter finishes. (`UInputText`) With a
   * controller, numbers use a spinner and words an on-screen keyboard; the
   * optional `words` list offers ready-made answers.
   */
  inputText(maxChars: number, numbersOnly: boolean, words?: string[]): Promise<string>;

  /** Play a sound effect by file name without extension, e.g. "Step". (`PlaySoundFile`) */
  sound(name: string): void;
  /** Select the background music track (`gSongNext`). Music is optional; may be a no-op. */
  music(track: number): void;
  /** The same, fading from what is playing into it. */
  fadeMusic(track: number): void;

  /** Redraw the map viewport around the party (or the combat arena, or the dungeon). (`DrawMap`) */
  redrawMap(): void;
  /** Briefly invert the map viewport. (`InverseTiles`) */
  flashTiles(): Promise<void>;
  /**
   * A spell being cast: flash and play its sound. With the Standard tiles
   * the flash is one white pulse over the caster's square, the recipient's
   * square or the whole view, by `kind`; other sets invert the view twice
   * around the sound, as the original did. (`Flashriek`)
   */
  flashSpell(kind: SpellFlash, member: number, sound: string): Promise<void>;
  /** Briefly highlight one member's stats box. (`InverseChar`) */
  flashMember(member: number): Promise<void>;
  /** Briefly highlight several members' stats boxes at once, without waiting for it (poison's sting each turn). */
  flashMembers(members: number[]): void;
  /** Keep one member's stats box highlighted (combat turn marker). (`InverseChnum`) */
  highlightMember(member: number, on: boolean): void;
  /** Redraw the four character stat boxes if anything changed. (`ShowChars`) */
  updateStats(force?: boolean): void;
  /** Redraw the wind indicator on the bottom border. (`ShowWind`) */
  showWind(): void;
  /** Redraw the moon phase indicators on the top border. (`DrawMoonGateStuff`, display part) */
  showMoons(): void;
  /** Black out the map viewport. (`ClearTiles`) */
  clearTiles(): void;

  /** Show a full-viewport picture: "Fountain", "Rod", "Shrine", "TimeLord". (`ImageDisplay`) */
  showImage(name: string): void;
  /** Draw the whole current map small, with the party blinking, until a key is pressed. (`DrawMiniMap`) */
  showMiniMap(): Promise<void>;
  /** Draw the current dungeon level as a map until a key is pressed. (`DrawMiniDng`) */
  showMiniDungeon(): Promise<void>;
  /** Play the end-of-game colour flash and scrolling text. (`OtherCommand` INSERT ending) */
  playEnding(): Promise<void>;

  /** Wait `ms` milliseconds while keeping animations running. (`IdleUntil`) */
  pause(ms: number): Promise<void>;

  // --- Title screen and party organisation menus -------------------------

  /** Draw the plain border and the Exodus title picture. (`DrawFrame(3)` + `DrawExodusPict`) */
  showTitle(): void;
  /** Draw the in-game border with the stats boxes. (`DrawFrame(1)`) */
  showGameFrame(): void;
  /** The plain border with nothing in it, for a screen of its own off the title (a character's sheet). */
  showSheet(): void;
  /** Whether characters are drawn in their looks (the Remastered tiles), so a look may be chosen (appearance.ts). */
  customisable(): boolean;
  /**
   * A character drawn `cells` cells square with its top left at cell (x, y): as the tile set in use draws its class,
   * or with the Remastered tiles in `look` (null: its class's look) - `sex` the record's letter.
   */
  drawCharacter(classLetter: string, sex: string, look: Appearance | null, x: number, y: number, cells: number): void;
  /** Black out the lower part of the title screen where menu text goes. (`ClearBottom`) */
  clearBottom(): void;
  /** Draw text at a cell position, outside the message area. (`UPrint`) */
  textAt(x: number, y: number, text: string): void;
  /** Draw text centred on the 40-column screen. (`CenterMessage`) */
  centreText(y: number, text: string): void;
  /** Read a line of text at a cell position (for the character creation screen). */
  inputTextAt(x: number, y: number, maxChars: number, numbersOnly: boolean): Promise<string>;
}

/** Options for a letter prompt: one option per letter, labels from `labels`. */
export function letterOptions(letters: string, labels: (letter: string) => string): MenuOption[] {
  return Array.from(letters, (key) => ({ key, label: labels(key) }));
}

/** The yes/no question. Resolves true for Y. Echoes as the original did (the caller prints the newline). */
export async function yesNo(io: GameIO): Promise<boolean> {
  const answer = await io.chooseOption(
    [
      { key: 'Y', label: 'Yes' },
      { key: 'N', label: 'No' },
    ],
    'none',
  );
  return answer === 'Y';
}

/** Read a number of up to two digits. (`UInputNum`) */
export async function inputNumber(io: GameIO, maxDigits = 2): Promise<number> {
  const text = await io.inputText(maxDigits, true);
  const n = parseInt(text, 10);
  return Number.isFinite(n) ? Math.abs(n) : 0;
}

/** Sound effect names, matching files in public/sounds. */
export const Sound = {
  Step: 'Step',
  HorseWalk: 'HorseWalk',
  Bump: 'Bump',
  MountHorse: 'MountHorse',
  Hit: 'Hit',
  Attack: 'Attack',
  ForceField: 'ForceField',
  Moongate: 'Moongate',
  Sink: 'Sink',
  Shoot: 'Shoot',
  Error1: 'Error1',
  Error2: 'Error2',
  DeathMale: 'DeathMale',
  DeathFemale: 'DeathFemale',
  BigDeath: 'BigDeath',
  TorchIgnite: 'TorchIgnite',
  Creak: 'Creak',
  Ouch: 'Ouch',
  Alarm: 'Alarm',
  CombatStart: 'CombatStart',
  CombatVictory: 'CombatVictory',
  FailedSpell: 'FailedSpell',
  Immolate: 'Immolate',
  Downwards: 'Downwards',
  Upwards: 'Upwards',
  Invocation: 'Invocation',
  Heal: 'Heal',
  MiscSpell: 'MiscSpell',
  MonsterSpell: 'MonsterSpell',
  Shrine: 'Shrine',
  LBLevelRise: 'LBLevelRise',
  ExpLevelUp: 'ExpLevelUp',
  Swish: ['Swish1', 'Swish2', 'Swish3', 'Swish4'],
} as const;

/** The death sound for a character. */
export function deathSound(sex: string): string {
  return sex === 'F' ? Sound.DeathFemale : Sound.DeathMale;
}
