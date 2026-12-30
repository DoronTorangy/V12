# ruins: where I stand (stopped 29 December, evening, by the coordinator's word)

Nothing of mine runs or waits. Its lists and scripts were temporary and are gone.

## Done

- Surfaces: 19 pictures; how to lay them: `apps/oathbone/art/scenery/SURFACES.md`. A long wall may be any length now (`STRETCH` in both `close.py`).
- The leaf pictures (`greens`, `moth_greens`, `dead_greens`) are files beside the models: `packages/client/src/lite/scenery/beside.ts`, 6 tests, docs, changeset; `kit.py` writes models so.
- In the game with surfaces and lighter levels: chapter 1's group (`g1.txt`), chapter 2's 84 (`g2.txt`), graves, cairns, mounds, standing and ring stones, milestone, gate house (`g1moss.txt`).
- `public/models/harrowfell`: 89,316 KB (94,304 before the leaf picture went out, 59,472 on 29 December before me).

## Finished for chapters 1 to 3, the prologue, the opening film and the menus (29 December, 22:25)

Everything on those maps has its surfaces and lighter levels, and the earth surface (`earth`, the 20th). Nothing of mine runs. `public/models/harrowfell`: 106,152 KB.

## For later, when chapters 4 to 12 come back

- `g7.txt`: 147 models that stand on none of those maps and keep the old pictures: `./group.sh $PWD/g7.txt`, then `python3 -I out.py`.
- `try/next.txt`: the themes last_door, lantern_harbor, kinfall, bone_fortress, dead_land are written, but not looked at with surfaces and not in the game. gallowmere.py and cold_halls.py are chapter 4's maker's.
- Then `art/scenery/standing.py`, `ruins/scenery2.py`, `art/scenery/list.py`, `npm run maps -w oathbone -- scenery`.
- A ring's last piece was drawn with its picture pressed together; mended in `close.py` (`joined_up`), so hoops and ropes built before 21:55 still have one smeared piece. Not seen from the play camera.

## Known faults

- gallow_wall_broken and _ruin have no gallows beam, the whole one has.
- hide, felt, bone, slag, horn were never looked at on a hall.
- white_hall_ruin with its darker ash was not looked at in the game.

## How to run

`./look.sh <names>` try-outs in chapter 1's light into `near/`; `node sheet.cjs <out.jpg> <names>` side by side; `./group.sh <whole path of a list>` for the game with levels (a second word `levels`: only the levels); `../turn.py browser node map.mjs <map> near/<prefix> <names>`: a map as it is, and what the page complains of.
