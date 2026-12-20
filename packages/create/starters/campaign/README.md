# My game

A campaign made with V12: three missions on the long road home, a hero carried from one to the next. Burn the Red Hand's camp, hold the fort through a night of waves, and climb the pass to Varga's hold.

| To      | Run                                                                  |
| ------- | -------------------------------------------------------------------- |
| Play it | `npm run dev`, and open the page it says: its start screen, Campaign |
<!-- @if editor -->
| Make maps | `npm run dev`, and open `/?editor`: Save writes them into `src/maps`, with a names file each |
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

- `src/campaign/`: the game. `index.ts` puts the rules together and gives each map its mission; `ids.ts` names everything once; `units.ts` the units, buildings, the hero, his abilities and the items; `missions/` a file a mission: `homecoming.ts` (objectives, a prefab, areas, a brain that holds and raids), `siege.ts` (the waves, the gate, effects fired from the rules), `warlord.ts` (the hero carried in, a shop, the talk at the gate and its choice, the prisoners); `waves.ts` the waves, as `waves.json` says them; `view/` how it looks and sounds, with the cinematic of the talk in code; `cinematics/` the intro and the outro, made in the editor's Cinematic panel; `prefabs/` what the editor's Save as a prefab wrote; `campaign.json` the campaign's chapters and missions (their maps, words, briefings, debriefs), what the editor's Campaign panel writes, and `scenes.ts` what of them is code, for the page (`defineCampaign`); `data.json`, `looks.json`, `fx.json` and `waves.json` what the editor's Data, model, Effects and Waves panels write
- `src/game.ts`: the game (`createGame`) the page, the server, the editor, the tests and the campaign's scenes take: the campaign's rules, its look fetched as the page first plays it, its maps (`src/maps.ts`), and the mission of a map given as a game of it starts
- `src/maps/`: the missions' maps, made in the editor, each with a meadow (the rules' `grass` layer, `foliagePack`: a meadow that burns and grows back, and on the homestead tall grass that hides). Each has the names its mission's rules look for (`hall`, `hero`, `camp`, `warcamp`, `gate`, `cells`…): a names file beside each says which
- `src/main.ts`: the page: the start screen, the campaign's menu and its missions, free play, the settings

<!-- @if editor -->

- `src/editor.ts`: the map editor, with what `src/campaign-editor.ts` adds as one extension: the Waves panel (`src/waves-panel.ts`: the waves listed, found, changed and undone, where they come out drawn in the scene) and the search's entries. Saved while the editor is open, they change in it
<!-- @end -->
<!-- @if server -->
<!-- @if !rooms -->

- `server.ts`: a server of the game, one game at a time, `startServer`: the first mission's map, the computer at the Red Hand's seat
<!-- @end -->
<!-- @if rooms -->

- `server.ts`: a server of many games, `GameRooms`: a room for each map, games players make (New game) and are matched for (Play now). The page's `/?find-game` is the client's Find a game
<!-- @end -->
<!-- @end -->
<!-- @if tests -->

- `tests/`: the missions tested with no page: the maps checked, each mission won and lost as it says, the waves, the carried hero, the choice at the gate, the computer playing a minute (`simulate`)
<!-- @end -->
<!-- @if desktop -->
- `electron/`: the shell around the page, Electron's main process: `config.mjs` (the app's name, its identifier and the updater's address, yours to settle before it is handed out), `app.mjs` (the window, its full screen, what the page may ask), `preload.cjs` (the bridge the page asks through), `files.mjs` (saves, settings and the error log as files), `updates.mjs`, `presentation.m` (the addon that hides the Dock and the menu bar on macOS), `dev.mjs` (`npm run app`) and `package.mjs` (`npm run package`). `src/shell.ts` is all the page asks of it and `src/desktop.ts` what it does with that: over the whole screen with a Windowed setting, saves and settings as files, the game saved as the window closes, an error log, Exit on the start menu, Quit on the pause menu. The updater's address (`UPDATES`) is a placeholder until the docs' A desktop game, offline says what goes there, whose example is this campaign in such a shell
<!-- @end -->
- `public/games/campaign/`: the game's own folder of files: what the editor's Assets panel takes in (models, sounds, pictures), with an `assets.json` saying what is there
- `@v12-engine/assets`: the shared art every unit and building is drawn with (adventurers with their clips and their gear, buildings, trees), served where `public/`'s files are by `assetsPackage()` in `vite.config.ts`, and copied into a build as the game uses it. Whose each file is: its group's `CREDITS.md` in `node_modules/@v12-engine/assets/groups/`

## Where to go from here

The tutorial that ends in this project, chapter by chapter, is the docs' Let's make a basic campaign. Then:

1. **A fourth mission.** A map in the editor (names for what the rules look for), a file in `src/campaign/missions/`, the mission in the Campaign panel (`campaign.json`), its `start` in `scenes.ts` and a line in `index.ts`'s `MISSIONS`.
2. **A second ability of the hero's own.** `defineEffect` in `units.ts` for what the engine's effects do not do, and a line in `hero.learns`. The docs' Let's add a hero with abilities and items walks through it.
3. **More for the waves.** `waves.json` in the editor's Waves panel; a new kind of raider in `units.ts` and in `WAVE_UNITS`.
4. **Your own art.** Drop a glTF on the editor's Assets panel: Set up as a unit writes `looks.json`, which the view lays over its code.
