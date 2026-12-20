# My game

A game made with V12, at its start: a flat field, and a scout to walk it. Select it and right-click the ground.

| To                     | Run                                                                  |
| ---------------------- | -------------------------------------------------------------------- |
| Play it                | `npm run dev`, and open the page it says: its start screen, Play     |
<!-- @if editor -->
| Make maps              | `npm run dev`, and open `/?editor`: Save writes them into `src/maps` |
| Check the maps         | `npm run map check`: every map in `src/maps` against the game's rules |
<!-- @end -->
<!-- @if server -->
<!-- @if !rooms -->
| Play it on a server    | `npm run server`, beside `npm run dev`, and open `/?server`          |
<!-- @end -->
<!-- @if rooms -->
| Play it online         | `npm run server`, beside `npm run dev`, and open `/?find-game`       |
| Try it alone online    | the same, and join the room `practice`: the computer plays the rest  |
<!-- @end -->
<!-- @end -->
<!-- @if tests -->
| Test the rules         | `npm test`                                                           |
<!-- @end -->
| Check the types        | `npm run typecheck`                                                  |
| Build the page to host | `npm run build`, into `dist/`                                        |
<!-- @if desktop -->
| Play it as an app      | `npm run app`: the page in a window of its own (Electron, fetched the first time) |
| Make the app to hand out | `npm run package`, into `out/`                                     |
<!-- @end -->

## Where to go from here

1. **A second unit type.** Add it to `UNIT` and give it with `game.unit({ … })` in `src/rules.ts`, and its look in `src/view.ts`. Give it `attackDamage`, `attackSpeed` and `attackRange` in its `stats`, and an attack in its `attacks`, and it fights.
2. **A second player.** `players: 2` in `flatField` in `src/rules.ts`, with a start for each, and `game.onStart` gives them a scout too.
<!-- @if editor -->
3. **A map of your own.** Open `/?editor`, paint, raise ground, place units, and Save. Then give `src/maps/field.vgmap.json` to `game.maps` in `src/rules.ts`, as its comment says.
<!-- @end -->
<!-- @if !editor -->
3. **A map of your own.** `createMap` in `src/rules.ts` makes the field; its `ground`, `tiles` and `objects` are yours to fill in code.
<!-- @end -->
4. **Winning.** `victory` in `src/rules.ts`: `coreVictory` makes the last side with a unit of a kind the winner.
<!-- @if assets -->
5. **A model.** One of the shared art's (`import { characters } from '@v12-engine/assets'`, then `model: { src: characters.models.knight, scale: 0.6 }` in its look in `src/view.ts`), or a `.glb` of yours in `public/models/` (`src: 'scout.glb'`). The map editor's Content lists the shared art's trees, rocks and buildings to put down as scenery.
<!-- @end -->
<!-- @if !assets -->
5. **A model.** A `.glb` in `public/models/`, and `model: { src: 'scout.glb', scale: 1 }` in its look in `src/view.ts`.
<!-- @end -->
6. **Grass.** A layer of cells in `src/rules.ts` with the engine's ready-made styles (`presetFoliageStyles`) and `foliagePack` among its packs, its look `foliage(presetFoliage.meadow)` in `src/view.ts`'s `ground.cellLayers`: it hides, burns and grows back as each style says, painted with the editor's Terrain panel.

## What is where

- `src/rules.ts`: the game (`createGame`), what there is, its maps and what happens once a game starts. The engine alone (`@v12-engine/engine`), so the page, the server, the editor and the tests play the same game, and a worker of the page's reads it with nothing of the client. Its one map is made in code; a map says which game it is for (`game`, the game's `id`)
- `src/game.ts`: the game whole, its look given (`game.view(() => import('./view'))`): the one object the page, the server, the editor and the tests take
- `src/view.ts`: how it looks (`GameView`), fetched as the page first plays it
- `src/main.ts`: the page, its scenes made by `appScenes` of the game
<!-- @if editor -->
- `src/editor.ts`: the map editor's own settings, for `appScenes`
<!-- @end -->
<!-- @if server -->
<!-- @if !rooms -->
- `server.ts`: a server of the game, one game at a time, `startServer`
<!-- @end -->
<!-- @if rooms -->
- `server.ts`: a server of many games, `GameRooms`: a room for each map, games players make (New game) and are matched for (Play now). The page's `/?find-game` is the client's Find a game
<!-- @end -->
<!-- @if ratings -->
- `ratings.json` (made by the server): a rating for each player, moved by each game that ends with a winner, shown in the lobby
<!-- @end -->
<!-- @end -->
<!-- @if tests -->
- `tests/`: the rules tested with no page, `testWorld`
<!-- @end -->
<!-- @if desktop -->
- `electron/`: the shell around the page, Electron's main process: `config.mjs` (the app's name, its identifier and the updater's address, yours to settle before it is handed out), `app.mjs` (the window, its full screen, what the page may ask), `preload.cjs` (the bridge the page asks through), `files.mjs` (saves, settings and the error log as files), `updates.mjs`, `presentation.m` (the addon that hides the Dock and the menu bar on macOS), `dev.mjs` (`npm run app`) and `package.mjs` (`npm run package`). `src/shell.ts` is all the page asks of it and `src/desktop.ts` what it does with that: over the whole screen with a Windowed setting, saves and settings as files, the game saved as the window closes, an error log, Exit on the start menu, Quit on the pause menu. The updater's address (`UPDATES`) is a placeholder until the docs' A desktop game, offline says what goes there
<!-- @end -->
- `public/` (make it when needed): the game's models (`.glb`, in `public/models/`), sounds and pictures
<!-- @if assets -->
- `@v12-engine/assets`: shared models to start with (adventurers with their clips, buildings, trees and rocks, props, weapons), served where `public/`'s files are by `assetsPackage()` in `vite.config.ts`; a file of yours at the same path is the one served, and a build copies what the game uses. Whose each file is: its group's `CREDITS.md` in `node_modules/@v12-engine/assets/groups/`
<!-- @end -->
