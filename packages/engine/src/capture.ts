import type { AreaDef } from './areas'
import type { GamePack } from './packs/pack'
import { defineComponent } from './components'
import type { PlayerId } from './entity'
import { defineEngineEvent } from './events'
import type { MapFieldDef, MapThing } from './mapFields'
import type { Vec2 } from './math'
import type { System } from './registry'
import type { World } from './world'

/*
 * Capture points (master plan FI2): places on the map a side takes by standing in them, as a king of the hill or a
 * control point is. A pack a game turns on (`capturePack`): the points come from code (`CapturePoint`) and from the
 * map, as things of the `capture` kind the editor places (the client's `captureKind`); each is an area the rules
 * watch, with its owner and how far a side has got toward taking it kept in the world (`captures`, in a save and in
 * the game's report, which the HUD and the computer read). A system counts who stands in each every few ticks, and
 * says when one changes hands (`captured`) and when a side starts taking it (`capturing`)
 */

/**
 * What a point does while two sides stand in it: nothing moves (`pause`), what was gained is lost (`reset`), or the
 * larger side takes it as if alone (`majority`; a tie pauses)
 *
 * @beta
 */
export type Contested = 'pause' | 'reset' | 'majority'

/**
 * A capture point given in code (`capturePack`'s `points`); one placed on the map says the same with its fields
 *
 * @beta
 */
export interface CapturePoint {
	/** Unique among the game's points: what the events name it by, and `capturePoint` */
	id: string
	/** What the point is called to the players; nothing when left out */
	name?: string
	/** Where the middle of the point is, in cells */
	at: Vec2
	/** How far around its middle counts, in cells: 4 when left out */
	radius?: number
	/** Seconds a side alone in it takes to make it its own: 10 when left out */
	time?: number
	/** What it does while two sides stand in it: `pause` when left out */
	contested?: Contested
	/** Whose it is as the game starts: nobody's when left out */
	owner?: PlayerId
}

/**
 * A capture point as the world keeps it: where it is, how it is taken, whose it is, and who is taking it now (a team)
 * and how far they have got (0 to 1)
 *
 * @beta
 */
export interface CaptureState {
	/** The point's id, which the events name it by */
	id: string
	/** What the point is called to the players, where it has a name */
	name?: string
	/** Where the middle of the point is, east-west in cells */
	x: number
	/** Where the middle of the point is, north-south in cells */
	z: number
	/** How far around its middle counts as in it, in cells */
	radius: number
	/** Seconds a side alone in it takes to make it its own */
	time: number
	/** What the point does while two sides stand in it */
	contested: Contested
	/** The player it belongs to; null while nobody holds it */
	owner: PlayerId | null
	/** The team taking it now; null while nobody is */
	by: number | null
	/** How far the taker has got, 0..1 */
	progress: number
}

/**
 * The kind of thing on the map a capture point is placed as (the editor's `captureKind`)
 *
 * @beta
 */
export const CAPTURE_KIND = 'capture'

/**
 * The fields of a capture point on the map, as the editor's kind offers them and the rules read them: its reach, its
 * time, what it does contested, and whose it is at the start
 *
 * @beta
 */
export const CAPTURE_FIELDS: readonly Omit<MapFieldDef, 'for'>[] = [
	{ id: 'radius', name: 'Reach', kind: 'number', default: 4, min: 1, max: 24, step: 0.5, hint: 'How far around its middle counts, in cells' },
	{
		id: 'time',
		name: 'Seconds to take',
		kind: 'number',
		default: 10,
		min: 1,
		max: 300,
		step: 1,
		hint: 'Seconds a side alone in it takes to make it its own'
	},
	{
		id: 'contested',
		name: 'While contested',
		kind: 'choice',
		default: 'pause',
		options: [
			{ value: 'pause', label: 'Nothing moves' },
			{ value: 'reset', label: 'What was gained is lost' },
			{ value: 'majority', label: 'The larger side takes it' }
		],
		hint: 'What it does while two sides stand in it'
	},
	{ id: 'owner', name: 'Whose at the start', kind: 'player', hint: 'Nobody’s when left out' }
]

/**
 * The capture points of the world, by id: whose each is and who is taking it. Kept in a save; in the game's report
 * as `captures` (a list), for the HUD and the computer
 *
 * @beta
 */
export const captures = defineComponent<Record<string, CaptureState>>({ id: 'core.captures', default: () => ({}) })

/** Whether the points were set up from the code's list and the map: once a world, kept in a save */
export const ready = defineComponent<boolean>({ id: 'core.capturesReady', default: () => false })

/**
 * A point changed hands: whose it is now (nobody's for one let go by code), and whose it was
 *
 * @beta
 */
export const captured = defineEngineEvent<{ id: string; owner: PlayerId | null; from: PlayerId | null }>({
	id: 'core.captured',
	replicate: 'everyone'
})

/**
 * A side (a team) began taking a point, or none is any more
 *
 * @beta
 */
export const capturing = defineEngineEvent<{ id: string; by: number | null }>({ id: 'core.capturing', replicate: 'everyone' })

/**
 * The area of a point, as the rules watch it (`world.areas`)
 *
 * @internal
 */
export const captureAreaOf = (id: string): string => `core.capture.${id}`

/**
 * The capture points of a world, as they stand
 *
 * @beta
 */
export const capturesOf = (world: World): CaptureState[] => Object.values(world.state(captures))

/**
 * A point by id, or nothing for an id the world has not got
 *
 * @beta
 */
export const captureOf = (world: World, id: string): CaptureState | undefined => world.state(captures)[id]

/**
 * Gives a point to a player, or to nobody, from the rules: its progress forgotten, and `captured` said
 *
 * @beta
 */
export function capturePoint(world: World, id: string, owner: PlayerId | null): boolean {
	const point = world.state(captures)[id]
	if (!point) return false
	const from = point.owner
	point.owner = owner
	point.by = null
	point.progress = 0
	world.events.emit(captured, { id, owner, from })
	return true
}

/**
 * What a game turns capture points on with (`capturePack`)
 *
 * @beta
 */
export interface CaptureOptions {
	/** Points given in code, beside what the map places */
	points?: readonly CapturePoint[]
	/** Ticks between two counts of who stands where: 3 when left out */
	every?: number
	/** The kind of thing on the map a point is placed as: `capture` when left out */
	kind?: string
}

/** A thing of the map as a point: named as the thing is, else by its number */
function pointOfThing(thing: MapThing): CapturePoint {
	const data = thing.data as { radius?: number; time?: number; contested?: Contested; owner?: unknown }
	const owner = typeof data.owner === 'number' && data.owner > 0 ? data.owner : undefined
	return {
		id: thing.name ?? `capture-${thing.id}`,
		name: thing.name,
		at: { x: thing.x, z: thing.z },
		radius: data.radius,
		time: data.time,
		contested: data.contested,
		owner
	}
}

/** Puts the points of the code and the map in the world: once, as the first count comes (a loaded one has them) */
function setUp(world: World, options: CaptureOptions): void {
	const state = world.state(captures)
	const things = world.map.things(options.kind ?? CAPTURE_KIND, CAPTURE_FIELDS).map(pointOfThing)
	for (const point of [...(options.points ?? []), ...things]) {
		state[point.id] ??= {
			id: point.id,
			...(point.name && { name: point.name }),
			x: point.at.x,
			z: point.at.z,
			radius: point.radius ?? 4,
			time: Math.max(point.time ?? 10, 0.1),
			contested: point.contested ?? 'pause',
			owner: point.owner ?? null,
			by: null,
			progress: 0
		}
	}
	world.setState(ready, true)
}

/** The area of a point, as the rules watch it: added as the first count comes (a loaded world brings its own back) */
function areaOf(world: World, point: CaptureState): string {
	const id = captureAreaOf(point.id)
	if (!world.areas.has(id)) {
		const area: AreaDef = { id, shape: { kind: 'circle', x: point.x, z: point.z, radius: point.radius } }
		world.areas.add(area)
	}
	return id
}

/** Who stands in a point, by team: how many, and one of them to own it */
const standing = new Map<number, { count: number; player: PlayerId }>()

/** A count of who stands in each point, and what follows: progress, a side let go of, a point changed hands */
function count(world: World, dt: number): void {
	for (const point of Object.values(world.state(captures))) {
		standing.clear()
		for (const entity of world.areas.inside(areaOf(world, point))) {
			if (!entity.alive || entity.hidden || entity.def.kind !== 'unit') continue
			const player = world.player(entity.owner)
			if (player.neutral) continue
			const seen = standing.get(player.team)
			if (seen) seen.count++
			else standing.set(player.team, { count: 1, player: entity.owner })
		}
		// nobody: as it was
		if (!standing.size) continue
		let actor: { team: number; player: PlayerId } | undefined
		if (standing.size === 1) {
			const [team, each] = [...standing][0]
			actor = { team, player: each.player }
		} else if (point.contested === 'reset') {
			if (point.progress > 0 || point.by !== null) {
				point.progress = 0
				point.by = null
				world.events.emit(capturing, { id: point.id, by: null })
			}
			continue
		} else if (point.contested === 'majority') {
			let best: [number, { count: number; player: PlayerId }] | undefined
			let tie = false
			for (const entry of standing) {
				if (!best || entry[1].count > best[1].count) {
					best = entry
					tie = false
				} else if (entry[1].count === best[1].count) tie = true
			}
			if (!best || tie) continue
			actor = { team: best[0], player: best[1].player }
		} else continue
		const step = dt / point.time
		const ownerTeam = point.owner === null ? null : world.player(point.owner).team
		// its owner's own in it: whatever another side gained fades
		if (actor.team === ownerTeam) {
			if (point.progress > 0) point.progress = Math.max(0, point.progress - step)
			if (point.progress === 0 && point.by !== null) {
				point.by = null
				world.events.emit(capturing, { id: point.id, by: null })
			}
			continue
		}
		// another side's gains fade before this one's begin
		if (point.by !== null && point.by !== actor.team) {
			point.progress = Math.max(0, point.progress - step)
			if (point.progress === 0) point.by = null
			continue
		}
		if (point.by === null) {
			point.by = actor.team
			world.events.emit(capturing, { id: point.id, by: actor.team })
		}
		point.progress = Math.min(1, point.progress + step)
		if (point.progress < 1) continue
		const from = point.owner
		point.owner = actor.player
		point.by = null
		point.progress = 0
		world.events.emit(captured, { id: point.id, owner: actor.player, from })
	}
}

/**
 * A game with capture points: the points of `options.points` and of the map (things of the `capture` kind, which the
 * editor places with the client's `captureKind`), each an area, counted every few ticks; whose each is and who is
 * taking it in the world (`captures`, `capturesOf`) and in the game's report (`captures`); `captured` and
 * `capturing` as they change; `capturePoint` for the rules' own say. Units count, alive and in sight of nobody in
 * particular; buildings, scenery and the neutral player's do not
 *
 * @beta
 */
export function capturePack(options: CaptureOptions = {}): GamePack {
	const every = Math.max(1, Math.round(options.every ?? 3))
	// the points are set up as the first count comes, a tick in: the map is in the world by then (a loaded one has them)
	const system: System = {
		name: 'core.capture',
		phase: 'cleanup',
		every,
		update(world) {
			if (!world.state(ready)) setUp(world, options)
			count(world, every / world.tickRate)
		}
	}
	return {
		id: 'capture',
		options,
		components: [captures, ready],
		events: [captured, capturing],
		systems: [system],
		// what each point ended as, beside the game's own report
		report: (world) => ({ captures: capturesOf(world) })
	}
}
