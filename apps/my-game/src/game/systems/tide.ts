import {
	type AreaShape,
	areaShapeOf,
	cellsIn,
	defineCellLayer,
	defineComponent,
	defineEvent,
	defineHook,
	defineListener,
	type Entity,
	type GamePack,
	applyBuff,
	type BuffDef,
	hasBuff,
	inShape,
	type PlayerId,
	terrainPatch,
	type World
} from '@v12-engine/engine'
import { LAYER, MSG, UNIT } from '../../ids'
import { tideAsked } from '../units/heroes'
import { holdsTheSea } from './dykes'
import { killAs } from './hows'
import { spare, writeName } from './ledger'

/** Stranded on the shoal by Flood-Call: rooted until the water goes */
export const tideBuffs: BuffDef[] = [
	{ id: 'stranded', name: 'Stranded', description: 'Cut off by the tide: he cannot move until it goes', harmful: true, root: true }
]

/*
 * The tide (`book-one.md` §5, §6): parts of the map the sea covers and leaves. A tide region is a region of the map by
 * name, of one of two kinds: `flats`, dry ground the sea comes over at high water (I.2's lower half, I.7's valley); or
 * `shoal`, water that the sea leaves as bare rock at low water (I.1's Spire). The water is the map's own (the ground's
 * water layer, changed with `world.reshapeGround`: drawn by the client, walked round by units and sailed by boats as the
 * map's is), and the cell layer `flooded` says which cells the tide has (1 the sea over land, 2 rock out of the sea).
 *
 * As the sea comes over the flats it goes no farther than it can reach from the sea: what dykes enclose stays dry (a
 * flood fill from the sea's edge, `wallCells`). Units on the cells it takes are pushed to the nearest dry ground (nobody
 * drowns in Book I); buildings on them are ruined (`ruinedByTide`), but the sea's own works (the dyke, its sluices, the
 * quay). A mission sets a schedule (`scheduleTide`: every so many seconds the sea comes in for so long), or turns a region
 * itself (`setTide`). Anneth's and Sera's abilities ask it things (`tideAsked`): Read the Tide shows where the water will
 * stand in thirty seconds; Ebb drains a stretch for ten; Flood-Call floods one; the Pump drains the ring round Sera;
 * Survey shows the next ground the Ebb will give.
 *
 * Book II (`book-two.md` §5 "Flood-Call's two outcomes", II.4): where a mission says (`setFloodCall`), Flood-Call brings
 * the tide early over two regions of the map instead: the foes on the first's cells (the surf) drown, and are written;
 * those on the second's (the shoal) are stranded, rooted where they stand until the water goes, and spared
 */

/** The cell layer of the tide: 1 where the sea is over land, 2 where rock stands out of the sea. Slow going in it */
export const floodedLayer = defineCellLayer({
	id: LAYER.flooded,
	name: 'Tide',
	description: 'Where the tide is: the sea over the flats, or rock out of the sea',
	color: [0.3, 0.5, 0.8],
	values: [
		{ value: 1, name: 'Sea over land', color: [0.3, 0.5, 0.8] },
		{ value: 2, name: 'Rock out of the sea', color: [0.45, 0.42, 0.4] }
	],
	speed: 0.6
})
/** The reeds of the river's banks and the Reclaimed: they hide who stands in them (`concealmentPack`, I.6, I.8) */
export const reedsLayer = defineCellLayer({
	id: LAYER.reeds,
	name: 'Reeds',
	description: 'Tall reeds: who stands in them is seen only from close by, or from inside them',
	color: [0.55, 0.5, 0.3],
	speed: 0.85
})

export const SEA_OVER_LAND = 1
export const BARE_ROCK = 2

/** What the ground's water layer holds: nothing, water waded through, water nothing on foot crosses */
const DRY = 0
const SHALLOW = 1

/** A region of the tide as the world keeps it */
export interface TideRegion {
	kind: 'flats' | 'shoal'
	/** Whether the sea is in: over the flats, over the shoal */
	high: boolean
	/** Its cells, by index into the ground's layers */
	cells: number[]
	/** A shoal's water as the map has it, cell by cell, put back as the sea comes in */
	sea?: number[]
}

/** The schedule a mission sets: the sea in for `flood` seconds every `period`, over the regions it names */
export interface TideSchedule {
	period: number
	flood: number
	regions: string[]
	/** When it next turns, in the world's seconds */
	next: number
	/** Whether the sea is in now */
	high: boolean
	/** How many times it has come in */
	tides: number
}

/** A stretch held for a while by an ability: drained (Ebb, Pump) or flooded (Flood-Call), the water it had put back after */
export interface TideHold {
	cells: number[]
	water: number[]
	/** The tide's layer as it was, cell by cell */
	flooded: number[]
	until: number
	how: 'ebb' | 'pump' | 'flood'
}

export interface TideState {
	regions: Record<string, TideRegion>
	schedule?: TideSchedule
	holds: TideHold[]
	/** The regions the Ebb will give up for good, in its order (`retreatTide`), and how many it has */
	retreat: string[]
	retreated: number
	/** The height of the sea's surface over the flats */
	seaLevel: number
	/** Flood-Call's two outcomes, where a mission asks for them: the regions where foes drown and where they are stranded */
	floodCall?: FloodCall
}

/** Flood-Call over the surf and the shoal (II.4): the regions, and how long the water stands */
export interface FloodCall {
	drown: string
	strand: string
	seconds: number
}

/** The tide of the world */
export const tide = defineComponent<TideState>({ id: 'warden.tide', default: () => ({ regions: {}, holds: [], retreat: [], retreated: 0, seaLevel: 0.35 }) })

/** Flood-Call over the surf and the shoal: how many drowned and how many were stranded */
export const floodCalled = defineEvent<{ drowned: number; stranded: number }>({ id: 'warden.floodCalled', replicate: 'everyone' })

/** A region of the tide turned: the sea in or out. `cells` are those the sea took or gave back */
export const tideChanged = defineEvent<{ region: string; high: boolean; cells: number[] }>({ id: 'warden.tideChanged', replicate: 'everyone' })

/** Where the water will stand: shapes for a player's screen for a while (Read the Tide, Survey) */
export const tidePreview = defineEvent<{ player: PlayerId; shapes: AreaShape[]; seconds: number; how: 'read' | 'survey' }>({ id: 'warden.tidePreview', replicate: (event, view) => view.player === event.player })

/** What was ruined by the sea, said for the mission and the screen */
export const ruinedByTide = defineEvent<{ entity: number; type: string; owner: PlayerId }>({ id: 'warden.ruinedByTide', replicate: 'everyone' })

/** The sea's own works: they stand in it */
const SEA_WORKS = new Set<string>([UNIT.dyke, UNIT.sluice, UNIT.quay, UNIT.poleBridge])

// ---- the regions

/**
 * Makes a region of the map a region of the tide, with the sea in or out as the map is drawn: the flats dry, a shoal
 * under water. Once, as the mission starts
 */
export function addTideRegion(world: World, name: string, kind: TideRegion['kind']): boolean {
	const shape = areaShapeOf({ region: name }, world.map.regions)
	if (!shape) return false
	const cells = cellsIn(world.terrain, shape)
	const state = world.state(tide)
	const region: TideRegion = { kind, high: kind === 'shoal', cells, ...(kind === 'shoal' && { sea: cells.map((cell) => world.terrain.water[cell]) }) }
	world.setState(tide, { ...state, regions: { ...state.regions, [name]: region } })
	return true
}

/** A region of the tide, as it stands */
export const tideRegion = (world: World, name: string): TideRegion | undefined => world.state(tide).regions[name]

/** The cells of the map that hold the sea out: each dyke's, each shut sluice's */
export function wallCells(world: World): Set<number> {
	const walls = new Set<number>()
	const { width } = world.terrain
	for (const entity of world.units.values()) {
		if (!holdsTheSea(entity)) continue
		walls.add(Math.floor(entity.pos.z) * width + Math.floor(entity.pos.x))
	}
	return walls
}

/**
 * The cells of the flats the sea reaches: from its edge (a cell of the region beside water that is not the region's,
 * or beside the map's edge) through the region's cells, never through a wall. What a closed dyke encloses is not reached
 */
export function reachedBySea(world: World, cells: readonly number[], walls = wallCells(world)): number[] {
	const { width, depth, water } = world.terrain
	const inRegion = new Set(cells)
	const seen = new Set<number>()
	const queue: number[] = []
	const neighbours = (cell: number) => {
		const x = cell % width
		const z = Math.floor(cell / width)
		const out: number[] = []
		if (x > 0) out.push(cell - 1)
		if (x < width - 1) out.push(cell + 1)
		if (z > 0) out.push(cell - width)
		if (z < depth - 1) out.push(cell + width)
		return { out, edge: x === 0 || z === 0 || x === width - 1 || z === depth - 1 }
	}
	for (const cell of cells) {
		if (walls.has(cell)) continue
		const { out, edge } = neighbours(cell)
		if (edge || out.some((next) => !inRegion.has(next) && water[next] !== DRY)) {
			seen.add(cell)
			queue.push(cell)
		}
	}
	for (let i = 0; i < queue.length; i++) {
		for (const next of neighbours(queue[i]).out) {
			if (seen.has(next) || !inRegion.has(next) || walls.has(next)) continue
			seen.add(next)
			queue.push(next)
		}
	}
	return cells.filter((cell) => seen.has(cell))
}

/** Changes the water of cells, as the ground: drawn, walked and sailed by as it is now. The surface `level` over new water */
function setWater(world: World, cells: readonly number[], water: (cell: number, i: number) => number, level: number): number[] {
	if (!cells.length) return []
	const { width, vertsX } = world.terrain
	let x0 = Infinity
	let z0 = Infinity
	let x1 = -1
	let z1 = -1
	const changed: number[] = []
	const values: number[] = []
	cells.forEach((cell, i) => {
		const value = water(cell, i)
		if (world.terrain.water[cell] === value) return
		changed.push(cell)
		values.push(value)
		const x = cell % width
		const z = Math.floor(cell / width)
		x0 = Math.min(x0, x)
		z0 = Math.min(z0, z)
		x1 = Math.max(x1, x)
		z1 = Math.max(z1, z)
	})
	if (!changed.length) return []
	const rect = { x: x0, z: z0, width: x1 - x0 + 1, depth: z1 - z0 + 1 }
	const patch = terrainPatch(world.terrain, rect)
	const verts = rect.width + 1
	changed.forEach((cell, i) => {
		const cx = (cell % width) - x0
		const cz = Math.floor(cell / width) - z0
		patch.water[cz * rect.width + cx] = values[i]
		if (values[i] === DRY) return
		// the surface over the cell's four corners: the sea's, or the ground's own a little under where it stands higher
		for (const [dx, dz] of [
			[0, 0],
			[1, 0],
			[0, 1],
			[1, 1]
		]) {
			const v = (cz + dz) * verts + cx + dx
			const ground = world.terrain.heights[(z0 + cz + dz) * vertsX + x0 + cx + dx]
			patch.waterHeights[v] = Math.max(patch.waterHeights[v], level, ground + 0.05)
		}
	})
	// the patch carries the layers of cells as they were: they are set apart, after (`setCells`)
	delete patch.cells
	world.reshapeGround(patch)
	return changed
}

/**
 * Floods cells or drains them where they stand, pushing nobody off (a dungeon's rising water, I.4): the water each is
 * to have (0 dry, 1 waded, 2 deep), and the tide's layer with it. The cells it changed
 */
export function floodCells(world: World, cells: readonly number[], depth: 0 | 1 | 2): number[] {
	const changed = setWater(world, cells, () => depth, world.state(tide).seaLevel)
	world.setCells(LAYER.flooded, cells, depth === 0 ? 0 : SEA_OVER_LAND)
	return changed
}

/** Whether a unit goes on the ground, where the sea pushes it */
const onFoot = (entity: Entity) => entity.alive && entity.def.kind === 'unit' && !entity.def.naval && !entity.def.flying && !entity.hidden

/** The nearest cell to one that is dry and not the tide's, a ring at a time, out to `far` */
export function nearestDryCell(world: World, cell: number, far = 48): number | undefined {
	const { width, depth, water } = world.terrain
	const flooded = world.terrain.cells[LAYER.flooded]
	const cx = cell % width
	const cz = Math.floor(cell / width)
	for (let r = 1; r <= far; r++) {
		let best: number | undefined
		let bestD = Infinity
		for (let dz = -r; dz <= r; dz++) {
			for (let dx = -r; dx <= r; dx++) {
				if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
				const x = cx + dx
				const z = cz + dz
				if (x < 0 || z < 0 || x >= width || z >= depth) continue
				const at = z * width + x
				if (water[at] !== DRY || flooded?.[at] === SEA_OVER_LAND || world.terrain.blocked[at]) continue
				const d = dx * dx + dz * dz
				if (d < bestD) {
					bestD = d
					best = at
				}
			}
		}
		if (best !== undefined) return best
	}
	return undefined
}

/** What stands on cells the sea just took: units pushed to dry ground, buildings ruined (the sea's own works stand) */
function clearForSea(world: World, cells: readonly number[]): void {
	const taken = new Set(cells)
	const { width } = world.terrain
	const cellOf = (x: number, z: number) => Math.floor(z) * width + Math.floor(x)
	for (const entity of [...world.units.values()]) {
		if (!entity.alive) continue
		if (onFoot(entity)) {
			// stranded on the shoal by Flood-Call: rooted where the water found him
			if (hasBuff(entity, 'stranded')) continue
			const cell = cellOf(entity.pos.x, entity.pos.z)
			if (!taken.has(cell)) continue
			const dry = nearestDryCell(world, cell)
			if (dry !== undefined) world.place(entity, { x: (dry % width) + 0.5, z: Math.floor(dry / width) + 0.5 })
		} else if (entity.def.kind === 'building' && !SEA_WORKS.has(entity.def.id)) {
			const fp = entity.def.footprint ?? { w: 1, d: 1 }
			const x0 = Math.round(entity.pos.x - fp.w / 2)
			const z0 = Math.round(entity.pos.z - fp.d / 2)
			let wet = false
			for (let z = z0; z < z0 + fp.d && !wet; z++) for (let x = x0; x < x0 + fp.w && !wet; x++) wet = taken.has(z * width + x)
			if (!wet) continue
			world.events.emit(ruinedByTide, { entity: entity.id, type: entity.def.id, owner: entity.owner })
			world.message(entity.owner, MSG['warden.ruined'], 'info')
			world.kill(entity, undefined, false, 'ruined')
		}
	}
}

/**
 * Turns a region of the tide: the sea in (`high`) or out. Over the flats the sea goes as far as it reaches from the
 * sea; out of a shoal it leaves bare rock. Says `tideChanged` with the cells it changed
 */
export const setTide = (world: World, name: string, high: boolean): number[] => setTides(world, [name], high)

/**
 * Turns regions of the tide at once: the flats among them flooded as one (a band far from the sea is reached through
 * the band before it), the shoals each. Says `tideChanged` for each region, with its cells that changed
 */
export function setTides(world: World, names: readonly string[], high: boolean): number[] {
	const state = world.state(tide)
	const flats = names.filter((name) => state.regions[name]?.kind === 'flats')
	const shoals = names.filter((name) => state.regions[name]?.kind === 'shoal')
	const changedBy = new Map<string, number[]>()
	if (flats.length) {
		const cells = flats.flatMap((name) => state.regions[name].cells)
		let changed: number[]
		if (high) {
			const reached = reachedBySea(world, cells)
			changed = setWater(world, reached, () => SHALLOW, state.seaLevel)
			world.setCells(LAYER.flooded, reached, SEA_OVER_LAND)
			clearForSea(world, reached)
		} else {
			const wet = cells.filter((cell) => world.terrain.cells[LAYER.flooded]?.[cell] === SEA_OVER_LAND)
			changed = setWater(world, wet, () => DRY, state.seaLevel)
			world.setCells(LAYER.flooded, wet, 0)
		}
		const done = new Set(changed)
		for (const name of flats)
			changedBy.set(
				name,
				state.regions[name].cells.filter((cell) => done.has(cell))
			)
	}
	for (const name of shoals) {
		const region = state.regions[name]
		const sea = region.sea ?? []
		const index = new Map(region.cells.map((cell, i) => [cell, i]))
		const wet = region.cells.filter((_, i) => sea[i] !== DRY)
		changedBy.set(
			name,
			setWater(world, wet, (cell) => (high ? sea[index.get(cell)!] : DRY), state.seaLevel)
		)
		world.setCells(LAYER.flooded, wet, high ? 0 : BARE_ROCK)
	}
	const after = world.state(tide)
	const regions = { ...after.regions }
	for (const name of [...flats, ...shoals]) regions[name] = { ...regions[name], high }
	world.setState(tide, { ...after, regions })
	for (const [region, cells] of changedBy) world.events.emit(tideChanged, { region, high, cells })
	return [...changedBy.values()].flat()
}

/**
 * The sea on a schedule: in for `flood` seconds every `period`, over the regions named (the flats), the first time
 * after `first` seconds (a period when left out), its surface at `seaLevel` over the flats where it says
 */
export function scheduleTide(
	world: World,
	{ period, flood, regions, first = period, seaLevel }: { period: number; flood: number; regions: string[]; first?: number; seaLevel?: number }
): void {
	const state = world.state(tide)
	world.setState(tide, {
		...state,
		schedule: { period, flood, regions, next: world.time + first, high: false, tides: 0 },
		...(seaLevel !== undefined && { seaLevel })
	})
}

/** The seconds until the scheduled sea next turns, and whether it comes in or goes out then */
export function nextTide(world: World): { in: number; high: boolean } | undefined {
	const { schedule } = world.state(tide)
	return schedule && { in: Math.max(0, schedule.next - world.time), high: !schedule.high }
}

/** The Ebb gives up the next region of its order for good: the sea comes over it no more */
export function retreatTide(world: World): string | undefined {
	const state = world.state(tide)
	const name = state.retreat[state.retreated]
	if (!name) return undefined
	if (state.regions[name]?.high) setTide(world, name, false)
	const after = world.state(tide)
	world.setState(tide, {
		...after,
		retreated: after.retreated + 1,
		schedule: after.schedule && { ...after.schedule, regions: after.schedule.regions.filter((each) => each !== name) }
	})
	return name
}

/** The regions the Ebb will give up, in its order (Survey shows the next) */
export function setRetreat(world: World, regions: string[]): void {
	world.setState(tide, { ...world.state(tide), retreat: regions, retreated: 0 })
}

// ---- what the abilities ask

/** The cells in a circle */
const circleCells = (world: World, x: number, z: number, radius: number) => cellsIn(world.terrain, { kind: 'circle', x, z, radius })

/** A stretch held drained or flooded for a while, its water put back as its time is up */
function hold(world: World, cells: number[], how: TideHold['how'], seconds: number): void {
	const before = cells.map((cell) => world.terrain.water[cell])
	const flooded = cells.map((cell) => world.terrain.cells[LAYER.flooded]?.[cell] ?? 0)
	const state = world.state(tide)
	if (how === 'flood') {
		const dry = cells.filter((cell) => world.terrain.water[cell] === DRY)
		setWater(world, dry, () => SHALLOW, state.seaLevel)
		world.setCells(LAYER.flooded, dry, SEA_OVER_LAND)
		clearForSea(world, dry)
	} else {
		const wet = cells.filter((cell) => world.terrain.water[cell] !== DRY)
		setWater(world, wet, () => DRY, state.seaLevel)
		world.setCells(LAYER.flooded, wet, 0)
	}
	const after = world.state(tide)
	world.setState(tide, { ...after, holds: [...after.holds, { cells, water: before, flooded, until: world.time + seconds, how }] })
}

/** The regions that will be otherwise in `seconds` than they are now, by the schedule: their shapes */
function changingWithin(world: World, seconds: number): AreaShape[] {
	const { schedule } = world.state(tide)
	if (!schedule || schedule.next - world.time > seconds) return []
	return schedule.regions.flatMap((name) => {
		const shape = areaShapeOf({ region: name }, world.map.regions)
		return shape ? [shape] : []
	})
}

/** Anneth's and Sera's abilities, answered */
const tideAnswers = defineListener({
	id: 'warden.tideAnswers',
	event: tideAsked,
	run(world, { how, player, x, z, radius, seconds }) {
		if (how === 'read') world.events.emit(tidePreview, { player, shapes: changingWithin(world, 30), seconds, how })
		else if (how === 'survey') {
			const state = world.state(tide)
			const next = state.retreat[state.retreated]
			const shape = next && areaShapeOf({ region: next }, world.map.regions)
			world.events.emit(tidePreview, { player, shapes: shape ? [shape] : [], seconds, how })
		} else if (how === 'flood' && world.state(tide).floodCall) floodCallOver(world, player, world.state(tide).floodCall!)
		else hold(world, circleCells(world, x, z, radius), how, seconds)
	}
})

/** Flood-Call's two outcomes over the surf and the shoal, for a mission that has them (II.4); none to put it back */
export function setFloodCall(world: World, floodCall: FloodCall | undefined): void {
	world.setState(tide, { ...world.state(tide), floodCall })
}

/** The tide early over the surf and the shoal: the foes in the surf drowned and written, on the shoal stranded and spared */
export function floodCallOver(world: World, player: PlayerId, { drown, strand, seconds }: FloodCall): { drowned: number; stranded: number } {
	const shapeOf = (name: string) => areaShapeOf({ region: name }, world.map.regions)
	const [surf, shoal] = [shapeOf(drown), shapeOf(strand)]
	const cells = [...(surf ? cellsIn(world.terrain, surf) : []), ...(shoal ? cellsIn(world.terrain, shoal) : [])]
	let drowned = 0
	let stranded = 0
	for (const entity of [...world.units.values()]) {
		if (!onFoot(entity) || !world.areEnemies(player, entity.owner)) continue
		if (surf && inShape(surf, entity.pos)) {
			writeName(world, entity)
			killAs(world, entity, 'drowned', 'drowned')
			drowned++
		} else if (shoal && inShape(shoal, entity.pos)) {
			applyBuff(world, entity, 'stranded', seconds)
			spare(world, entity, 'held')
			stranded++
		}
	}
	hold(world, cells, 'flood', seconds)
	world.events.emit(floodCalled, { drowned, stranded })
	return { drowned, stranded }
}

/** The tide's clock: the schedule turned, the holds put back as their time is up */
const tideSystem = {
	name: 'warden.tide',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		const state = world.state(tide)
		if (state.holds.length) {
			const due = state.holds.filter((each) => each.until <= world.time)
			if (due.length) {
				world.setState(tide, { ...state, holds: state.holds.filter((each) => each.until > world.time) })
				for (const each of due) {
					// the water as it was, and the tide's layer: a drained stretch the sea comes back over pushes off who stood on it
					setWater(world, each.cells, (_cell, i) => each.water[i], state.seaLevel)
					for (const value of [0, SEA_OVER_LAND, BARE_ROCK])
						world.setCells(
							LAYER.flooded,
							each.cells.filter((_, i) => each.flooded[i] === value),
							value
						)
					if (each.how !== 'flood')
						clearForSea(
							world,
							each.cells.filter((_, i) => each.water[i] !== DRY)
						)
				}
			}
		}
		const { schedule } = world.state(tide)
		if (!schedule || world.time < schedule.next) return
		const high = !schedule.high
		world.setState(tide, {
			...world.state(tide),
			schedule: {
				...schedule,
				high,
				tides: schedule.tides + (high ? 1 : 0),
				next: schedule.next + (high ? schedule.flood : schedule.period - schedule.flood)
			}
		})
		setTides(world, schedule.regions, high)
	}
}

/** Nothing is gathered under the sea: the Spire's rubble at high water, a field the tide took */
const noGatheringUnderWater = defineHook({
	hook: 'canHarvest',
	id: 'warden.noGatheringUnderWater',
	run(world, event) {
		if (event.cancelled) return
		const { x, z } = event.source.pos
		const cell = Math.floor(z) * world.terrain.width + Math.floor(x)
		if (world.terrain.cells[LAYER.flooded]?.[cell] !== SEA_OVER_LAND) return
		event.cancelled = true
		event.reason = MSG['warden.underWater']
	}
})

/** The tide, as a pack of the rules */
export function withTide(): GamePack {
	return {
		id: 'warden.tide',
		components: [tide],
		events: [tideChanged, tidePreview, ruinedByTide, floodCalled],
		systems: [tideSystem],
		listeners: [tideAnswers],
		hooks: [noGatheringUnderWater]
	}
}
