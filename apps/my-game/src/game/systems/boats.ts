import {
	type AbilityDef,
	areaShapeOf,
	cargo,
	defineComponent,
	defineEffect,
	defineEvent,
	defineHook,
	type EffectType,
	type Entity,
	type GamePack,
	inShape,
	type PlayerId,
	roomIn,
	unload,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { LAYER, UNIT } from '../../ids'
import { writeNames } from './ledger'
import { BARE_ROCK, nearestDryCell, tide } from './tide'

/*
 * Boats (`book-one.md` §5, §10 I.1): rowboats on the water, the engine's naval units, each carrying its people as a
 * count (`boat`: twenty from the ship, thirty at the most) and the heroes in its hold (the engine's cargo). A boat on
 * rock the tide has left (`BARE_ROCK`), or on ground with no water under it, is holed: it goes down, its people are in
 * the water where it was, and a boat beside them takes them up (thirty to a boat); those left in the water too long
 * drown, and are written. The Hearth-pot in a holed boat goes to a boat beside it, or into the sea. The storm pushes a
 * boat that is not rowing toward the nearest shoal (`drift`). A boat that comes into a landing region lets its people
 * out (`landed`), and its heroes on the shore beside it. Edrin swims for those in the water from the boat he is in
 * (`swim`, ten seconds, twenty taken up); a boat hands its people to one beside it (`transfer`)
 */

/** What a boat carries besides its hold: its people, as a count, and whether the Hearth-pot is in it */
export interface BoatLoad {
	people: number
	pot: boolean
}

/** A boat's people and the pot, sent to its owner and their allies */
export const boat = defineComponent<BoatLoad>({ id: 'warden.boat', replicate: 'allies',
	onSpawn: (entity) => {
		if (entity.def.id === UNIT.rowboat) entity.set(boat, { people: 0, pot: false })
	} })

/** People in the water where a boat went down, since when */
export interface InWater {
	x: number
	z: number
	count: number
	since: number
	owner: PlayerId
}

/** The boats of the world: who is in the water, who came ashore, who drowned, how the storm pushes */
export interface BoatsState {
	water: InWater[]
	landed: number
	drowned: number
	holed: number
	/** Taken up out of the water, by boats beside them and by Edrin */
	rescued: number
	/** How far the storm pushes a boat that is not rowing, every two seconds (0 for no storm) */
	drift: number
	/** The regions a boat lets its people out in */
	landings: string[]
	/** Seconds the people in the water hold on before they drown */
	holdOn: number
	/** Whether the pot went into the sea */
	potLost: boolean
}

export const boats = defineComponent<BoatsState>({ id: 'warden.boats', default: () => ({ water: [], landed: 0, drowned: 0, holed: 0, rescued: 0, drift: 0, landings: [], holdOn: 90, potLost: false }) })

/** The most people a boat takes */
export const BOAT_CAPACITY = 30
/** How near a boat must be to take people up from the water, or to be handed them */
export const TAKE_UP_REACH = 3.5
/** How many Edrin brings back from the water in a swim */
export const SWIM_SAVES = 20

export const boatHoled = defineEvent<{ boat: number; x: number; z: number; people: number }>({ id: 'warden.boatHoled', replicate: 'everyone' })
export const boatLanded = defineEvent<{ boat: number; region: string; people: number }>({ id: 'warden.boatLanded', replicate: 'everyone' })
export const takenUp = defineEvent<{ boat: number; count: number }>({ id: 'warden.takenUp', replicate: 'everyone' })
export const drowned = defineEvent<{ count: number; x: number; z: number }>({ id: 'warden.drowned', replicate: 'everyone' })
export const potLost = defineEvent<{ x: number; z: number }>({ id: 'warden.potLost', replicate: 'everyone' })

const stateOf = (world: World) => world.state(boats)
const change = (world: World, to: Partial<BoatsState>) => world.setState(boats, { ...stateOf(world), ...to })

/** The boats afloat */
export const afloat = (world: World): Entity[] => [...world.units.values()].filter((each) => each.alive && each.def.id === UNIT.rowboat)

/** A boat's load */
export const loadOf = (entity: Entity): BoatLoad => entity.get(boat) ?? { people: 0, pot: false }

/** Puts people (and the pot) in a boat */
export function loadBoat(entity: Entity, people: number, pot = false): void {
	entity.set(boat, { people, pot })
}

/** Sets how the boats go in a mission: the storm's drift, where they land, how long the people hold on in the water */
export function setBoats(world: World, settings: Partial<Pick<BoatsState, 'drift' | 'landings' | 'holdOn'>>): void {
	change(world, settings)
}

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)

/** The boats of a player near a point, the nearest first, with room for more */
function boatsNear(world: World, at: Vec2, owner: PlayerId, but?: Entity): Entity[] {
	return afloat(world)
		.filter((each) => each !== but && each.owner === owner && distance(each.pos, at) <= TAKE_UP_REACH + each.def.radius)
		.sort((a, b) => distance(a.pos, at) - distance(b.pos, at) || a.id - b.id)
}

/**
 * Whether a boat sits where no boat floats: any of the ground under its hull (its middle, and its sides as far as its
 * radius) is rock the tide left, or has no water. A boat cannot be put onto rock, so the storm pushes it up against it
 */
function aground(world: World, entity: Entity): boolean {
	const { width, depth } = world.terrain
	const r = entity.def.radius * 0.9
	for (const [dx, dz] of [
		[0, 0],
		[r, 0],
		[-r, 0],
		[0, r],
		[0, -r]
	]) {
		const x = Math.floor(entity.pos.x + dx)
		const z = Math.floor(entity.pos.z + dz)
		if (x < 0 || z < 0 || x >= width || z >= depth) continue
		const cell = z * width + x
		if (world.terrain.cells[LAYER.flooded]?.[cell] === BARE_ROCK) return true
		if (dx === 0 && dz === 0 && world.terrain.water[cell] === 0) return true
	}
	return false
}

/** A boat holed: its people in the water, its heroes to a boat beside it or the shore, the pot handed on or lost; it goes down */
export function hole(world: World, entity: Entity): void {
	const load = loadOf(entity)
	const at = { x: entity.pos.x, z: entity.pos.z }
	const state = stateOf(world)
	if (load.people > 0) change(world, { water: [...state.water, { ...at, count: load.people, since: world.time, owner: entity.owner }] })
	change(world, { holed: stateOf(world).holed + 1 })
	const beside = boatsNear(world, at, entity.owner, entity)
	if (load.pot) {
		const to = beside[0]
		if (to) to.set(boat, { ...loadOf(to), pot: true })
		else {
			change(world, { potLost: true })
			world.events.emit(potLost, at)
		}
	}
	// its heroes into a boat beside it, where there is room, else out of the water onto the nearest dry ground: never
	// down with it (what a boat holds goes down with it, as the engine has it)
	const hold = entity.get(cargo)
	for (const id of hold?.passengers ?? []) {
		const passenger = world.get(id)
		if (!passenger?.alive) continue
		const room = beside.find((each) => roomIn(each) > 0)
		if (room) {
			const there = room.get(cargo)!
			room.set(cargo, { ...there, passengers: [...there.passengers, id] })
			continue
		}
		const { width } = world.terrain
		const dry = nearestDryCell(world, Math.floor(at.z) * width + Math.floor(at.x), 64)
		world.setHidden(passenger, false, dry === undefined ? at : { x: (dry % width) + 0.5, z: Math.floor(dry / width) + 0.5 })
	}
	if (hold) entity.set(cargo, { ...hold, passengers: [] })
	entity.set(boat, { people: 0, pot: false })
	world.events.emit(boatHoled, { boat: entity.id, ...at, people: load.people })
	world.kill(entity, undefined, false, 'holed')
}

/** People taken up out of the water by the boats beside them, as many as each has room for */
function takeUp(world: World): void {
	const state = stateOf(world)
	if (!state.water.length) return
	let rescued = state.rescued
	const water = state.water
		.map((spot) => {
			let { count } = spot
			for (const each of boatsNear(world, spot, spot.owner)) {
				if (count <= 0) break
				const load = loadOf(each)
				const taken = Math.min(count, BOAT_CAPACITY - load.people)
				if (taken <= 0) continue
				each.set(boat, { ...load, people: load.people + taken })
				count -= taken
				rescued += taken
				world.events.emit(takenUp, { boat: each.id, count: taken })
			}
			return { ...spot, count }
		})
		.filter((spot) => spot.count > 0)
	change(world, { water, rescued })
}

/** Those in the water too long are lost: written in the Ledger */
function drown(world: World): void {
	const state = stateOf(world)
	const lost = state.water.filter((spot) => world.time - spot.since >= state.holdOn)
	if (!lost.length) return
	const count = lost.reduce((sum, spot) => sum + spot.count, 0)
	change(world, { water: state.water.filter((spot) => !lost.includes(spot)), drowned: state.drowned + count })
	for (const spot of lost) {
		writeNames(world, spot.count, 'drowned')
		world.events.emit(drowned, { count: spot.count, x: spot.x, z: spot.z })
	}
}

/** The middles of the tide's shoals: where the storm pushes the boats */
function shoalMiddles(world: World): Vec2[] {
	const { width } = world.terrain
	return Object.values(world.state(tide).regions)
		.filter((region) => region.kind === 'shoal' && region.cells.length)
		.map((region) => {
			const x = region.cells.reduce((sum, cell) => sum + (cell % width) + 0.5, 0) / region.cells.length
			const z = region.cells.reduce((sum, cell) => sum + Math.floor(cell / width) + 0.5, 0) / region.cells.length
			return { x, z }
		})
}

/** The storm: a boat that is not rowing pushed toward the nearest shoal */
function drift(world: World): void {
	const { drift: push } = stateOf(world)
	if (!push) return
	const shoals = shoalMiddles(world)
	if (!shoals.length) return
	for (const each of afloat(world)) {
		// rowing: it moved since the last tick
		if (Math.hypot(each.pos.x - each.prevPos.x, each.pos.z - each.prevPos.z) > 0.001) continue
		const to = shoals.reduce((best, shoal) => (distance(each.pos, shoal) < distance(each.pos, best) ? shoal : best))
		const gap = distance(each.pos, to)
		if (gap < 0.5) continue
		const spot = { x: each.pos.x + ((to.x - each.pos.x) / gap) * push, z: each.pos.z + ((to.z - each.pos.z) / gap) * push }
		world.place(each, spot)
		// pushed, not rowed: the next push finds it where it was put
		each.prevPos.x = each.pos.x
		each.prevPos.z = each.pos.z
	}
}

/** A boat in a landing region lets out its people (counted as landed) and its heroes, onto the shore beside it */
function land(world: World): void {
	const { landings } = stateOf(world)
	if (!landings.length) return
	const shapes = landings.flatMap((name) => {
		const shape = areaShapeOf({ region: name }, world.map.regions)
		return shape ? [{ name, shape }] : []
	})
	for (const each of afloat(world)) {
		const load = loadOf(each)
		const carried = each.get(cargo)?.passengers.length ?? 0
		if (!load.people && !carried) continue
		const at = shapes.find(({ shape }) => inShape(shape, each.pos))
		if (!at) continue
		if (carried) unload(world, each)
		if (!load.people) continue
		each.set(boat, { ...load, people: 0 })
		change(world, { landed: stateOf(world).landed + load.people })
		world.events.emit(boatLanded, { boat: each.id, region: at.name, people: load.people })
	}
}

/** The boats' clock, twice a second; the storm every two */
const boatsSystem = {
	name: 'warden.boats',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		// a boat that came ashore lets its people out before anything: a beach is no rock
		land(world)
		for (const each of afloat(world)) if (aground(world, each)) hole(world, each)
		takeUp(world)
		drown(world)
		if (world.tick % 60 < 15) drift(world)
	}
}

// ---- what a boat can do

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.transfer': object
		'warden.swim': object
	}
}

/** Whether a boat carries Edrin */
const carriesEdrin = (world: World, entity: Entity) => (entity.get(cargo)?.passengers ?? []).some((id) => world.get(id)?.def.id === UNIT.edrin)

/** The people in the water nearest a point, within reach */
function spotNear(world: World, at: Vec2, reach: number): InWater | undefined {
	return stateOf(world)
		.water.filter((spot) => distance(spot, at) <= reach)
		.sort((a, b) => distance(a, at) - distance(b, at))[0]
}

export const boatAbilities: AbilityDef[] = [
	{
		id: 'transfer',
		name: 'Hand over',
		description: 'Hands this boat’s people, and the Hearth-pot, to a boat beside it, as many as it has room for',
		hotkey: 'T',
		target: 'unit',
		targets: { allies: true },
		range: 3,
		cooldown: 2,
		effects: [{ type: 'warden.transfer' }]
	},
	{
		id: 'swim',
		name: 'Swim for them',
		description: 'Edrin goes into the water for the people nearest, from the boat he is in: ten seconds, twenty brought back',
		hotkey: 'S',
		target: 'point',
		range: 10,
		cooldown: 12,
		channel: { duration: 10, finished: [{ type: 'warden.swim' }] },
		effects: []
	}
]

export const boatEffects: EffectType[] = [
	defineEffect({ type: 'warden.transfer', run: ({ caster, target }) => {
		if (!target?.alive || target.def.id !== UNIT.rowboat || target === caster) return
		const from = loadOf(caster)
		const to = loadOf(target)
		const moved = Math.min(from.people, BOAT_CAPACITY - to.people)
		target.set(boat, { people: to.people + moved, pot: to.pot || from.pot })
		caster.set(boat, { people: from.people - moved, pot: false })
	} }),
	defineEffect({ type: 'warden.swim', run: ({ world, caster, point }) => {
		const spot = spotNear(world, point, 4)
		if (!spot) return
		const saved = Math.min(SWIM_SAVES, spot.count)
		const state = stateOf(world)
		change(world, {
			water: state.water.map((each) => (each === spot ? { ...each, count: each.count - saved } : each)).filter((each) => each.count > 0),
			rescued: state.rescued + saved
		})
		caster.set(boat, { ...loadOf(caster), people: loadOf(caster).people + saved })
		world.events.emit(takenUp, { boat: caster.id, count: saved })
	} })
]

/** Only the boat Edrin is in swims; and only for people in the water */
const swimFromEdrinsBoat = defineHook({
	hook: 'beforeCast',
	id: 'warden.swimFromEdrinsBoat',
	run(world, event) {
		if (event.ability.id !== 'swim' || event.cancelled) return
		if (carriesEdrin(world, event.caster) && spotNear(world, event.point, 4)) return
		event.cancelled = true
	}
})

/** Boats, as a pack of the rules */
export function withBoats(): GamePack {
	return {
		id: 'warden.boats',
		components: [boat, boats],
		events: [boatHoled, boatLanded, takenUp, drowned, potLost],
		systems: [boatsSystem],
		hooks: [swimFromEdrinsBoat]
	}
}
