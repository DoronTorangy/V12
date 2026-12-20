import { defineEvent, defineListener, type Entity, type GamePack, MAP_NEUTRAL, type PlayerId, terrainPatch, type World } from '@v12-engine/engine'
import { TILE, UNIT, type WardenTile } from '../../ids'
import { wallCells, reachedBySea, tide, tideChanged } from './tide'

/*
 * Terraform (`book-one.md` §6, `campaign.md` I.2): what the Aldaren alone know how to do. A Pump that stands within
 * three cells of water, inside a closed enclosure of dykes on the Reclaimed (the tide's flats), drains it: every twenty
 * seconds each cell of the enclosure steps one state, salt mud to salt crust to wet earth to field, the ground repainted
 * as it goes. Where a two-by-two of field is whole, a field stands on it, a node of Grain the Kinsmen gather from. The sea
 * coming over a field makes it salt mud again, and the field goes (a field flooded in winter is a season lost)
 */

/** The Reclaimed's states, in the order a Pump steps them */
export const DRAINING: readonly WardenTile[] = [TILE.saltMud, TILE.saltCrust, TILE.wetEarth, TILE.field]

/** Seconds a step takes */
export const DRAIN_STEP = 20
/** How near water a Pump must stand, in cells */
export const PUMP_REACH = 3

/** A field came up on the Reclaimed, or was lost to the sea */
export const fieldMade = defineEvent<{ field: number; x: number; z: number; owner: PlayerId }>({ id: 'warden.fieldMade', replicate: 'everyone' })
export const fieldLost = defineEvent<{ x: number; z: number }>({ id: 'warden.fieldLost', replicate: 'everyone' })

/** A tile's index in the ground's paint (0 is none) */
const paintOf = (world: World, tile: WardenTile) => world.registry.tileIds.indexOf(tile) + 1

/** The tile of a cell, by id */
export const tileAt = (world: World, cell: number): string | undefined => world.registry.tileIds[world.terrain.tiles[cell] - 1]

/** The cells of every flats region of the tide: the Reclaimed */
function reclaimed(world: World): Set<number> {
	const out = new Set<number>()
	for (const region of Object.values(world.state(tide).regions)) if (region.kind === 'flats') for (const cell of region.cells) out.add(cell)
	return out
}

/** The cells a footprint covers */
function footprintCells(world: World, entity: Entity): number[] {
	const { width } = world.terrain
	const fp = entity.def.footprint ?? { w: 1, d: 1 }
	const x0 = Math.round(entity.pos.x - fp.w / 2)
	const z0 = Math.round(entity.pos.z - fp.d / 2)
	const out: number[] = []
	for (let z = z0; z < z0 + fp.d; z++) for (let x = x0; x < x0 + fp.w; x++) out.push(z * width + x)
	return out
}

/** Whether a Pump stands near enough water to drain into it */
export function nearWater(world: World, pump: Entity): boolean {
	const { width, depth, water } = world.terrain
	for (const cell of footprintCells(world, pump)) {
		const cx = cell % width
		const cz = Math.floor(cell / width)
		for (let dz = -PUMP_REACH; dz <= PUMP_REACH; dz++)
			for (let dx = -PUMP_REACH; dx <= PUMP_REACH; dx++) {
				const x = cx + dx
				const z = cz + dz
				if (x >= 0 && z >= 0 && x < width && z < depth && water[z * width + x] !== 0) return true
			}
	}
	return false
}

/**
 * The enclosure a Pump stands in: the cells of the Reclaimed it reaches without crossing a dyke or going up onto dry
 * ground, if the sea reaches none of them (else it is no enclosure, and nothing). The Pump's own cells are in it
 */
export function enclosureOf(world: World, pump: Entity, walls = wallCells(world)): number[] {
	const land = reclaimed(world)
	const { width, depth } = world.terrain
	const start = footprintCells(world, pump).filter((cell) => land.has(cell))
	if (!start.length) return []
	const seen = new Set(start)
	const queue = [...start]
	for (let i = 0; i < queue.length; i++) {
		const cell = queue[i]
		const x = cell % width
		const z = Math.floor(cell / width)
		for (const next of [x > 0 ? cell - 1 : -1, x < width - 1 ? cell + 1 : -1, z > 0 ? cell - width : -1, z < depth - 1 ? cell + width : -1]) {
			if (next < 0 || seen.has(next) || walls.has(next)) continue
			// off the Reclaimed: dry ground holds the sea out as a dyke does
			if (!land.has(next)) continue
			seen.add(next)
			queue.push(next)
		}
	}
	const cells = [...seen]
	return reachedBySea(world, cells, walls).length ? [] : cells
}

/** Repaints cells of the ground with tiles, as the ground (drawn as it is now) */
export function paint(world: World, cells: readonly number[], tileOf: (cell: number) => WardenTile): void {
	if (!cells.length) return
	const { width } = world.terrain
	let [x0, z0, x1, z1] = [Infinity, Infinity, -1, -1]
	for (const cell of cells) {
		const x = cell % width
		const z = Math.floor(cell / width)
		x0 = Math.min(x0, x)
		z0 = Math.min(z0, z)
		x1 = Math.max(x1, x)
		z1 = Math.max(z1, z)
	}
	const rect = { x: x0, z: z0, width: x1 - x0 + 1, depth: z1 - z0 + 1 }
	const patch = terrainPatch(world.terrain, rect)
	for (const cell of cells) patch.tiles[(Math.floor(cell / width) - z0) * rect.width + (cell % width) - x0] = paintOf(world, tileOf(cell))
	delete patch.cells
	world.reshapeGround(patch)
}

/** The fields standing (a field is nobody's: whoever farms it) */
export const fieldsStanding = (world: World): Entity[] =>
	[...world.entities.values()].filter((entity) => entity.alive && entity.def.id === UNIT.field)

/** Where a two-by-two of field is whole and has no field on it yet, a field put down: Grain to gather */
function raiseFields(world: World, cells: readonly number[], owner: PlayerId): void {
	const { width } = world.terrain
	const isField = (cell: number) => tileAt(world, cell) === TILE.field
	const taken = new Set<number>()
	for (const field of fieldsStanding(world)) for (const cell of footprintCells(world, field)) taken.add(cell)
	for (const cell of [...cells].sort((a, b) => a - b)) {
		const x = cell % width
		if (x === width - 1) continue
		const block = [cell, cell + 1, cell + width, cell + width + 1]
		if (!block.every((each) => isField(each) && !taken.has(each) && cells.includes(each))) continue
		const at = { x: x + 1, z: Math.floor(cell / width) + 1 }
		const field = world.spawn(UNIT.field, owner, at)
		for (const each of block) taken.add(each)
		world.events.emit(fieldMade, { field: field.id, x: at.x, z: at.z, owner })
	}
}

/** One step of the drain for every Pump that drains: each enclosed cell a state on, fields raised where they are whole */
export function drainStep(world: World): void {
	const walls = wallCells(world)
	for (const pump of [...world.units.values()]) {
		if (!pump.alive || pump.def.id !== UNIT.pump || pump.owner === MAP_NEUTRAL || !nearWater(world, pump)) continue
		const enclosure = enclosureOf(world, pump, walls)
		if (!enclosure.length) continue
		const stepping = enclosure.filter((cell) => {
			const tile = tileAt(world, cell) as WardenTile | undefined
			return tile !== undefined && DRAINING.indexOf(tile) >= 0 && tile !== TILE.field
		})
		paint(world, stepping, (cell) => DRAINING[DRAINING.indexOf(tileAt(world, cell) as WardenTile) + 1])
		raiseFields(world, enclosure, MAP_NEUTRAL)
	}
}

/** The drain's clock */
const terraformSystem = {
	name: 'warden.terraform',
	phase: 'cleanup' as const,
	every: DRAIN_STEP * 30,
	// the first step a step's time in, not at once
	offset: DRAIN_STEP * 30 - 1,
	update: drainStep
}

/** The sea over the Reclaimed's drained ground: salt mud again, and a field on it gone */
const seaOverFields = defineListener({
	id: 'warden.seaOverFields',
	event: tideChanged,
	run(world, { high, cells }) {
		if (!high || !cells.length) return
		const wet = new Set(cells)
		const salted = cells.filter((cell) => {
			const tile = tileAt(world, cell) as WardenTile | undefined
			return tile !== undefined && tile !== TILE.saltMud && DRAINING.includes(tile)
		})
		paint(world, salted, () => TILE.saltMud)
		for (const field of fieldsStanding(world)) {
			if (!footprintCells(world, field).some((cell) => wet.has(cell))) continue
			world.events.emit(fieldLost, { x: field.pos.x, z: field.pos.z })
			world.kill(field, undefined, false, 'flooded')
		}
	}
})

/** Terraform, as a pack of the rules */
export function withTerraform(): GamePack {
	return { id: 'warden.terraform', events: [fieldMade, fieldLost], systems: [terraformSystem], listeners: [seaOverFields] }
}
