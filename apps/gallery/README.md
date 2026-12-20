# Asset gallery

A game made with V12, to see the shared art: every model of
`@v12-engine/assets` on one map, the Gallery, a block of each group (Fantasy RTS, Forest, Village, Dungeon, Items…),
each block a region named after its group. The characters (the models that stand and walk) are units of the game's
own, yours: select them, right-click the ground, and they run there playing their clips; a scout walks it too. The map is laid
out in code from the package's manifest (`src/gallery.ts`), so a model added to the package is in it the next time.

The map editor sorts the files by category: the package's groups, and the game's own `My weapons` (`assetCategories`
in `src/game.ts`). Assets (Content › Assets…) makes more, kept in `public/games/gallery/assets.json`.

| To                     | Run                                                                  |
| ---------------------- | -------------------------------------------------------------------- |
| Play it                | `npm run dev`, and open the page it says: its start screen, Play     |
| Make maps              | `npm run dev`, and open `/?editor`: Save writes them into `src/maps` |
| Play it on a server    | `npm run server`, beside `npm run dev`, and open `/?server`          |
| Test the rules         | `npm test`                                                           |
| Check the types        | `npm run typecheck`                                                  |
| Build the page to host | `npm run build`, into `dist/`                                        |

## Where to go from here

1. **A second unit type.** Add it to `UNIT` and give it with `game.unit({ … })` in `src/rules.ts`, and its look in `src/view.ts`. Give it `attackDamage`, `attackSpeed` and `attackRange` in its `stats`, and an attack in its `attacks`, and it fights.
2. **A second player.** `players: 2` in `flatField` in `src/rules.ts`, with a start for each, and `game.onStart` gives them a scout too.
3. **A map of your own.** Open `/?editor`, paint, raise ground, place units, and Save. Then give `src/maps/field.vgmap.json` to `game.maps` in `src/rules.ts`, as its comment says.
4. **Winning.** `victory` in `src/rules.ts`: `coreVictory` makes the last side with a unit of a kind the winner.
5. **A model.** One of the shared art's (`import { characters } from '@v12-engine/assets'`, then `model: { src: characters.models.knight, scale: 0.7 }` in its look in `src/view.ts`), or a `.glb` of yours in `public/models/` (`src: 'scout.glb'`). The map editor's Content lists the shared art's trees, rocks and buildings to put down as scenery.

## What is where

- `src/rules.ts`: the game (`createGame`), what there is, its maps (the Gallery, and a field made in code) and what happens once a game starts. The engine alone (`@v12-engine/engine`), so the page, the server, the editor and the tests play the same game. A map says which game it is for (`game`, the game's `id`)
- `src/game.ts`: the game whole, its look given (`game.view(() => import('./view'))`): the one object the page, the server, the editor and the tests take
- `src/look.ts`: how it looks (`GameView`): its units, its files, its environments
- `src/view.ts`: the look drawn, fetched as the page first plays it
- `src/gallery.ts`: the Gallery, every model of the shared art laid out
- `src/main.ts`: the page, `launch`
- `src/editor.ts`: the map editor, `openEditor`
- `server.ts`: a server of the game, one game at a time, `startServer`
- `tests/`: the rules tested with no page, `testWorld`
- `public/` (make it when needed): the game's models (`.glb`, in `public/models/`), sounds and pictures
- `@v12-engine/assets`: shared models to start with (characters with their clips, buildings, trees and rocks, props, gear), served where `public/`'s files are by `assetsPackage()` in `vite.config.ts`; a file of yours at the same path is the one served, and a build copies what the game uses. Whose each file is: its group's `CREDITS.md` in `node_modules/@v12-engine/assets/groups/`

## How it is made

The gallery is the empty starter of `@v12-engine/create`, made again by `npm run install-test -- --write apps/gallery`
(then `npm install`), with the files that make it the gallery kept as they are: `src/rules.ts`, `src/look.ts`, `src/view.ts`,
`src/gallery.ts`, `src/maps/`, `public/`, `tests/` and this README. Every other file is the starter's,
file for file, but the line of `vite.config.ts` that copies the whole package into a build (`GALLERY` in
`scripts/install-test/testGame.mjs` lists them). The create package's tests fail when one of those drifts: the starter
changed and the gallery was not made again.
