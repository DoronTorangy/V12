import {
	type AbilityDef,
	areaShapeOf,
	defineCellLayer,
	defineComponent,
	defineEffect,
	defineEvent,
	type EffectType,
	type Entity,
	type GamePack,
	inShape,
	morph,
	type PlayerId,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { LAYER, MSG, PLAYER, UNIT } from '../../ids'
import { ignite } from './fire'
import { setBeacon } from './herd'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.burnKraal': object
	}
}

/*
 * The chase (`book-two.md` §5 "Convoy / chase pace", §6 "Chase", `campaign.md` II.9), game-side (§5's fallback: a
 * timer, not the engine's formation):
 *
 * - **The column.** The band's riders on the map's path (`startColumn`), walked at the column's pace, not their own: each
 *   second each is told the point of the path the column has reached. The taken and the cattle with it are counts
 * - **Dropped.** As the Watch comes within thirty cells, the band leaves some of the taken at the next drop point
 *   (`dropped1..3`): the Watch stopping beside them five seconds brings them back (`recovered`); riding past them is a
 *   stain on the Watch (`watchStain`), and the game says so
 * - **The beacons.** A kraal on the band's road (`setKraals`) has a beacon the band lights as it passes, and five riders
 *   come to it; unless the Watch is there first. Caddoc can burn a kraal (`burnKraal`, ten seconds): its people walk out
 *   first, its huts burn, its beacon is dead, and that is a kraal burned and a stain
 * - **The bog.** A layer of the map (`bog`): slow going, and a rider crossing it may be thrown (one in ten a cell): a man
 *   on foot after (`thrown`)
 */

/** The bog: slow going, and horses fall in it */
export const bogLayer = defineCellLayer({
	id: LAYER.bog,
	name: 'Bog',
	description: 'Soft ground: slow, and a horse may fall',
	color: [0.32, 0.3, 0.2],
	speed: 0.5
})

/** What each mount is on foot */
export const ON_FOOT: Record<string, string> = {
	[UNIT.watchRider]: UNIT.watchman,
	[UNIT.horseArcher]: UNIT.spearman,
	[UNIT.oathRider]: UNIT.spearman,
	[UNIT.pickRider]: UNIT.spearman
}

/** The chances and the reaches of the chase */
export const CHASE = { thrown: 0.1, dropWhen: 30, recoverReach: 3, recoverSeconds: 5, passedBy: 12, beaconReach: 10, guardReach: 12, beaconRiders: 5 }

export interface Drop {
	point: string
	people: number
	/** The group left there, once it is */
	group?: number
	since?: number
	done?: 'recovered' | 'passed'
}

export interface Kraal {
	region: string
	beacon: number
	lit: boolean
	burned: boolean
	guarded: boolean
}

export interface ChaseState {
	column?: { owner: PlayerId; units: number[]; path: string; pace: number; since: number; along: number }
	captives: number
	cattle: number
	drops: Drop[]
	kraals: Kraal[]
	recovered: number
	watchStain: number
	kraalsBurned: number
	thrown: number
	/** The cell each rider was last on, to throw him once a cell */
	cells: Record<number, number>
}

export const chaseState = defineComponent<ChaseState>({ id: 'warden.chase', default: () => ({ captives: 0, cattle: 0, drops: [], kraals: [], recovered: 0, watchStain: 0, kraalsBurned: 0, thrown: 0, cells: {} }) })

/** The people the band left on the moor, waiting */
export const leftBehind = defineComponent<number>({ id: 'warden.leftBehind', replicate: 'everyone' })

export const captivesDropped = defineEvent<{ point: string; people: number }>({ id: 'warden.captivesDropped', replicate: 'everyone' })
export const captivesRecovered = defineEvent<{ point: string; people: number }>({ id: 'warden.captivesRecovered', replicate: 'everyone' })
export const watchStained = defineEvent<{ why: 'passed' | 'burned'; stain: number }>({ id: 'warden.watchStained', replicate: 'everyone' })
export const kraalBurned = defineEvent<{ region: string }>({ id: 'warden.kraalBurned', replicate: 'everyone' })
export const riderThrown = defineEvent<{ rider: number }>({ id: 'warden.riderThrown', replicate: 'everyone' })

const stateOf = (world: World) => world.state(chaseState)
const set = (world: World, change: Partial<ChaseState>) => world.setState(chaseState, { ...stateOf(world), ...change })

/** The chase so far */
export const chaseOf = (world: World): Readonly<ChaseState> => stateOf(world)

/** A number from 0 to 1 of a unit and a cell, the same every time */
function chance(id: number, cell: number): number {
	let h = (id * 374761393 + cell * 668265263) | 0
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

/** The band's column on a path of the map, at its pace, with the taken and the cattle; drops at points named after */
export function startColumn(
	world: World,
	units: readonly Entity[],
	{
		path,
		pace,
		captives = 0,
		cattle = 0,
		drops = []
	}: { path: string; pace: number; captives?: number; cattle?: number; drops?: { point: string; people: number }[] }
): void {
	set(world, {
		column: { owner: units[0]?.owner ?? 0, units: units.map((each) => each.id), path, pace, since: world.time, along: 0 },
		captives,
		cattle,
		drops: drops.map((each) => ({ ...each }))
	})
}

/** The kraals on the band's road: each a region of the map and its beacon */
export function setKraals(world: World, kraals: { region: string; beacon: Entity }[]): void {
	set(world, { kraals: kraals.map(({ region, beacon }) => ({ region, beacon: beacon.id, lit: false, burned: false, guarded: false })) })
}

/** A stain on the Watch, and why */
function stain(world: World, why: 'passed' | 'burned'): void {
	const watchStain = stateOf(world).watchStain + 1
	set(world, { watchStain })
	world.events.emit(watchStained, { why, stain: watchStain })
}

/** The Watch: Caddoc and his riders and men */
const WATCH = new Set<string>([UNIT.caddoc, UNIT.watchman, UNIT.watchRider])
const watchOf = (world: World) => [...world.index.ownedBy(PLAYER)].filter((each) => each.alive && WATCH.has(each.def.id))
const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)

/** The column walked on: each rider told the point the column has reached */
function walkColumn(world: World): void {
	const { column } = stateOf(world)
	if (!column) return
	const path = world.map.path(column.path)
	const along = Math.min(path.length, (world.time - column.since) * column.pace)
	const point = path.at(along)
	const riders = column.units.map((id) => world.get(id)).filter((each): each is Entity => !!each?.alive)
	if (riders.length)
		world.issue({
			type: 'order',
			player: column.owner,
			entities: riders.map((each) => each.id),
			order: { type: 'move', point: { x: point.x, z: point.z } }
		})
	set(world, { column: { ...column, along } })
}

/** The taken left at the drops as the Watch comes near; brought back by stopping, or ridden past */
function dropsAndPasses(world: World): void {
	const state = stateOf(world)
	const { column } = state
	if (!column) return
	const path = world.map.path(column.path)
	const lead = path.at(column.along)
	const watch = watchOf(world)
	const near = watch.some((each) => distance(each.pos, lead) <= CHASE.dropWhen)
	let { captives, recovered } = state
	const drops = state.drops.map((drop): Drop => {
		if (drop.done || !world.map.has(drop.point)) return drop
		const at = world.map.point(drop.point)
		if (drop.group === undefined) {
			// left when the Watch is near and the column has come by the point
			if (!near || path.nearest(at).along > column.along) return drop
			const people = Math.min(drop.people, captives)
			if (!people) return { ...drop, done: 'recovered' }
			const group = world.spawn(UNIT.civilian, 0, at)
			group.set(leftBehind, people)
			captives -= people
			world.events.emit(captivesDropped, { point: drop.point, people })
			world.hint(PLAYER, MSG['b2.watch.dropped'], { seconds: 5 })
			return { ...drop, people, group: group.id }
		}
		const group = world.get(drop.group)
		if (!group?.alive) return { ...drop, done: 'passed' }
		const beside = watch.filter((each) => distance(each.pos, group.pos) <= CHASE.recoverReach)
		if (beside.length) {
			const since = drop.since ?? world.time
			if (world.time - since < CHASE.recoverSeconds) return { ...drop, since }
			world.setOwner(group, PLAYER)
			group.remove(leftBehind)
			recovered += drop.people
			world.events.emit(captivesRecovered, { point: drop.point, people: drop.people })
			world.hint(PLAYER, MSG['b2.watch.recovered'], { seconds: 4 })
			return { ...drop, done: 'recovered' }
		}
		// ridden past: the Watch gone on beyond them along the path, and nobody stopped with them
		const dropAlong = path.nearest(group.pos).along
		const beyond = watch.some((each) => path.nearest(each.pos).along > dropAlong + CHASE.passedBy)
		if (!beyond) return { ...drop, since: undefined }
		stain(world, 'passed')
		world.hint(PLAYER, MSG['b2.watch.passed'], { seconds: 5 })
		return { ...drop, done: 'passed' }
	})
	set(world, { drops, captives, recovered })
}

/** The kraals' beacons: lit by the band passing, unless the Watch is there first */
function beacons(world: World): void {
	const state = stateOf(world)
	const { column } = state
	if (!column) return
	const riders = column.units.map((id) => world.get(id)).filter((each): each is Entity => !!each?.alive)
	const watch = watchOf(world)
	const joined: number[] = []
	const kraals = state.kraals.map((kraal): Kraal => {
		const beacon = world.get(kraal.beacon)
		if (kraal.lit || kraal.burned || !beacon?.alive) return kraal
		if (!kraal.guarded && watch.some((each) => distance(each.pos, beacon.pos) <= CHASE.guardReach)) return { ...kraal, guarded: true }
		if (kraal.guarded || !riders.some((each) => distance(each.pos, beacon.pos) <= CHASE.beaconReach)) return kraal
		setBeacon(world, beacon, true)
		for (let i = 0; i < CHASE.beaconRiders; i++) {
			const rider = world.spawn(UNIT.horseArcher, column.owner, { x: beacon.pos.x + 2 + (i % 3), z: beacon.pos.z + 2 + Math.floor(i / 3) })
			joined.push(rider.id)
		}
		world.hint(PLAYER, MSG['b2.watch.beacon'], { seconds: 5 })
		return { ...kraal, lit: true }
	})
	set(world, { kraals, ...(joined.length && { column: { ...column, units: [...column.units, ...joined] } }) })
}

/** Riders in the bog: one in ten a cell thrown, on foot after */
function bog(world: World): void {
	const layer = world.terrain.cells[LAYER.bog]
	if (!layer) return
	const { width } = world.terrain
	const cells = { ...stateOf(world).cells }
	let { thrown } = stateOf(world)
	for (const each of world.units.values()) {
		const foot = ON_FOOT[each.def.id]
		if (!each.alive || !foot) continue
		const cell = Math.floor(each.pos.z) * width + Math.floor(each.pos.x)
		if (cells[each.id] === cell) continue
		cells[each.id] = cell
		if (!layer[cell] || chance(each.id, cell) >= CHASE.thrown) continue
		morph(world, each, foot)
		delete cells[each.id]
		thrown++
		world.events.emit(riderThrown, { rider: each.id })
		if (each.owner === PLAYER) world.hint(PLAYER, MSG['b2.watch.thrown'], { seconds: 3 })
	}
	set(world, { cells, thrown })
}

/** A kraal burned by Caddoc's order: its people walk out first, its huts burn, its beacon is dead */
export function burnKraal(world: World, region: string): boolean {
	const state = stateOf(world)
	const kraal = state.kraals.find((each) => each.region === region)
	const shape = areaShapeOf({ region }, world.map.regions)
	if (!kraal || kraal.burned || !shape) return false
	const middle = shape.kind === 'polygon' ? { x: shape.x, z: shape.z } : { x: shape.x, z: shape.z }
	for (const each of [...world.units.values()]) {
		if (!each.alive || !inShape(shape, each.pos)) continue
		if (each.def.kind === 'unit' && each.def.id !== UNIT.cow && !(each.def.attacks?.length ?? 0)) {
			// the people out first, away from the middle
			const [dx, dz] = [each.pos.x - middle.x, each.pos.z - middle.z]
			const length = Math.hypot(dx, dz) || 1
			world.issue({
				type: 'order',
				player: each.owner,
				entities: [each.id],
				order: { type: 'move', point: { x: each.pos.x + (dx / length) * 14, z: each.pos.z + (dz / length) * 14 } }
			})
		} else if (each.def.kind === 'building') ignite(world, each, 4)
	}
	const beacon = world.get(kraal.beacon)
	if (beacon?.alive) {
		setBeacon(world, beacon, false)
		world.kill(beacon, undefined, false, 'killed')
	}
	set(world, { kraals: state.kraals.map((each) => (each === kraal ? { ...each, burned: true } : each)), kraalsBurned: state.kraalsBurned + 1 })
	world.events.emit(kraalBurned, { region })
	world.hint(PLAYER, MSG['b2.watch.burned'], { seconds: 5 })
	stain(world, 'burned')
	return true
}

const chaseSystem = {
	name: 'warden.chase',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		const state = stateOf(world)
		if (state.column && world.tick % 30 === 0) walkColumn(world)
		if (state.column) {
			dropsAndPasses(world)
			beacons(world)
		}
		bog(world)
	}
}

export const chaseAbilities: AbilityDef[] = [
	{
		id: 'burnKraal',
		name: 'Burn the Kraal',
		description: 'Ten seconds: the kraal’s people walk out, its huts burn, its beacon is dead. A stain on the Watch',
		hotkey: 'B',
		target: 'point',
		range: 6,
		castTime: 10,
		cooldown: 5,
		effects: [{ type: 'warden.burnKraal' }]
	}
]

export const chaseEffects: EffectType[] = [
	defineEffect({ type: 'warden.burnKraal', run: ({ world, point }) => {
		const kraal = stateOf(world).kraals.find((each) => {
			const shape = areaShapeOf({ region: each.region }, world.map.regions)
			return !each.burned && shape && inShape(shape, point)
		})
		if (kraal) burnKraal(world, kraal.region)
	} })
]

/** The chase, as a pack of the rules */
export function withChase(): GamePack {
	return {
		id: 'warden.chase',
		components: [chaseState, leftBehind],
		events: [captivesDropped, captivesRecovered, watchStained, kraalBurned, riderThrown],
		systems: [chaseSystem]
	}
}
