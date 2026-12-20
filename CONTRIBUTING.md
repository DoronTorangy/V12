# Contributing to V12

Thanks for wanting to help. Bug reports, fixes, docs and examples are all welcome.

## Getting set up

You need Node 26 (`.nvmrc`) and a browser with WebGPU (a recent Chrome or Edge) for anything that draws.

```sh
npm install
npm run dev        # the example game, with the map editor
npm run docs:dev   # the docs site
```

## Before you open a pull request

```sh
npm run lint        # the repository's own rules (determinism of the simulation, no Babylon, the docs' names, …)
npm run typecheck
npm test            # unit tests of every package and app (Vitest)
```

`npm run test:browser` runs the Playwright specs, which need a GPU; run the ones near what you changed. Scenarios that play whole games are kept out of `npm test` (`*.slow.test.ts`) and run nightly; `npm run test:slow` in an app runs them.

Some rules worth knowing up front:

- **The simulation is deterministic.** Code under `packages/engine/src` uses no `Math.random`, no clock and no module-level state: the world's own random and time only. The lint checks this.
- **A test checks behaviour, not the source's text.** Give the world orders and look at what happened, or draw and look at the picture; do not assert on how a file is written.
- **A change a game would notice gets a changeset**: `npx changeset`, in the same commit (see `.changeset/README.md`).
- **Docs live beside the code.** A new API gets a doc comment, and a page or a line in `docs/` when people need to know about it.
- **Art must be free to hand out**: CC0, CC-BY (credited in the group's `CREDITS.md`), OFL or MIT. Nothing for non-commercial use only, nothing from a store whose terms forbid redistributing the files (Mixamo, for one).

## Licence

By contributing you agree that your contribution is licensed under the Apache License 2.0, the repository's licence (`LICENSE`), as section 5 of that licence says.

## Reporting a bug

Open an issue with what you did, what you expected and what happened instead. The browser and GPU help for anything that draws; a map file or a replay helps for anything in a game.

Security problems: please do not open a public issue; see `SECURITY.md`.
