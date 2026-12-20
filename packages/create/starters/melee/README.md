# My game

A real-time strategy game made with V12, whole: melee. Two races, the humans and the Restless, each with its workers, halls, army and heroes; gold from mines and lumber from the woods; bases built up, armies trained, the other side's buildings brought down. You play the first player of the Bay, and the computer the others; or a random map, made anew each time.

| To      | Run                                                                                |
| ------- | ---------------------------------------------------------------------------------- |
| Play it | `npm run dev`, and open the page it says: its start screen, Play (or Random map) |
<!-- @if editor -->
| Make maps | `npm run dev`, and open `/?editor`: Save writes them into `src/maps` |
| Check the maps | `npm run map check`: every map in `src/maps` against the game's rules |
<!-- @end -->
<!-- @if server -->
<!-- @if !rooms -->
| Play it on a server | `npm run server`, beside `npm run dev`, and open `/?server` |
<!-- @end -->
<!-- @if rooms -->
| Play it online | `npm run server`, beside `npm run dev`, and open `/?find-game` |
<!-- @end -->
<!-- @end -->
<!-- @if tests -->
| Test the rules | `npm test` |
<!-- @end -->
| Check the types | `npm run typecheck` |
| Build the page to host | `npm run build`, into `dist/` |
<!-- @if desktop -->
| Play it as an app | `npm run app`: the page in a window of its own (Electron, fetched the first time) |
| Make the app to hand out | `npm run package`, into `out/` |
<!-- @end -->

## What is where

- `src/melee/`: the game. `index.ts` puts the rules together (the engine's packs it turns on: stances, capture points, and the grass of `foliagePack`: tall grass that hides, dry grass that burns); `units.ts` the humans, `undead.ts` the Restless, `heroes.ts` the eight heroes (their callings, innates and abilities; the spells every hero brings two of are the engine's, `defaultHeroSpells`), `abilities.ts` and `items.ts` what they cast and carry; `blight.ts` the Restless' ground; `generator.ts` the random maps and `bay.ts` the Bay made in code; `maps.ts` what a melee map must have (a town hall for someone, and someone to play against); `view/` how it looks; `data.json`, `looks.json`, `hud.json`, `fx.json`, `floats.json`, `pings.json`, `quality.json`, `cellLayers.json` and `sounds.json` what the editor's panels write
- `src/game.ts`: the game (`createGame`) the page, the server, the editor and the tests take: melee's rules, its look fetched as the page first plays it, its maps (`src/maps.ts`). Its `onStart` seats the computer at every player but you
- `src/maps/`: the maps, made in the editor. A new one is imported in `src/maps.ts`. The Bay has a wind, tall grass on the road out of each corner and dry grass on the island, which burns
- `src/main.ts`: the page, its scenes made by `appScenes`

<!-- @if editor -->

- `src/editor.ts`: the map editor's own settings, for `appScenes`: the capture points placed as things of their kind. What it checks of a map is the rules' (`src/melee/maps.ts`)

<!-- @end -->
<!-- @if server -->
<!-- @if !rooms -->

- `server.ts`: a server of the game, one game at a time, `startServer`: the first player's seat for whoever joins, the computer the rest

<!-- @end -->
<!-- @if rooms -->

- `server.ts`: a server of many games, `GameRooms`: a room for each map, a random map, and games players make (New game). The page's `/?find-game` is the client's Find a game

<!-- @end -->
<!-- @if ratings -->

- `ratings.json` (made by the server): a rating for each player, moved by each game that ends with a winner

<!-- @end -->
<!-- @end -->
<!-- @if tests -->

- `tests/`: the rules tested with no page

<!-- @end -->
<!-- @if desktop -->

- `electron/`: the shell around the page, Electron's main process: `config.mjs` (the app's name, its identifier and the updater's address, yours to settle before it is handed out), `app.mjs` (the window, its full screen, what the page may ask), `preload.cjs` (the bridge the page asks through), `files.mjs` (saves, settings and the error log as files), `updates.mjs`, `presentation.m` (the addon that hides the Dock and the menu bar on macOS), `dev.mjs` (`npm run app`) and `package.mjs` (`npm run package`). `src/shell.ts` is all the page asks of it and `src/desktop.ts` what it does with that: over the whole screen with a Windowed setting, saves and settings as files, the game saved as the window closes, an error log, Exit on the start menu, Quit on the pause menu. The updater's address (`UPDATES`) is a placeholder until the docs' A desktop game, offline says what goes there

<!-- @end -->

Every model it plays with is of the shared art, `@v12-engine/assets` (whose each is: its group's `CREDITS.md` in `node_modules/@v12-engine/assets/groups/`)
