# My game

What V12 can do, a small scene each, as [three.js's examples](https://threejs.org/examples/) are: the list down the left, searched and by category, and the example on the right, playing, with a card of its controls over it. Each is a few dozen lines to read, copy into a game of your own, and change.

| To                     | Run                                                                  |
| ---------------------- | -------------------------------------------------------------------- |
| See the examples       | `npm run dev`, and open the page it says: the list first             |
| Open one straight      | its id after the address: `/?mechanics-battle`                       |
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
<!-- @end -->
<!-- @end -->
<!-- @if tests -->
| Test the examples      | `npm test`: each one's world made, started and run with no page      |
<!-- @end -->
| Check the types        | `npm run typecheck`                                                  |
| Build the page to host | `npm run build`, into `dist/`                                        |
<!-- @if desktop -->
| Play it as an app      | `npm run app`: the page in a window of its own (Electron, fetched the first time) |
| Make the app to hand out | `npm run package`, into `out/`                                     |
<!-- @end -->

## The categories

| Category              | Folder                              |
| --------------------- | ----------------------------------- |
| Core mechanics        | `src/examples/mechanics/`           |
| Abilities             | `src/examples/abilities/`           |
| Like a MOBA           | `src/examples/moba/`                |
| Like an RTS           | `src/examples/rts/`                 |
| Effects               | `src/examples/fx/`                  |
| Your own effects      | `src/examples/custom-fx/`           |
| Animation             | `src/examples/animation/`           |
| Your own animation    | `src/examples/custom-animation/`    |
| Destruction           | `src/examples/destruction/`         |
| Construction          | `src/examples/construction/`        |
| Nature and weather    | `src/examples/nature/`              |
| Post-processing       | `src/examples/post/`                |
| A changing map        | `src/examples/dynamic-map/`         |
| Cinematics            | `src/examples/cinematics/`          |
| Dialogue              | `src/examples/dialogs/`             |
| Interfaces            | `src/examples/gui/`                 |
| Showcase              | `src/examples/showcase/`            |
| Performance           | `src/examples/performance/`         |

## An example of your own

1. **Its rules.** In a category's `index.ts`, an entry in its `examples` (`ExampleDef`, `src/examples/define.ts`): an `id` starting with the category's (`fx-my-burst`), a `title`, a `summary`, and what it plays: a `map` (a flat field when left out, `exampleField`) and a `start` that puts units, buildings and scenery in the world. Units, abilities and commands it needs go in the category's `rules(game)`. The engine alone here (`@v12-engine/engine`): the server and the tests read it.
2. **Its look and controls.** In the category's `looks.ts`, by the example's id (`ExampleLook`, `src/shell/look.ts`): `view` changes the game's look for it, `controls` are the card's buttons, switches, sliders and choices (`button`, `toggle`, `slider`, `select`, `readout`), each run with the client, and `ready(client)` runs once it is drawn (the camera put where it should look). A control that changes the world sends a command of the category's (`client.session.send(command.make({ … }))`), as `src/examples/mechanics` does.
3. **A category of your own.** A folder with an `index.ts` and a `looks.ts`, its id in `CATEGORIES` (`src/examples/define.ts`), and its two files in `src/examples/catalog.ts` and `src/examples/looks.ts`.

## What is where

- `src/examples/<category>/index.ts`: a category's examples, their maps and starts, and the units, abilities and commands they add (`ExampleCategory`). The engine alone, so the page, the server, the editor and the tests play the same game
- `src/examples/<category>/looks.ts`: their looks and controls (`CategoryLooks`), fetched with the game's look, never with the list
- `src/examples/common/`: the units the examples share (a footman, an archer, a mage, a knight who is a hero, a training dummy) and their looks
- `src/examples/define.ts`: what an example is, the categories, and the field an example plays when it says no map
- `src/rules.ts`: the one game every example plays (`createGame`), each category's rules registered on it
- `src/game.ts`: the game whole, its look given (`game.view(() => import('./view'))`)
- `src/view.ts`: how it looks (`GameView`): the shared units', and each category's over them
- `src/shell/`: the list and the card (plain HTML: the list's page carries nothing of the client), and the scenes: the list's own page and one for each example
- `src/main.ts`: the page, the examples' scenes beside the usual ones `appScenes` makes (the start screen is `/?home`)
<!-- @if editor -->
- `src/editor.ts`: the map editor's own settings, for `appScenes`
<!-- @end -->
<!-- @if server -->
- `server.ts`: a server of the game, on its field
<!-- @end -->
<!-- @if tests -->
- `tests/`: every example's world made, started and run for five seconds with no page
<!-- @end -->
<!-- @if desktop -->
- `electron/`: the shell around the page, Electron's main process; `src/shell.ts` is all the page asks of it and `src/desktop.ts` what it does with that
<!-- @end -->
- `@v12-engine/assets`: the shared models the examples are drawn with (adventurers with their clips, buildings, trees and rocks, props, weapons), served by `assetsPackage()` in `vite.config.ts`. Whose each file is: its group's `CREDITS.md` in `node_modules/@v12-engine/assets/groups/`
