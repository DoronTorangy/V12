/**
 * Which scenery nobody looks past: what is taller than a man and in the way. Kept in the map as the layer `cover` (`scripts/maps/lib/cover.ts`),
 * which the fog of war stops at (`rules.ts`) and the watchers' looks do (`sightline.ts`); and worked out again as houses fall while a
 * mission runs, so that a street opens where a house stood. Nothing to call: it is in the rules
 */
import { defineListener, exactMath, type GamePack, type MapDoodad, sceneryChanged, type World } from '@v12-engine/engine'
import { COVER } from './sightline'

/** What one looks over, though one walks round it */
const LOW = /log|stump|branch|crate|barrel|pots|campfire|cook_pot|grave|bones|cairn|milestone|lilies|slag_heap|fallen|rowboat|log_bridge/
/** A rock is as tall as it was made large: from this scale on it hides one who stands behind it */
const TALL_ROCK = 1.7

/** The cells a thing of the scenery covers, as their numbers: none for what one looks over */
function covered({ model, x, z, radius, blocks, scale }: MapDoodad, width: number, depth: number): number[] {
	const cells: number[] = []
	if (blocks !== 'walk' || !radius || LOW.test(model) || (model.includes('rock') && scale[1] < TALL_ROCK)) return cells
	for (let cz = Math.max(Math.floor(z - radius), 0); cz < Math.min(Math.ceil(z + radius), depth); cz++)
		for (let cx = Math.max(Math.floor(x - radius), 0); cx < Math.min(Math.ceil(x + radius), width); cx++)
			if (exactMath.hypot(cx + 0.5 - x, cz + 0.5 - z) <= radius) cells.push(cz * width + cx)
	// (a thin trunk covers the cell it stands in, though it may miss the middle of it)
	const own = Math.floor(z) * width + Math.floor(x)
	if (x >= 0 && z >= 0 && x < width && z < depth && !cells.includes(own)) cells.push(own)
	return cells
}

/** The cells nobody looks past, 1 each */
export function coverOf(doodads: readonly MapDoodad[], width: number, depth: number): Uint8Array {
	const cells = new Uint8Array(width * depth)
	for (const doodad of doodads) for (const cell of covered(doodad, width, depth)) cells[cell] = 1
	return cells
}

/** What covers what in a world: the cells of each thing by its id, and how many things are on each cell */
interface Covers {
	by: Map<number, number[]>
	count: Uint16Array
}
/** Worked out from the scenery at a world's first change of it, and kept up from then on: nothing a save has to know */
const kept = new WeakMap<World, Covers>()

function coversOf(world: World): Covers {
	const { width, depth } = world.terrain
	const covers: Covers = { by: new Map(), count: new Uint16Array(width * depth) }
	for (const doodad of world.map.doodads) {
		const cells = covered(doodad, width, depth)
		if (!cells.length) continue
		covers.by.set(doodad.id, cells)
		for (const cell of cells) covers.count[cell]++
	}
	return covers
}

export const coverPack: GamePack = {
	id: 'oathbone.cover',
	listeners: [
		defineListener({
			event: sceneryChanged,
			id: 'oathbone.uncover',
			run(world, { remove = [], put = [] }) {
				const { width, depth, cells } = world.terrain
				const layer = cells[COVER]
				if (!layer) return
				let covers = kept.get(world)
				/** The cells it may be otherwise on: all of them the first time, and then those under what went and what came */
				const about = new Set<number>()
				if (!covers) {
					kept.set(world, (covers = coversOf(world)))
					for (let cell = 0; cell < layer.length; cell++) if (layer[cell] !== (covers.count[cell] ? 1 : 0)) about.add(cell)
				} else {
					const { by, count } = covers
					for (const id of [...remove, ...put.map((doodad) => doodad.id)]) {
						for (const cell of by.get(id) ?? []) {
							count[cell]--
							about.add(cell)
						}
						by.delete(id)
					}
					for (const doodad of put) {
						const now = covered(doodad, width, depth)
						if (!now.length) continue
						by.set(doodad.id, now)
						for (const cell of now) {
							count[cell]++
							about.add(cell)
						}
					}
				}
				const { count } = covers
				for (const value of [0, 1]) {
					const other = [...about].filter((cell) => (count[cell] ? 1 : 0) === value && layer[cell] !== value).sort((a, b) => a - b)
					if (other.length) world.setCells(COVER, other, value)
				}
			}
		})
	]
}
