import { exp } from '#engine/exactMath'
import { farthestReach } from '#engine/attacks'
import { Team } from './team'
import type { Lane } from '#engine/lanes'
import { distSq, type Vec2 } from '#engine/math'
import type { EntityState } from '#engine/session/protocol'
import { type Brain, type BrainDef, type BrainExtension } from './brain'
import { type AiModule, type AiModuleDef, defineModule, moduleKey } from './module'
import { defineBrain } from './define'
import { consider, curve, defineGoal, type GoalDef, goals } from './goals'
import { micro, type TargetPicker } from './micro'
import { rules, words } from './rules'
import { type Squad, squads } from './squads'
import { defineTask, type TaskState } from './task'
import { team } from './team'
import type { UnitSet } from './view'
import { heroOfState } from '#engine/hero'
import { point, where } from './geometry'
import { LANE_ENGAGED, RESEND } from './reach'

/*
 * The lanes brain (AI plan, D5): a computer player for a game of lanes, as in a MOBA (`lanesPack`, `docs/use-cases/
 * lanes.md`). No economy, no building, no army of its own to train: each player is a hero or two, and the waves of
 * minions walk the lanes by themselves (the lanes' rules send them). What a player does is where its hero goes: along
 * a lane behind its own wave, back home when hurt, to an ally's hero in a fight, to a camp of creeps when there is no
 * wave to walk with. It is the proof that the kit is not a melee's alone: the same goals, squads, micro and team
 * play, without the economy, the plans or the waves of D2.
 *
 * Its modules: its rules and the words every brain may be told (B2), `lanes` (this file: the lanes read, the heroes'
 * rest, and the goals below put on the picker), `team` (C5: the team's board, people's pings), the picker (B1), squads
 * (C1) and micro (C2: whom a hero hits, its spells, its potions, the shop, its skills). The minions are the lanes', not
 * the computer's: no goal claims them (only what it `commands`, its heroes), so they walk on as the lanes sent them.
 *
 * **Its goals**, one picker, each holding the heroes it runs with (B1's "who may move a unit"):
 *
 * - `lanes.push:<lane>` (one a lane, 1): the hero walks the lane a little behind its side's wave (the minion of its side
 *   furthest along it, its **front**), fighting what comes; with no wave there, it waits by its side's furthest tower on
 *   the lane. It never steps into reach of one of their towers with no minion of its side there to take the shots, and
 *   falls back along the lane once outmatched where it stands (`backOdds`). Scored by the wave of its side on the lane,
 *   the odds at its front, the allies' heroes there already (two heroes of a side on one lane leave another lane alone)
 *   and how far the hero is from it: the lane with the most of its side's strength, and no ally on it, comes first.
 * - `lanes.back` (urgent, 10): a hero under `backAt` of its health goes home (by an ability that takes it home, where
 *   it has one and nothing is near, else on foot) and rests there until it is back at `returnAt`, or `restFor` seconds
 *   have passed: at home, micro's shopping buys it a potion and drinks it.
 * - `lanes.help` (1.3): an ally's hero in a fight with one of theirs, near enough, where the odds with it are good: the
 *   hero goes with it (the `escort` task), and back to its lane once the fight is over. A person's ping for help (the
 *   team's board) is one too.
 * - `lanes.camp` (0.6): with no wave of its side on any lane (before the first, between two), the hero takes the nearest
 *   camp of creeps it can beat.
 *
 * **Whom a hero hits** (`lanesTargets`, micro's picker): a minion its next hit kills (a last hit: what gives the
 * bounty), else one of their heroes not under one of their towers (a hero hit there turns the towers on the one who hit
 * it: `lanesPack`), else a building (a tower its side's minions are taking the shots of, their core), else the weakest
 * of the rest. Never a hero or anything else under their tower with no minion of its side in that tower's reach.
 *
 * Every number has a data form (`LanesPlayOptions`, the seat's `AiOptions.lanes` over the module's); which units it
 * commands and where home is have a function form.
 */

/**
 * How a lanes brain plays (`lanesPlay(options)`, the seat's `AiOptions.lanes` over it): its heroes' rest, how far it
 * goes for an ally or a camp, how near its wave it walks. Data, but for `units` and `home` as functions
 *
 * @beta
 */
export interface LanesPlayOptions {
	/**
	 * Which of its units it commands: its heroes when left out. The rest (the minions) are the lanes', and walk as they
	 * were sent
	 */
	units?: (ai: Brain, unit: EntityState) => boolean
	/** Where its heroes go to rest: a point, or a function. Its side's building by its side's ends of the lanes when left out (a core) */
	home?: Vec2 | ((ai: Brain) => Vec2 | undefined)
	/** Only these lanes, by their path's name: every lane of the map when left out */
	lanes?: string[]
	/** The share of its health under which a hero goes home to rest: 0.35 */
	backAt?: number
	/** The share at which a resting hero goes back out: 0.85 */
	returnAt?: number
	/** Seconds a hero rests at home at most, healed or not: 40 */
	restFor?: number
	/** Whether a hero going home uses an ability that takes it there (a recall), where nothing hostile is near: yes when left out */
	recall?: boolean
	/** The odds where a hero stands on its lane under which it falls back along it: 0.3 */
	backOdds?: number
	/** How many cells behind its side's wave a hero walks: 3 */
	behind?: number
	/** An ally's hero in a fight it goes to: within `reach` cells of it (30), where the odds with it are at least `odds` (0.4). `false` never */
	help?: false | { reach?: number; odds?: number }
	/** A camp it takes with no wave to walk with: within `reach` cells (50), where the odds against it are at least `odds` (0.6). `false` never */
	camps?: false | { reach?: number; odds?: number }
	/** Whether a hero hits the minion its next hit kills before anything else (a last hit): yes when left out */
	lastHits?: boolean
}

/**
 * What the lanes module remembers between thinks, as a save keeps it: the heroes resting, since when; when each last
 * used an ability that takes it home
 *
 * @beta
 */
export interface LanesPlayMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** The heroes resting, by id: the tick they turned for home */
	resting: Record<string, number>
	/** When each hero last set off home by its recall, by id */
	recalled: Record<string, number>
	/** When each resting hero was last sent home on foot, by id */
	sent: Record<string, number>
}

/**
 * A lane as one side reads it (`LanesPlay.lanes`): the path, measured from that side's end (`from`: the end its own
 * spawner stands at), its length
 *
 * @beta
 */
export interface LaneSide {
	/** The name of its path: what the goal and squad of the lane are named by (`lanes.push:mid`) */
	path: string
	/** The path's points in order, in cells */
	points: readonly Vec2[]
	/** The end of the lane that is its side's: 0 the first point's, 1 the last's */
	from: 0 | 1
	/** Cells from end to end, along it */
	length: number
}

/**
 * A lane as it stands this think, for one side: its waves' fronts (in cells along it from its side's end), who is on
 * it, the towers by it
 *
 * @beta
 */
export interface LaneState {
	/** The lane, as its side reads it */
	lane: LaneSide
	/** How far along its side's furthest minion is: none with no minion of its side on the lane */
	front?: number
	/** How far along their nearest minion is: none with none of theirs on it */
	theirFront?: number
	/** Its side's minions on it (the player's own and its allies'), and theirs */
	ours: EntityState[]
	/** Their minions on the lane */
	theirs: EntityState[]
	/** The heroes on it: its allies' (the player's own left out), and theirs */
	allies: EntityState[]
	/** Their heroes on the lane */
	enemies: EntityState[]
	/** The towers by it, its side's and theirs (theirs as remembered), with how far along each stands */
	ourTowers: { tower: EntityState; at: number }[]
	/** Their towers by the lane, each with how far along it stands in cells */
	theirTowers: { tower: EntityState; at: number }[]
}

/** How far from a lane's line a unit is on it */
const ON_LANE = 7
/** How far from a lane's line a tower is by it */
const BY_LANE = 9
/** How near a hero is to where it was sent to be there */
const THERE = 4
/** How far a hero's place on its lane moves before it is sent there again */
const MOVED = 4
/** How near home a hero is home */
const HOME = 8
/** How near an ally's hero one of theirs is for the two to be in a fight */
const FIGHTING = 10
/** How far behind where it stands a hero falls back to, where none of its side's towers is nearer */
const FALL_BACK = 14
/** Seconds between two recalls of a hero: one that was hurt in the channel walks */
const RECALL_AGAIN = 10

/**
 * Where a place is along a line of points, and how far off it: `along` in cells from the first point, `off` from the
 * line's nearest point. What every question of a lane comes to
 */
function measure(points: readonly Vec2[], at: Vec2): { along: number; off: number } {
	let best = Infinity
	let along = 0
	let walked = 0
	for (let i = 1; i < points.length; i++) {
		const a = points[i - 1]
		const dx = points[i].x - a.x
		const dz = points[i].z - a.z
		const lengthSq = dx * dx + dz * dz
		const length = Math.sqrt(lengthSq)
		const t = lengthSq > 0 ? Math.min(Math.max(((at.x - a.x) * dx + (at.z - a.z) * dz) / lengthSq, 0), 1) : 0
		const ox = at.x - (a.x + dx * t)
		const oz = at.z - (a.z + dz * t)
		const off = ox * ox + oz * oz
		if (off < best) {
			best = off
			along = walked + length * t
		}
		walked += length
	}
	return { along, off: Math.sqrt(best) }
}

/** The length of a line of points */
function lengthOf(points: readonly Vec2[]): number {
	let length = 0
	for (let i = 1; i < points.length; i++) length += Math.sqrt(distSq(points[i - 1], points[i]))
	return length
}

/** The point so far along a line of points from its first */
function pointAlong(points: readonly Vec2[], along: number): Vec2 {
	let left = Math.max(0, along)
	for (let i = 1; i < points.length; i++) {
		const a = points[i - 1]
		const length = Math.sqrt(distSq(a, points[i]))
		if (left <= length && length > 0) {
			const t = left / length
			return { x: a.x + (points[i].x - a.x) * t, z: a.z + (points[i].z - a.z) * t }
		}
		left -= length
	}
	return point(points[points.length - 1])
}

/**
 * Where a place is on a side's lane: how far along from the side's end, how far off the line
 *
 * @beta
 */
export function onLane(lane: LaneSide, at: Vec2): { along: number; off: number } {
	const measured = measure(lane.points, at)
	return { along: lane.from === 0 ? measured.along : lane.length - measured.along, off: measured.off }
}

/**
 * The point so far along a side's lane from its end
 *
 * @beta
 */
export function laneAt(lane: LaneSide, along: number): Vec2 {
	const clamped = Math.min(Math.max(along, 0), lane.length)
	return pointAlong(lane.points, lane.from === 0 ? clamped : lane.length - clamped)
}

/** A unit's share of its health */
function health(ai: Brain, unit: EntityState): number {
	const max = unit.maxHealth ?? ai.view.strength.statsOf(unit).health
	return max > 0 ? unit.health / max : 1
}

/** How far a tower reaches: its attack's range and its size, a cell more */
function reachOf(ai: Brain, tower: EntityState): number {
	return farthestReach(ai.view.def(tower), ai.view.strength.statsOf(tower)) + ai.view.def(tower).radius + 1
}

/** Their towers, as remembered: buildings of theirs that attack */
const theirTowers = (ai: Brain): UnitSet =>
	ai.cache('lanes.theirTowers', () =>
		ai.view.enemies
			.known()
			.buildings()
			.alive()
			.where((_entity, def) => !!def.attacks?.length)
	)

/** Whether a place is in reach of one of their towers with no minion of its side in that tower's reach to take the shots */
function exposed(ai: Brain, at: Vec2, pad = 0): boolean {
	for (const tower of theirTowers(ai)) {
		const reach = reachOf(ai, tower) + pad
		if (distSq(tower, at) > reach * reach) continue
		const covered = ai.view.all
			.units()
			.alive()
			.near(tower, reachOf(ai, tower))
			.where((unit) => ai.view.isFriendly(unit) && !heroOfState(unit) && !ai.view.def(unit).hero)
		if (!covered.length) return true
	}
	return false
}

/**
 * Whom a hero of a lanes brain hits (micro's `targets`, the file's comment): the minion its next hit kills, one of their
 * heroes not under their tower, a building (a tower its side's minions take the shots of), the weakest of the rest; never
 * what stands where their tower would turn on it
 *
 * @beta
 */
export const lanesTargets =
	(options: Pick<LanesPlayOptions, 'lastHits'> = {}): TargetPicker =>
	(ai, squad, foes) => {
		const { view } = ai
		const hitters = squad.units()
		const middle = hitters.centre()
		if (!middle) return undefined
		// what it may hit at all: not where their tower would turn on it (a hero hit under it), not a tower with nothing to tank it
		const safe = foes.where((foe, def) => {
			// a tower with its side's minions in its reach to take its shots; any other building out of their towers' reach
			if (def.kind === 'building') return def.attacks?.length ? !exposed(ai, foe, -reachOf(ai, foe)) : !exposed(ai, foe)
			if (def.hero || heroOfState(foe))
				return !theirTowers(ai).some((tower) => {
					const reach = reachOf(ai, tower) + 2
					return distSq(tower, foe) <= reach * reach
				})
			return !exposed(ai, foe)
		})
		if (!safe.length) return undefined
		const nearest = (set: readonly EntityState[]) =>
			set.reduce<EntityState | undefined>((best, each) => (!best || distSq(each, middle) < distSq(best, middle) ? each : best), undefined)
		// a last hit: a minion the hardest hitter's next blow kills
		if (options.lastHits !== false) {
			const blow = Math.max(0, ...hitters.map((unit) => view.strength.statsOf(unit).attackDamage))
			const dying = safe.where((foe, def) => def.kind === 'unit' && !def.hero && !heroOfState(foe) && foe.health <= blow)
			const last = nearest(dying.items)
			if (last) return last
		}
		const heroes = safe.where((foe, def) => !!def.hero || !!heroOfState(foe))
		if (heroes.length) return heroes.items.reduce((best, each) => (health(ai, each) < health(ai, best) ? each : best))
		const buildings = safe.buildings()
		if (buildings.length) return nearest(buildings.items)
		return safe.items.reduce((best, each) =>
			each.health < best.health || (each.health === best.health && distSq(each, middle) < distSq(best, middle)) ? each : best
		)
	}

/**
 * The lanes of a lanes brain, read as its side sees them, and what its heroes do on them (`ai.module('lanes')`'s
 * `play`): the module's goals read it
 *
 * @beta
 */
export class LanesPlay {
	/** What the play keeps between thinks, as `LanesPlayMemory`: the heroes resting and when each was sent home */
	readonly memory: LanesPlayMemory = { v: 1, resting: {}, recalled: {}, sent: {} }
	private sides: LaneSide[] | undefined

	constructor(
		/** The brain it plays for */
		readonly ai: Brain,
		/** How it plays: the module's, the seat's over it */
		readonly options: LanesPlayOptions
	) {}

	/** The lanes as its side reads them: each measured from the end its side's spawner stands at. None it has no end of */
	lanes(): readonly LaneSide[] {
		if (this.sides) return this.sides
		const { view } = this.ai
		const only = this.options.lanes
		const ours = (end: Lane['ends'][number]) => !!end && (end.player === view.playerId || view.player(end.player)?.relation === 'ally')
		const found: LaneSide[] = []
		for (const lane of view.lanes()) {
			if (only && !only.includes(lane.path)) continue
			const from = ours(lane.ends[0]) ? 0 : ours(lane.ends[1]) ? 1 : undefined
			if (from === undefined) continue
			found.push({ path: lane.path, points: lane.points, from, length: lengthOf(lane.points) })
		}
		// found once the players are known: a view with no players yet (before the first snapshot) is asked again
		if (view.players.length) this.sides = found
		return found
	}

	/** A lane of its side's, by its path's name */
	lane(path: string): LaneSide | undefined {
		return this.lanes().find((lane) => lane.path === path)
	}

	/** The units it commands: its heroes, or what `units` says. Alive */
	commanded(units: UnitSet = this.ai.view.mine): UnitSet {
		const { units: commands } = this.options
		const alive = units.units().alive()
		return commands ? alive.where((unit) => commands(this.ai, unit)) : alive.heroes()
	}

	/**
	 * Where its heroes rest: `home`, else its side's building nearest the middle of its side's ends of the lanes (a core),
	 * else that middle, else its first building
	 */
	home(): Vec2 | undefined {
		const { home } = this.options
		if (home) return typeof home === 'function' ? home(this.ai) : point(home)
		const ends = this.lanes().map((lane) => laneAt(lane, 0))
		if (ends.length) {
			const middle = { x: ends.reduce((sum, end) => sum + end.x, 0) / ends.length, z: ends.reduce((sum, end) => sum + end.z, 0) / ends.length }
			// the building of its side there (a core, a fountain), where there is one: what heals and guards it
			const { view } = this.ai
			const building = view.all
				.buildings()
				.alive()
				.where((entity) => view.isFriendly(entity))
				.near(middle, HOME * 2)
				.nearest(middle)
			return building ? point(building) : middle
		}
		const first = this.ai.view.home()
		return first && point(first)
	}

	/** Each lane as it stands this think: fronts, minions, heroes, towers. Once a think */
	states(): readonly LaneState[] {
		return this.ai.cache('lanes.states', () => this.lanes().map((lane) => this.stateOf(lane)))
	}

	/** One lane as it stands this think */
	state(path: string): LaneState | undefined {
		return this.states().find((state) => state.lane.path === path)
	}

	private stateOf(lane: LaneSide): LaneState {
		const { ai } = this
		const { view } = ai
		const state: LaneState = { lane, ours: [], theirs: [], allies: [], enemies: [], ourTowers: [], theirTowers: [] }
		for (const unit of view.all.units().alive()) {
			const friendly = view.isFriendly(unit)
			if (!friendly && !(view.isHostile(unit) && !view.isCreep(unit))) continue
			const { along, off } = onLane(lane, unit)
			if (off > ON_LANE) continue
			const hero = !!view.def(unit).hero || !!heroOfState(unit)
			if (hero) {
				if (!friendly) state.enemies.push(unit)
				else if (unit.owner !== view.playerId) state.allies.push(unit)
				continue
			}
			if (friendly) {
				state.ours.push(unit)
				if (state.front === undefined || along > state.front) state.front = along
			} else {
				state.theirs.push(unit)
				if (state.theirFront === undefined || along < state.theirFront) state.theirFront = along
			}
		}
		const towers = view.all
			.known()
			.buildings()
			.alive()
			.where((_entity, def) => !!def.attacks?.length)
		for (const tower of towers) {
			const { along, off } = onLane(lane, tower)
			if (off > BY_LANE) continue
			if (view.isFriendly(tower)) state.ourTowers.push({ tower, at: along })
			else if (view.isHostile(tower) && !view.isCreep(tower)) state.theirTowers.push({ tower, at: along })
		}
		return state
	}

	/**
	 * Where a hero walks on a lane now: a little behind its side's front; with no wave there, by its side's furthest tower
	 * on it (or a little out of its end); never into reach of a tower of theirs that no minion of its side is in reach of
	 */
	spot(path: string): Vec2 | undefined {
		const state = this.state(path)
		if (!state) return undefined
		const { lane } = state
		const behind = this.options.behind ?? 3
		let along: number
		if (state.front !== undefined) along = state.front - behind
		else along = Math.max(6, ...state.ourTowers.map((each) => each.at - 2))
		// not into a tower's reach that its side's minions are not taking the shots of
		for (const { tower, at } of state.theirTowers) {
			const reach = reachOf(this.ai, tower)
			const covered = state.ours.some((unit) => distSq(unit, tower) <= reach * reach)
			if (!covered && along > at - reach - 1) along = at - reach - 1
		}
		return laneAt(lane, Math.max(0, along))
	}

	/**
	 * What is at stake on a lane, 0..1: how far along its side's wave is (a tower of theirs to take, their core), or how
	 * near its side's end theirs is (its own towers under attack), whichever is more
	 */
	stake(path: string): number {
		const state = this.state(path)
		if (!state) return 0
		const { length } = state.lane
		const ours = state.front === undefined ? 0 : state.front / length
		const theirs = state.theirFront === undefined ? 0 : 1 - state.theirFront / length
		return Math.min(1, Math.max(ours, theirs))
	}

	/** Where a hero outmatched on a lane falls back to: its side's nearest tower behind it, or so far back along it */
	fallBack(path: string, from: Vec2): Vec2 | undefined {
		const state = this.state(path)
		if (!state) return undefined
		const { along } = onLane(state.lane, from)
		const behind = state.ourTowers.filter((each) => each.at < along - 2).sort((a, b) => b.at - a.at)[0]
		return behind ? laneAt(state.lane, behind.at - 2) : laneAt(state.lane, along - FALL_BACK)
	}

	/** The odds of its side against theirs where a unit stands (`Strength.odds`): their towers that reach there count */
	oddsAt(at: Vec2, reach = LANE_ENGAGED): number {
		const { view } = this.ai
		const near = view.all.units().alive().near(at, reach)
		const ours = near.where((unit) => view.isFriendly(unit))
		const theirs = [...near.where((unit) => view.isHostile(unit)).items]
		for (const tower of theirTowers(this.ai)) {
			const towerReach = reachOf(this.ai, tower)
			if (distSq(tower, at) <= towerReach * towerReach) theirs.push(tower)
		}
		return theirs.length ? view.strength.odds(ours, theirs) : 1
	}

	/** The heroes resting, alive */
	resting(): readonly EntityState[] {
		return this.commanded().where((hero) => this.memory.resting[hero.id] !== undefined).items
	}

	/** Heroes turned for home, those back out: what the `lanes.back` goal reads. Each think, before the goals */
	think(): void {
		const { ai } = this
		const { memory } = this
		const backAt = this.options.backAt ?? 0.35
		const returnAt = this.options.returnAt ?? 0.85
		const restFor = (this.options.restFor ?? 40) * ai.session.tickRate
		const heroes = this.commanded()
		for (const id in memory.resting) if (!heroes.has(Number(id))) delete memory.resting[id]
		for (const id in memory.recalled) if (!heroes.has(Number(id))) delete memory.recalled[id]
		for (const id in memory.sent) if (memory.resting[id] === undefined) delete memory.sent[id]
		for (const hero of heroes) {
			const share = health(ai, hero)
			const since = memory.resting[hero.id]
			if (since === undefined) {
				if (share < backAt) {
					memory.resting[hero.id] = ai.tick
					ai.decide(`${hero.type} ${hero.id} goes home to rest at ${Math.round(share * 100)}%`, { kind: 'lanes' })
				}
			} else if (share >= returnAt || ai.tick - since >= restFor) {
				delete memory.resting[hero.id]
				ai.decide(`${hero.type} ${hero.id} rested, back out at ${Math.round(share * 100)}%`, { kind: 'lanes' })
			}
		}
	}

	/**
	 * Sends a resting hero home: by an ability that takes it there (one whose effects, at its end, teleport home), where
	 * it has one ready and nothing hostile is near; else on foot. Nothing while it channels, or once home
	 */
	sendHome(hero: EntityState): void {
		const { ai } = this
		const home = this.home()
		if (!home || !hero.own || hero.own.hidden) return
		if (distSq(hero, home) <= HOME * HOME || hero.own.order === 'cast') return
		const recalled = this.memory.recalled[hero.id]
		const safe = !ai.view.hostile.alive().near(hero, 12).length
		if (this.options.recall !== false && safe && (recalled === undefined || ai.tick - recalled >= RECALL_AGAIN * ai.session.tickRate)) {
			const ability = hero.own.abilities?.find((state) => {
				if (state.level < 1 || state.cooldown > 0 || state.charges === 0) return false
				const def = ai.registry.ability(state.id)
				return [...def.effects, ...(def.channel?.finished ?? [])].some((effect) => effect.type === 'teleport' && effect.to === 'home')
			})
			if (ability) {
				this.memory.recalled[hero.id] = ai.tick
				ai.send({ type: 'cast', entities: [hero.id], ability: ability.id })
				ai.decide(`${hero.type} ${hero.id} recalls home`, { kind: 'lanes' })
				return
			}
		}
		if (hero.own.order === 'move') return
		const sent = this.memory.sent[hero.id]
		if (sent !== undefined && ai.tick - sent < RESEND * ai.session.tickRate) return
		this.memory.sent[hero.id] = ai.tick
		ai.send({ type: 'order', entities: [hero.id], order: { type: 'move', point: home } })
	}

	/** An ally's hero in a fight one of its heroes could go to: the most hurt, near enough; or a person's call for help */
	call(from: Vec2): Vec2 | undefined {
		const help = this.options.help
		if (help === false) return undefined
		const { ai } = this
		const { view } = ai
		const reach = help?.reach ?? 30
		const theirHeroes = view.enemies
			.units()
			.alive()
			.where((unit, def) => !!def.hero || !!heroOfState(unit))
		let best: EntityState | undefined
		for (const ally of view.allies.units().alive().heroes()) {
			if (distSq(ally, from) > reach * reach || !theirHeroes.near(ally, FIGHTING).length) continue
			if (!best || health(ai, ally) < health(ai, best)) best = ally
		}
		if (best) return point(best)
		const ping = ai.area(Team).enabled
			? ai
					.area(Team)
					.requests('help')
					.find((request) => request.by === 'ping' && distSq(request.at, from) <= reach * reach)
			: undefined
		return ping && point(ping.at)
	}

	/** The ally's hero nearest a place: what a hero helping goes with */
	allyAt(at: Vec2): EntityState | undefined {
		return this.ai.view.allies.units().alive().heroes().near(at, 2).first()
	}

	/** The nearest camp it may take from a place: not cleared, in reach, its creeps (as seen) beatable */
	camp(hero: EntityState): Vec2 | undefined {
		const camps = this.options.camps
		if (camps === false) return undefined
		const { ai } = this
		const { view } = ai
		const reach = camps?.reach ?? 50
		const odds = camps?.odds ?? 0.6
		let best: { at: Vec2; d: number } | undefined
		for (const camp of view.camps()) {
			if (camp.cleared) continue
			const d = distSq(camp, hero)
			if (d > reach * reach || (best && d >= best.d)) continue
			// as seen; a camp out of sight by its levels against the hero's
			const creeps = view.creeps.alive().near(camp, 8)
			const beatable = creeps.length ? view.strength.odds([hero], creeps) >= odds : camp.level <= 2 + 2 * (heroOfState(hero)?.level ?? 1)
			if (beatable) best = { at: { x: camp.x, z: camp.z }, d }
		}
		return best?.at
	}
}

/** The kit's lane task: a hero walks a lane behind its side's wave (`LanesPlay.spot`), falling back once outmatched */
const PUSH = defineTask({ id: 'lanes.push', start(ai, squad, state) {
		state.phase = 'going'
		state.phaseSince = ai.tick
		pushOn(ai, squad, state, true)
	},
	think(ai, squad, state) {
		pushOn(ai, squad, state, false)
	},
	where: (ai, _squad, state) => playOf(ai)?.spot(state.data.lane as string),
	handles: ['retreat', 'regroup', 'reinforce'],
	standing: true })

/** The lanes module's play, where the brain has one */
const playOf = (ai: Brain): LanesPlay | undefined => ai.module(LANES)?.play

/** A hero on its lane: to its spot, fighting on the way; back along it when outmatched */
function pushOn(ai: Brain, squad: Squad, state: TaskState, first: boolean): void {
	const play = playOf(ai)
	const path = state.data.lane as string
	const lane = play?.state(path)
	const middle = squad.centre()
	if (!play || !lane || !middle) {
		squad.finish('lost')
		return
	}
	const fighting = ai.view.hostile.alive().near(middle, LANE_ENGAGED).length > 0
	// outmatched where it stands: back along the lane (a retreat, which micro leaves alone), then on again
	if (fighting && play.oddsAt(middle) < (play.options.backOdds ?? 0.3)) {
		const to = play.fallBack(path, middle)
		if (to) {
			ai.decide(`squad ${squad.name} falls back along ${path} to ${where(to)}: outmatched (odds ${play.oddsAt(middle).toFixed(2)})`, {
				kind: 'lanes'
			})
			squad.retreat(to, 'outmatched on its lane')
			return
		}
	}
	const spot = play.spot(path)!
	const phase = lane.front !== undefined ? 'pushing' : 'waiting'
	if (state.phase !== phase) {
		state.phase = phase
		state.phaseSince = ai.tick
	}
	// in a fight, micro has it: sent on only once the fight is over, or standing idle
	const idle = squad.idleUnits()
	if (fighting && !idle.length) return
	const sentTo = state.memory.at as Vec2 | undefined
	const moved = !sentTo || distSq(sentTo, spot) > MOVED * MOVED
	const away = squad.units().some((unit) => distSq(unit, spot) > THERE * THERE)
	if (!first && !(away && (moved || (idle.length && squad.mayResend())))) return
	state.memory.at = point(spot)
	squad.fight(spot)
}

/**
 * The lanes module, with the play it runs (`LanesPlay`): what the tests reach
 *
 * @beta
 */
export interface LanesModule extends AiModule {
	/** The lanes play the module runs */
	play: LanesPlay
}

/**
 * What finds a lanes brain's module with its shape (`ai.module(LANES)`)
 *
 * @beta
 */
export const LANES = moduleKey<LanesModule>('lanes')

/** The goals of a lanes brain over its play (the file's comment) */
function laneGoals(ai: Brain, play: LanesPlay): GoalDef[] {
	/** Its heroes free to go: alive, not resting */
	const free = (available: UnitSet) => play.commanded(available).where((hero) => play.memory.resting[hero.id] === undefined)
	const nearestTo = (set: UnitSet, at: Vec2 | undefined) => (at ? set.nearest(at) : set.first())
	const lanes = (ai.session.can.computer?.lanes() ?? [])
		.map((lane) => lane.path)
		.filter((path) => !play.options.lanes || play.options.lanes.includes(path))
	const push = lanes.map((path) => {
		const id = `lanes.push:${path}`
		return defineGoal({
			id,
			weight: 1,
			commitment: 30,
			considerations: [
				consider('a lane of its side', () => (play.lane(path) ? 1 : 0), curve.step(1)),
				consider('a hero free', () => free(ai.view.mine).length, curve.step(1)),
				// the lane with the most of its side's strength first; one with none still worth a hero waiting by its tower
				consider(
					'its wave on it',
					() => ai.view.strength.sum(play.state(path)?.ours ?? []),
					curve.custom((x) => 0.3 + 0.7 * (1 - exp(-x / 60)))
				),
				// where its side is winning (its wave far along: a tower to take, their core) or losing (theirs at its towers)
				consider(
					'what is at stake',
					() => play.stake(path),
					curve.custom((x) => 0.4 + 0.6 * x)
				),
				consider(
					'the odds at its front',
					() => {
						const spot = play.spot(path)
						return spot ? play.oddsAt(spot, 14) : 0
					},
					curve.custom((odds) => 0.2 + odds)
				),
				// two heroes of a side on a lane leave another to their heroes; a third, more so
				consider('allies already on it', () => play.state(path)?.allies.length ?? 0, curve.inverse(2)),
				consider(
					'how far its hero is',
					() => {
						const spot = play.spot(path)
						const hero = nearestTo(free(ai.view.mine), spot)
						return hero && spot ? Math.sqrt(distSq(hero, spot)) : 0
					},
					curve.inverse(60)
				)
			],
			claims: {
				// one hero a lane: the nearest of those free to it, so that two heroes of a player take two lanes
				units: (_ai, available) => {
					const hero = nearestTo(free(available), play.spot(path))
					return hero ? [hero] : []
				}
			},
			run: (_ai, claimed) => {
				const squad = claimed.squad(id, claimed.units, { retreatAt: false })
				// given as made, and again once a fall back along it is over
				if (squad.idle) squad.task(PUSH, { lane: path })
			}
		})
	})
	const back = defineGoal({
		id: 'lanes.back',
		weight: 10,
		urgent: true,
		commitment: 0,
		considerations: [consider('a hero to rest', () => play.resting().length, curve.step(1))],
		claims: { units: () => play.resting() },
		run: (ai, claimed) => {
			// one that turned for home while another goal had it: taken from that goal; one rested: let go of
			const hold = ai.goals.held('lanes.back')
			const resting = play.resting()
			const fresh = resting.filter((hero) => !hold?.units.includes(hero.id)).map((hero) => hero.id)
			if (fresh.length) {
				ai.goals.take(fresh, 'urgent')
				ai.goals.give('lanes.back', fresh)
			}
			const rested = claimed.units.where((hero) => play.memory.resting[hero.id] === undefined).ids()
			if (rested.size) ai.goals.drop('lanes.back', rested)
			// on its own: no squad, so micro's shopping finds it with nothing to do at home
			for (const hero of resting) play.sendHome(hero)
		}
	})
	const help = defineGoal({
		id: 'lanes.help',
		weight: 1.3,
		commitment: 6,
		considerations: [
			consider(
				'an ally in a fight near',
				() => {
					const hero = free(ai.view.mine).first()
					return hero && play.call(hero) ? 1 : 0
				},
				curve.step(1)
			),
			consider(
				'the odds there with it',
				() => {
					const hero = free(ai.view.mine).first()
					const at = hero && play.call(hero)
					if (!hero || !at) return 0
					const near = ai.view.all.units().alive().near(at, 12)
					const theirs = near.where((unit) => ai.view.isHostile(unit))
					return theirs.length ? ai.view.strength.odds([...near.where((unit) => ai.view.isFriendly(unit)).items, hero], theirs) : 1
				},
				curve.custom((odds) => (odds >= ((play.options.help || {}).odds ?? 0.4) ? odds : 0))
			)
		],
		claims: {
			units: (_ai, available) => {
				const heroes = free(available)
				const hero = heroes.first()
				const at = hero && play.call(hero)
				const chosen = at && heroes.nearest(at)
				return chosen ? [chosen] : []
			}
		},
		run: (ai, claimed) => {
			const hero = claimed.units.first()
			const at = hero && play.call(hero)
			if (!hero || !at) return
			const ally = play.allyAt(at)
			const squad = claimed.squad('lanes.help', claimed.units, { retreatAt: false })
			if (claimed.first) ai.decide(`${hero.type} ${hero.id} goes to help at ${where(at)}`, { kind: 'lanes' })
			if (squad.idle || (ally && squad.current?.kind !== 'escort')) {
				if (ally) squad.escort(ally.id)
				else squad.attack(at)
			}
		}
	})
	const camp = defineGoal({
		id: 'lanes.camp',
		weight: 0.6,
		commitment: 15,
		considerations: [
			consider('no wave to walk with', () => play.states().filter((state) => state.ours.length > 0).length, curve.inverse(0.01)),
			consider(
				'a camp it can take',
				() => {
					const hero = free(ai.view.mine).first()
					return hero && play.camp(hero) ? 1 : 0
				},
				curve.step(1)
			)
		],
		claims: {
			units: (_ai, available) => {
				const hero = free(available).first()
				return hero && play.camp(hero) ? [hero] : []
			}
		},
		run: (_ai, claimed) => {
			const hero = claimed.units.first()
			const at = hero && play.camp(hero)
			const squad = claimed.squad('lanes.camp', claimed.units, { retreatAt: false })
			if (squad.idle && at) squad.creep(at)
		}
	})
	return [...push, back, ...(play.options.help === false ? [] : [help]), ...(play.options.camps === false ? [] : [camp])]
}

/**
 * The module of a lanes brain: the lanes read for its side, its heroes' rest, and its goals put on the picker (the
 * file's comment). Its options under the brain's settings (`AiSettings.lanes`)
 *
 * @beta
 */
export const lanesPlay = (options: LanesPlayOptions = {}): AiModuleDef =>
	defineModule({ id: 'lanes', make: (ai: Brain): LanesModule => {
		const play = new LanesPlay(ai, { ...options, ...ai.settings.lanes })
		ai.squads.define(PUSH)
		ai.goals.add(...laneGoals(ai, play))
		return {
			id: 'lanes',
			version: 1,
			phase: 'decide',
			play,
			think: () => play.think(),
			save: () => structuredClone(play.memory),
			// written into the same object: the goals' closures read it
			restore: (data) => {
				const kept = data && typeof data === 'object' ? (data as Partial<LanesPlayMemory>) : {}
				play.memory.resting = { ...kept.resting }
				play.memory.recalled = { ...kept.recalled }
				play.memory.sent = { ...kept.sent }
			},
			inspect: () => ({
				lanes: play.states().map((state) => ({
					lane: state.lane.path,
					front: state.front === undefined ? undefined : Math.round(state.front),
					theirFront: state.theirFront === undefined ? undefined : Math.round(state.theirFront),
					ours: state.ours.length,
					theirs: state.theirs.length
				})),
				resting: Object.keys(play.memory.resting).map(Number)
			})
		}
	} })

/**
 * The engine's computer player for a game of lanes (`lanesPack`): a brain of its rules, the words, `lanesPlay`, the
 * team, the picker, squads and micro (the file's comment). Heroes walk the lanes with their waves, rest at home when
 * hurt, help an ally's hero, take a camp with no wave to walk with. A variant is `lanesBrain.with({ ... })`; a game's
 * own lanes brain is `lanesBrainOf({ id, lanes, ... })`
 *
 * @beta
 */
export function lanesBrainOf(def: BrainExtension & { id: string; lanes?: LanesPlayOptions }): BrainDef {
	const { lanes, modules = [], settings, ...rest } = def
	return defineBrain({
		...rest,
		settings: {
			...settings,
			// heroes are its to bring home (`lanes.back`), not micro's to send off alone; whom they hit, the lanes' way
			micro: { heroesFlee: false, unitsFlee: false, focusEvery: 2, targets: lanesTargets(lanes), ...settings?.micro },
			// the minions are the lanes', so a call for help is the lanes' goal's to answer (`lanes.help`), and it asks for none
			team: { defendUsers: false, askForHelp: false, ...settings?.team }
		},
		modules: [
			// its own rules first, as every brain's: what a rule takes is not given orders by the rest
			defineModule({ id: 'rules', make: (ai: Brain) => (rules(ai.def.rules ?? []) as (ai: Brain) => AiModule)(ai) }),
			words(),
			team(),
			lanesPlay(lanes),
			...modules,
			goals(),
			squads(),
			micro()
		]
	})
}

/**
 * The engine's computer player for a game of lanes, as it is: `lanesBrainOf({ id: 'core.lanes' })`. List it in the
 * game's `Rules.brains` and seat it (`world.computers.seat(player, { brain: lanesBrain })`)
 *
 * @beta
 */
export const lanesBrain: BrainDef = lanesBrainOf({ id: 'core.lanes' })
