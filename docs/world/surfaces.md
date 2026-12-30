# Scenery and halls seen from close

A model painted whole on one picture of its own is soft from near, however large the picture is: a house of 200 square metres on 1024 pixels has about 26 of them a metre. Surfaces give every such model of a game its grain: a few pictures that repeat (sawn wood, laid stones, thatch), one set for all of them, laid over each model's own picture, in colour and in relief. The model's own picture keeps what is large (its light, its soot, the colour of each stone) and may be smaller for it.

## Quick start

Name the pictures in the view, by the names your models' files call them by:

```ts
import type { GameView } from '@v12-engine/client'

export const view: Pick<GameView, 'world'> = {
	world: {
		surfaces: {
			wood: 'surfaces/wood.webp',
			masonry: { picture: 'surfaces/masonry.webp', depth: 0.012 }
		}
	}
}
```

Then say in a model's file what of it is of which (below). A game that names no surfaces draws as it always did, and so does every model whose file says nothing.

## Common tasks

### Make a picture

A picture in `public/textures`, two squares side by side: its colours on the left, its height on the right (white high). Both must repeat without a seam. It is kept at 512 pixels a side.

Only how much lighter, darker or warmer than their own mean the colours are is laid over a model: a grey picture of planks does for brown planks and for black ones. Far away it fades to that mean by itself, so nothing pops.

### Say what a model is made of

In the model's `.glb`:

- `asset.extras.surfaces`: `{ "names": ["wood", "masonry"], "per": 1024 }`, the names its numbers count, and how many of its numbers are one width of a picture.
- `_SURFACE`, an attribute of its vertices beside `TEXCOORD_0` (`VEC4`, signed shorts or floats): how far across the picture, how far down it, which of the names (from 0; -1 for none), and a number left at 0.

A script that builds the model knows where each plank lies and how long it is, so it writes them from that: 2 metres of plank to a width of the picture gives 256 pixels a metre. Oathbone's is `apps/oathbone/art/scenery/close.py`.

Lighter levels made by `npm run lod` keep the attribute.

### Make it deeper or fainter

`depth` is how deep a surface is from its lowest to its highest, as a share of how wide its picture is laid (0.01): a joint 2.5 cm deep in a picture 2.5 m wide is 0.01. `0` is flat. `strength` is how much of its colours is laid over (1).

## Reference

`GameView.world.surfaces` (`SurfacesLook`): a name to a path in `public/textures`, or to a `SurfaceDef`.

| Field      | What it says                                                            |
| ---------- | ----------------------------------------------------------------------- |
| `picture`  | Its file in `public/textures`, colours on the left, height on the right |
| `depth`    | How deep it is, as a share of how wide it is laid: 0.01                 |
| `strength` | How much of its colours is laid over: 1                                 |

## Details

- What it costs: one more sample a pixel of what is laid over, 12 bytes a vertex, and 1.4 MB a picture on the card, however many models share it.
- What sways (a material with `extras.sway`: leaves, hanging cloth) is not laid over.
- It is laid over scenery (`MapDoodad`) and over the models of units and buildings alike, played by clips or not. A model whose file says nothing, and what a unit holds in its hand, are drawn as before, at the cost they had.
- A picture that cannot be read is said once in the log, and what is made of it is drawn without.
