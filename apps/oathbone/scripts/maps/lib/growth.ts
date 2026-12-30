/** Woods and what is strewn over open ground: gathered in clusters, each thing with its room, off what a mission keeps free */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { LEAVES, treeLook } from '../../../src/look/trees'
import { both, ease, type Field, times } from './fields'
import { keptOf, roomOf } from './keep'
import { eachCell, slopeAt } from './land'
import { doodad, neutral, played } from './map'
import { hashOf, noise } from './noise'
import { type CoverKind, covers, type Plant, type WoodKind, woods } from './plants'

export interface GrowOptions {
	/** How many a cell, where the field is whole and the clusters gather */
	density?: number
	/** How much they gather: 0 even, 1 in clumps with nothing between */
	clumps?: number
	/** How large a clump is, in cells */
	size?: number
	seed?: number
	/** Also on ground kept `open`: only for what blocks nobody */
	onKept?: boolean
	/** Also in shallow water: reeds */
	inWater?: boolean
}

/** Where a base reaches, its trees are the rules' own, to be felled (`base`): by map */
const lumber = new WeakMap<GameMap, Field[]>()
export function fellableIn(map: GameMap, field: Field): void {
	lumber.set(map, [...(lumber.get(map) ?? []), field])
}

/** Grows plants over a field. Gives back where each stands, for what is put at its foot */
export function grow(map: GameMap, field: Field, plants: readonly Plant[], options: GrowOptions = {}): Vec2[] {
	const { density = 0.1, clumps = 0.6, size = 6, seed = 1, onKept = false, inWater = false } = options
	const gathers = noise(seed + 900, size)
	const kept = keptOf(map)
	const room = roomOf(map)
	const fells = lumber.get(map) ?? []
	const whole = plants.reduce((sum, plant) => sum + (plant.weight ?? 1), 0)
	const placed: Vec2[] = []
	eachCell(map, (cell, x, z) => {
		if (kept[cell] === 2 || (map.water[cell] && !(inWater && map.water[cell] === 1))) return
		const share = field(x, z)
		if (share <= 0) return
		const gathered = 1 - clumps + clumps * 2 * ease(0.3, 0.7, gathers(x, z))
		let chance = density * share * gathered
		// more than one a cell: small things
		for (let nth = 0; chance > 0; nth++, chance--) {
			const dice = (n: number) => hashOf(x, z, seed * 31 + nth * 101 + n)
			if (dice(0) >= chance) continue
			let pick = dice(1) * whole
			const plant = plants.find((each) => (pick -= each.weight ?? 1) < 0) ?? plants[0]
			if (kept[cell] && (plant.blocks || !onKept)) continue
			const [least, most] = plant.scale ?? [0.85, 1.15]
			const scale = least + dice(2) ** 1.4 * (most - least)
			const at = { x: x - 0.5 + dice(3), z: z - 0.5 + dice(4) }
			if (slopeAt(map, at.x, at.z) > (plant.steepest ?? 0.9)) continue
			const wide = (plant.room ?? 0) * scale
			if (wide && !room.fits(at.x, at.z, wide)) continue
			if (wide) room.take(at.x, at.z, wide)
			const yaw = dice(5) * Math.PI * 2
			if (plant.fellable && fells.some((reach) => reach(at.x, at.z) > 0.5) && played(map, at.x, at.z, 1)) {
				const tree = neutral(map, 'tree', at)
				tree.look = treeLook(plant.model, plant.leaves)
				tree.facing = Math.round(yaw * 100) / 100
				tree.scale = Math.round(scale * 100) / 100
			} else
				doodad(map, plant.model, at, {
					scale,
					yaw,
					...(plant.leans && { pitch: (dice(6) - 0.5) * 2 * plant.leans, roll: (dice(7) - 0.5) * 2 * plant.leans }),
					...(plant.sunk && { y: -plant.sunk * scale }),
					...(plant.blocks && { blocks: plant.blocks * scale }),
					...((plant.leaves || plant.tint) && { tint: plant.leaves ? LEAVES[plant.leaves] : plant.tint })
				})
			placed.push(at)
		}
	})
	return placed
}

/**
 * A wood over a field: trees thick in its middle and thinning to its edge, bushes where they thin out, ferns, branches
 * and logs under them. The field's soft edge is the wood's: six cells and more look grown. Gives back its trees
 */
export function wood(map: GameMap, field: Field, kind: WoodKind, options: { density?: number; seed?: number; glades?: number } = {}): Vec2[] {
	const { density = 1, seed = 11, glades = 0.35 } = options
	const { density: thick, trees, edge, floor } = woods[kind]
	const grown = grow(map, times(field, field), trees, { density: thick * density * 2.2, clumps: glades, size: 9, seed })
	const outskirts: Field = (x, z) => {
		const share = field(x, z)
		return ease(0.02, 0.3, share) * ease(0.95, 0.5, share)
	}
	grow(map, outskirts, edge, { density: 0.3 * density, clumps: 0.7, size: 4, seed: seed + 1 })
	grow(map, (x, z) => ease(0.2, 0.7, field(x, z)), floor, { density: 0.32 * density, clumps: 0.7, size: 5, seed: seed + 2, onKept: true })
	return grown
}

/** Small things and rocks strewn over a field, by kind */
export function scatter(map: GameMap, field: Field, kind: CoverKind, options: GrowOptions = {}): Vec2[] {
	return grow(map, field, covers[kind], { density: 0.08, onKept: true, inWater: kind === 'bank', ...options })
}

/** One thing here and there, by hand or by the dozen: a tree alone on a hill, three great rocks */
export function stand(map: GameMap, kind: WoodKind | CoverKind, at: Vec2, options: { count?: number; radius?: number; seed?: number } = {}): void {
	const { count = 1, radius = 1.5, seed = 77 } = options
	const plants: readonly Plant[] = kind in woods ? woods[kind as WoodKind].trees : covers[kind as CoverKind]
	const field: Field = (x, z) => ease(radius, radius * 0.6, Math.hypot(x - at.x, z - at.z))
	grow(map, both(field), plants, { density: Math.min(1, (count * 1.6) / (Math.PI * radius ** 2)), clumps: 0, seed })
}
