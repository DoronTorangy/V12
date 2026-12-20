<p align="center"><img src="docs/public/logo.svg" alt="V12" width="96" height="96"></p>

<h1 align="center">V12 — game engine for real-time strategy</h1>

A classic RTS engine, as a library: a game developer installs it, puts a game together and launches it. A WebGPU renderer of its own (`@v12-engine/render`, on Babylon Lite's low-level layer) draws the world, Solid (1.9) draws the HUD on a kit that stands on Ark UI, and the game itself is a plain TypeScript simulation that knows about neither.

Docs: https://v12-docs.vercel.app

> **Alpha.** V12 is in active development: APIs, file formats and saves can change between releases. Pin an exact version for anything you ship, and read the changelogs when you upgrade.

```ts
import { launch } from '@v12-engine/client'
import { createGame } from '@v12-engine/engine'
import '@v12-engine/client/styles.css'

const game = createGame({ id: 'my-game', name: 'My game' }) // one object every host takes
game.unit({ id: 'knight', name: 'Knight', kind: 'unit', radius: 0.5, stats: { health: 400 }, sight: 12 })
game.maps({ field }).view(() => import('./view')) // its maps, and how it looks, fetched as it is first played
launch({ target: '#game', game })
```

A game to start from is `npm create @v12-engine my-game`: a game, its map, its map editor, a server and a test (`packages/create`). From nothing, from `npm install` on: [docs/making-a-game.md](docs/making-a-game.md). The packages are on npm ([Packages](#packages)); in this repository `npm run build` builds them, and `npm run install-test` makes that project with them in an empty folder and runs it there (`--keep` leaves it).

This repository is the library and an example app made with it:

```
npm install
npm run dev        # http://localhost:3000
npm run dev:app    # the same in the desktop shell (apps/desktop's Electron, attached to it); closing it stops both
npm test           # headless simulation tests
npm run typecheck
npm run build      # each package, to be installed (dist)
npm run install-test   # the built packages, installed into an empty project outside this one: a game runs, type-checks, builds
npm run server -- --mode arena   # a game server on port 8787: a project's "/?find-game" joins it
npm run server -- --mode arena --ai 1,2 --watch   # computers only: a game to watch or measure
npx changeset      # with a change a game would notice: what changed, for the changelog (.changeset/README.md)
npm run version    # the changesets made into a version and each package's CHANGELOG.md
npm run test:browser   # the client in Chromium: the launch page, an order, the map editor (npx playwright install chromium, once)
npm run api        # the public API against its reports (packages/*/api), after npm run build; -- --local to write them anew
npm run api -- --reference   # and the reference, from the doc comments: docs/api/, a page a name
npm run docs:dev             # the documentation site (VitePress, docs/): guides, concepts, use cases; docs:build makes it with the reference
```

**CI** (`.github/workflows/ci.yml`) runs on every push and pull request, on the Node of `.nvmrc`: `npm ci`, `turbo run build typecheck test`, the public API against its reports, and the install test; the browser tests in a job of their own. `@v12-engine/engine` and `@v12-engine/client` are versioned as one, with [Changesets](https://github.com/changesets/changesets).

**What is stable.** Every entry of the packages has a report of what it gives a game (`packages/engine/api/server.api.md` and the rest, made by [API Extractor](https://api-extractor.com) from the built types): a change to it shows in review, and CI fails until the report is written anew with it (`npm run api -- --local`). A name marked `@beta` in its doc comment (`// @beta` in the report; "a beta preview" in the reference) may still change in a minor version: rooms, the sized navigation, files kept between visits, the decoders, merging maps, simulations. The rest is stable: a change that breaks it is a major version, said in its changeset.

## Packages

Published on npm under the `@v12-engine` scope, versioned as one. What each exports, entry by entry: [docs/start/packages.md](docs/start/packages.md).

| Package                                                                  | npm                                                                                                             | For                                                                                              |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [`@v12-engine/engine`](https://www.npmjs.com/package/@v12-engine/engine) | [![npm](https://img.shields.io/npm/v/@v12-engine/engine.svg)](https://www.npmjs.com/package/@v12-engine/engine) | The simulation: world, units, orders, hooks, sessions, a game server. Runs in Node and in a page |
| [`@v12-engine/client`](https://www.npmjs.com/package/@v12-engine/client) | [![npm](https://img.shields.io/npm/v/@v12-engine/client.svg)](https://www.npmjs.com/package/@v12-engine/client) | A game on a page: the 3D view, input, the HUD and its kit, an app of scenes                      |
| [`@v12-engine/editor`](https://www.npmjs.com/package/@v12-engine/editor) | [![npm](https://img.shields.io/npm/v/@v12-engine/editor.svg)](https://www.npmjs.com/package/@v12-engine/editor) | The map editor of a game, and the dev server plugin that saves its maps and assets               |
| [`@v12-engine/create`](https://www.npmjs.com/package/@v12-engine/create) | [![npm](https://img.shields.io/npm/v/@v12-engine/create.svg)](https://www.npmjs.com/package/@v12-engine/create) | `npm create @v12-engine my-game`: a new project from a starter, and the `v12` command            |
| [`@v12-engine/assets`](https://www.npmjs.com/package/@v12-engine/assets) | [![npm](https://img.shields.io/npm/v/@v12-engine/assets.svg)](https://www.npmjs.com/package/@v12-engine/assets) | Free CC0 art a game may ship with: characters, buildings, nature, props, sounds, music           |

## Layout

A workspace of packages (npm workspaces, run through Turborepo: `npm run dev`, `npm test`, `npm run typecheck`, `npm run build` at the root go to each):

| Folder            | What lives there                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/engine` | **`@v12-engine/engine`**. The simulation: world, entities, orders, systems, navigation, fog, and the session that decides what each player gets to know. No renderer, no DOM, runs in Node. With the game server (`src/server`, `@v12-engine/engine/server`) and what tests are written with (`@v12-engine/engine/testing`).                                                                                                            |
| `packages/client` | **`@v12-engine/client`**. A game on a page: the 3D view of a game on the renderer (`src/lite`), the player's input and what the view says (`src/client`), the HUD and the interface kit (`src/ui`), an app of scenes (`src/app`), and the dev server's plugin of the shared art (`plugin`). It knows a game only through a session: snapshots in, commands out. Nothing of the map editor: a page without one carries none of its code. |
| `packages/editor` | **`@v12-engine/editor`**. The map editor of a game, a package of its own: the editor on a page (`src/editor`, `src/ui`), the panels, tools and kinds a game brings to it, its dev server plugin that keeps a project's maps and assets (`plugin`), and the `v12 map` command (`src/cli`). It imports the client by its entries alone (`npm run lint` checks both ways); a project made without the editor installs none of it.          |
| `packages/create` | **`@v12-engine/create`**. `npm create @v12-engine`: the project it makes is `template` (a game, its map, its map editor, a server, a test), the one the install test makes and runs.                                                                                                                                                                                                                                                    |
| `apps/example`    | The example app, made with the packages as a project that installs them would be: its game (`src/games/melee`, the classic RTS one), its scenes (`src/scenes`: the dev sandbox and the map editor), a page that launches a game (`launch.html`), its server (`src/examples/server`), its assets (`public`).                                                                                                                             |

In this repository the packages are read as they are written: nothing is built to develop or to test (their `exports` say where the source is, under the condition `@v12-engine/source`, which the configs here name). `npm run build` builds each to be installed (`dist`): ES modules for each name, their types, the HUD's components compiled (a project needs no Solid plugin), the stylesheet built (`@v12-engine/client/styles.css`; a project with Tailwind of its own takes `@v12-engine/client/tailwind.css` instead), the map editor's own styles (`@v12-engine/editor/styles.css`), and the dev server's plugin as it runs in Node. Solid and the engine are the client's peers: one copy of each, the project's.

Each package has its tests next to it (`tests`). Those that need a game to play are the example's. The rules that read the source are lints (`scripts/lint`, `npm run lint`, run by CI before the tests): who may import whom over every package, app and starter, determinism, the entries and the editor's boundary, the interface.

## A new app in `apps/`

A game of your own next to the example, made by `npm create @v12-engine` as a game developer's is (`packages/create`), but inside this workspace: `@v12-engine/engine` and `@v12-engine/client` are linked from `packages/` and, with `--source`, read as they are written, as the example and `apps/desktop` read them. A change to the engine or the client shows in the game at once, Go to definition lands in their source, and nothing is built. From the root:

```sh
npx create-v12 apps/my-game --yes --source   # the empty starter, the editor, a single server, a test; --help lists the flags
npm install                                       # links the new workspace
npm run dev -w my-game                            # http://localhost:5173 (-- --port 3200 for another), /?editor is its map editor
```

And the rest of what the project has, each from the root with `-w my-game`: `npm test` (its rules, with no page), `npm run typecheck`, `npm run build` (its page, into its `dist/`), `npm run server` (a game server on port 8787; `/?server` in its page joins it). `npx turbo run dev --filter=my-game` is the same dev server through Turborepo; `npm run dev` at the root stays the example's. Its own `README.md` says what is where and where to go from there, and [docs/start/new-project.md](docs/start/new-project.md) the starters and flags: `--starter melee` for the whole real-time strategy game, `--starter campaign` for three missions and a hero, `--server rooms` for games players find and make. Inside the repository it is not made a git repository of its own.

What `--source` changes, against the project a game developer gets: `tsconfig.json` extends `tsconfig.base.json`, which names the condition the packages' `exports` give their source under; `vite.config.ts` names it for the page and the tests and has the plugins the source needs (Solid's, Tailwind's), the editor's plugin imported as it is written; and the server runs with the condition (`tsx --conditions=@v12-engine/source`). Without it the project reads the packages built, as an installed one does: `npm run build` first, and again after a change to the library.

## The names of the library

What one imports, by what one is doing: each is what its package gives under its name (`exports` in its `package.json`):

| Name                            | For                                                                                                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@v12-engine/engine`            | A game's rules: the world, units, orders, hooks, sessions. Runs anywhere, a server included                                                                       |
| `@v12-engine/engine/server`     | A server of a game, in Node: `startServer`                                                                                                                        |
| `@v12-engine/engine/testing`    | A game's tests: `testWorld`, `run`, `order`                                                                                                                       |
| `@v12-engine/client`            | A game on a page: `launch`, `startApp`, and what a game's view is written with                                                                                    |
| `@v12-engine/client/app`        | An app of scenes: `startApp`, a campaign, replays, a server's game joined                                                                                         |
| `@v12-engine/editor`            | The map editor of a game, a package of its own: `openEditor`; its dev server plugin `editorFiles` is `@v12-engine/editor/vite`                                    |
| `@v12-engine/client/kit`        | The interface's kit: its components, and what floats (`toast`, `confirm`, `openMenu`)                                                                             |
| `@v12-engine/client/lite-views` | What a tool that draws a world its own way is made of: the world's views on the renderer, the camera                                                              |
| `@v12-engine/client/vite`       | The dev server's plugin of the shared art: `assetsPackage`                                                                                                        |
| `@v12-engine/client/styles.css` | The interface's stylesheet, built. `tailwind.css` is the same as it is written, for a project with Tailwind; `@v12-engine/editor/styles.css` the map editor's own |

Making a game mode of your own: [docs/core/index.md](docs/core/index.md). The `campaign` and `melee` starters of `npm create @v12-engine` are whole ones.

The renderer draws with WebGPU: a browser without it is told so. The 📊 button at the top right shows the frame's time, the CPU's by part of the frame, the GPU's, draw calls and memory.

A game as a desktop app, and a page that works with no network: [docs/scenes/desktop.md](docs/scenes/desktop.md), with `apps/desktop` (the campaign starter in an Electron shell, with saves as files and an updater). `npm create @v12-engine -- --desktop` gives a project the shell from the start (`npm run app`).

Multiplayer: `npm run server` runs a game server (`--mode arena` for two players, `--ai 2` against the computer, `--map file.json` for a map exported from the editor), which the client's online scene (`onlineScene`) joins. How it is built and the rules that keep it working: [docs/multiplayer.md](docs/multiplayer.md).

## How the engine works

- Fixed timestep (30 ticks/s), seeded RNG. Rendering interpolates between ticks.
- Input reaches the simulation only as `Command`s (`world.issue`), applied at the start of the next tick.
- Units act only through orders. Every unit has a queue, an order type is an `OrderBehavior` in the registry, and shift-queueing is just appending.
- Unit types are data (`UnitTypeDef`). A `Rules` registers units, and can add or replace orders and systems.
- Pathfinding sits behind the `Navigation` interface. The implementation is Recast: a tile cache navmesh built from the heightfield, buildings as obstacles, Detour crowd for avoidance.

## Controls

| Input                                   | Action                                                                                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Left click / drag                       | Select, box select. Shift adds, double click takes every unit of that type on screen                                                           |
| Right click                             | Smart command: move, attack, gather, help build, set rally point                                                                               |
| Shift + command                         | Queue the order                                                                                                                                |
| M S H A G R B                           | Move, stop, hold, attack(-move), gather, return gold, build menu                                                                               |
| P L I                                   | Patrol, follow a unit, repair a building (workers)                                                                                             |
| Tab, Shift+Tab                          | Next or previous unit type in the selection, for the command card                                                                              |
| F8, Shift+F8                            | Next idle worker, or all of them                                                                                                               |
| Space (hold)                            | Keeps the camera on what is selected                                                                                                           |
| ⤢ button, top right                     | Full screen on and off                                                                                                                         |
| G with a catapult selected              | Bombard the area under the circle. Brings down trees                                                                                           |
| Ctrl + 1..0                             | Make the selection a control group                                                                                                             |
| Alt + Shift + 1..0                      | The same, for where Ctrl with a number belongs to the system, as on a Mac. A click on an empty number in the strip above the minimap saves too |
| Ctrl + Shift + 1..0                     | Forget the group. The strip above the minimap shows them all: right click forgets one, dragging it onto another number moves it there          |
| 1..0, or Alt + 1..0                     | Select the group. Twice in a row looks at it, with Shift it is added to the selection                                                          |
| With a hero: Q W E R, D F               | Its abilities, and the two spells it brought along                                                                                             |
| With a hero: 1..6                       | Use what it carries in that slot. Groups are on Alt + number then                                                                              |
| With a hero: P                          | The shop it stands at, as a window. Right click buys, or gives back what is carried                                                            |
| With a hero: Ctrl + Q W E R             | Put a point into that ability                                                                                                                  |
| ⚡ button, top right                    | Quick cast: a key casts where the pointer is, without a click to say where                                                                     |
| Pointer over an ability, or aiming it   | Its outline on the ground: how far it reaches and what it covers                                                                               |
| ⌘ or Alt (hold)                         | Show the health of everything in view                                                                                                          |
| ?                                       | The list of all shortcuts, by what they are for                                                                                                |
| Ability hotkey, then click              | Cast it. Abilities on the caster itself go off at once                                                                                         |
| Right click on an ability button        | Switch autocast on or off                                                                                                                      |
| F1..F4                                  | Select a hero. Twice in a row looks at it                                                                                                      |
| O                                       | Skills: put a hero's points into abilities                                                                                                     |
| Click an item in the inventory          | Use it                                                                                                                                         |
| Right click an item in the inventory    | Drop it: then click the ground, or a hero to hand it over                                                                                      |
| Right click an item on the ground       | Pick it up, with a hero selected                                                                                                               |
| Tree brush (debug panel)                | Drag over the map to plant trees, hold Shift to clear them                                                                                     |
| Esc                                     | Cancel                                                                                                                                         |
| Arrows, screen edges, middle mouse drag | Scroll                                                                                                                                         |
| Q / E (hold), Alt + Q / E with a hero   | Look around. The view swings back when released                                                                                                |
| Wheel                                   | Zoom                                                                                                                                           |

## Contributing

Issues and pull requests are welcome: [CONTRIBUTING.md](CONTRIBUTING.md). Security problems: [SECURITY.md](SECURITY.md).

## Licence

Apache License 2.0 (`LICENSE`), every package: use it, change it, sell a game made with it, hand it out. What it asks in return is credit: anything that ships V12, a game included, carries the text of its `NOTICE` (section 4(d) of the licence) where such notices go: in the game's credits or about screen, a `NOTICE` or licences file beside it, or its documentation. A line such as "Made with V12 (https://github.com/DoronTorangy/V12)" in the credits is welcome too.

The files `npm create @v12-engine` writes into a new project are under MIT-0: the project's own code is yours, with no conditions; the credit is for the V12 packages it ships. The art in `@v12-engine/assets` is CC0 from its makers, credited in each group's `CREDITS.md`.
