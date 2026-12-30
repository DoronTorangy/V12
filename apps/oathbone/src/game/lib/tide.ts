/**
 * The sea coming in along a path of the map: behind whoever goes along it, faster or slower as the mission says. What lies lower than
 * its surface is waded through for a while after the sea has come to it, and is deep a little later: who is still there drowns, and a building
 * there falls. Ground higher than the surface stays dry (a skerry, a rampart).
 *
 *     raiseTide(world, { path: 'causeway', width: 60, surface: 1.6, speed: 0.55, from: 0 })
 *     setTideSpeed(world, 0.9)       // cells a second it goes along the path from now on; 0: it stands
 *     tideAt(world)                  // how far along the path it is
 *     tideBehind(world, orsen.pos)   // how far the sea is behind a place along the path: for music, a warning, a line
 *     mission.on(drownedByTide, (world, { type, owner }) => { … })
 *
 * The path goes the way the sea does: from the sea inland. `width` is how far across the ground it takes to both sides together
 */
import { defineComponent, defineEvent, type Entity, type GamePack, type PlayerId, terrainPatch, type Vec2, type World } from '@v12-engine/engine'

export interface Tide {
	path: string
	width: number
	/** How high the water stands, as the ground's own heights are */
	surface: number
	/** Cells a second along the path */
	speed: number
	/** How far along it is as it begins */
	from?: number
	/** Where along the path it stops: the end when left out */
	until?: number
}
interface Rising extends Tide {
	at: number
	/** How far along it had come at the last look: nothing before the first */
	was?: number
}
/** The cells a tide takes with how far along each lies, the nearest first: worked out from the ground, never saved */
interface Ground {
	inOrder: [cell: number, along: number][]
	along: Map<number, number>
}

const RULE = {
	/** How far behind its edge it is deep */
	deepAfter: 9,
	/** The part of its health one loses a second in deep water */
	drowning: 0.16
}
const SHALLOW = 1
const DEEP = 2

export const drownedByTide = defineEvent<{ entity: number; type: string; owner: PlayerId }>({ id: 'oathbone.drowned', replicate: 'everyone' })
const rising = defineComponent<Rising | null>({ id: 'oathbone.tide', default: () => null })

export function raiseTide(world: World, tide: Tide): void {
	grounds.delete(world)
	world.setState(rising, { ...tide, at: tide.from ?? 0 })
}

const grounds = new WeakMap<World, Ground>()
function groundOf(world: World, tide: Tide): Ground {
	const known = grounds.get(world)
	if (known) return known
	const path = world.map.path(tide.path)
	const { width, depth, vertsX, heights } = world.terrain
	const inOrder: Ground['inOrder'] = []
	for (let cell = 0; cell < width * depth; cell++) {
		const [x, z] = [cell % width, Math.floor(cell / width)]
		const near = path.nearest({ x: x + 0.5, z: z + 0.5 })
		if (near.distance > tide.width / 2) continue
		// (by its highest corner: a cell half out of the water is still ground to stand on)
		const top = Math.max(heights[z * vertsX + x], heights[z * vertsX + x + 1], heights[(z + 1) * vertsX + x], heights[(z + 1) * vertsX + x + 1])
		if (top < tide.surface) inOrder.push([cell, near.along])
	}
	inOrder.sort((a, b) => a[1] - b[1] || a[0] - b[0])
	const ground = { inOrder, along: new Map(inOrder) }
	grounds.set(world, ground)
	return ground
}

export function setTideSpeed(world: World, speed: number): void {
	const tide = world.state(rising)
	if (tide) world.setState(rising, { ...tide, speed })
}

/** The tide there is and how far along it is: for how it is drawn */
export const tideNow = (world: World): (Tide & { at: number }) | undefined => world.state(rising) ?? undefined

export const tideAt = (world: World): number | undefined => world.state(rising)?.at

/** How far behind a place its edge is, along the path: under nothing, the place is in it */
export function tideBehind(world: World, place: Vec2): number | undefined {
	const tide = world.state(rising)
	return tide ? world.map.path(tide.path).nearest(place).along - tide.at : undefined
}

/** Puts water on cells, its surface over their corners; water that is there already rises to it, and is never made shallower */
function flood(world: World, cells: readonly number[], water: number, surface: number): void {
	const { width, vertsX, waterHeights } = world.terrain
	const under = cells.filter((cell) => {
		const corner = Math.floor(cell / width) * vertsX + (cell % width)
		return world.terrain.water[cell] < water || [0, 1, vertsX, vertsX + 1].some((next) => waterHeights[corner + next] < surface)
	})
	if (!under.length) return
	const [xs, zs] = [under.map((cell) => cell % width), under.map((cell) => Math.floor(cell / width))]
	const reach = (values: number[]) => values.reduce(([low, high], value) => [Math.min(low, value), Math.max(high, value)], [Infinity, -Infinity])
	const [[x0, x1], [z0, z1]] = [reach(xs), reach(zs)]
	const patch = terrainPatch(world.terrain, { x: x0, z: z0, width: x1 - x0 + 1, depth: z1 - z0 + 1 })
	under.forEach((_, i) => {
		const [x, z] = [xs[i] - x0, zs[i] - z0]
		patch.water[z * patch.width + x] = Math.max(patch.water[z * patch.width + x], water)
		for (const corner of [0, 1, patch.width + 1, patch.width + 2]) {
			const at = z * (patch.width + 1) + x + corner
			patch.waterHeights[at] = Math.max(patch.waterHeights[at], surface)
		}
	})
	world.reshapeGround(patch)
}

const cellOf = (world: World, { x, z }: Vec2) => Math.floor(z) * world.terrain.width + Math.floor(x)

/** Who stands on a cell it took that is deep by now: they lose health until they are out, or go under */
function drown(world: World, { along }: Ground, deep: number): void {
	for (const one of [...world.units.values()]) {
		if (!one.alive || one.hidden || one.def.flying || one.def.naval || one.def.invulnerable) continue
		if ((along.get(cellOf(world, one.pos)) ?? Infinity) > deep) continue
		if (one.health <= one.maxHealth * RULE.drowning) goUnder(world, one)
		else world.damage(one, one.maxHealth * RULE.drowning, undefined, { damageType: 'true', tags: ['drowning'] })
	}
}
function goUnder(world: World, one: Entity): void {
	world.events.emit(drownedByTide, { entity: one.id, type: one.def.id, owner: one.owner })
	world.kill(one)
}

const system = {
	name: 'oathbone.tide',
	phase: 'cleanup' as const,
	every: 30,
	update(world: World) {
		const tide = world.state(rising)
		if (!tide) return
		const ground = groundOf(world, tide)
		const at = Math.min(tide.at + tide.speed, tide.until ?? world.map.path(tide.path).length)
		const between = (from: number, to: number) => ground.inOrder.filter(([, along]) => along > from && along <= to).map(([cell]) => cell)
		const was = tide.was ?? -Infinity
		if (at !== was) {
			flood(world, between(was, at), SHALLOW, tide.surface)
			flood(world, between(was - RULE.deepAfter, at - RULE.deepAfter), DEEP, tide.surface)
			world.setState(rising, { ...tide, at, was: at })
		}
		drown(world, ground, at - RULE.deepAfter)
	}
}

export const tidePack: GamePack = { id: 'oathbone.tide', components: [rising], events: [drownedByTide], systems: [system] }
