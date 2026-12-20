import { defineCellLayer, defineComponent, defineEvent, detection, type Entity, type GamePack, concealmentPack, type World } from '@v12-engine/engine'
import { LAYER, UNIT } from '../../ids'

/*
 * Alarm, tracks and dogs (`book-one.md` §5, §6; `campaign.md` I.6): the kit of a mission where someone hides and someone
 * hunts.
 *
 * - **Patrols with cones of sight.** A unit with a cone (`cone`: how far and how wide it looks, toward where it faces)
 *   sees what of its enemies comes into it and is not hidden (`seen`), and the alarm of the world rises (`alarm`, 0 to
 *   100, falling again a little each second; `alarmRaised` at the top). The view draws each cone on the ground. A patrol
 *   walks a path of the map back and forth (`patrol`: the engine's own order)
 * - **Tracks.** Who leaves tracks (`leavesTracks`: I.6's agents in the frost) marks the cells he walks over on a layer
 *   of its own (`tracks`), which fades after a while; the view paints it on the ground, to those who see it
 * - **Dogs.** A dog finds what hides near it, in the reeds or out of sight (`DOG_NOSE`), for its side, and barks
 *   (`barked`). The reeds hide who stands in them from those outside (the engine's concealment, on the layer `reeds`)
 */

/** A cone of sight: how far, and how wide (radians), toward where the unit faces */
export interface Cone {
	range: number
	angle: number
}

/** The cone a patrolling unit sees in, sent to everyone (the view draws it) */
export const cone = defineComponent<Cone>({ id: 'warden.cone', replicate: 'everyone', index: true })
/** Who leaves tracks where he walks */
export const leavesTracks = defineComponent<boolean>({ id: 'warden.leavesTracks', index: true })

/** The alarm of the world, and the tracks as they fade */
export interface AlarmState {
	level: number
	raised: boolean
	/** Cells marked, with when they fade, by cell */
	tracks: Record<number, number>
}

export const alarm = defineComponent<AlarmState>({ id: 'warden.alarm', default: () => ({ level: 0, raised: false, tracks: {} }) })

/** Seen by a patrol; the alarm at its top; a dog's bark at something hidden */
export const seen = defineEvent<{ by: number; who: number }>({ id: 'warden.seen', replicate: 'everyone' })
export const alarmRaised = defineEvent<{ level: number }>({ id: 'warden.alarmRaised', replicate: 'everyone' })
/** The alarm's level, told to the screens as it moves (the HUD's meter) */
export const alarmLevel = defineEvent<{ level: number }>({ id: 'warden.alarmLevel', replicate: 'everyone' })
export const barked = defineEvent<{ dog: number; at: { x: number; z: number }; who: number }>({ id: 'warden.barked', replicate: 'everyone' })

/** The layer of the tracks: dark marks in the frost */
export const tracksLayer = defineCellLayer({
	id: LAYER.tracks,
	name: 'Tracks',
	description: 'Where someone walked, a while ago',
	color: [0.2, 0.18, 0.15]
})

/** How long a track stays, in seconds; how much the alarm rises at a sighting, and falls a second */
export const TRACK_FADES = 20
export const ALARM = { sighting: 12, falls: 2 }
/** How near a dog smells what hides */
export const DOG_NOSE = 9

/** When the dogs wake, in the world's seconds: asleep until then, they smell nothing (I.6 on Ledger) */
export const dogsWake = defineComponent<number>({ id: 'warden.dogsWake', default: () => 0 })

/** Gives a unit a cone of sight */
export const giveCone = (entity: Entity, range = 9, angle = Math.PI / 2.5) => entity.set(cone, { range, angle })

/** Sends units along a path of the map and back, again and again (the engine's own order), looking as they go */
export function patrol(world: World, units: readonly Entity[], path: string): void {
	if (!units.length) return
	world.issue({ type: 'order', player: units[0].owner, entities: units.map((each) => each.id), order: { type: 'patrolPath', path } })
}

/** The alarm as it stands */
export const alarmOf = (world: World) => world.state(alarm).level

/** Whether a point is in a unit's cone */
function inCone(entity: Entity, view: Cone, at: { x: number; z: number }): boolean {
	const dx = at.x - entity.pos.x
	const dz = at.z - entity.pos.z
	const far = Math.hypot(dx, dz)
	if (far > view.range) return false
	if (far < 0.5) return true
	const toward = Math.atan2(dx, dz)
	let off = Math.abs(toward - entity.facing) % (Math.PI * 2)
	if (off > Math.PI) off = Math.PI * 2 - off
	return off <= view.angle / 2
}

/** The patrols look, twice a second: what of their enemies is in a cone and not hidden is seen, and the alarm rises */
function look(world: World): void {
	const state = world.state(alarm)
	let level = Math.max(0, state.level - ALARM.falls * 0.5)
	for (const watcher of world.index.with(cone)) {
		if (!watcher.alive) continue
		const view = watcher.get(cone)!
		const team = world.player(watcher.owner).team
		for (const other of world.spatial.query(watcher.pos.x, watcher.pos.z, view.range, [])) {
			if (!other.alive || other.def.kind !== 'unit' || !world.areEnemies(watcher.owner, other.owner)) continue
			if (!inCone(watcher, view, other.pos) || !world.isVisibleTo(other, team)) continue
			world.events.emit(seen, { by: watcher.id, who: other.id })
			level = Math.min(100, level + ALARM.sighting)
		}
	}
	const raised = level >= 100
	if (raised && !state.raised) world.events.emit(alarmRaised, { level })
	if (Math.floor(level / 5) !== Math.floor(state.level / 5)) world.events.emit(alarmLevel, { level: Math.round(level) })
	world.setState(alarm, { ...state, level, raised: raised || (state.raised && level > 50) })
}

/** The tracks, twice a second: a mark under every foot that leaves them, the old ones faded */
function tread(world: World): void {
	const state = world.state(alarm)
	const tracks = { ...state.tracks }
	const { width } = world.terrain
	const marked: number[] = []
	for (const walker of world.index.with(leavesTracks)) {
		if (!walker.alive || walker.hidden) continue
		const cell = Math.floor(walker.pos.z) * width + Math.floor(walker.pos.x)
		if (tracks[cell] === undefined) marked.push(cell)
		tracks[cell] = world.time + TRACK_FADES
	}
	const faded = Object.entries(tracks)
		.filter(([, until]) => until <= world.time)
		.map(([cell]) => Number(cell))
	for (const cell of faded) delete tracks[cell]
	if (marked.length) world.setCells(LAYER.tracks, marked, 1)
	if (faded.length) world.setCells(LAYER.tracks, faded, 0)
	world.setState(alarm, { ...world.state(alarm), tracks })
}

/** Whether a unit is a dog of a player's side, near a point */
const dogsOf = (world: World, team: number) =>
	[...world.units.values()].filter((each) => each.alive && each.def.id === UNIT.dog && world.player(each.owner).team === team)

/** The dogs smell, twice a second: what hides near one is found for its side, and it barks */
function smell(world: World): void {
	if (world.time < world.state(dogsWake)) return
	for (const dog of world.units.values()) {
		if (!dog.alive || dog.def.id !== UNIT.dog) continue
		const team = world.player(dog.owner).team
		for (const other of world.spatial.query(dog.pos.x, dog.pos.z, DOG_NOSE, [])) {
			if (!other.alive || other.def.kind !== 'unit' || !world.areEnemies(dog.owner, other.owner)) continue
			// what hides: in the reeds (the dog's side sees it there, `seenBy`), or unseen by anyone (found for its side now)
			const cell = Math.floor(other.pos.z) * world.terrain.width + Math.floor(other.pos.x)
			const inReeds = (world.terrain.cells[LAYER.reeds]?.[cell] ?? 0) > 0
			const unseen = world.sight.isInvisible(other)
			if (!inReeds && !unseen) continue
			if (unseen) {
				let found = other.get(detection)
				if (!found) other.set(detection, (found = new Map()))
				found.set(team, Math.max(found.get(team) ?? 0, 1.5))
			}
			world.events.emit(barked, { dog: dog.id, at: { x: other.pos.x, z: other.pos.z }, who: other.id })
		}
	}
}

/** The alarm's clock */
const alarmSystem = {
	name: 'warden.alarm',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		look(world)
		tread(world)
		smell(world)
	}
}

/** Alarm, tracks, dogs and the reeds that hide, as packs of the rules */
export function withAlarm(): GamePack[] {
	return [
		concealmentPack({
			layer: LAYER.reeds,
			rustle: true,
			// a dog of the team's near enough smells who is in the reeds
			seenBy: (world, entity, team) =>
				world.time >= world.state(dogsWake) &&
				dogsOf(world, team).some((dog) => Math.hypot(dog.pos.x - entity.pos.x, dog.pos.z - entity.pos.z) <= DOG_NOSE)
		}),
		{ id: 'warden.alarm', components: [cone, leavesTracks, alarm, dogsWake], events: [seen, alarmRaised, alarmLevel, barked], systems: [alarmSystem] }
	]
}
