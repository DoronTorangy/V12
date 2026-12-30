# Sharp from close: how a maker lays the surfaces on

A model's own picture is baked over the whole of it: 26 pixels a metre on a farmhouse, soft from near. The game has a few pictures that repeat (planks, laid stones, thatch), one set for all its models. The card lays them over the model's own picture, in colour and in relief: 200 to 600 pixels a metre, whatever the size of the house. The model's picture keeps what is large: light and shade, soot, moss, dirt, the colour of each stone.

## A maker does nothing

`Thing` (`kit.py`) lays them on by itself where a third or more of a thing is of paints that have a surface (`close.py`, `PLAIN` and `COURSED`), and halves its own picture where nearly all of it is. To say it yourself: `Thing(name, close=True)` or `close=False`.

What it asks of you is what the paints always asked: that a shape's `lies` are metres, x along the grain, and that a cut end says so (`Shape(ends=…)`). `beam`, `boards`, `roof`, `tube` and the rest in `shapes.py` and `ruin_stuffs.py` do. A shape written by hand with `lies` in another measure has its planks stretched: `lies` as wide as the shape is, and the picture is right.

| Surface    | Paints it is laid over                        | One picture is                                              |
| ---------- | --------------------------------------------- | ----------------------------------------------------------- |
| `wood`     | wood                                          | 2 m along the grain, 1 m across                             |
| `board`    | wood, by itself: a part wide and thin         | the whole board, or a whole part of it: nailed at both ends |
| `end`      | wood, where it is sawn through                | 0.5 m                                                       |
| `masonry`  | masonry                                       | 4 by 8 of the paint's own stones                            |
| `brick`    | brick                                         | 6 by 16 of the paint's own                                  |
| `shingles` | shingles: slates, split boards                | 8 by 8 of the paint's own                                   |
| `thatch`   | thatch                                        | 1.68 m, four courses                                        |
| `plaster`  | plaster                                       | 2 m                                                         |
| `stone`    | stone, carved                                 | 2 m                                                         |
| `iron`     | iron                                          | 1 m                                                         |
| `weave`    | canvas, cloth, rags, shroud, canopy, threaded | 0.4 m                                                       |
| `silk`     | silk, wound, cocoon                           | 0.9 m, its threads run across it                            |
| `bark`     | bark, sinew                                   | 1.4 m along the trunk, 0.7 m across                         |
| `hide`     | hide                                          | 0.8 m, its hair lies down it                                |
| `bone`     | bone                                          | 0.6 m along the bone                                        |
| `reef`     | coral                                         | 1 m                                                         |
| `felt`     | none yet (the halls)                          | 0.6 m                                                       |
| `slag`     | none yet (the halls)                          | 4 by 8 bricks, as `masonry`                                 |
| `earth`    | mire, mud (no puddle)                         | 1.5 m                                                       |
| `horn`     | none yet (the halls)                          | 0.5 m along the horn                                        |

(A `grim_` paint is as the one it is made of. Things that play a clip have it too.) Colour is the model's own: the surfaces are grey, and lay only their light and dark over it. So tarred boards are `wood` in a tarred paint, and slates are `shingles` in a slate's.

## The races' halls

A hall's stuff says it, in `packages/folk/art/halls` (`close.py`); a hall whose stuffs say nothing is the same file as before, byte for byte.

```python
from close import over

timber = over(wood('#6d5138'), 'wood')                      # a box or a plank: its grain along x, as `wood` has it
post = over(wood('#6d5138', along='z'), 'wood')             # a tube or a lathe: by itself along its length
door = over(wood('#6d5138', along='z'), 'wood', along='z')  # a box of upright boards
wall = over(stone_paint('#888'), 'masonry', 2.8, 2.7)       # one picture is 2.8 m across and 2.7 down
```

- Sawn ends get the rings (`end`) by themselves. Each part lies on a stretch of the picture of its own.
- A stuff that draws its own joints, courses or strands (`brick`, `kilned`, `thatch`) must leave them out, or be as wide as the surface's: two sets of joints never lie on each other. For those, `stone`, `plaster` or `iron` over them (they have no joints) is the safe choice.
- What bends or is the owner's colour may have it too: the light and dark of a surface are even round its mean, so the colour stays.
- A file grows by a fifth (8 bytes a corner). To win it back, and more: where most of a hall is laid over, `@building(size=1024)` for 2048.
- See it in the game, not in `view.py`: that one does not draw surfaces.

What there is for each race (a stuff of its own colour over it; the numbers are `METRES` in `close.py`, unless you say others):

| Race       | Its surfaces                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Brinehold  | `wood` (ship's timber; tarred boards in a tarred stuff), `reef` (coral, crust, barnacled stone), `stone`, `weave` (sails, nets), `bone`       |
| Coldforge  | `slag` (cast bricks, glassy and blistered; laid as `masonry` is, 4 by 8), `brick`, `iron`, `stone`, `plaster` (ash, clay)                     |
| Windhollow | `felt` (matted, no thread in it), `hide` (a pelt, its hair lying down), `horn` (its rings across, so along a horn), `weave`, `wood`, `thatch` |
| Mothveil   | `silk` (threads wound and crossing), `bark` (living trunks), `weave` (heavy cloth), `wood`                                                    |
| The demons | `bone` (cracks, pores, the comb where its skin is gone), `horn`, `iron`, `hide` (flesh with hair on it), `slag`                               |

Not there: smooth shell, glazed tile, a moth's wing, flesh and sinew without hair. `depth` in `src/look/surfaces.ts` is one for all who use a surface: ask before changing it. A new picture is 1.4 MB on the card for the whole game: look first whether one here does it in another colour or another size.

## A new surface

1. Draw it in `surfaces.py`: a function that gives its colours and its height, both without a seam. Look at the file it writes (`public/textures/surfaces/<name>.webp`, the height beside the colours).
2. Say in `close.py` which paint is laid over with it, and how many metres one picture is.
3. Name it in `src/look/surfaces.ts` with its depth: a joint 2.5 cm deep in a picture 2.5 m wide is 0.01. Every one costs 1.4 MB on the card.
4. If the paint draws the same joints or courses itself, leave them out where `p.close` (`paints.py`): the two would never lie on each other.

## Look at it

From the play camera (it must not be stripier than what stands beside it) and from 6 m, in a chapter's own light. A part that is smooth there has `lies` that do not run along it.
