# The Warden of the Lowmarch

A classic campaign RTS on V12 (the package is `my-game`, the game's id `warden`). Book I, _The Landing_: eight missions. The design is in `design/` (`campaign.md` the story and the missions, `assets.md` every look, `book-one.md` how Book I is built).

| To                       | Run                                                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Play it                  | `npm run dev -w my-game`, then Campaign on the start screen (or `/?warden`)                                                             |
| Make maps                | `npm run dev -w my-game`, and open `/?editor`; or a script: `npm run map -w my-game -- run scripts/maps/<m>.ts src/maps/<m>.vgmap.json` |
| Check the maps           | `npm run map -w my-game -- check`                                                                                                       |
| Test the rules           | `cd apps/my-game && npx vitest run`                                                                                                     |
| Check the types          | `npm run typecheck -w my-game`                                                                                                          |
| Build the page to host   | `npm run build -w my-game`, into `dist/`                                                                                                |
| Play it as an app        | `npm run app -w my-game`: the page in a window of its own, Electron's (fetched the first time)                                          |
| Make the app to hand out | `npm run package -w my-game`, into `out/`                                                                                               |

## What is where

- `src/ids.ts`: every id (units, resources, tiles, layers, messages, objectives, speakers, cinematics, effects)
- `src/words/en.ts`: every word the game says, by key; `src/cast.ts`: who speaks
- `src/game/`: the rules (`rules.ts`), the peoples' units (`units/`), the systems as packs (`systems/`), the missions (`missions/b1/`), what the campaign carries (`carry.ts`), the difficulties
- `src/look/`: how it looks (`view.ts`), the palette and the parts looks, the skies
- `src/campaign.ts`, `src/campaign.json`: the campaign; `src/cinematics/`: its cinematics as files
- `src/maps/`: the maps, made by `scripts/maps/` and polished in the editor
- `tests/`: the rules tested with no page
