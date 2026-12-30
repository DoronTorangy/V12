# The music

Made by `art/music`: `pieces.py` says which piece is for which moment, `themes.py` holds the tunes that come back, `candidates.py`, `early.py`,
`late.py` and `hill.py` how each piece is played. This table is written by `art/music/table.py`. What plays when in the game is `src/look/score.ts`.
To hear it: http://localhost:3527/art/music/listen.html

Every piece can go round: it comes out of silence and goes back into it. The calm is at -20 LUFS, a battle at -17.

**What comes back.** Ashka's loss (`LOSS`: it sinks, tries once more, and stays standing on the step before the last; in `last-calm` it finds
its last note). The Door (`DOOR`: an open fifth that closes by half a tone; in `test-door` it opens for a few seconds, in `last-dawn` it stays
open). Skarneth (`SKARNETH`: Ashka's tune with every step turned the other way). Each people has a tune and a key: Brinehold `TIDE` in D,
Coldforge `COALS` in C, Windhollow `GRASS` in G, Mothveil `MOTHS` in B.

**Silence is one of the pieces.** After the battle in chapter 3 nothing plays until the first hand moves. In chapter 11 the walk has almost
nothing for 26 seconds, then one voice.

## Through the whole story

What comes back: the title, the Door, what Ashka loses, Skarneth, the demons.

| Piece        | For                                                                                            | Length | From                                                    |
| ------------ | ---------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------- |
| `title`      | The title and the menu: a sung lament over basses that hardly move                             | 1:40   | sgossner (10), womb_affliction (2), michael_lester1 (1) |
| `door`       | The Door, whenever it is seen or spoken of: an open fifth that closes by half a tone           | 1:18   | sgossner (12)                                           |
| `loss`       | What Ashka loses: a voice with no words, and one low string                                    | 1:06   | sgossner (6), womb_affliction (3)                       |
| `loss-under` | The same on one cello: for under words, where a voice would be in the way                      | 1:11   | sgossner (10)                                           |
| `skarneth`   | Skarneth: a friendly little tune which has no home, dead voices behind it                      | 1:26   | sgossner (13), womb_affliction (2)                      |
| `danger`     | The enemy is in sight and nobody has struck yet (chapters 1 and 3; under the film on the wall) | 1:06   | cabled_mess (9), sgossner (7), craigsmith (1)           |
| `arrival`    | The demons come: bowed iron, and strings that slide down together                              | 1:22   | sgossner (10), giddster (3), dpren (1)                  |
| `victory`    | A mission is won: somebody is still standing                                                   | 0:09   | sgossner (6), cabled_mess (2)                           |
| `defeat`     | A mission is lost                                                                              | 0:09   | sgossner (5)                                            |

## The fight on the hill

One piece under a whole film (`design/duel.md`); the seconds of its moments are in `art/music/hill.py`.

| Piece        | For                                                                                                                    | Length | From                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------- |
| `duel-score` | The film: over the dead, the lock, her fury, the maul, step by step, the laugh, face to face, and cut off at the black | 2:25   | sgossner (72), cabled_mess (15), michorvath (2) |

## The battles

Each belongs to a people and comes in over its calm while there is fighting, in every chapter where that people is played.

| Piece               | For                                                                                     | Length | From                                                           |
| ------------------- | --------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------- |
| `battle-brinehold`  | Brinehold fights: holding a line (chapters 1 and 5)                                     | 1:16   | sgossner (17), cabled_mess (15)                                |
| `battle-coldforge`  | Coldforge fights: four heavy beats and hammers (chapters 2, 4 and 6)                    | 1:14   | sgossner (16), cabled_mess (15), michorvath (2)                |
| `battle-windhollow` | Windhollow fights: riders, in six (chapters 3, 7 and 8)                                 | 1:18   | sgossner (19), cabled_mess (15), tarane468 (4)                 |
| `battle-mothveil`   | The Mothveil fight: in five, harp and shaking bows (chapters 9 and 11)                  | 1:10   | sgossner (18), cabled_mess (15)                                |
| `battle-dead`       | Against the dead: one blow for every heartbeat (from the turn of chapter 3; chapter 10) | 1:17   | cabled_mess (15), sgossner (15), giddster (1)                  |
| `battle-last`       | Chapter 12: every people's drum at once, and Ashka's tune over it                       | 1:34   | sgossner (22), cabled_mess (15), tarane468 (4), michorvath (2) |

## Over dead land

When the camera is over land the demons have killed, the calm goes over into this: the same music, lower, slower and out of tune.

| Piece               | For                         | Length | From                                                                         |
| ------------------- | --------------------------- | ------ | ---------------------------------------------------------------------------- |
| `rotten-brinehold`  | Brinehold's calm, rotten    | 0:50   | sgossner (19), craigsmith (1)                                                |
| `rotten-coldforge`  | Coldforge's calm, rotten    | 0:50   | sgossner (20), michorvath (2), giddster (1)                                  |
| `rotten-windhollow` | Windhollow's calm, rotten   | 0:51   | sgossner (15), cabled_mess (10), tarane468 (4), ItsThatRoboGuy (1)           |
| `rotten-mothveil`   | The Mothveil's calm, rotten | 0:57   | sgossner (13), cabled_mess (6), giddster (1), josh.stovall (1), CVLTIV8R (1) |

## 1. The Endless War

Brinehold: low strings, hulls. In the game now.

| Piece            | For                                                 | Length | From                                          |
| ---------------- | --------------------------------------------------- | ------ | --------------------------------------------- |
| `causeway-calm`  | On the causeway before anybody comes                | 1:36   | sgossner (17), craigsmith (1)                 |
| `causeway-wave`  | The great turn: the gate opens and the sea comes in | 1:12   | sgossner (20)                                 |
| `causeway-after` | The evening after, by the water: a woman hums       | 1:36   | sgossner (12), craigsmith (1), MayaTakeda (1) |

## 2. The Uncharted Wood

Coldforge in the Mothveil's wood: bassoon and coals against harp and glass. In the game now.

| Piece         | For                                                            | Length | From                                                                         |
| ------------- | -------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------- |
| `wood-calm`   | Felling, building, nine days of coal                           | 1:24   | sgossner (16), michorvath (2), giddster (1)                                  |
| `wood-danger` | Somebody lives here: the turn, and dusk with the order to burn | 1:12   | sgossner (10), cabled_mess (4), giddster (1), josh.stovall (1), CVLTIV8R (1) |
| `wood-burns`  | The great turn: the wood burns                                 | 1:18   | sgossner (18), womb_affliction (1)                                           |

## 3. The Dead Get Up

Windhollow: one string, skin drum, throat. After the battle there is silence, and that is meant. In the game now.

| Piece           | For                                                  | Length | From                                                              |
| --------------- | ---------------------------------------------------- | ------ | ----------------------------------------------------------------- |
| `stones-calm`   | The last good grass, before the armies               | 1:30   | cabled_mess (10), sgossner (9), tarane468 (4), ItsThatRoboGuy (1) |
| `stones-danger` | After the silence: away from the dead with the herds | 1:06   | cabled_mess (14), sgossner (10), tarane468 (2)                    |
| `stones-kell`   | Kell, Torrun's brother, at the ford                  | 1:20   | sgossner (10), tarane468 (2)                                      |

## 4. The Black Accord

A draft: it waits for a word on the direction, and for the mission.

| Piece            | For                                      | Length | From                              |
| ---------------- | ---------------------------------------- | ------ | --------------------------------- |
| `accord-calm`    | Before the fortress, beside the demons   | 1:12   | sgossner (17), michorvath (2)     |
| `accord-furnace` | The great turn: Oma opens a furnace door | 0:58   | sgossner (9), womb_affliction (1) |

## 5. The Fall of the Harbor

A draft: it waits for a word on the direction, and for the mission.

| Piece           | For                                                  | Length | From                                                 |
| --------------- | ---------------------------------------------------- | ------ | ---------------------------------------------------- |
| `harbor-calm`   | The city at dusk, the lamps lit one last time        | 1:17   | sgossner (23)                                        |
| `harbor-danger` | Aldrec at the gate: a dead horn answers a living one | 1:10   | sgossner (11)                                        |
| `harbor-quay`   | The great turn: the ropes are cut                    | 1:06   | sgossner (13), glitterglass (1), womb_affliction (1) |

## 6. The Broken Promise

A draft: it waits for a word on the direction, and for the mission.

| Piece             | For                                         | Length | From          |
| ----------------- | ------------------------------------------- | ------ | ------------- |
| `mountain-calm`   | Breakfast in the nursery, and a locked door | 1:12   | sgossner (13) |
| `mountain-danger` | The mountain goes dark behind the children  | 1:04   | sgossner (19) |

## 7. Four Banners

A draft: it waits for a word on the direction, and for the mission.

| Piece            | For                                           | Length | From                                          |
| ---------------- | --------------------------------------------- | ------ | --------------------------------------------- |
| `banners-calm`   | Four enemies at one table                     | 1:18   | sgossner (15), cabled_mess (6), tarane468 (3) |
| `banners-chains` | The great turn: Ashka walks in wearing chains | 1:14   | sgossner (9), tarane468 (3), michorvath (2)   |

## 8. The Grave Guard

A draft: it waits for a word on the direction, and for the mission.

| Piece         | For                                  | Length | From                                               |
| ------------- | ------------------------------------ | ------ | -------------------------------------------------- |
| `graves-calm` | Up the burial cliffs                 | 1:16   | cabled_mess (11), sgossner (7), ItsThatRoboGuy (1) |
| `graves-bram` | The great turn: uncle against nephew | 1:12   | sgossner (20)                                      |

## 9. The First Test

A draft: it waits for a word on the direction, and for the mission.

| Piece       | For                                                                                    | Length | From                                        |
| ----------- | -------------------------------------------------------------------------------------- | ------ | ------------------------------------------- |
| `test-calm` | By night, unseen                                                                       | 1:12   | cabled_mess (7), sgossner (6), CVLTIV8R (1) |
| `test-door` | The great turn: the Door opens for a few seconds (it opens from 9 s and slams at 24 s) | 0:58   | sgossner (15), michorvath (1)               |

## 10. The Bone Fortress

A draft: it waits for a word on the direction, and for the mission.

| Piece             | For                                       | Length | From                                              |
| ----------------- | ----------------------------------------- | ------ | ------------------------------------------------- |
| `fortress-calm`   | Fog, and the two landings                 | 1:16   | sgossner (13), glitterglass (1), craigsmith (1)   |
| `fortress-harrow` | The great turn: Vaela sinks Harrow's ship | 1:10   | sgossner (9), craigsmith (1), womb_affliction (1) |

## 11. The Tithe

A draft: it waits for a word on the direction, and for the mission.

| Piece        | For                                                               | Length | From                              |
| ------------ | ----------------------------------------------------------------- | ------ | --------------------------------- |
| `tithe-calm` | Hours are left; the argument                                      | 1:16   | sgossner (9)                      |
| `tithe-walk` | The great turn: the walk. Nearly nothing for 26 s, then one voice | 1:20   | sgossner (3), womb_affliction (1) |

## 12. The Last Fire

A draft: it waits for a word on the direction, and for the mission.

| Piece       | For                                | Length | From                                              |
| ----------- | ---------------------------------- | ------ | ------------------------------------------------- |
| `last-calm` | The goodbye to the children        | 1:08   | sgossner (16), womb_affliction (1)                |
| `last-dawn` | The end: morning on the other side | 1:34   | sgossner (15), tarane468 (2), womb_affliction (1) |

The numbers in brackets say how many recordings of theirs are in it; which ones, and their licences, is in `art/music/raw/sources.json` and `public/CREDITS.md`.
