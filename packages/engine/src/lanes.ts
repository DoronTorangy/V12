import { damaged, gameOver } from '#engine/engineEvents'
import { defineComponent } from './components'
import type { GamePack } from './packs/pack'
import { distSq } from './math'
import type { Entity } from './entity'
import { engageWith } from './engagement'
import { defineListener } from './events'
import { defineHook } from './hooks'
import { disengage } from './systems/combat'
import { defeat } from './systems/victory'
import type { GameMap, MapPath } from './map'
import { type MapFieldDef, type MapProblem, mapThings, type MapThing } from './mapFields'
import type { Vec2 } from './math'
import type { PlayerId } from './entity'
import type { System } from './registry'
import { defineTimer } from './timers'
import type { World } from './world'
import { atan2, hypot } from './exactMath'
import { fighting } from './entity'

/*
 * Lanes (features-plan D): the roads of a MOBA, along which each side's waves of minions walk to the other's base,
 * fighting what they meet. A lane is one of the map's paths (`MapPath`) with a spawner at each end, of two sides: where
 * each side's waves come out. A spawner is a thing of the map's (`MapThing`, kind `lanes.spawners`), of a player, on
 * one lane: the editor puts them down (`LANE_SPAWNER_KIND`), and checks every lane has its two (`checkLanes`)
 */

/**
 * The kind of thing a spawner is: where it is kept in the map's data, by this id
 *
 * @beta
 */
export const LANE_SPAWNERS = 'lanes.spawners'

/**
 * How near the end of its lane a spawner is to be that end's: in cells
 *
 * @internal
 */
export const LANE_END_REACH = 6

/**
 * The fields of a spawner: whose waves come out of it, and the lane they walk
 *
 * @internal
 */
export const LANE_SPAWNER_FIELDS: Omit<MapFieldDef, 'for'>[] = [
	{ id: 'player', name: 'Player', kind: 'player', default: 1, hint: 'Whose waves come out of it' },
	{ id: 'lane', name: 'Lane', kind: 'path', hint: 'The path its waves walk, from the end it stands at to the other' }
]

/**
 * A spawner as the editor offers it (a `MapKindDef` of `@v12-engine/client`): its tool, its fields, a ring at each, in
 * the scene's `kinds`
 *
 * @beta
 */
export const LANE_SPAWNER_KIND = {
	id: LANE_SPAWNERS,
	name: 'Spawner',
	plural: 'Spawners',
	hint: 'Where a side’s waves of minions come out, at one end of a lane: its player, and the path it is the end of',
	icon: 'tool.circle',
	color: [0.95, 0.75, 0.25] as [number, number, number],
	fields: LANE_SPAWNER_FIELDS,
	reach: LANE_END_REACH / 2
}

/**
 * A lane, as the rules read it: the path, and its two ends, each with the spawner of the side whose waves start there
 *
 * @beta
 */
export interface Lane {
	/** The name of its path (`world.map.path(name)`), what orders that follow it are given */
	path: string
	/** The points of the lane's path, in order from its first end to its last */
	points: readonly Vec2[]
	/** Its spawners, by the end of the lane they are at: the first point's, then the last's. Either is missing on a map not finished */
	ends: [LaneEnd | undefined, LaneEnd | undefined]
}

/**
 * One end of a lane: the spawner there, and whose
 *
 * @beta
 */
export interface LaneEnd {
	/** The map's spawner object at this end of the lane */
	spawner: MapThing
	/** The player whose waves start at this end */
	player: PlayerId
	/** The point the spawner stands at */
	at: Vec2
}

/** The path a spawner is on, by the id its field keeps */
const pathOf = (paths: readonly MapPath[], spawner: MapThing): MapPath | undefined => {
	const id = spawner.data?.lane
	return typeof id === 'number' ? paths.find((path) => path.id === id) : typeof id === 'string' ? paths.find((path) => path.name === id) : undefined
}

/** Which end of a path a place is at: 0 the first point's, 1 the last's, or none when it is near neither */
function endOf(path: MapPath, at: Vec2): 0 | 1 | undefined {
	const first = path.points[0]
	const last = path.points[path.points.length - 1]
	if (!first || !last) return undefined
	const d0 = hypot(at.x - first.x, at.z - first.z)
	const d1 = hypot(at.x - last.x, at.z - last.z)
	if (Math.min(d0, d1) > LANE_END_REACH) return undefined
	return d0 <= d1 ? 0 : 1
}

/**
 * The lanes of a map: every path a spawner is on, with what stands at each end
 *
 * @beta
 */
export function mapLanes(map: { paths: readonly MapPath[]; data: Record<string, unknown> }): Lane[] {
	const lanes = new Map<number, Lane>()
	for (const spawner of mapThings(map, LANE_SPAWNERS)) {
		const path = pathOf(map.paths, spawner)
		if (!path) continue
		let lane = lanes.get(path.id)
		if (!lane) lanes.set(path.id, (lane = { path: path.name, points: path.points, ends: [undefined, undefined] }))
		const end = endOf(path, spawner)
		if (end === undefined) continue
		lane.ends[end] = { spawner, player: Number(spawner.data?.player ?? 1), at: { x: spawner.x, z: spawner.z } }
	}
	return [...lanes.values()]
}

/**
 * The lanes of a world's map (`mapLanes`): what waves walk
 *
 * @beta
 */
export const lanesOf = (world: World): Lane[] => mapLanes({ paths: world.map.paths, data: world.map.data })

/**
 * What is wrong with the lanes of a map, for the editor's checks (`MapEditorDef.check`): a spawner on no lane or away
 * from its ends, a lane without a spawner at each end, or with the same side at both
 *
 * @beta
 */
export function checkLanes(map: GameMap): MapProblem[] {
	const problems: MapProblem[] = []
	const teamOf = (player: number) => map.players.find((each) => each.id === player)?.team ?? player
	for (const spawner of mapThings(map, LANE_SPAWNERS)) {
		const path = pathOf(map.paths, spawner)
		const about = { thing: spawner.id, kind: LANE_SPAWNERS }
		if (!path)
			problems.push({ message: 'A spawner is on no lane: pick the path its waves walk', error: true, rule: 'lanes.spawner', at: spawner, about })
		else if (endOf(path, spawner) === undefined)
			problems.push({ message: `A spawner of "${path.name}" is at neither end of it`, error: true, rule: 'lanes.spawner', at: spawner, about })
	}
	for (const lane of mapLanes(map)) {
		const path = map.paths.find((each) => each.name === lane.path)!
		const about = { path: path.id }
		const [first, last] = lane.ends
		if (!first || !last) {
			const missing = !first ? path.points[0] : path.points[path.points.length - 1]
			problems.push({
				message: `The lane "${lane.path}" has no spawner at one end: its waves start at both`,
				error: true,
				rule: 'lanes.ends',
				at: missing,
				about
			})
		} else if (teamOf(first.player) === teamOf(last.player))
			problems.push({ message: `The lane "${lane.path}" has the same side at both ends`, error: true, rule: 'lanes.sides', at: first.at, about })
	}
	return problems
}

// ---- waves (features-plan D2)

/**
 * A wave about to come out of a spawner: which of that spawner's it is (1 and up), the lane and the end it walks from,
 * and whose. What `LanesOptions.wave` makes the units of
 *
 * @beta
 */
export interface LaneWave {
	/** The wave's number at its spawner, counting from 1 */
	number: number
	/** The lane the wave walks */
	lane: Lane
	/** Which end of the lane it starts from: 0 the first point's, 1 the last's */
	from: 0 | 1
	/** The player whose wave it is */
	player: PlayerId
}

/**
 * What a game's lanes do (`lanesPack`). Every part has the engine's own when left out
 *
 * @beta
 */
export interface LanesOptions {
	/**
	 * The unit types of the engine's waves, by role: three to five close, two or three that shoot, a siege now and then
	 * (`melee` and `ranged` are needed, `siege` is left out of the waves when it is). The engine names none: a game that
	 * gives no `wave` of its own says these
	 */
	minions?: { melee: string; ranged: string; siege?: string }
	/** The unit types of a wave, in the order they come out: the engine's grow with time, from `minions` */
	wave?: (world: World, wave: LaneWave) => string[]
	/** Seconds from the start to the first wave, and between waves: 20 and 30 when left out */
	firstWave?: number
	/** Seconds between one wave and the next; 30 when left out */
	every?: number
	/**
	 * Where a minion goes once it is at the far end of its lane, fighting on the way: the nearest structure of another
	 * team to that end when left out (their core), the end itself when there is none
	 */
	goal?: (world: World, minion: Entity, lane: Lane, from: 0 | 1) => Vec2 | undefined
	/**
	 * What the lane towers are: they hit minions before anything else, and a hero who hits a hero of their side within
	 * their reach before minions (as in a MOBA). Structures that attack, other than cores, when left out
	 */
	towers?: (world: World, entity: Entity) => boolean
	/**
	 * What the cores are: the unit type's id, or a test of a unit. A side whose cores have all fallen has lost, and the
	 * last side with one wins. Said by the game (the engine names none); `false` keeps the game's own way of winning
	 * (`Rules.victory`)
	 */
	cores: string | ((world: World, entity: Entity) => boolean) | false
	/** Seconds a hero who hit a hero is the towers' first target for: 3 when left out */
	towerAggro?: number
	/**
	 * Minions turn on a hero who hits a hero of their side near them (within `radius` cells of it), chase it for `chase`
	 * seconds at most and no further than `leash` cells from their lane, then go back to it the way they were going:
	 * 7, 2.5 and 10 when left out. `false` for minions that keep to their lane
	 */
	minionAggro?: { radius?: number; chase?: number; leash?: number } | false
}

/**
 * A minion of a lane: the lane it walks (its path's name), from which end. On every unit a wave brings
 *
 * @beta
 */
export const laneMinion = defineComponent<{ lane: string; from: 0 | 1; chase?: { target: number; until: number } }>({ id: 'lanes.minion' })

/** How many waves each spawner has sent, by its id, and whether the waves were set going */
export const lanesState = defineComponent<{ started: boolean; waves: Record<string, number>; chasing?: number[] }>({ id: 'lanes.state', default: () => ({ started: false, waves: {} }) })

/**
 * The engine's waves: three close and two that shoot, one more close every fourth wave and one more that shoots every
 * sixth, a siege every third wave (two from the twelfth). Of the types a game has
 *
 * @beta
 */
export function defaultWave(world: World, wave: LaneWave, minions: NonNullable<LanesOptions['minions']>): string[] {
	const { melee, ranged, siege } = minions
	const n = wave.number
	const types = [
		...Array<string>(3 + Math.floor((n - 1) / 4)).fill(melee),
		...Array<string>(2 + Math.floor((n - 1) / 6)).fill(ranged),
		...Array<string>(siege && n % 3 === 0 ? 1 + Math.floor(n / 12) : 0).fill(siege ?? '')
	]
	return types.filter((type) => world.registry.units.has(type))
}

/** The nearest structure of another team to a lane's far end, within reach of it: what a wave goes for once there */
function defaultGoal(world: World, minion: Entity, lane: Lane, from: 0 | 1): Vec2 | undefined {
	const end = lane.points[from === 0 ? lane.points.length - 1 : 0]
	let best: Entity | undefined
	let bestDistance = 24 * 24
	for (const entity of world.entities.values()) {
		if (!entity.alive || !entity.isStructure || !world.areEnemies(entity.owner, minion.owner)) continue
		const d = distSq(entity.pos, end)
		if (d < bestDistance) {
			bestDistance = d
			best = entity
		}
	}
	return best ? { x: best.pos.x, z: best.pos.z } : end
}

/**
 * Sends a spawner's next wave now, whatever its timer, as the game's lanes say (`LanesOptions`): for scripts, tests and debug tools. Its units come out by the
 * spawner, walk the lane fighting what they meet (`attackPath`), then go for the goal at its far end. Gives back the
 * units, none for a spawner on no lane
 *
 * @beta
 */
export function sendWave(world: World, spawner: number, options: Partial<LanesOptions>): Entity[] {
	for (const lane of lanesOf(world)) {
		const from = lane.ends[0]?.spawner.id === spawner ? 0 : lane.ends[1]?.spawner.id === spawner ? 1 : undefined
		if (from === undefined) continue
		const end = lane.ends[from]!
		const state = world.state(lanesState)
		const number = (state.waves[spawner] ?? 0) + 1
		state.waves[spawner] = number
		const wave: LaneWave = { number, lane, from, player: end.player }
		if (!options.wave && !options.minions) throw new Error('sendWave needs the wave (`wave`) or the unit types of its minions (`minions`)')
		const types = options.wave ? options.wave(world, wave) : defaultWave(world, wave, options.minions!)
		// in a block behind the spawner, along the lane: the first out in front
		const next = lane.points[from === 0 ? 1 : lane.points.length - 2] ?? end.at
		const length = hypot(next.x - end.at.x, next.z - end.at.z) || 1
		const ahead = { x: (next.x - end.at.x) / length, z: (next.z - end.at.z) / length }
		const units = types.map((type, i) => {
			const row = Math.floor(i / 3)
			const side = (i % 3) - 1
			const at = { x: end.at.x - ahead.x * row * 1.2 - ahead.z * side * 1.2, z: end.at.z - ahead.z * row * 1.2 + ahead.x * side * 1.2 }
			const unit = world.spawn(type, end.player, at, { facing: atan2(ahead.x, ahead.z) })
			unit.set(laneMinion, { lane: lane.path, from })
			return unit
		})
		if (!units.length) return units
		alongLane(world, units, lane, from, options)
		return units
	}
	return []
}

/** Minions sent along their lane from where they are, the way they go (away from their end), then to the goal */
function alongLane(world: World, units: Entity[], lane: Lane, from: 0 | 1, options: Partial<LanesOptions>): void {
	const entities = units.map((unit) => unit.id)
	const player = units[0].owner
	world.issue({ type: 'order', player, entities, order: { type: 'attackPath', path: lane.path, towards: from === 0 ? 'last' : 'first' } })
	const goal = (options.goal ?? defaultGoal)(world, units[0], lane, from)
	if (goal) world.issue({ type: 'order', player, entities, order: { type: 'attackMove', point: goal }, queue: true })
}

/** How far a place is from a lane's line */
function offLane(lane: Lane, at: Vec2): number {
	let best = Infinity
	const { points } = lane
	for (let i = 1; i < points.length; i++) {
		const a = points[i - 1]
		const dx = points[i].x - a.x
		const dz = points[i].z - a.z
		const length = dx * dx + dz * dz
		const t = length > 0 ? Math.min(Math.max(((at.x - a.x) * dx + (at.z - a.z) * dz) / length, 0), 1) : 0
		best = Math.min(best, hypot(at.x - (a.x + dx * t), at.z - (a.z + dz * t)))
	}
	return best
}

/**
 * How many waves a spawner has sent
 *
 * @beta
 */
export const wavesSent = (world: World, spawner: number): number => world.state(lanesState).waves[spawner] ?? 0

/**
 * A game with lanes: its maps' lanes checked in the editor, and waves of minions sent along them from every spawner,
 * the first `firstWave` seconds in and one every `every` seconds after, each from the `wave` of its number (see
 * `LanesOptions`). What it adds goes with what the game has: its timers and components saved, its check after its own
 *
 * @beta
 */
export function lanesPack(options: LanesOptions): GamePack {
	// the engine names no unit type: the game says what its minions and its cores are
	if (!options.wave && !(options.minions?.melee && options.minions.ranged))
		throw new Error('lanesPack needs the unit types of its waves (`minions: { melee, ranged }`) or a `wave` of its own')
	if (options.cores === undefined) throw new Error("lanesPack needs to be told what the cores are (`cores`: a unit type's id, a test, or false)")
	const firstWave = options.firstWave ?? 20
	const every = options.every ?? 30
	const waveDue = defineTimer<{ spawner: number }>({ id: 'lanes.wave', run: (world, data) => {
		if (world.winner === null) sendWave(world, data.spawner, options)
	} })
	// the waves are set going once, as the game starts: a timer for every spawner, saved with the game from then on
	const start: System = {
		name: 'lanes.start',
		every: 15,
		update(world) {
			const state = world.state(lanesState)
			if (state.started) return
			state.started = true
			for (const lane of lanesOf(world)) {
				for (const end of lane.ends) if (end) world.timers.every(every, waveDue, { first: firstWave, data: { spawner: end.spawner.id } })
			}
		}
	}
	const { hooks, listeners, systems } = towerRules(options)
	return {
		id: 'lanes',
		options,
		components: [laneMinion, lanesState, heroStrike],
		timers: [waveDue],
		systems: [start, ...systems],
		hooks,
		listeners,
		...(options.cores !== false && { victory: coreVictory(coresOf(options.cores)) }),
		// minions are the lanes', not a player's army: they take no supply; the rest what the game says
		settings: (rules) => ({ supply: { of: (world, unit) => ('has' in unit && unit.has(laneMinion) ? 0 : rules.supply.of(world, unit)) } }),
		check: (map) => checkLanes(map)
	}
}

// ---- towers and cores (features-plan D3)

/**
 * When a hero last hit a hero of another side, in seconds of the game's time: what the lane towers of the side it hit
 * go for first, for a while (`LanesOptions.towerAggro`)
 *
 * @beta
 */
export const heroStrike = defineComponent<{ at: number }>({ id: 'lanes.heroStrike' })

/** The engine's lane towers: structures that attack, other than cores */
const isTower = (world: World, entity: Entity, cores: LanesOptions['cores']) =>
	entity.isStructure && !!entity.def.attacks?.length && !(cores && coresOf(cores)(world, entity))

/** What the cores are, as a test of a unit: the unit type's id said, or the game's own test */
const coresOf = (cores: string | ((world: World, entity: Entity) => boolean)): ((world: World, entity: Entity) => boolean) =>
	typeof cores === 'string' ? (_world, entity) => entity.def.id === cores : cores

/**
 * The rule of a lanes game: a side whose cores have all fallen is out, and the last side with a core wins. A side
 * takes part once it has had a core
 *
 * @beta
 */
export function coreVictory(cores: (world: World, entity: Entity) => boolean): System {
	return {
		name: 'victory',
		phase: 'cleanup',
		every: 15,
		update(world) {
			if (world.winner !== null) return
			const standing = new Set<number>()
			for (const entity of world.entities.values()) if (entity.alive && cores(world, entity)) standing.add(world.player(entity.owner).team)
			const sides = new Set<number>()
			for (const player of world.players.values()) {
				if (player.neutral || player.creeps) continue
				if (standing.has(player.team)) player.established = true
				if (!player.established) continue
				sides.add(player.team)
				if (!standing.has(player.team) && !player.defeated) defeat(world, player.id)
			}
			if (sides.size < 2 || standing.size !== 1) return
			const [winner] = standing
			world.winner = winner
			world.events.emit(gameOver, { winner })
		}
	}
}

/** The hooks and listeners of the lane towers: minions first, and a hero who hits one of theirs before that */
function towerRules(options: LanesOptions) {
	const towers = options.towers ?? ((world: World, entity: Entity) => isTower(world, entity, options.cores))
	const aggro = options.towerAggro ?? 3
	const struckHero = (world: World, entity: Entity) => {
		const strike = entity.get(heroStrike)
		return !!strike && world.time - strike.at <= aggro
	}
	const targetScore = defineHook({
		hook: 'targetScore',
		id: 'lanes.towers',
		run(world, event) {
			if (!towers(world, event.attacker)) return
			if (event.target.def.hero && struckHero(world, event.target)) event.score += 200_000
			else if (event.target.has(laneMinion)) event.score += 100_000
		}
	})
	const minions = options.minionAggro === false ? undefined : { radius: 7, chase: 2.5, leash: 10, ...options.minionAggro }
	// a hero hit one: the towers of that side within reach of the one who hit turn on it at once, and its minions near
	const heroHitHero = defineListener({
		id: 'lanes.heroHitHero',
		event: damaged,
		run(world, { target, source }) {
			if (!source?.alive || !source.def.hero || !target.def.hero || !world.areEnemies(source.owner, target.owner)) return
			source.set(heroStrike, { at: world.time })
			if (minions) {
				const state = world.state(lanesState)
				const turned: Entity[] = []
				for (const minion of world.spatial.query(target.pos.x, target.pos.z, minions.radius)) {
					const lane = minion.get(laneMinion)
					if (!lane || !minion.alive || lane.chase?.target === source.id || !world.areAllies(minion.owner, target.owner)) continue
					if (!world.isVisibleTo(source, world.player(minion.owner).team)) continue
					lane.chase = { target: source.id, until: world.time + minions.chase }
					turned.push(minion)
					if (!(state.chasing ??= []).includes(minion.id)) state.chasing.push(minion.id)
				}
				for (const owner of new Set(turned.map((minion) => minion.owner))) {
					const entities = turned.filter((minion) => minion.owner === owner).map((minion) => minion.id)
					world.issue({ type: 'order', player: owner, entities, order: { type: 'attack', target: source.id } })
				}
			}
			for (const tower of world.spatial.query(source.pos.x, source.pos.z, 16)) {
				if (!tower.alive || !tower.get(fighting) || !towers(world, tower) || !world.areAllies(tower.owner, target.owner)) continue
				const reach = world.settings.combat.acquisitionRange(world, tower) + tower.def.radius
				if (hypot(tower.pos.x - source.pos.x, tower.pos.z - source.pos.z) > reach) continue
				if (tower.get(fighting)!.autoTarget === source.id || !world.isVisibleTo(source, world.player(tower.owner).team)) continue
				disengage(world, tower)
				engageWith(world, tower, source)
				tower.get(fighting)!.autoTarget = source.id
			}
		}
	})
	// minions done chasing go back to their lane: the time is up, what they chased is gone, or they went too far from it
	const back: System = {
		name: 'lanes.minions',
		every: 6,
		update(world) {
			const state = world.state(lanesState)
			if (!minions || !state.chasing?.length) return
			const lanes = lanesOf(world)
			state.chasing = state.chasing.filter((id) => {
				const minion = world.get(id)
				const lane = minion?.get(laneMinion)
				if (!minion?.alive || !lane?.chase) return false
				const path = lanes.find((each) => each.path === lane.lane)
				const target = world.get(lane.chase.target)
				const done =
					world.time > lane.chase.until ||
					!target?.alive ||
					!world.isVisibleTo(target, world.player(minion.owner).team) ||
					(!!path && offLane(path, minion.pos) > minions.leash)
				if (!done) return true
				lane.chase = undefined
				if (path) alongLane(world, [minion], path, lane.from, options)
				return false
			})
		}
	}
	return { hooks: [targetScore], listeners: [heroHitHero], systems: [back] }
}
