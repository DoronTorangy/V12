# The shore: where the sea stands, by year

The Ebb moves the coast map by map across the campaign (`campaign.md` 1.2, "The Ebb"): a hand's breadth a year at first,
then an arm's length, then a field's width. This page keeps where the sea stands on each map of Books I and II, in the
map's own cells, so that the maps of one year agree with each other and the next book's maps start where these leave off.

The map scripts read the table below (`scripts/maps/lib.ts`, `shoreOf`): change a number here and run `npm run maps`,
and the map's sea moves with it. Keep the table's columns as they are; a line with `—` has no sea on it.

## Book I's maps

`Low water` is the row (z, in cells from the map's south edge, where the sea is on every coastal map) that the sea
stands to at low water in the mission's year: below it is sea, above it what the Ebb has given. `High water` is where the
tide comes to twice a day on the same map, where the mission floods by its tide.

| Map                | Year           | Low water | High water | The sea there                                                                                      |
| ------------------ | -------------- | --------- | ---------- | -------------------------------------------------------------------------------------------------- |
| `b1-01-firstship`  | 0, autumn      | 66        | 66         | The Spire's shoals between the bar and the flats; the shoals come up as rock as the tide goes out  |
| `b1-02-saltground` | 0, autumn      | 12        | 46         | The salt flats: the tide floods `flatsC`, then `B`, then `A`, up to where the first dyke goes      |
| `b1-03-kraal`      | 1, spring      | —         | —          | Inland: the Reach's fields, the ford, the kraal                                                    |
| `b1-04-spirehalls` | 1, summer      | —         | —          | The Spire stands in the sea: water on every side, the halls flooding by the hour                   |
| `b1-05-firstfire`  | 1, first frost | —         | —          | Inland: the hall, the Wick farm, the meadow                                                        |
| `b1-06-queensgift` | 2, winter      | 20        | 20         | The great dyke holds it: the sea to the dyke's foot, the fields behind it flooding by open sluices |
| `b1-07-caulflood`  | 2, spring      | —         | —          | The Caul in flood, not the sea                                                                     |
| `b1-08-compact`    | 2, midsummer   | —         | —          | The ford upriver: no sea                                                                           |

## Book II's maps

Each a window on the Lowmarch's sheet (`design/lowmarch.md`): its sea is the sheet's at the mission's year (`drawSheet`,
from the table below), so these rows are what the scripts drew, in the play area's own cells (the margin outside them).

| Map               | Year      | Low water | High water | The sea there                                                                                       |
| ----------------- | --------- | --------- | ---------- | --------------------------------------------------------------------------------------------------- |
| `b2-01-fences`    | 3, summer | 8         | 17         | The Year 3 mud between the great dyke and the sea, and past the line by the shore: the tide's flats |
| `b2-02-well`      | 4, spring | —         | —          | Inland: the ford and the Cross                                                                      |
| `b2-03-thirdship` | 5, autumn | 80        | 80         | The open sea below the quay; the Spire's shoals more rock than water, shallows a galley cannot take |
| `b2-04-dykecut`   | 5, autumn | 16        | 33         | The surf on the sand before the dyke; Flood-Call brings the tide over the surf and the shoal early  |
| `b2-05-spire`     | 6, spring | 71        | 71         | The spire's lagoon, shallow, at the shore; the causeways the Ebb left                               |
| `b2-06-moot`      | 7, summer | —         | —          | Inland: the Tor                                                                                     |
| `b2-07-harvest`   | 8, summer | 2         | 2          | The sea at the very foot of the Reach, a basin dug for the quay                                     |
| `b2-08-after`     | 8, summer | —         | —          | The sea south of the window, out of sight                                                           |
| `b2-09-watch`     | 8, autumn | —         | —          | Inland: the meadow and the moors                                                                    |

## The Reach's coast, year by year

How far the low-water line has gone out from where it stood when the Ebb began (Year −5), on the Reach's own coast, in
cells of a map at the scale of Book I's (a cell a pace or two). For the books after this one: a map of a later year
puts its sea that much further south than a map of an earlier one of the same coast.

| Year | Gone out | What it gave                                                            |
| ---- | -------- | ----------------------------------------------------------------------- |
| −5   | 0        | The old shore under Harrow's salt-meadows                               |
| 0    | 6        | The salt flats below the Reach: the Aldaren land on them                |
| 1    | 8        | The Spire's lower halls at low water for an hour                        |
| 2    | 11       | The flats dyked to the great dyke; the sea outside it                   |
| 3    | 14.5     | (II.1) the new mud past the line                                        |
| 4    | 18       | (Book II) an arm's length a year now                                    |
| 5    | 22.4     | (II.3, II.4) the shoals more rock than water                            |
| 6    | 26.8     | (II.5) the spire clear of the water all day                             |
| 7    | 31.2     | (II.6) inland: the Tor                                                  |
| 8    | 35.6     | (II.7, II.8, II.9) the Reach at its height                              |
| 9    | 40       | (Book III) Caer Aldermere's spire stands clear of the water at low tide |
