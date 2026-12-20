# The Lowmarch: the atlas

One sheet under every map of the campaign (`book-two.md` §4). The Lowmarch is drawn here once, in **sheet cells** (a
cell a metre, x east, z north, the origin far off the south-west where nothing is), and every map is a **window** on it:
the rectangle of the sheet its play area shows, at the year the mission is played. A map's script paints what of the
sheet crosses its window and the margin round it (`scripts/maps/lowmarch.ts` reads the tables below: `drawSheet`), so
that the same river runs through every map it is in, the same hummock stands under the same Hearth, and the land goes
on past the edge of the play area as it does in the world.

The sheet is written **from Book I as built**, not the other way: the eight maps of Book I were laid out one at a time,
and their windows are chosen so that their named things land where the sheet has them. Where two Book I maps cannot
both be right, the sheet follows the first and the window of the other says what it does not agree on. Change a number
here, run `npm run maps -w my-game`, and every map whose window it crosses moves with it; `tests/sheet.test.ts` says
whether each window's features still land on its map's own named things. `node scripts/sheet.mjs` draws the sheet and
its windows (`lowmarch.svg`, beside this page).

## The land

The Reach stands on the hummock, a rise of dry turf at the Caul's mouth, on the river's **east** bank (`campaign.md`
1.5, I.2): the Caul comes down from the uplands in the north-east, past the Beacon Tor's foot, turns south at the ford
where Harrow's Cross grew, bends west round the Reach's north, and runs down its west side to the sea. South of the
hummock are the flats the tide covered in Year 0, dyked and drained year by year; the great dyke (Year 2) holds the sea
along their foot. East of the fields is the Salt Meadow, the herds' by use, with a stream across it and Harrow's spring
kraal beyond the stream; the Compact's line (Year 2) runs north–south down the meadow's west edge. Further east the
ground goes brown and wet: the Redhand Moors. North of the kraal rise the Harrow Hills, and over them, on the skyline of
every map that can see it, the Tor with its fire. The Headland Road comes down from Fort Ascar in the north-west, crosses
the Caul above the Reach, reaches the hummock, and goes on north-east to the ford.

The sea goes out every year (`shore.md`, "The Reach's coast, year by year"). On the sheet the coast at the Reach is the
row `452 − (gone out − 6)`: Year 0's low water is row 452, where I.2's sea stands; Year 2's is 447, Year 4's 440. The
Spire's shoal stands in the sea south-east of the hummock: rock under the water in Year 0, its halls open at low water
in Year 1, the spire clear of the water in a lagoon by Year 6.

## The features

`Kind` is `point`, `circle` (the number in `Width` its radius), `line` (a polyline, `Width` across) or `area` (a
polygon). `From` is the year it is there from (`—` always). Points are `(x, z)` in sheet cells.

| Feature        | Kind   | Where                                                                                                                                                                 | Width | From | What it is                                                                                                        |
| -------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---- | ----------------------------------------------------------------------------------------------------------------- |
| `hummock`      | circle | (820, 520)                                                                                                                                                            | 12    | —    | The Reach's rise of dry turf; the Hearth on its top                                                               |
| `caul`         | line   | (790, 380) (789, 440) (786, 480) (784, 520) (786, 560) (796, 582) (822, 590) (848, 590) (860, 600) (861, 650) (866, 700) (890, 750) (940, 790) (980, 840) (1000, 920) | 10    | —    | The river: from the sea up the Reach's west, round its north, to the ford, then to the uplands                    |
| `ford`         | point  | (860, 600)                                                                                                                                                            | —     | —    | The Caul's ford on the Headland Road: the Compact's stone (I.8), Harrow's Cross (II.2)                            |
| `stream`       | line   | (884, 600) (882, 560) (880, 520) (881, 480) (880, 430)                                                                                                                | 6     | —    | The meadow's stream, from the hills to the sea; the ford to the kraal at (880, 500)                               |
| `headlandRoad` | line   | (620, 780) (690, 700) (750, 610) (770, 566) (790, 554) (814, 534) (840, 556) (856, 590) (860, 600) (900, 610) (930, 640)                                              | 3     | —    | Fort Ascar to the Reach, and on over the ford to the hills                                                        |
| `firstDyke`    | line   | (798, 487) (868, 487)                                                                                                                                                 | 1     | 1    | The first dyke, staked along the old wall at Year 0's high water (I.2's `dykeLine`), standing from the year after |
| `greatDyke`    | line   | (784, 454) (886, 454)                                                                                                                                                 | 2     | 2    | The great dyke, at the sea's foot from Year 2 (I.6), its sluices every nine cells                                 |
| `compactLine`  | line   | (872, 440) (872, 500) (868, 560) (860, 600)                                                                                                                           | 1     | 2    | The Compact's line: the Reach west of it, the herds' meadow east (II.1's white posts)                             |
| `fields`       | area   | (790, 456) (868, 456) (868, 534) (834, 540) (810, 532) (790, 520)                                                                                                     | —     | 1    | The Reach's fields, dyked and drained, growing year by year                                                       |
| `saltMeadow`   | area   | (872, 440) (940, 440) (950, 600) (866, 600) (868, 540)                                                                                                                | —     | —    | The herds' salt-grass, white-green                                                                                |
| `springKraal`  | circle | (918, 498)                                                                                                                                                            | 14    | —    | Harrow's spring kraal across the stream (I.3)                                                                     |
| `summerKraal`  | circle | (910, 552)                                                                                                                                                            | 12    | 3    | Harrow's summer kraal on the meadow (II.1)                                                                        |
| `harrowHills`  | area   | (880, 600) (1000, 580) (1120, 700) (1160, 960) (980, 960) (900, 760) (870, 650)                                                                                       | —     | —    | Clan Harrow's hills, rising north-east of the meadow to the Tor                                                   |
| `tor`          | circle | (1090, 880)                                                                                                                                                           | 18    | —    | The Beacon Tor; its fire on the skyline of every map in sight of it                                               |
| `moors`        | area   | (946, 440) (1200, 440) (1200, 640) (990, 660) (972, 600) (958, 540) (948, 480)                                                                                        | —     | —    | The Redhand Moors: bog and heather, the moor's edge their west side                                               |
| `redhandCamp`  | point  | (938, 470)                                                                                                                                                            | —     | 3    | Redhand's camp on the moor's edge, watching the line                                                              |
| `spireShoal`   | circle | (880, 436)                                                                                                                                                            | 16    | —    | The Spire: Caer Aldermere's tower in the sea, its shoal round it                                                  |
| `fortAscar`    | point  | (620, 780)                                                                                                                                                            | —     | —    | Corvane's fort on the headland, off every map of Books I–II                                                       |
| `cassandrel`   | point  | (200, 600)                                                                                                                                                            | —     | —    | Cassandrel and the Horn, off the sheet's west: not drawn                                                          |

## The windows

`x` and `z` are the sheet cells of the window's south-west corner (the map's `(0, 0)`, its bounds' corner once it is
framed); `Width` and `Depth` its play area in cells. A **mirrored** window runs west for the sheet's east (its map's x
grows westward). `Agrees on` lists the features the window's map has where the sheet has them, as `sheet.test.ts`
checks them: `feature:thing:cells`, the feature within that many cells of the map's own named thing (a region's middle,
a point, a path's first point, a unit), and `shore` (or `shore:cells`, 3 when left out), the year's coast within that
many rows of the map's low water in `shore.md`. What it does not agree on is in `Notes`.

| Map                | Year | x    | z   | Width | Depth | Mirrored | Agrees on                                                    | Notes                                                                                                                                                          |
| ------------------ | ---- | ---- | --- | ----- | ----- | -------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `b1-01-firstship`  | 0    | 768  | 386 | 128   | 96    | no       | shore                                                        | The anchor for the sea: the flats' landing below the hummock, the Spire's shoals between the bar and the flats                                                 |
| `b1-02-saltground` | 0    | 768  | 440 | 128   | 128   | no       | hummock:hummock:2, caul:river:6, firstDyke:dykeLine:2, shore | **The anchor**: the hummock, the Caul, the first dyke and Year 0's sea are where I.2 has them                                                                  |
| `b1-03-kraal`      | 1    | 822  | 440 | 128   | 128   | no       | springKraal:kraal:6, stream:ford:6                           | The Reach's fields east of the hummock, the stream and its ford, the spring kraal; the hills begin north of it. I.3 draws the Caul nowhere                     |
| `b1-04-spirehalls` | 1    | 831  | 366 | 96    | 128   | no       | spireShoal:tower:20                                          | The Spire's tower on its shoal, the sea round it                                                                                                               |
| `b1-05-firstfire`  | 1    | 768  | 456 | 128   | 128   | no       | hummock:hearth:2                                             | The settlement on the hummock; I.5's "far dyke" north–south east of the hall (x 836) and the Wick farm up its road (829, 567) are its own, not the sheet's     |
| `b1-06-queensgift` | 2    | 772  | 432 | 128   | 128   | no       | greatDyke:dyke:3, hummock:hearth:12, caul:reeds:6, shore:6   | Follows I.2 where it cannot agree: its hall stands ten cells east of the hummock and its river ten cells west of the Caul                                      |
| `b1-07-caulflood`  | 2    | 694  | 428 | 160   | 160   | yes      | hummock:hummock:2, caul:hearth:60                            | **Flagged** (D13): I.7 puts the Reach on the Caul's west bank; its window is mirrored so the hummock and the river agree, and its kraal, Tor and bridge do not |
| `b1-08-compact`    | 2    | 797  | 536 | 128   | 128   | no       | ford:island:4                                                | The ford and its island; I.8 draws the Caul straight north–south through the whole map, where the sheet's turns west below the ford                            |
| `b2-01-fences`     | 3    | 776  | 436 | 160   | 128   | no       | hummock:hearth:2, compactLine:line:2                         | The Reach at two hundred fields, the great dyke, the line across the meadow, the new land outside it, the summer kraal, Redhand's camp                         |
| `b2-02-well`       | 4    | 800  | 490 | 128   | 128   | no       | ford:cross:4, springKraal:kraal:6                            | The ford and Harrow's Cross, the Reach's eastern farms south-west, the spring kraal south-east, the Tor on the skyline                                         |
| `b2-03-thirdship`  | 5    | 790  | 356 | 128   | 128   | no       | spireShoal:shoals:16                                         | The sea south of the hummock: the new quay at Year 5's shore, the Spire's shoals, the channel                                                                  |
| `b2-04-dykecut`    | 5    | 750  | 420 | 160   | 128   | no       | greatDyke:dyke:3                                             | I.6's window wider, the sea ten cells further out                                                                                                              |
| `b2-05-spire`      | 6    | 816  | 360 | 128   | 160   | no       | spireShoal:spire:6                                           | The Spire's lagoon, the causeways to the Reach's side (west) and the meadow's (east)                                                                           |
| `b2-06-moot`       | 7    | 1010 | 800 | 160   | 160   | no       | tor:tor:4                                                    | The Beacon Tor and the five camps round it                                                                                                                     |
| `b2-07-harvest`    | 8    | 782  | 420 | 160   | 160   | no       | hummock:hearth:2, greatDyke:dyke:3                           | The Reach whole, from the quay to the moor's edge                                                                                                              |
| `b2-08-after`      | 8    | 772  | 472 | 96    | 96    | no       | hummock:hearth:2                                             | The hummock close; the Ascar road coming in from the north-west                                                                                                |
| `b2-09-watch`      | 8    | 850  | 508 | 192   | 96    | no       | ford:cross:6                                                 | A strip east from the Reach's eastern fields over the meadow, the Cross at its northern edge, onto the moors                                                   |
| `menu-reach`       | 8    | 772  | 416 | 96    | 112   | no       | hummock:hearth:3                                             | The menus' living scene (`src/menu/`): the Reach at dusk from the hummock down its fields and the great dyke to the quay and the sea                           |

The Reach is in five of Book II's maps (II.1, II.3, II.4, II.7, II.8) at Years 3, 5, 5, 8 and 8: the same hummock, the
same dyke, the fields spreading east and south as the sea goes out, the quay at the year's shore.

## What is left to the owner

Whether these anchors are the Lowmarch the owner sees (`book-two.md` §12); whether I.7 should be drawn again on the
sheet (its script mirrored: a day's polish); and the far places (Fort Ascar, Cassandrel, the Northreach), which no map of
Books I–II shows and which are put on the sheet only so that the road and the sea know which way they go.
