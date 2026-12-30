# Chapter 4, "The Black Accord" (`gallowmere`): PAUSED on 29 December 2026

The person decided: chapters 1 to 3 are finished now, 4 to 12 are not continued. Nothing here is thrown away. This page is for whoever takes it up.
Everything lies in `apps/oathbone`; nothing is committed by me, and git does not know the folder `apps/oathbone` at all yet (untracked as a whole). Notes, scripts and pictures: this folder (T/gallowmere, in a scratch folder that can be cleared).

## State in one look

| Part        | State                                                                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Map         | built (276 x 268, about 12500 things). Seen in the game: gate, town, chapel from outside, falls. The last round (sun, craters, market, washing, ward) NOT looked at |
| Play        | playable from start to end by the test player, also from a save in the middle                                                                                       |
| Balance     | measured with the test player, see below                                                                                                                            |
| Films       | all three written and running. `offer` seen in its last state; `furnaces` and `chapel` mended after their last look                                                 |
| Checks      | types clean, 55 tests pass (chapter, campaign, menus, maps), lint 44 rules hold, formatting right                                                                   |
| By a person | never played                                                                                                                                                        |

## Where things are

- Rules: `src/game/missions/gallowmere/` (`index` the day, `stone` what falls, `defenders`, `ally`, `people` the south door, `town` the streets, `beasts` the kilnbacks, `heroes`, `types`, `places`).
- Looks: `src/look/gallowmere.ts` (dark cores inside the stone: by them it is clicked), `src/look/environments.ts` entry `gallowmere`.
- Map: `scripts/maps/gallowmere.ts`; build with `npm run maps -w oathbone -- gallowmere` from the root.
- Words: `src/words/gallowmere.ts`. Films: `src/cinematics/gallowmere.ts` and `gallowmere/{stage,offer,chapel,furnaces}.ts`.
- Tests: `tests/gallowmere.test.ts`, test player `tests/lib/gallowmerePlayer.ts`.
- Choices made: `design/choices.md`, the four lines that begin with "Chapter 4".

## Proven, and how

- Clicking by hand in the browser: outer wall, gate, patched wall, tower, great gate, hall, two houses. Five points on each, all hit; name and health are shown (`c1a.jpg`). A kilnback sent by right click walks to the gate and attacks it.
- Falling: a wall (leaves a breach), a tower (topples), a house (comes down): `falls.jpg`, single pictures in `c1/`. They were killed by a script, not by siege.
- Towers see over the roofs by themselves (`lookOut` in `stone.ts`). Before that they were blind as soon as their soldiers were dead.

## Balance (test player, films skipped; a person's day is NOT measured)

- normal: 6 of 7 won, in 636 to 827 s. hard: 4 of 7 won, in 700 to 963 s. Measured with 28 townsfolk and `SHARE` .65/.8/1.
- easy: 2 of 2 won, but measured BEFORE the last easing; not measured since.
- The four kilnbacks: the test player loses at least one nearly every time. Whether a person can keep all four is open.
- A test player's day is 11 to 16 minutes. Main wants 25 minutes and more for a person: open.
- Measure again: `LEVELS="normal hard" SEEDS="1 2 3" ./seeds.sh`.

## Films

Check: `python3 T/turn.py browser node scripts/film-check.mjs gallowmere.<film> --pictures 2 --speed 2 --out <folder>`. Sheets in `f1/`.
The subtitle "Stay on your side of the road" in the sheets comes from the check, which plays a film over the beginning of the day. Not in the game.

- `offer` (98 s). Seen again after mending, on the map as it is now: room clean, faces to be read, the look down the forty beds and the bone on the wall work.
  Small things left: second 8.6 begins on an empty bed (he is there from 9.2: meant, but the check marks it, and his horns are cut off); the bone at second 77 hangs
  a little beside the hands; in the last picture (92 to 96) Oma stands in the middle of the row of beds.
- `chapel` (36 s). Seen once: staging good. Mended since, NOT looked at in this film: flagstones instead of basalt with fire in it, one more row of wall (sky was seen over it), less light on Ashka and the castellan.
- `furnaces` (78 s). Seen three times. Good: golden windows, vault, Oma's face, graves, the last talk. NOT looked at since the last change: the ring (now from above, in a light of its own), Oma's face a little darker, the smile a little brighter, flagstones.
- Music as laid (mark's name in the code): offer 0 silence, `golden` skarneth, `gives` silence, `alone` loss-under, `out` silence. chapel 0 silence, `rude[0]` skarneth. furnaces 0 silence, `smiles` accord-furnace, from the vault on silence, `march[1]` loss-under. Never listened to. The day itself plays `accord-calm`.

### Ashka's smile

`furnaces`, second 11 to 17 (`smiles`). Clip `Sit_Warm` in her acting file, made by the Coldforge maker (a9c523d1b018c6a0c): 5.6 s, head up by 1.0, smile whole 2.1 to 3.4. Played at `smiles + 0.9`, back to `Sit_Fire` at `smiles + 6.5`; keep `loop: true`, or a blink is laid over it.
Her light is `ONE_SIDE`: one low golden lamp from her left, nearly nothing from the right, no sun. Picture of it before the last bit of brightness: `f1/gallowmere.furnaces-02-14.33.jpg`.
In the last talk the same clip is held at .95 s, before the smile, so that her face is seen: `Sit_Fire` hides it.

## Open

1. Look at everything marked NOT looked at above; first the light on the map (sun raised from 27 to 43 degrees, ambient and exposure up).
2. Main's points not done or not proven: horizon in all four directions; no dog (no model exists); pictures of one street before and after (`after.mjs` is written, never run); brightness.
3. Ashka sits .22 above the ground on nothing: a step or a low chest under her.
4. Whether the breach can be walked through as it is drawn; whether the captain's bow can be in play.
5. Frame rate with 60 against 60: not measured. The game's counter showed 44 to 60 in the headless browser.
6. Portraits of walls and houses now show the scenery's model: NOT looked at.
7. Voices (`src/look/voices.ts`) for the castellan and the soldiers: not looked into.
8. If the numbers of `people.ts` are changed: 28 townsfolk x 2 = 56, and quarters of 16 until 120 have come.

## Changed outside the chapter's own files

- `art/scenery/gallowmere.py`, `cold_halls.py` (new `furnace_grate` with the ring, `cold_window_lit`), `about_ruins.py`, `standing.py`; built models in `public/models/harrowfell`; `src/look/scenery.json` written again. The list of the models (`art/scenery/list.py`) was not run again.
- `art/scenery/kiln_yard.py`, `brazier()`: black coals with glowing cracks. Every map with a brazier shows it, chapters 1 to 3 too. Seen as a draft and small in my pictures; "ruins" (af40b56b0ad008ff4) knows and agrees.
- Small additions: `scripts/maps/make.ts`, `src/game/missions/index.ts`, `src/words/en.ts`, `src/campaign.ts`, `src/cast.ts`, `src/look/missionLooks.ts`, `src/cinematics/index.ts`, `design/choices.md`.
- Nothing in the engine.
