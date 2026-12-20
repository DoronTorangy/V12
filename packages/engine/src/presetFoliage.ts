import type { FoliageStyleDef } from './foliage'
import type { World } from './world'

/**
 * Ready-made kinds of grass to the rules, beside a game's own: what each hides, burns and slows, by the names of the
 * client's ready-made looks (`presetFoliage`), so a style is the two of one name. And grass grown from the ground's
 * paint made cells of the layer, for a game whose rules are to see it (`growOnTiles`)
 */

/**
 * Ready-made kinds of grass to the rules (`FoliageStyleDef`), by the names of the client's looks (`presetFoliage`):
 * `values: [{ value: 1, name: 'Meadow', foliage: presetFoliageStyles.meadow }]`. A meadow burns and grows back, tall
 * grass, reeds, wheat, a thicket and a hedge hide who stands in them; dry grass burns hottest, snow grass hardly; a
 * thicket slows those on foot, reeds a little; nothing walks through a hedge (`walkable: false`). A game changes what it
 * wants: `{ ...presetFoliageStyles.wheat, trample: 'none' }`
 *
 * @beta
 */
export const presetFoliageStyles: Readonly<
	Record<'meadow' | 'tallGrass' | 'dryGrass' | 'reeds' | 'wheat' | 'snowGrass' | 'thicket' | 'hedge', FoliageStyleDef>
> = {
	meadow: { flammable: 0.6, burns: 6, regrows: 90 },
	tallGrass: { conceals: true, height: 1.4, flammable: 1, burns: 8, regrows: 120 },
	dryGrass: { flammable: 1, burns: 4, fuel: 1.5, regrows: 150 },
	reeds: { conceals: true, height: 1.8, speed: 0.85, flammable: 0.3, burns: 6, regrows: 90 },
	wheat: { conceals: true, concealsTaller: false, height: 1.1, flammable: 0.9, burns: 5, fuel: 1.2, trample: 'crush' },
	snowGrass: { flammable: 0.1, burns: 3, regrows: 180 },
	thicket: { conceals: true, height: 1.4, speed: 0.6, flammable: 0.4, burns: 12, fuel: 1.5, regrows: 240 },
	hedge: { conceals: true, height: 1.5, walkable: false, flammable: 0.3, burns: 15, fuel: 1.2 }
}

/**
 * Grass grown from the ground's paint made cells of a layer the rules see: every cell whose tile is one of `tiles`
 * (by id) and that nothing of the layer is painted on is set to `value` (`world.setCells`: saved, told to the players,
 * remembered through the fog). What a game calls once, as its world begins, for the grass the client grows on those
 * tiles (`FoliageLook.on`) to hide and burn as `value`'s style says: from then on they are cells as any painted, and a
 * tile painted later grows nothing to the rules until it is called again. The cells set
 *
 * @beta
 */
export function growOnTiles(world: World, layer: string, tiles: readonly string[], value: number): number[] {
	if (!(Number.isInteger(value) && value >= 1 && value <= 255)) throw new Error(`growOnTiles: ${value} is no value of a layer (1 to 255)`)
	const { terrain, registry } = world
	const ids = registry.tileIds
	const mask = new Uint8Array(256)
	for (let i = 0; i < ids.length && i < 255; i++) if (tiles.includes(ids[i])) mask[i + 1] = 1
	const painted = terrain.cells[layer]
	const cells: number[] = []
	for (let c = 0, n = terrain.width * terrain.depth; c < n; c++) if (mask[terrain.tiles[c]] && !painted?.[c]) cells.push(c)
	return cells.length ? world.setCells(layer, cells, value) : []
}
