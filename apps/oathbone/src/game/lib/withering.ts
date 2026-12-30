/**
 * The Withering: where the Dreadmarrow rule, the land dies. It creeps out of what feeds it, a little every second, in veins that run
 * ahead along the easy ground and round water and cliffs; what it passed is black and bare. Break what feeds it and it stops, draws in to
 * where it came from and leaves a scar: ash, bare trees, nothing green again.
 *
 * **It comes by itself** out of every building of the Dreadmarrow that stands (a Grave Furnace the farthest, then their halls), and a
 * small patch of it out of every place where several of the dead get up together. A building that stands as the map begins has long been
 * feeding: its land is dead from the first moment. A mission may turn that off: `setWithering(world, { buildings: false })`.
 *
 * **A mission's own**, from a named point, several, a path, or an entity (which feeds it for as long as it lives):
 *
 *     wither(world, { id: 'pit', from: 'the pit', reach: 60, speed: 0.3 })         // cells, and cells a second
 *     wither(world, { id: 'pit', from: 'the pit', reach: 60, grown: 40 })          // 40 cells of it are dead as the mission begins
 *     wither(world, { id: 'north', from: 'north road', reach: 240,                 // a front that is at each place at its time,
 *         passes: [{ place: 'mill', at: 90 }, { place: 'ford', at: 240 }] })       // in seconds from now
 *     setWithering(world, { pace: 2 })          // twice as fast from now on, all of it; 0: it stands still
 *     growWithering(world, 'pit', 60)           // at once as far as this: for a film's end, a jump in time
 *     starve(world, 'pit')                      // what fed it is gone: it draws in and leaves its scar
 *
 *     witheringAt(world, hero.pos)              // how dead the land is there, 0 to 1: from a half on it counts as dead
 *     witheredPart(world, { kind: 'rect', … })  // the part of an area that is dead: for an objective, a line, music
 *
 * **Land that burns** goes the same way and is no withering: a fire that runs through a wood and leaves the same ash and bare trees, along a
 * thin glowing line. It does nothing to who stands there, no beast lies on it, `witheringAt` says 0 there and `burntAt` says how burnt it is.
 * It goes round water, and at its own speed whatever `pace` says. The flames and the smoke are the mission's (`alightAt` says where).
 *
 *     burnLand(world, { id: 'wood', from: 'camp', reach: 70, speed: 0.8 })      // `grown` and `passes` as above
 *     starve(world, 'wood')                     // put out: it goes no farther, what is burnt stays so
 *
 * **What it does.** Beasts die on it, and lie there (scenery: nothing to select). The living on it heal at half and see less far (`witheredBuff`). The Unburied do not rot on it, which is `folk`'s own
 * (it asks its hook `withers`, answered here). What it looks like is `look/withering.ts`, over the engine's `world.wither`.
 *
 * What is saved is a line for each source; the cells follow from it. The order in which a source takes its cells is worked out once,
 * when it is first needed, and each half second only the cells at its front are looked at
 */
import {
	applyBuff,
	type AreaShape,
	type BuffDef,
	cellsIn,
	changeScenery,
	defineCellLayer,
	defineComponent,
	defineHook,
	defineListener,
	type Entity,
	type GamePack,
	type MapDoodad,
	removeBuff,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { unburiedRose, withers } from 'folk'

export const WITHERING = 'withering'
/** A cell's value: how dead it is in the high four bits, how much of that is fed still in the low four */
export const witheringLayer = defineCellLayer({
	id: WITHERING,
	name: 'The Withering',
	description: 'How dead the land is: spread by the rules, not painted',
	color: [0.25, 0.08, 0.1]
})
export const deadOf = (value: number): number => (value >> 4) / 15
export const fedOf = (value: number): number => ((value & 15) === BURNS ? 1 : (value & 15) === BURNT ? 0 : (value & 15) / 15)
/** What fire makes of a cell, in the low four bits: how fed one is that withers is a multiple of three there */
const BURNT = 1
const BURNS = 2
/** Whether it was fire that made a cell what it is, and not the Withering */
export const byFire = (value: number): boolean => (value & 15) === BURNT || (value & 15) === BURNS
/** How dead the Withering made it: what the rules go by */
const witheredOf = (value: number): number => (byFire(value) ? 0 : deadOf(value))

const RULE = {
	/** Seconds between two steps of it */
	step: 0.5,
	/** Cells from where the first veins are to where all is dead */
	front: 14,
	/** The same for land that burns: a line, no net of veins */
	fire: 3,
	/** From how dead on ground counts as dead */
	counts: 0.5,
	/** Cells a second it draws in once it starves, at least; and seconds it takes at most */
	drawsIn: { speed: 1.5, seconds: 24 },
	/** Cells over which what fed it goes out as it draws in */
	fades: 6,
	/** What feeds it by itself: how far, in cells, and how fast, in cells a second */
	feeds: {
		gravefurnace: { reach: 44, speed: 0.34 },
		hall: { reach: 36, speed: 0.26 },
		building: { reach: 17, speed: 0.2 }
	},
	/** A building there before this many seconds of a map has always been */
	always: 2,
	/** The part of its cells on which a beast died */
	beasts: 1 / 420,
	/** Where the dead get up: how many within how many cells, how long that is remembered, and the patch that comes of it */
	graves: { rise: 4, within: 8, remembered: 40, reach: 9, speed: 0.6, lasts: 50, most: 40 }
} as const

/** What the living carry on it: for the rules' own list */
export const witheredBuff: BuffDef = {
	id: 'oathbone.withered',
	name: 'On dead land',
	description: 'Heals at half and sees less far',
	harmful: true,
	dispellable: false,
	stats: { incomingHealing: -0.5 },
	percent: { healthRegen: -0.5, sight: -0.25 }
}

type Place = string | Vec2

export interface Withers {
	id: string
	/** Where it comes from: a point or a path of the map by name, places, or an entity that feeds it while it lives */
	from: Place | readonly Vec2[] | Entity
	/** How far it goes, in cells */
	reach: number
	/** Cells a second (0.25) */
	speed?: number
	/** How far it has come already */
	grown?: number
	/** When it is at which place, in seconds from now, the nearest first. Past the last it goes on at its speed */
	passes?: readonly { place: Place; at: number }[]
}

interface Spread {
	id: string
	from: Vec2[]
	entity?: number
	reach: number
	speed: number
	grown: number
	/** The seconds it has gone on, at the pace of the world's */
	clock: number
	passes?: { along: number; at: number }[]
	/** Seconds of its clock after which it starves by itself */
	lasts?: number
	/** It is a fire, and no withering */
	fire?: true
	/** Starved: as far as this from where it came it is fed still */
	back?: number
}
interface Withering {
	spreads: Spread[]
	pace: number
	buildings: boolean
	/** Where the dead got up lately */
	graves: { x: number; z: number; at: number }[]
}

const withering = defineComponent<Withering>({ id: 'oathbone.withering', default: () => ({ spreads: [], pace: 1, buildings: true, graves: [] }) })

// ---- the order it takes the land in

/** The cells one source takes, the first it reaches first, and how far each is for it */
interface Order {
	cells: Int32Array
	along: Float32Array
	/** By cell, in the box round it */
	x0: number
	z0: number
	width: number
	depth: number
	at: Float32Array
}
const orders = new WeakMap<World, Map<string, Order>>()

/** The same number, 0 to 1, for the same corner of a lattice on every machine */
function chance(x: number, z: number): number {
	let n = Math.imul(x | 0, 1597334673) ^ Math.imul(z | 0, 3812015801 | 0)
	n = Math.imul(n ^ (n >>> 15), 2246822519 | 0)
	n = Math.imul(n ^ (n >>> 13), 3266489917 | 0)
	return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function noise(x: number, z: number): number {
	const [x0, z0] = [Math.floor(x), Math.floor(z)]
	const [tx, tz] = [x - x0, z - z0]
	const [sx, sz] = [tx * tx * (3 - 2 * tx), tz * tz * (3 - 2 * tz)]
	const north = chance(x0, z0) * (1 - sx) + chance(x0 + 1, z0) * sx
	const south = chance(x0, z0 + 1) * (1 - sx) + chance(x0 + 1, z0 + 1) * sx
	return north * (1 - sz) + south * sz
}

/** How hard a cell is to take: easy along veins (the ridges of a noise), hard between them, harder over water. About 1 in the mean */
function hardness(world: World, x: number, z: number): number {
	const { terrain } = world
	const bend = (noise(x / 13 + 7, z / 13) - 0.5) * 9
	const ridge = 1 - Math.abs(2 * noise((x + bend) / 10, (z - bend) / 10 + 31) - 1)
	const patches = noise(x / 23 + 50, z / 23)
	const land = 0.35 + 1.3 * (1 - ridge * ridge) + 0.5 * patches
	return terrain.water[z * terrain.width + x] ? land * 2.2 : land
}

/** Steps a cell: what the distances are counted in, so that they are whole numbers and need no sorting */
const FINE = 8

function orderOf(world: World, spread: Spread): Order {
	let known = orders.get(world)
	if (!known) orders.set(world, (known = new Map()))
	const had = known.get(spread.id)
	if (had) return had
	const { terrain } = world
	const { heights, vertsX } = terrain
	// (no cell is easier than a third: it cannot get farther than this)
	const far = Math.ceil(spread.reach * 2.9) + 2
	const xs = spread.from.map(({ x }) => Math.floor(x))
	const zs = spread.from.map(({ z }) => Math.floor(z))
	const x0 = Math.max(0, Math.min(...xs) - far)
	const z0 = Math.max(0, Math.min(...zs) - far)
	const width = Math.min(terrain.width, Math.max(...xs) + far + 1) - x0
	const depth = Math.min(terrain.depth, Math.max(...zs) + far + 1) - z0
	const most = Math.ceil(spread.reach * FINE)
	const at = new Float32Array(Math.max(width * depth, 0)).fill(Infinity)
	const hard = new Float32Array(at.length)
	const heightOf = (x: number, z: number) => heights[z * vertsX + x]
	// what is to be looked at, in a bucket for each distance: the nearest comes first without a heap
	const buckets: (number[] | undefined)[] = []
	const reach = (i: number, distance: number) => {
		if (distance > most || distance >= at[i]) return
		at[i] = distance
		;(buckets[distance] ??= []).push(i)
	}
	for (const [n, x] of xs.entries()) if (x >= x0 && x < x0 + width && zs[n] >= z0 && zs[n] < z0 + depth) reach((zs[n] - z0) * width + x - x0, 0)
	const cells: number[] = []
	const along: number[] = []
	const taken = new Uint8Array(at.length)
	for (let distance = 0; distance <= most; distance++) {
		const bucket = buckets[distance]
		if (!bucket) continue
		for (const i of bucket) {
			if (taken[i]) continue
			taken[i] = 1
			const x = i % width
			const z = (i - x) / width
			cells.push((z + z0) * terrain.width + x + x0)
			along.push(distance / FINE)
			const here = heightOf(x + x0, z + z0)
			for (let dz = -1; dz <= 1; dz++)
				for (let dx = -1; dx <= 1; dx++) {
					const [nx, nz] = [x + dx, z + dz]
					if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= width || nz >= depth) continue
					const next = nz * width + nx
					if (taken[next]) continue
					// (a fire goes round water)
					hard[next] ||= spread.fire && terrain.water[(nz + z0) * terrain.width + nx + x0] ? Infinity : hardness(world, nx + x0, nz + z0)
					// (up or down a cliff it goes slowly: along its foot first)
					const steep = Math.min(Math.abs(heightOf(nx + x0, nz + z0) - here), 3)
					const step = hard[next] * (dx && dz ? 1.414 : 1) * (1 + (steep > 0.7 ? steep : 0))
					reach(next, distance + Math.max(1, Math.round(step * FINE)))
				}
		}
		buckets[distance] = undefined
	}
	for (let i = 0; i < at.length; i++) at[i] /= FINE
	const order: Order = { cells: Int32Array.from(cells), along: Float32Array.from(along), x0, z0, width, depth, at }
	known.set(spread.id, order)
	return order
}

/** The first place in an order that is farther than `far` */
function firstPast({ along }: Order, far: number): number {
	let [low, high] = [0, along.length]
	while (low < high) {
		const middle = (low + high) >> 1
		if (along[middle] <= far) low = middle + 1
		else high = middle
	}
	return low
}

// ---- what a cell is

/** The value of a cell, of everything that reaches it: as dead as the worst makes it, fed as long as one feeds it */
function valueOf(cell: number, across: number, spreads: readonly (readonly [Spread, Order])[]): number {
	const x = cell % across
	const z = (cell - x) / across
	let [dead, fed, burnt] = [0, 0, 0]
	for (const [spread, order] of spreads) {
		const [ix, iz] = [x - order.x0, z - order.z0]
		if (ix < 0 || iz < 0 || ix >= order.width || iz >= order.depth) continue
		const along = order.at[iz * order.width + ix]
		if (along > spread.grown) continue
		if (spread.fire) {
			if (along <= spread.reach) burnt = Math.max(burnt, Math.min((spread.grown - along) / RULE.fire, 1))
			continue
		}
		let much = Math.min((spread.grown - along) / RULE.front, 1)
		let feeds = 1
		if (spread.back !== undefined) {
			feeds = Math.min(Math.max((spread.back - along) / RULE.fades, 0), 1)
			// what was not dead yet lives again once nothing eats at it; what was stays as it is
			if (much < RULE.counts) much = Math.max(much * feeds, (much - 0.3) * 2.5, 0)
		}
		dead = Math.max(dead, much)
		if (much > 0) fed = Math.max(fed, feeds)
	}
	if (burnt > dead) return Math.round(burnt * 15) << 4 ? (Math.round(burnt * 15) << 4) | (burnt < 1 ? BURNS : BURNT) : 0
	const high = Math.round(dead * 15)
	return high ? (high << 4) | (Math.round(fed * 5) * 3) : 0
}

/** Works out the cells of a source between two distances again; those that changed are told */
function repaint(world: World, spread: Spread, spreads: readonly Spread[], from: number, to: number): void {
	const order = orderOf(world, spread)
	const across = world.terrain.width
	const reaching = spreads.map((each) => [each, orderOf(world, each)] as const)
	const now = world.terrain.cells[WITHERING]
	const changed = new Map<number, number[]>()
	const died: number[] = []
	for (let i = firstPast(order, from), end = firstPast(order, to); i < end; i++) {
		const cell = order.cells[i]
		const value = valueOf(cell, across, reaching)
		const was = now?.[cell] ?? 0
		if (was === value) continue
		if (witheredOf(was) < RULE.counts && witheredOf(value) >= RULE.counts) died.push(cell)
		const same = changed.get(value)
		if (same) same.push(cell)
		else changed.set(value, [cell])
	}
	for (const [value, cells] of changed) world.setCells(WITHERING, cells, value)
	layBeasts(world, died)
}

/** What did not run lies where it died: here and there a beast, or the bones of one, in the open and out of the water */
const BEASTS = [
	{ model: 'harrowfell/dead_ox.glb', lies: {} },
	{ model: 'harrowfell/deer.glb', lies: { roll: 1.5, y: 0.2, tint: [0.55, 0.5, 0.48] } },
	{ model: 'harrowfell/bones_1.glb', lies: {} },
	{ model: 'harrowfell/sheep.glb', lies: { roll: 1.45, y: 0.22, tint: [0.5, 0.47, 0.46] } },
	{ model: 'harrowfell/bones_2.glb', lies: {} }
] as const
const BEAST_IDS = 1_300_000_000
function layBeasts(world: World, died: readonly number[]): void {
	const { terrain } = world
	const { width, blocked, water } = terrain
	const free = (cell: number) => !blocked[cell] && !water[cell]
	const put = died.flatMap((cell): MapDoodad[] => {
		const x = cell % width
		const z = (cell - x) / width
		if (chance(x + 9000, z) > RULE.beasts || ![0, -1, 1, -width, width].every((off) => free(cell + off))) return []
		const { model, lies } = BEASTS[Math.floor(chance(x, z + 9000) * BEASTS.length)]
		const id = BEAST_IDS + cell
		return world.map.doodads.some((doodad) => doodad.id === id)
			? []
			: [{ id, model, x: x + 0.5, z: z + 0.5, yaw: chance(x + 9000, z + 9000) * 6.28, scale: [1, 1, 1], ...(lies as Partial<MapDoodad>) }]
	})
	if (put.length) changeScenery(world, { put })
}

// ---- what a mission says

const isEntity = (from: Withers['from']): from is Entity => typeof from === 'object' && 'def' in from
const isList = (from: Withers['from']): from is readonly Vec2[] => Array.isArray(from)

function placesOf(world: World, from: Withers['from']): Vec2[] {
	if (typeof from !== 'string') {
		if (isEntity(from)) return [{ x: from.pos.x, z: from.pos.z }]
		return (isList(from) ? from : [from]).map(({ x, z }) => ({ x, z }))
	}
	const point = world.map.points.find(({ name }) => name === from)
	if (point) return [{ x: point.x, z: point.z }]
	const path = world.map.path(from)
	return Array.from({ length: Math.floor(path.length / 2) + 1 }, (_, i) => {
		const { x, z } = path.at(i * 2)
		return { x, z }
	})
}

/** Land begins to die (see above). One that is there under the same name is left as it is */
export const wither = (world: World, what: Withers): void => spreadFrom(world, what)

/** Land begins to burn (see above): `reach`, `speed`, `grown` and `passes` as of what withers. Put out by `starve` */
export const burnLand = (world: World, what: Withers): void => spreadFrom(world, what, true)

/** As far as one goes at most: a fire until its last line has burnt out */
const farthest = ({ reach, fire }: Spread): number => (fire ? reach + RULE.fire : reach)

function spreadFrom(world: World, { id, from, reach, speed = 0.25, grown = 0, passes }: Withers, fire?: true): void {
	const state = world.state(withering)
	if (state.spreads.some((spread) => spread.id === id)) return
	const spread: Spread = {
		id,
		from: placesOf(world, from),
		reach,
		speed,
		grown: Math.min(grown, reach),
		clock: 0,
		...(fire && { fire }),
		...(isEntity(from) && { entity: from.id })
	}
	if (passes?.length) {
		const order = orderOf(world, spread)
		let last = 0
		spread.passes = passes.map(({ place, at }) => {
			const [{ x, z }] = placesOf(world, place)
			const along = order.at[(Math.floor(z) - order.z0) * order.width + Math.floor(x) - order.x0]
			// (it is there when half of what is there is dead)
			last = Math.max(last, along + (fire ? RULE.fire : RULE.front) / 2)
			if (!(last <= reach))
				throw new Error(`The Withering "${id}" goes ${reach} cells: it never comes to ${typeof place === 'string' ? `"${place}"` : `${x}, ${z}`}`)
			return { along: last, at }
		})
	}
	const spreads = [...state.spreads, spread]
	world.setState(withering, { ...state, spreads })
	if (spread.grown > 0) repaint(world, spread, spreads, -1, spread.grown)
}

/** How fast all of it goes, 1 as it is made; and whether it comes out of the Dreadmarrow's buildings by itself */
export function setWithering(world: World, { pace, buildings }: { pace?: number; buildings?: boolean }): void {
	const state = world.state(withering)
	world.setState(withering, { ...state, pace: pace ?? state.pace, buildings: buildings ?? state.buildings })
}

/** One of it, at once as far as this from where it comes */
export function growWithering(world: World, id: string, grown: number): void {
	const state = world.state(withering)
	const spreads = state.spreads.map((spread) =>
		spread.id === id ? { ...spread, grown: Math.min(Math.max(grown, spread.grown), farthest(spread)) } : spread
	)
	const spread = spreads.find((each) => each.id === id)
	if (!spread) throw new Error(`Nothing withers by the name "${id}"`)
	world.setState(withering, { ...state, spreads })
	repaint(world, spread, spreads, -1, spread.grown)
}

/** What fed it is gone: it stops, draws in to where it came from and leaves a scar */
export function starve(world: World, id: string): void {
	const state = world.state(withering)
	const spreads = state.spreads.map((spread) =>
		spread.id !== id || spread.back !== undefined
			? spread
			: spread.fire
				? { ...spread, reach: Math.min(spread.reach, spread.grown) }
				: { ...spread, back: spread.grown + RULE.fades }
	)
	world.setState(withering, { ...state, spreads })
}

function cellAt({ terrain }: World, { x, z }: Vec2): number {
	if (!(x >= 0 && z >= 0 && x < terrain.width && z < terrain.depth)) return 0
	return terrain.cells[WITHERING]?.[Math.floor(z) * terrain.width + Math.floor(x)] ?? 0
}

/** How dead the land is at a place, 0 to 1: one look into the map's cells. Land that burnt is not */
export const witheringAt = (world: World, place: Vec2): number => witheredOf(cellAt(world, place))

/** How burnt the land is at a place, 0 to 1 (`burnLand`); and whether the fire is there now */
export function burntAt(world: World, place: Vec2): number {
	const value = cellAt(world, place)
	return byFire(value) ? deadOf(value) : 0
}
export const alightAt = (world: World, place: Vec2): boolean => (cellAt(world, place) & 15) === BURNS

/** The part of an area that is dead, 0 to 1 */
export function witheredPart(world: World, area: AreaShape): number {
	const cells = cellsIn(world.terrain, area)
	const values = world.terrain.cells[WITHERING]
	if (!cells.length || !values) return 0
	return cells.filter((cell) => witheredOf(values[cell]) >= RULE.counts).length / cells.length
}

/** What it is made of now, for a test and a developer's eye: each source, how far it has come, whether it is fed */
export const witheringSources = (world: World): { id: string; grown: number; reach: number; fed: boolean }[] =>
	world.state(withering).spreads.map(({ id, grown, reach, back }) => ({ id, grown, reach, fed: back === undefined }))

// ---- every half second

/** Where a front that is to be at places at times is now */
function goes({ passes, clock, grown, speed }: Spread, dt: number): number {
	const next = passes?.find(({ at }) => at > clock)
	if (!next) return grown + speed * dt
	// (it goes what is left of the way in what is left of the time: however it stands, it is there when it was said)
	return next.along > grown ? grown + ((next.along - grown) * dt) / (next.at - clock + dt) : grown
}

/** The Dreadmarrow's buildings that stand and feed nothing yet do from now on; where one is gone, it starves */
function lookAtBuildings(world: World): void {
	const { spreads, buildings } = world.state(withering)
	for (const { id, entity, back } of spreads) if (entity !== undefined && back === undefined && !world.entities.get(entity)?.alive) starve(world, id)
	if (!buildings) return
	const known = new Set(spreads.map(({ id }) => id))
	for (const one of world.entities.values()) {
		if (!one.isBuilding || !one.alive || !one.operational || one.def.race !== 'dreadmarrow') continue
		const id = `building ${one.id}`
		if (known.has(id)) continue
		const { feeds } = RULE
		const how = one.def.id === 'gravefurnace' ? feeds.gravefurnace : one.def.tags?.includes('hall') ? feeds.hall : feeds.building
		wither(world, { id, from: one, ...how, grown: world.time < RULE.always ? how.reach : 0 })
	}
}

function affect(world: World): void {
	if (!world.terrain.cells[WITHERING]) return
	for (const one of world.units.values()) {
		if (!one.alive || one.def.race === 'dreadmarrow') continue
		const on = !one.def.flying && witheringAt(world, one.pos) >= RULE.counts
		const has = one.buffs.some(({ id }) => id === witheredBuff.id)
		if (on && !has) applyBuff(world, one, witheredBuff.id)
		else if (!on && has) removeBuff(world, one, witheredBuff.id)
	}
}

const system = {
	name: 'oathbone.withering',
	phase: 'cleanup' as const,
	every: RULE.step * 30,
	update(world: World) {
		lookAtBuildings(world)
		const state = world.state(withering)
		const was = state.spreads
		if (!was.length) return
		const dt = RULE.step
		const spreads = was.map((spread): Spread => {
			if (spread.back !== undefined) {
				if (spread.back <= 0) return spread
				return { ...spread, back: Math.max(0, spread.back - Math.max(RULE.drawsIn.speed, spread.grown / RULE.drawsIn.seconds) * dt) }
			}
			const pace = spread.fire ? 1 : state.pace
			if (!pace) return spread
			const clock = spread.clock + dt * pace
			if (spread.lasts !== undefined && clock > spread.lasts) return { ...spread, clock, back: spread.grown + RULE.fades }
			return { ...spread, clock, grown: Math.min(goes({ ...spread, clock }, dt * pace), farthest(spread)) }
		})
		world.setState(withering, { ...state, spreads })
		for (const [i, spread] of spreads.entries()) {
			const old = was[i]
			if (spread.back !== undefined && spread.back !== old.back)
				repaint(world, spread, spreads, spread.back - 0.01, spread.back <= 0 ? Infinity : (old.back ?? Infinity))
			else if (spread.grown > old.grown) repaint(world, spread, spreads, old.grown - RULE.front - 0.01, spread.grown)
		}
		affect(world)
	}
}

/** Where several of the dead got up together the land dies too, a small patch, for a while */
function rose(world: World, { x, z }: Vec2): void {
	const { graves } = RULE
	const state = world.state(withering)
	const lately = [...state.graves.filter(({ at }) => at > world.time - graves.remembered), { x, z, at: world.time }]
	const near = lately.filter((grave) => (grave.x - x) ** 2 + (grave.z - z) ** 2 <= graves.within ** 2)
	const patches = state.spreads.filter(({ id }) => id.startsWith('graves '))
	if (near.length < graves.rise || patches.length >= graves.most || witheringAt(world, { x, z }) >= RULE.counts) {
		world.setState(withering, { ...state, graves: lately })
		return
	}
	const patch: Spread = {
		id: `graves ${patches.length + 1}`,
		from: [{ x, z }],
		reach: graves.reach,
		speed: graves.speed,
		grown: 0,
		clock: 0,
		lasts: graves.lasts
	}
	world.setState(withering, { ...state, graves: lately.filter((grave) => !near.includes(grave)), spreads: [...state.spreads, patch] })
}

export const witheringPack: GamePack = {
	id: 'oathbone.withering',
	components: [withering],
	systems: [system],
	hooks: [
		defineHook({
			hook: withers,
			id: 'oathbone.withers',
			run: (world, event) => void (event.much = Math.max(event.much, witheringAt(world, event)))
		})
	],
	listeners: [defineListener({ event: unburiedRose, id: 'oathbone.graves', run: (world, { x, z }) => rose(world, { x, z }) })]
}
