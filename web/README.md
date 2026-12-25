# Ultima III in the browser: developer notes

![EXODUS: Ultima III, 1983 to 2026, beside the demon from Denis Loubet's box painting](../promo/banner.jpg)

A TypeScript port of LairWare's Macintosh remake of Ultima III (the C sources
in `../Lairware/Sources`). It renders with plain Canvas 2D, plays sound and music with
Web Audio, and needs no game engine. What the game is and what changed for
the player is in the [root README](../README.md); this file is about the
code.

## Running it

```sh
cd web
npm install
npm run extract   # converts ../Resources and ../Images into public/
npm run dev       # http://localhost:5173
npm test          # unit tests (Vitest, run in Node)
npm run build     # typecheck + production build into dist/
npm run figures   # writes art/figures/ into the Standard tile sheet
npm run saves     # writes ../showcase/, the showcase saves (tools/saves/showcase.ts)
npm run fuzz      # the game played headless at random, checked after every key (tools/sim/fuzz.ts)
```

The last Help page in the game shows `Build <hash>`, the short commit hash
the page was built from (`VITE_BUILD`, set by the Pages workflow and the
desktop bundler; `dev` otherwise), which tells a stale browser cache from a
real bug. `npm run extract` only needs to run again if the original
resources change.
Its output is committed so the game runs straight after `npm install`.
`?new` on the URL starts a fresh game instead of resuming the last one.

The GitHub Pages site opens on a landing page (`src/landing/`, after
Ultima IV's): the visitor's own download first, Play in your browser
(`?play`), the other platforms, what's new and the looks. Only the site's
two builds set `VITE_LANDING=1` (the release run's site job and "Redeploy
the latest release"), with `VITE_RELEASE_VERSION` for the download links;
`tools/landing.ts` then swaps `index.html`'s game script for
`src/landing/boot.ts` and starts an installed copy at `?play`. Every other
build is as it was, with no landing in it. `tools/landing-art.sh` makes
its pictures.

### Development starts

Under `npm run dev` the address bar can put the game somewhere, so
checking a fix or taking a screenshot is a page load
(`src/game/devStarts.ts`; none of it is in a build):

- `?play` skips the title (and the boot screen's 3-second hold): the saved game, or with `?new` a new one.
- `?at=world:X,Y` on Sosaria; `?at=ambrosia` (or `ambrosia:X,Y`).
- `?at=place:yew`: a town, castle or dungeon, entered from its square as
  Enter enters it. Any start of a name that is the only one does
  (`lcb`, `perinian`); Dawn is raised for it, both moons set new.
- `?at=fight:orc`: one of Sosaria's roaming monsters just east of the
  party, and the step into it played, so the fight begins.
- `?peek`: nothing the page does is saved, not the game, the auto-map nor
  the settings, so a start never writes over a game in progress.
- `?tiles=commodore64`: this page's tile set, not remembered.

Any `?at=` skips the title as `?play` does. <http://localhost:5173/debug>
lists every start as a link, with `?peek` and a tile set to add.

## What is ported

Everything the Apple II game had:

- Sosaria and Ambrosia: walking, wrap-around, line of sight, horse and
  frigate, wind, moongates and moon phases, the whirlpool, lava and
  forcefields, food, poison, healing, wandering monsters, pirates and
  dragons shooting, the Exodus castle traps.
- Towns and castles: NPCs and their dialogue, guards, doors and keys,
  signs, the eight shop types (pub, grocer, healer, weapons, armour,
  guild, oracle, horses), stealing, bribing, Lord British raising levels.
- Combat on the terrain arenas: melee, thrown daggers, bows and slings,
  monster movement, breath attacks, monster spells, thieves pilfering,
  poison, experience.
- All 35 spells, including the three post-Exodus wizard spells.
- Dungeons: first-person view, ladders, torches, chests and traps,
  fountains, the Time Lord, marks, gremlins, misty writing, random
  encounters.
- The shrines of Ambrosia, the cards and marks, the exotics, EVOCARE, the
  four cards in Exodus and the ending.
- Party management: creation, forming, marching order, handing equipment,
  ztats, death and resurrection, save and resume.
- Music: the original QuickTime music files are decoded and played on a
  small Web Audio synthesizer (`src/ui/music.ts`).
- Auto-combat, a LairWare addition.

Left out on purpose, all additions LairWare made for the Mac rather than
parts of the game: the animated intro and attract mode, auto-heal, the
"modern" stats dialog, the Diorama map and random map generator,
text-to-speech, mouse control, and the Mac dialogs (the Apple II text flow
is used instead).

## Implementation notes

The technical side of the changes listed in the root README. The records
written are still the Apple II's, so nothing here changes what a save
contains except the pooled gold, food and gear.

- **Pooled gold and food** live in spare bytes of the party record; the
  per-member counters (0..9999 each) are no longer used. Members eat a
  tenth of a ration a turn from the pool.
- **The bag** of weapons and armour is in spare bytes of the party record
  as well; a member's record keeps only the readied weapon and worn
  armour. Gems, keys, powders and torches are bytes 56-59 of the party
  record. Forming a party pools everything; dispersing deals it out, to
  members who can use each item first.
- **The save file** is at version 6: the journal came in at 5 and the
  moongate marks on the cloth map at 6. Older saves load with those empty.
  `Export game` writes `{ game, format, exported, save, automap }` as JSON;
  `parseExport` names what is wrong with a file it will not take.
- **The dungeon auto-map** keeps seen cells in its own browser store, not
  the save file, so "try again from last save" keeps what was learned.
- **Autosave** happens at Journey onward and at every town, castle and
  dungeon door, in and out. The overworld is deliberately not autosaved
  between doors.
- **Persistent storage** is requested from the browser at start
  (`navigator.storage.persist()`); the iOS seven-day warning is an `alert`
  once a day, keyed in local storage.
- **The PWA** uses `vite-plugin-pwa` with `registerType: 'prompt'`: the
  service worker precaches every file (about six megabytes), a waiting
  worker sets the "Update: restart" title entry, and `registration.update()`
  runs hourly.
- **Auto combat** follows the Mac planner with four departures: a member
  closing to melee follows a breadth-first path to the nearest square they
  can strike from, round comrades and walls; "nearly dead" is a quarter
  of maximum hit points, at most 50; a wounded member who cannot get away
  fights back; and Sanctu is cast only when someone is under 60% and down
  at least 20. The planner queues the keys a player would press
  (`GameIO.queueKeys`) and the ordinary prompts read them.
- **Diagonal moves** for the party, which the Mac allowed and walled
  Exodus' castle with mountains to compensate (`BlockExodus()`), remain
  behind `World.setDiagonalMoves` but are not offered in Settings.
- **The controller command menu** is built by `context.ts`: availability
  per scope (hidden, greyed, shown), the surroundings' suggestions first,
  then the shortcut entries. It carries no command a button already does
  (B passes) and none the Pause menu holds (the settings, auto combat, and
  Quit and save, which `showPause` hands back to the field loop to carry
  out). `healPlan`, `safeChestCaster` and `lightPlan`
  in `spells.ts` choose the caster and spell; their keys are `!`, `@` and
  `$`, dispatched in `game.ts`, `dungeon.ts` and `combat.ts`.
- **The journal** (`journal.ts`) reads "done" from the party where it can
  (marks borne, cards found, exotics in the bag, Exodus destroyed) and from
  flags set as things happen (the audience, the shore of Ambrosia, the word
  learned, the serpent parted, the Time Lord). Clues are ids like
  `Moon#6` or `LB:mark`. `journalPage` lays the page out for the cursor.
- **`heading()`** in `monsters.ts` uses true 8-bit wrap-around, as the
  Apple II did; the C port tested for negative values first.
- **Tile sheets**: 12 columns by 16 rows, two frames per tile, indices
  0-63 the Apple II tiles, 64-67 the shared party figures, 68-78 one
  figure per class in career-table order (only the sets in
  `CLASS_FIGURE_SETS`, Standard today; the others fill those cells with a
  flat colour and fall back in `tileRect` to the original
  `DetermineShape()` grouping), 80-95 the monster variants.
- **Graphics files** are listed in `public/graphics/index.json`, written
  by `npm run graphics-index` (and by `npm run build`) and checked by a
  test; the loader reads it once and asks only for files that exist, so a
  set without a mask or its own dungeon sheets costs no 404s. The Exodus
  tile is blank; its four light panels sit in column 5, rows 0-3, and
  `tileRect` points at the one whose turn it is. Tiles 58 and 59 are the
  north and south halves of the Great Serpent.
- **The Standard figures** are two atlases in `art/figures/` with their
  manifests, drawn to `docs/figure-art-spec.md` (with `snake-brief.md`
  and `second-pass-brief.md`); `tools/compose-figures.ts` writes them into
  `public/graphics/Standard-Tiles.png` doubled to 64 px, then rims every
  figure cell (and the two balls) with one sheet pixel of 50% black where
  a transparent pixel has an opaque 8-neighbour; rim pixels count as
  neither, so a rerun changes nothing, and `--no-halo` skips it. Towne and
  Castle are terrain, which the map draws opaque, so their atlas rows name
  a `ground` tile and the script lays them, rim and all, on Grass. The Ranger's
  second frame in the older Standard art was made by turning the arm of
  the Mac's single frame about the shoulder.
- **Masks**: the Mac shipped a grey Mask image per set for creature
  transparency (QuickDraw had no alpha); those are baked into the alpha of
  the five sheets that had one. A set that ships a Mask file is still
  honoured. LairWare's originals remain in `Lairware/Resources/Graphics`.
- **Dungeon art per set** is painted at run time (`dungeonArt.ts`) into the
  Mac sheet's layout and cut by its mask, so the first-person renderer is
  unchanged; `docs/dungeon-sheet.md` documents the layout. Moons likewise
  (`moonArt.ts`). Scene pictures are `<Set>-<Scene>.png` beside the tile
  sheets (`docs/scene-images.md`).
- **Chrome per set**: the Standard frame is LairWare's recoloured to
  copper; the five PC sets have UI sheets in their own palettes, snapped
  to their platform's colours.
- **The combat marker** is a rounded outline two game pixels wide, fading
  white to grey over the turn timer (black to grey on the Macintosh B&W
  set).
- **Display per set** (`display.ts`): what the machine did to the picture
  beyond the sheets, Mono's green phosphor and the Macintosh set's white
  ground, so what the game draws in code (the dungeon view, the combat
  marker) matches the tiles around it.
- **Scanlines** (`scanlines.ts`) are a setting, not a set's: a canvas over
  the game's with a dark band for each of the Apple II's 192 lines, at a
  whole-pixel pitch in device pixels, redrawn when the window changes.
  Drawing them into the game's canvas made them uneven, since that canvas
  is scaled to the window. The Apple II sheets had them baked in (Color
  dimmed one row in three to 80%, Mono one in two to half), and the copies
  in `public/graphics` have them taken out, each dimmed row restored from
  the row above it. LairWare's Apple II Color TV set is not copied
  (`npm run extract` skips it).
- **Shader** (Visuals; `ui/shaderSetting.ts`, the shaders in `src/shaders`)
  is Off, Scanlines (`scanlines.ts`, the 2D lines the setting began as) or a
  screen shader: Hyllian CRT (a port of Hyllian's crt-hyllian, MIT), CRT,
  Aperture grille, Soft glow (those four by Pat9496) or Sameboy LCD (a port
  of SameBoy's LCD shader, MIT). Each tile set starts with its own
  (`TILE_SET_SHADERS`): Hyllian CRT for Apple II Color, PC MCGA and PC EGA;
  Aperture grille for Apple II Mono, Commodore 64, PC Ultima V and PC VGA;
  Sameboy LCD for Nintendo and PC CGA; Off for the rest. Choosing a tile
  set chooses its shader, and another can be chosen after. A player from
  before the setting who had Scanlines on keeps them; anyone else gets the
  tile set's own. The shaders run on WebGL2, on a canvas laid over the
  game's, reading the game's canvas and the letters layer as textures, one
  scanline (or LCD row) to each of the Apple II's 192 lines. They draw only
  when the game draws. Where WebGL2 is not to be had, a shader shows the
  plain Scanlines. They are switched off while the hi-res map viewer
  (`showMap`) is open. `src/shaders` knows nothing of the game, so it can
  be copied into the other ports (its README says how).
- **The Apple II Color tiles** are rebuilt, not LairWare's: that sheet was
  the 14 by 16 Apple bitmap scaled to 48 pixels with a smear three or four
  pixels wide across every edge. Each bitmap pixel is now read from the
  middle of its place in two sheets, lit or not from Mono (whose own
  scaling left only a one-pixel soft edge) and its colour from Color,
  snapped to the hi-res six. A lit pixel takes its colour, white where
  Color shows none; an unlit one stays black unless Color shows a clear
  colour there, the gap a colour monitor filled in a run of alternate
  pixels. The result is drawn flat on Mono's grid, 32-pixel cells with
  columns 2 or 3 pixels wide at `round(i * 32 / 14)`, and cells Color left
  empty stay empty.
- **Hits** on the Standard set are a three-frame burst on the 16-pixel
  grid; the other sets keep their HIT tile.
- **Repeated turns** fold when a turn prints exactly what the previous one
  printed.
- **Cheats** are a table in `cheats.ts`, reached from the Pause menu's
  Cheats, and print to the message area.

## The desktop app

`../desktop/` wraps the built game in Electron for Windows, macOS and
Linux (the Steam Deck's target). `npm run bundle` there builds the game
with `VITE_BASE=./` and copies `dist/` into `desktop/app/`, dropping the
service worker; `main.cjs` serves that folder over a private `app://`
scheme, which counts as a secure origin, so storage, the clipboard and
the Gamepad API behave as on the web. The game skips service-worker
registration when its origin is not `http(s)`. `npm run smoke` launches
the app, screenshots it once the game is running and exits with the
result (`ELECTRON_NO_SANDBOX=1` for a root container). `npm run dist`
builds installers with electron-builder; `.github/workflows/desktop.yml`
does so on the three platforms for a push to the `release` branch
(published as a GitHub Release with every file, the site deployed in the
same run) and for a manual run (dev builds as artifacts, a pre-release,
or a release); a push to main runs the checks alone (`ci.yml`). Each
build is then launched as packaged (`smoke-built.cjs`, under `xvfb-run`
on Linux), and a build whose game does not start fails the run. `desktop/version.cjs` decides the
version for every build: major.minor from `desktop/package.json` plus the
run number in Actions, a timestamped pre-release elsewhere. Builds are
signed by no developer (macOS's ad-hoc, as Apple Silicon requires); macOS
is Apple Silicon only, 13 or later (Electron 44's minimum).

## The Android app

`../mobile/` wraps the same bundle with Capacitor for Android handhelds
(see its README). Its `npm run bundle` mirrors the desktop one, `npx cap
sync android` copies the result into the generated `android/` Gradle
project, and `./gradlew assembleRelease` makes the APK. The game detects
Capacitor (`window.Capacitor.isNativePlatform()`) and skips service-worker
registration there too. The desktop workflow builds the APK in an
`android` job beside the desktop matrix, and a final `release` job
publishes all four files together.

## How the code is organised

The port keeps the original module boundaries and function names so that
the C source can be read alongside it. Every function that ports a C routine
names it in its doc comment.

```
tools/extract-resources.ts   Mac resource fork + plists + images -> public/
src/data/resources.ts        typed access to the extracted data

src/game/   pure game logic, no DOM, unit tested
  tiles.ts        the three tile numbering schemes (map value, shape, tile index)
  player.ts       64-byte character record, with the byte layout documented
  party.ts        64-byte party record
  monsterTable.ts 256-byte monster/NPC table
  world.ts        map, monsters, position, moons, wind, dungeon and combat state
  viewport.ts     DrawMap: the 11x11 window with line of sight and overlays
  monsters.ts     SpawnMonster / MoveMonsters
  turn.ts         end-of-turn processing (the C code's Routine6E35)
  commands.ts     movement and the world commands (Board, Enter, Look ...)
  actions.ts      the party's own records (Get, Ready, Wear, Ztats ...)
  interact.ts     other creatures (Transact, Attack, Fire, Steal, Unlock, Other)
  shops.ts        the eight shops
  context.ts      which commands fit the surroundings (controller menu order)
  combat.ts       tactical combat
  autocombat.ts   the auto-combat planner (returns the keys to press)
  spells.ts       Cast and the spell effects
  dungeon.ts      the dungeon loop and what is visible in first person
  death.ts        party wipe and resurrection
  menu.ts         title screen, character creation, party organisation (menus)
  journal.ts      the quest journal: entries, clues, hints
  automap.ts      what the party has seen, for the maps (dungeon cells, map squares)
  worldMap.ts     the map's pages and their marks (View map)
  dungeonLayout.ts where the dungeon maps draw each cell: round the party, or the whole level
  cheats.ts       the cheat table
  names.ts        stock of names for the "random name" option
  game.ts         the main loop (Game) and command dispatch
  io.ts           the GameIO interface: how logic talks to screen/keys/sound
  save.ts         save-game serialisation
  random.ts       seedable RNG (RandNum)

src/ui/     browser only
  graphics.ts     tile sheet, mask, font and UI sheet; tile animation
  screen.ts       Canvas renderer and the GameIO implementation
  dungeonView.ts  the first-person dungeon renderer
  input.ts        keyboard as an awaitable queue, what pauses it, held keys at the Max input pace
  glide.ts        Smooth motion: how far behind its square each thing is drawn
  coast.ts        coastlines for Standard and Nintendo: surf by the land round each water square
  menus.ts        menu windows (keys, feedback sounds), controller command lists, gamepad reader
  touch.ts        the virtual controller on touch screens
  dungeonArt.ts   dungeon sheets painted per tile set
  moonArt.ts      moon phases painted per tile set
  display.ts      per-set display: phosphor colour, light ground
  scanlines.ts    the Scanlines choice: CRT lines over the whole game
  shaderSetting.ts  the Shader setting and each tile set's own shader
  platform.ts     iOS detection and the storage warning
  sound.ts        Web Audio effects: two sets, a gain table, repeat rules
  music.ts        QuickTime music decoder and synthesizer
  bootHold.ts     the boot screen held 3 s before the title; any press skips it
  chart.ts        Sosaria's coast chart under the map
src/shaders/  screen shaders (WebGL2), self-contained, for any of the ports
  index.ts        the shaders by name, in the menu's order
  overlay.ts      the canvas over the game that runs one, drawn when the game draws
  common.ts       the vertex program and the fragment programs' shared head
  hyllian.ts      Hyllian CRT (MIT notice)
  basic.ts        CRT, Aperture grille, Soft glow
  sameboyLcd.ts   Sameboy LCD (MIT notice)

src/main.ts       bootstrap, service worker, export/import transfer
tools/compose-figures.ts   art/figures/ -> the Standard tile sheet
tools/key-art.mjs          art/box/ -> the Steam artwork, the banner, the boot screen (needs ImageMagick 7)
tools/title-art.mjs        the box's EXODUS / ULTIMA III drawn as vectors, for that art
tiles.html, src/tiles.ts   the tile test page (below)
debug.html                 the development starts, linked (dev server only)
tools/chip-sfx.ts          renders the Standard sound effects (npm run sfx)
```

### Semantic prompts

Game logic never reads raw keys for a decision. It asks the `GameIO` for a
_member_, a _direction_, an _option_ from a list, a _number_ or a _word_
(`chooseMember`, `chooseDirection`, `chooseOption`, `inputText`, and
`waitCommand` for the top-level command). The keyboard implementation
answers each the way the Apple II did; the controller implementation
(`ui/menus.ts` and the Screen) answers with a menu window. Tests use a fake
that answers from a key queue.

### The blocking-input problem

The C code waits for keys deep inside call stacks (`WaitKeyMouse()` spins on
the Mac event loop). A browser cannot block, so every routine that may wait
is `async` and awaits `io.waitKey()`. The control flow is otherwise the same
as the original, which keeps the port easy to compare against the C. Keys
pressed while the game is busy queue up, as the Mac's events did, but a
queued press older than 300 ms is dropped when the game next asks, so
presses made during a combat start or an animation do not play out later.

### Pausing

`Keyboard` holds a set of reasons it is paused (`input.ts`): `'focus'` for a
window that is not focused and `'menu'` while the Pause menu is open. It
pauses on the first and runs again only when the set empties, so focus
coming back does not restart a game the menu still holds. A pause stops the
idle timers, and `activeTime()` (the clock a timed wait is measured on)
stands still with them, so a combat turn gets the whole pause back.

The Pause menu is a normal menu: nothing shows it by itself. Losing focus
pauses and pushes `Key.Pause`, which whatever is waiting for a key reads,
and the field, dungeon and combat loops open the menu on it as they do on
Escape. Where the key is swallowed (inside another menu) the screen falls
back to the old PAUSED box and focus alone starts the game again. The
gamepad reader maps buttons 8 and 9, the system buttons either side of the
logo, to `Key.Pause`, the virtual pad has a button for it, and
`applyMenuKey` treats it as backing out.

### What the player is holding

`Keyboard.lastSource` is where the last press came from: `'keyboard'` for a
real key, `'gamepad'` for the pad reader, `'touch'` for the on-screen one. A
key the game gives itself (the Pause a blur asks for) passes no source and
leaves the last one standing.

The settings offer the Input entry only when that is `'keyboard'`. Keyboard
mode chosen from a thumb or a gamepad left the player pressing buttons the
letter commands ignore, and choosing it again did not undo it: the pad's own
press calls `useController()` first, so the mode flipped to controller and
the entry flipped it straight back. A pad press still calls
`useController()`, so anyone left in keyboard mode is in controller mode
again on their next tap.

### Data formats

The byte layouts of the character record, party record, monster table,
combat arenas, map and dungeon resources are documented at the top of
`player.ts`, `party.ts`, `monsterTable.ts`, `combat.ts`, `world.ts` and
`resources.ts`. The tile numbering (map value, shape, tile index) is
explained in `tiles.ts`, and the music event format in `ui/music.ts`.

### Testing

`npm test` runs the Vitest suite against the real extracted data: records,
viewport line of sight, movement, monsters, turn processing, combat,
spells, shops, dialogue, doors and chests, dungeons, menus, save
round-trips and the music decoder. The renderer is exercised in headless
Chromium (Playwright is preinstalled in the development environment) by
driving the keyboard and taking screenshots. `npm run format` applies
Prettier (single quotes, 140 columns; see `.prettierrc.json`) and
`npm run lint` runs ESLint (typescript-eslint's type-checked rules, with
unawaited promises as errors; see `eslint.config.js`). CI runs the format
check, the lint and the tests on every push (the desktop workflow's checks
job, which a release waits for) and again in the Pages deploy, before its
build.

The tile sets are checked by eye on `tiles.html`
(<http://localhost:5173/tiles.html> under `npm run dev`, and `tiles.html`
beside the game in a build; nothing links to it). It draws every tile of
a set, or of all of them, through the game's own `GraphicsSet`: terrain
opaque and everything else over a chosen ground (any terrain tile, a
checkerboard for transparency, or black), animated at the game's rate,
with each tile's two sheet frames still beneath it, and each monster's two
variants beside it unless sheet order is asked for. The choices stay in
the URL, so a view can be shared. The service worker neither caches the
page nor answers for it.
