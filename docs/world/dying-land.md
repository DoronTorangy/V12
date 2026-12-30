# Land that dies

Ground that turns black and cracked, trees that lose their leaves where they stand, grass that greys and crumbles, water gone dark, a low mist: blight, corruption, a curse, a poisoned river. The rules say which cells are dead; the client shows it on everything that stands there.

## Quick start

A layer of cells in the rules says how dead each cell is (see [Layers of cells](/world/ground)), and `GameView.world.wither` how that looks:

```ts
import { defineCellLayer, type World } from '@v12-engine/engine'
import type { GameView } from '@v12-engine/client'

// the rules: Rules.cellLayers: [blight]
export const blight = defineCellLayer({ id: 'blight', name: 'Blight' })
export function kill(world: World, cells: number[]) {
	world.setCells('blight', cells, 255) // 0 alive, 255 dead; the values between are its front
}

// the client
export const view: Pick<GameView, 'world'> = {
	world: { wither: { layer: 'blight', ground: 'cracked', scenery: { 'forest/oak.glb': 'forest/oak_dead.glb' } } }
}
```

What spreads it, how fast, and what it does to those who stand on it is yours: a system of the game's.

## Common tasks

### Make its front worth watching

The values between 0 and 255 are the front. On them the ground turns in veins first and in the meshes between them later, with a glow along their edges, leaves turn colour and fall, and grass shrivels. Give a front some ten cells of rising values and it is a sight; a cell that goes from 0 to 255 at once only fades over.

### Leave a scar where nothing feeds it

With `dead` and `fed` one value says two things: how dead a cell is, and how much of that is still fed. What is dead and not fed is a scar: its own ground, no glow, a thinner mist.

```ts no-check
wither: {
	layer: 'blight',
	dead: (value) => (value >> 4) / 15, // the high four bits
	fed: (value) => (value & 15) / 15, // the low four
	ground: 'cracked',
	scar: 'ash'
}
```

### Kill the trees of the scenery

Every plant loses its leaves by itself: what is drawn as leaves goes, the trunk and the boughs stay. A model whose crown has no boughs under it needs a dead one, said in `scenery` by the living one's path. It is put under the living tree as its leaves go, and is alone there once they have, so make it on the same foot and to the same size. `false` for a model (`'wilds/fern.glb': false`) says that nothing is left of it: flowers, ferns, mushrooms crumble away as the front reaches them.

### Let wood rot and iron rust

One `drain` for everything makes a wagon, a shield and a stone the same grey. `drain.of` says it for some of them: by what they are made of (a name of `GameView.world.surfaces`, for models that say what of them is of which), or by a model's path, one that ends in `*` for all that begin so.

```ts no-check
drain: {
	light: [0.6, 0.6, 0.63],
	much: 0.8,
	of: {
		wood: { light: [0.4, 0.35, 0.31], much: 0.6 }, // dark and wet
		iron: { light: [0.62, 0.4, 0.28], much: 0.9 }, // rust
		'forest/rock_*': { light: [0.45, 0.45, 0.48] }
	}
}
```

What a surface says goes before what its model says, and both before the rest. `light` is a share of how light a thing was and at most 1: nothing is lighter dead than alive. A tree far enough to be drawn as a picture is drained as everything is.

### Change how the whole picture feels

`mood` (0.3) is how much of the drain comes over everything, units too, while the camera is over dead land. Units keep their own colours otherwise.

## Reference

`GameView.world.wither` (`WitherLook`); what is left out is the client's `WITHER`.

| Field            | What it says                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| `layer`          | The layer of cells it reads                                                                                  |
| `dead`, `fed`    | How dead a value is, and how much of that is fed, 0 to 1                                                     |
| `ground`, `scar` | The tiles (`defineTile`) dead ground and a scar are drawn as                                                 |
| `drain`          | `light` left on what is dead, how `much` of its colour is gone, and `of` some scenery by itself              |
| `mood`           | How much of that comes over the whole picture over dead land                                                 |
| `leaf`           | The colour leaves and grass turn before they are gone                                                        |
| `edge`           | `color` and `much` of the glow in the front's veins                                                          |
| `mist`           | `height`, `density`, `color`, `wisp`, `drift`, or `false`                                                    |
| `map`            | On the minimap: `dead`, `scar` and `edge` colours and how `much` of the living ground they cover, or `false` |
| `scenery`        | Dead models by the living one's path; `false` for what crumbles to nothing                                   |
| `ease`           | Seconds a cell's look takes to follow its value                                                              |

### Notes

- The layer is looked through a few times a second, so it does not matter who changed it: the rules, a save, the editor. A map of 320 by 320 cells takes a tenth of a millisecond, and only the squares that change are sent to the graphics card.
- It works on the engine's ground, scenery, foliage and water. A material kind of the game's own reads it with `witherAt(place)` from the frame's library (`WITHER_WGSL` of `@v12-engine/render`).
- Houses that fall on it: [Change the scenery while the game runs](/fx/destruction#change-the-scenery-while-the-game-runs).
