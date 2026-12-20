# Test game

A game made with V12, at its start: a flat field, and a scout to walk it. Select it and right-click the ground.

| To                     | Run                                                                  |
| ---------------------- | -------------------------------------------------------------------- |
| Play it                | `npm run dev`, and open the page it says: its start screen, Play     |
| Make maps              | `npm run dev`, and open `/?editor`: Save writes them into `src/maps` |
| Check the maps         | `npm run map check`: every map in `src/maps` against the game's rules |
| Play it on a server    | `npm run server`, beside `npm run dev`, and open `/?server`          |
| Test the rules         | `npm test`                                                           |
| Check the types        | `npm run typecheck`                                                  |
| Build the page to host | `npm run build`, into `dist/`                                        |

## Where to go from here

1. **A second unit type.** Add it to `UNIT` and give it with `game.unit({ … })` in `src/rules.ts`, and its look in `src/view.ts`. Give it `attackDamage`, `attackSpeed` and `attackRange` in its `stats`, and an attack in its `attacks`, and it fights.
2. **A second player.** `players: 2` in `flatField` in `src/rules.ts`, with a start for each, and `game.onStart` gives them a scout too.
3. **A map of your own.** Open `/?editor`, paint, raise ground, place units, and Save. Then give `src/maps/field.vgmap.json` to `game.maps` in `src/rules.ts`, as its comment says.
4. **Winning.** `victory` in `src/rules.ts`: `coreVictory` makes the last side with a unit of a kind the winner.
5. **A model.** One of the shared art's (`import { characters } from '@v12-engine/assets'`, then `model: { src: characters.models.knight, scale: 0.6 }` in its look in `src/view.ts`), or a `.glb` of yours in `public/models/` (`src: 'scout.glb'`). The map editor's Content lists the shared art's trees, rocks and buildings to put down as scenery.
6. **Grass.** A layer of cells in `src/rules.ts` with the engine's ready-made styles (`presetFoliageStyles`) and `foliagePack` among its packs, its look `foliage(presetFoliage.meadow)` in `src/view.ts`'s `ground.cellLayers`: it hides, burns and grows back as each style says, painted with the editor's Terrain panel.

## What is where

- `src/rules.ts`: the game (`createGame`), what there is, its maps and what happens once a game starts. The engine alone (`@v12-engine/engine`), so the page, the server, the editor and the tests play the same game, and a worker of the page's reads it with nothing of the client. Its one map is made in code; a map says which game it is for (`game`, the game's `id`)
- `src/game.ts`: the game whole, its look given (`game.view(() => import('./view'))`): the one object the page, the server, the editor and the tests take
- `src/view.ts`: how it looks (`GameView`), fetched as the page first plays it
- `src/main.ts`: the page, its scenes made by `appScenes` of the game
- `src/editor.ts`: the map editor's own settings, for `appScenes`
- `server.ts`: a server of the game, one game at a time, `startServer`
- `tests/`: the rules tested with no page, `testWorld`
- `public/` (make it when needed): the game's models (`.glb`, in `public/models/`), sounds and pictures
- `@v12-engine/assets`: shared models to start with (adventurers with their clips, buildings, trees and rocks, props, weapons), served where `public/`'s files are by `assetsPackage()` in `vite.config.ts`; a file of yours at the same path is the one served, and a build copies what the game uses. Whose each file is: its group's `CREDITS.md` in `node_modules/@v12-engine/assets/groups/`
