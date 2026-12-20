import { shapeBounds } from '#engine/areas'
import { distSq, type Vec2 } from '#engine/math'
import type { EntityState } from '#engine/session/protocol'
import { type Brain, type BrainDef, type BrainExtension } from './brain'
import { type AiModule, type AiModuleDef, defineModule } from './module'
import { defineBrain } from './define'
import { consider, type Consideration, curve, defineGoal, type GoalDef, goals } from './goals'
import { micro } from './micro'
import type { AiRole } from './roles'
import { type AiAction, type AiCondition, evaluate, rules, words } from './rules'
import { type Squad, squads } from './squads'
import type { UnitSet } from './view'
import { point, where } from './geometry'

/*
 * The mission brain (AI plan, D4): a computer player for a mission, made of the few parts a mission needs. Before it, a
 * mission had the whole melee player (which builds, trains, scouts and sends waves on its own clock: rarely what a
 * story wants) or wrote everything itself in a system beside the computer. Now it lists parts:
 *
 *   missionBrain({
 *     id: 'campaign.redHand',
 *     modules: [holdPosition('camp'), guard('camp hall'), patrol(['ford', 'mill'])],
 *     rules: [when.told('raid').do({ say: 'attack', data: { at: 'hall' } })]
 *   })
 *
 * `missionBrain` is `defineBrain` with what every mission's computer has: its rules (`BrainDef.rules`) and the words
 * every brain may be told (B2), the goals' picker (B1), squads (C1) and micro (C2). Nothing builds, trains, gathers,
 * scouts or defends its bases the melee player's way (C4's `defence()` calls whole squads home to a raid, a guard and a
 * patrol with them): a mission says who holds what with its parts, and adds the kit's module for anything more.
 *
 * **The parts.** Each is a module that puts one goal on the picker (a goal holds units, so the parts, the words and a
 * rule's orders never fight over a unit: B1's "who may move a unit"), and remembers what it needs in the brain's memory:
 *
 * - `holdPosition(place)`: the units there hold it, fighting what comes within its reach and going back after.
 * - `patrol(points)`: a round of places walked again and again, fighting what is met.
 * - `guard(entity)`: units stay by a unit (they follow it) or a building (they hold round it) and fight what comes.
 * - `ambush(place, { then })`: units wait on hold, and spring once a rival walks into reach; then go back to wait,
 *   stay, or do what `then` says (a word, a function).
 * - `waveFrom(place, { group, every })`: the units that come out of a spawner (what the mission's own rules spawn, or a
 *   building that trains them) are gathered there and sent as a wave once there are enough, or every so often.
 * - `fleeWhen(condition)`: when it holds, the army runs (home, or to a place), and comes back when it no longer does.
 * - `surrenderWhen(condition)`: when it holds, the computer gives up (the engine's `surrender` command).
 *
 * **Its own units.** A part takes its units once, as it is first picked (those at its place, or those its `units`
 * say), and remembers them by id: a word that took them for a while (`attack`) gives them back to it after, and they
 * walk back to their post, wherever the word took them. With `refill`, units that come later and fit are taken too.
 *
 * Every part has a data form (places by name, conditions as data) and a function form (`units` as a function, a target
 * as a function, `then` as a function): a mission's JSON can hold the first.
 */

/**
 * Where a mission's part is: a point, or a name the map or the rules gave an entity (`world.named`) or a region of the
 * map
 *
 * @beta
 */
export type MissionPlace = Vec2 | string

/**
 * Which of its units a part takes, as data: those named (`named`), of a type, a role or a tag, near a place (`near`,
 * `within`), at most so many (`count`, the nearest the part's place first). Its fighters (soldiers and heroes) where
 * none of `named`, `type`, `role`, `tag` is given
 *
 * @beta
 */
export interface MissionUnitsData {
	/** Entities the map or the rules named (`world.named`): those of them that are its own */
	named?: string[]
	/** Of a type, or of any of a list */
	type?: string | string[]
	/** Only units of this role; the role is inferred or declared for the unit type (`RoleTable`) */
	role?: AiRole
	/** Only units of a type with this tag */
	tag?: string
	/** Near a place */
	near?: MissionPlace
	/** How near `near` (the part's reach when left out) */
	within?: number
	/** At most so many, the nearest the part's place first */
	count?: number
}

/**
 * Which of its units a part takes: data (`MissionUnitsData`), or a function choosing from those it may have
 * (`available`: what no goal holds, and what goals it may take from hold)
 *
 * @beta
 */
export type MissionUnits = MissionUnitsData | ((ai: Brain, available: UnitSet) => Iterable<EntityState>)

/**
 * What every part of a mission takes
 *
 * @beta
 */
export interface MissionPartOptions {
	/**
	 * Its id: the module's, the goal's and the squad's, what the report and the log name it by. `mission.<part>:<place>`
	 * when left out (`mission.hold:camp`); give one where two parts of a kind share a place
	 */
	id?: string
	/** Which of its units it takes, once, as it is first picked: those at its place when left out (its fighters for `fleeWhen`) */
	units?: MissionUnits
	/** Whether units that come later and fit `units` are taken too: no when left out (`waveFrom` always takes what comes) */
	refill?: boolean
	/** Only while this holds: the part lets go of its units while it does not (a condition, as data or a function) */
	when?: AiCondition
	/** What it is worth against the brain's other goals: 1 when left out (10 for `fleeWhen`) */
	weight?: number
}

/**
 * What a part remembers between thinks, as a save keeps it: its own units, and what its kind adds (an ambush's spring,
 * a wave's count)
 *
 * @beta
 */
export interface MissionPartMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** Whether it took its units yet: they are taken once */
	took: boolean
	/** Its own units, by id: what it takes back after a word or a rule had them */
	units: number[]
	/** An ambush: the tick it sprang at, while sprung; how many times it sprang; whether its `then` was done */
	sprung?: number
	/** How many times the ambush sprang */
	times?: number
	/** Whether the ambush's `then` was carried out */
	acted?: boolean
	/** A wave: how many were sent; the tick the last went at (or the part began at) */
	sent?: number
	/** The tick the last wave was sent at, or the part began at */
	last?: number
	/** `surrenderWhen`: whether it gave up */
	done?: boolean
}

/**
 * The mission brain's definition: a brain's (`BrainDef`) with the parts given as `modules`, after the ones every mission
 * has. Its `id` is what a save remembers the seat by: list the brain in `Rules.brains`
 *
 * @beta
 */
export interface MissionBrainDef extends BrainExtension {
	/** The brain's id, which a save remembers the seat by and which `Rules.brains` lists it under */
	id: string
}

/** How far a part reaches round its place, where neither it nor a region says: what holds a camp holds this much round it */
const REACH = 10
/** How much past its reach a part's units are looked for as it first takes them */
const TAKE_PAST = 8
/** How near a spawner a unit has come out of it */
const SPAWN_REACH = 10
/** How far a unit with nowhere to run to runs from the nearest rival */
const FLEE_AWAY = 20

/** A place as an id writes it */
const nameOf = (place: MissionPlace) => (typeof place === 'string' ? place : `${Math.round(place.x)},${Math.round(place.z)}`)

/**
 * Where a place is for the player: a point as it is; a name, the entity it names where the player knows of it, else the
 * middle of the region of that name. Nothing for a name it does not know
 */
function placeOf(ai: Brain, place: MissionPlace): Vec2 | undefined {
	if (typeof place !== 'string') return point(place)
	const named = ai.view.named(place)
	if (named) return point(named)
	const region = ai.view.region(place)
	return region && { x: region.shape.x, z: region.shape.z }
}

/** How far a part reaches round its place: what it was given, else a region's size, else `REACH` */
function reachOf(ai: Brain, place: MissionPlace, given: number | undefined): number {
	if (given !== undefined) return given
	if (typeof place === 'string' && !ai.view.named(place)) {
		const shape = ai.view.region(place)?.shape
		if (shape) {
			const { x0, z0, x1, z1 } = shapeBounds(shape)
			return Math.max(x1 - x0, z1 - z0) / 2
		}
	}
	return REACH
}

/** The part's `when`, as a consideration that vetoes it while the condition does not hold */
const whenOf = (condition: AiCondition | undefined): Consideration[] =>
	condition === undefined ? [] : [consider('its condition holds', (ai) => (evaluate(condition, ai) ? 1 : 0), curve.step(1))]

/** Does an action: a function of the brain, or a word it tells itself (`{ say, data }`) */
function act(ai: Brain, action: AiAction): void {
	if (typeof action === 'function') action(ai)
	else ai.tell(action.say, action.data, ai.tick)
}

/**
 * The units a part's `units` choose of those it may have: the data form read (named, type, role, tag, near, count), or
 * the function asked; its fighters at its place where `fallback` says so
 */
function choose(ai: Brain, units: MissionUnits, available: UnitSet, around: Vec2 | undefined, reach: number): EntityState[] {
	if (typeof units === 'function') return [...units(ai, available)]
	let set = available.units().alive()
	if (units.named) {
		const names = units.named
		set = set.where((entity) => entity.name !== undefined && names.includes(entity.name))
	} else if (units.type === undefined && units.role === undefined && units.tag === undefined) set = set.fighters()
	if (units.type !== undefined) {
		const types = Array.isArray(units.type) ? units.type : [units.type]
		set = set.where((entity) => types.includes(entity.type))
	}
	if (units.role !== undefined) set = set.withRole(units.role)
	if (units.tag !== undefined) set = set.withTag(units.tag)
	if (units.near !== undefined) {
		const near = placeOf(ai, units.near)
		if (!near) return []
		set = set.near(near, units.within ?? reach)
	}
	const chosen = [...set]
	if (units.count !== undefined && around) {
		chosen.sort((a, b) => distSq(a, around) - distSq(b, around) || a.id - b.id)
		return chosen.slice(0, Math.max(0, units.count))
	}
	return units.count !== undefined ? chosen.slice(0, Math.max(0, units.count)) : chosen
}

/** What a part is made of, for each brain: its goal, and what of a module it has beside */
interface PartMade {
	goal?: GoalDef
	think?(): void
	inspect?(): Record<string, unknown>
}

/**
 * A part of a mission: a module (its id the part's) that puts its goal on the brain's picker and keeps its memory. A
 * brain without a `goals()` module (or the melee brain's) never runs the goal: the log says so once
 */
function part(id: string, kind: string, make: (ai: Brain, memory: MissionPartMemory) => PartMade): AiModuleDef {
	return defineModule({ id, make: (ai: Brain): AiModule => {
		const memory: MissionPartMemory = { v: 1, took: false, units: [] }
		const made = make(ai, memory)
		if (made.goal) ai.goals.add(made.goal)
		let warned = false
		return {
			id,
			version: 1,
			phase: 'decide',
			think: () => {
				if (made.goal && !warned && !ai.module('goals')) {
					warned = true
					ai.log.warn('ai', `the mission's part "${id}" is a goal, and the brain "${ai.def.id}" has no goals() module to pick it`)
				}
				made.think?.()
			},
			save: () => structuredClone(memory),
			// written into the same object: the goal's closures read it
			restore: (data) => {
				const kept = data && typeof data === 'object' ? (data as MissionPartMemory) : undefined
				for (const key of Object.keys(memory)) delete (memory as unknown as Record<string, unknown>)[key]
				Object.assign(memory, { v: 1, took: false, units: [] }, structuredClone(kept ?? {}))
			},
			inspect: () => ({ part: kind, units: [...memory.units], ...made.inspect?.() })
		}
	} })
}

/**
 * The claim of a part that keeps its own units (`MissionPartMemory.units`): those it took, wherever they are, as it is
 * picked again; the first time (and with `refill`, each time) what its `units` choose
 */
function ownUnits(
	memory: MissionPartMemory,
	options: MissionPartOptions,
	fallback: (ai: Brain) => MissionUnitsData,
	around: (ai: Brain) => Vec2 | undefined,
	reach: (ai: Brain) => number
): (ai: Brain, available: UnitSet) => readonly EntityState[] {
	return (ai, available) => {
		const kept = available.where((entity) => memory.units.includes(entity.id)).items
		if (memory.took && !options.refill) return kept
		const more = choose(ai, options.units ?? fallback(ai), available, around(ai), reach(ai))
		return [...kept, ...more.filter((entity) => !memory.units.includes(entity.id))]
	}
}

/**
 * A part's run, as each think begins: what it holds is its own from now on (`memory.units`, the dead let go of), and its
 * own units back in the pool (a word that had them is over) are taken back into its squad. The squad: made where there is
 * none. Those that came into it this think, by id
 */
function muster(
	ai: Brain,
	id: string,
	memory: MissionPartMemory,
	held: UnitSet,
	options: MissionPartOptions,
	choosing?: () => readonly EntityState[]
): {
	squad: Squad
	came: number[]
} {
	const { mine } = ai.view
	memory.took = true
	const own = new Set(memory.units.filter((unit) => mine.has(unit)))
	for (const unit of held) own.add(unit.id)
	// its own, back from a word or a rule: what nothing holds now is given to it
	const pool = ai.goals.pool()
	const back = [...own].filter((unit) => pool.has(unit))
	if (options.refill && choosing) for (const entity of choosing()) if (pool.has(entity.id)) back.push(entity.id)
	let squad = ai.squads.named(id)
	const before = new Set(squad?.data.units ?? [])
	if (!squad || squad.owner !== id) squad = ai.squads.make(id, [...held.ids(), ...back], { owner: id })
	else squad.add([...[...held.ids()].filter((unit) => !before.has(unit)), ...back], 'back at its post')
	for (const unit of squad.data.units) own.add(unit)
	memory.units = [...own].filter((unit) => mine.has(unit)).sort((a, b) => a - b)
	return { squad, came: squad.data.units.filter((unit) => !before.has(unit)) }
}

/**
 * Its units hold a place: they go there, fight what comes within its reach (`radius`, or the region's size, else 10),
 * and go back once it is gone. Its units: those at the place as it is first picked (within its reach and a little), or
 * what `units` say
 *
 * @beta
 */
export function holdPosition(place: MissionPlace, options: MissionPartOptions & { radius?: number } = {}): AiModuleDef {
	const id = options.id ?? `mission.hold:${nameOf(place)}`
	return part(id, 'hold', (_ai, memory) => {
		const reach = (ai: Brain) => reachOf(ai, place, options.radius)
		const at = (ai: Brain) => placeOf(ai, place)
		const claim = ownUnits(memory, options, (ai) => ({ near: place, within: reach(ai) + TAKE_PAST }), at, reach)
		return {
			goal: defineGoal({
				id,
				weight: options.weight,
				considerations: [...whenOf(options.when), consider('it knows where the place is', (ai) => (at(ai) ? 1 : 0), curve.step(1))],
				claims: { units: claim },
				run: (ai, claimed) => {
					const { squad } = muster(ai, id, memory, claimed.units, options, () => claim(ai, ai.goals.pool()))
					// given its task as made, and again once a task of its own is over (a fall back on the odds): never over another
					if (squad.idle) squad.defend(at(ai)!, reach(ai))
				}
			}),
			inspect: () => ({ place: typeof place === 'string' ? place : point(place) })
		}
	})
}

/**
 * Its units walk a round of places, one after the other and back to the first, fighting what they meet on the way. Its
 * units: those near the first place as it is first picked, or what `units` say. Places it does not know are passed over
 *
 * @beta
 */
export function patrol(points: readonly MissionPlace[], options: MissionPartOptions = {}): AiModuleDef {
	if (!points.length) throw new Error('A patrol needs a place at least')
	const id = options.id ?? `mission.patrol:${points.map(nameOf).join('>')}`
	return part(id, 'patrol', (_ai, memory) => {
		const round = (ai: Brain) => points.map((each) => placeOf(ai, each)).filter((each): each is Vec2 => !!each)
		const first = (ai: Brain) => round(ai)[0]
		const claim = ownUnits(
			memory,
			options,
			() => ({ near: points[0], within: REACH + TAKE_PAST }),
			first,
			() => REACH
		)
		return {
			goal: defineGoal({
				id,
				weight: options.weight,
				considerations: [...whenOf(options.when), consider('places it knows', (ai) => round(ai).length, curve.step(1))],
				claims: { units: claim },
				run: (ai, claimed) => {
					const { squad } = muster(ai, id, memory, claimed.units, options, () => claim(ai, ai.goals.pool()))
					if (squad.idle) squad.patrol(round(ai))
				}
			}),
			inspect: () => ({ points: points.map((each) => (typeof each === 'string' ? each : point(each))) })
		}
	})
}

/**
 * Its units stay by an entity, by its name (`world.named`) or its id: a unit they follow, a building they hold round
 * (within `radius`, 12 when left out), fighting what comes near it. While the entity stands: once it is gone, its units
 * are let go of. Its units: those near it as it is first picked (within 20), or what `units` say
 *
 * @beta
 */
export function guard(entity: string | number, options: MissionPartOptions & { radius?: number } = {}): AiModuleDef {
	const id = options.id ?? `mission.guard:${entity}`
	return part(id, 'guard', (_ai, memory) => {
		const target = (ai: Brain): EntityState | undefined => {
			const found = typeof entity === 'string' ? ai.view.named(entity) : ai.view.byId(entity)
			return found && found.health > 0 ? found : undefined
		}
		const at = (ai: Brain) => {
			const found = target(ai)
			return found && point(found)
		}
		const radius = options.radius ?? 12
		const claim = ownUnits(
			memory,
			options,
			() => ({ near: typeof entity === 'string' ? entity : undefined, within: 20 }),
			at,
			() => 20
		)
		return {
			goal: defineGoal({
				id,
				weight: options.weight,
				considerations: [...whenOf(options.when), consider('what it guards stands', (ai) => (target(ai) ? 1 : 0), curve.step(1))],
				claims: {
					units: (ai, available) => {
						// by id, with no name to look near: the nearest fighters to it, as data with `near` would
						if (typeof entity === 'number' && !options.units && !memory.took) {
							const found = target(ai)
							return found ? available.units().alive().fighters().near(found, 20).items : []
						}
						return claim(ai, available)
					}
				},
				run: (ai, claimed) => {
					const { squad } = muster(ai, id, memory, claimed.units, options, () => claim(ai, ai.goals.pool()))
					const guarded = target(ai)!
					const moves = ai.view.def(guarded).kind === 'unit' && (ai.view.strength.statsOf(guarded).moveSpeed ?? 0) > 0
					// a unit it follows; a building it holds round. Given again once a task of its own is over
					if (!squad.idle) return
					if (moves) squad.escort(guarded.id)
					else squad.defend(point(guarded), radius)
				}
			}),
			inspect: () => ({ guards: entity })
		}
	})
}

/**
 * What an ambush does once the fight it sprang is over: `return` to its place and wait again (the default), `stay`
 * where it is, or an action (a word it tells itself, `{ say: 'attack' }`, or a function of the brain), done once
 *
 * @beta
 */
export type AmbushThen = 'return' | 'stay' | AiAction

/**
 * Its units wait at a place on hold (they hit what walks into reach and move for nothing), and spring once a rival's
 * unit comes within `radius` of it (or once `trigger` holds): they go for the intruders, fighting what they meet. Once
 * that fight is over, `then` (`AmbushThen`). `once`: it springs the first time only. Its units: those at the place as it
 * is first picked, or what `units` say
 *
 * @beta
 */
export function ambush(
	place: MissionPlace,
	options: MissionPartOptions & { radius?: number; trigger?: AiCondition; then?: AmbushThen; once?: boolean } = {}
): AiModuleDef {
	const id = options.id ?? `mission.ambush:${nameOf(place)}`
	const then = options.then ?? 'return'
	return part(id, 'ambush', (_ai, memory) => {
		const reach = (ai: Brain) => reachOf(ai, place, options.radius)
		const at = (ai: Brain) => placeOf(ai, place)
		const claim = ownUnits(memory, options, (ai) => ({ near: place, within: reach(ai) + TAKE_PAST }), at, reach)
		/** The rivals' units in reach of the place: what springs it, and what it goes for */
		const intruders = (ai: Brain, there: Vec2) => ai.view.enemies.units().alive().near(there, reach(ai))
		const wait = (squad: Squad, there: Vec2, came: number[]) => {
			if (squad.current?.kind !== 'hold' || squad.idle) squad.hold(there)
			// its own back from elsewhere: to the place, and on hold there (the hold of the task holds where a unit stands)
			else if (came.length) {
				squad.order({ type: 'move', point: there }, came)
				squad.order({ type: 'hold' }, came, true)
			}
		}
		return {
			goal: defineGoal({
				id,
				weight: options.weight,
				considerations: [...whenOf(options.when), consider('it knows where the place is', (ai) => (at(ai) ? 1 : 0), curve.step(1))],
				claims: { units: claim },
				run: (ai, claimed) => {
					const { squad, came } = muster(ai, id, memory, claimed.units, options, () => claim(ai, ai.goals.pool()))
					const there = at(ai)!
					if (memory.sprung === undefined) {
						const done = options.once && (memory.times ?? 0) > 0
						if (done) {
							if (squad.idle) squad.hold()
							return
						}
						const coming = intruders(ai, there)
						const sprung = options.trigger !== undefined ? evaluate(options.trigger, ai) : coming.length > 0
						if (!sprung) return wait(squad, there, came)
						memory.sprung = ai.tick
						memory.times = (memory.times ?? 0) + 1
						// for the intruders where it sees them; else (a trigger of its own) the nearest rival it sees, else its place
						const target = coming.centre() ?? ai.view.enemies.units().alive().nearest(there) ?? there
						ai.decide(`${id} springs: ${coming.length} in reach, at ${where(target)}`, { kind: 'mission' })
						squad.attack(point(target))
						return
					}
					// sprung: the fight goes on while its task does; once over, what then
					if (!squad.idle) return
					memory.sprung = undefined
					if (then === 'return' && !options.once) {
						ai.decide(`${id} goes back to wait`, { kind: 'mission' })
						return wait(squad, there, [])
					}
					if (then !== 'return' && then !== 'stay' && !memory.acted) {
						memory.acted = true
						act(ai, then)
					}
					squad.hold()
				}
			}),
			inspect: () => ({
				place: typeof place === 'string' ? place : point(place),
				...(memory.sprung !== undefined && { sprung: memory.sprung }),
				times: memory.times ?? 0
			})
		}
	})
}

/**
 * Where a wave goes: a place (a point, or a name), or a function of the brain. The nearest building of a rival's it
 * knows of when left out, else the nearest rival it sees, else the first base the seat was told (`AiOptions.enemyBases`)
 *
 * @beta
 */
export type MissionTarget = MissionPlace | ((ai: Brain) => Vec2 | undefined)

/** Where a wave goes from a place */
function targetOf(ai: Brain, target: MissionTarget | undefined, from: Vec2): Vec2 | undefined {
	if (typeof target === 'function') return target(ai)
	if (target !== undefined) return placeOf(ai, target)
	const known = ai.view.enemies.known().buildings().nearest(from) ?? ai.view.enemies.units().alive().nearest(from)
	if (known) return point(known)
	const told = ai.options.enemyBases?.[0]
	return told && point(told)
}

/**
 * The units that come out of a spawner (what the mission's own rules spawn there, or what a building there trains),
 * gathered there and sent as a wave: once there are as many as `group` says (a number, or so many of each type or
 * role: `{ footman: 4, caster: 1 }`; 4 when left out), or, with `every`, every so many seconds with what has gathered
 * (at least `minForces` of the group: a share, any when left out). A wave goes for `target` (`MissionTarget`) and, once
 * that is cleared, for the next it knows of. `first`: seconds before the first wave may go (`every`, else none). Nothing
 * is trained or built: a mission with no economy feeds it
 *
 * @beta
 */
export function waveFrom(
	source: MissionPlace,
	options: Omit<MissionPartOptions, 'units' | 'refill'> & {
		group?: number | Record<string, number>
		every?: number
		minForces?: number
		first?: number
		target?: MissionTarget
		radius?: number
	} = {}
): AiModuleDef {
	const id = options.id ?? `mission.wave:${nameOf(source)}`
	const group = options.group ?? 4
	const size = typeof group === 'number' ? group : Object.values(group).reduce((sum, n) => sum + n, 0)
	return part(id, 'wave', (_ai, memory) => {
		const from = (ai: Brain) => placeOf(ai, source)
		const reach = (ai: Brain) => reachOf(ai, source, options.radius ?? SPAWN_REACH)
		/** Whether a unit is of the group: any fighter for a number, else of a type or role it names */
		const fits = (ai: Brain, entity: EntityState) =>
			typeof group === 'number'
				? ai.view.hasRole(entity, 'soldier') || ai.view.hasRole(entity, 'hero')
				: Object.keys(group).some((kind) => entity.type === kind || ai.view.hasRole(entity, kind as AiRole))
		/** What came out of the spawner and no one holds yet */
		const come = (ai: Brain, available: UnitSet) => {
			const at = from(ai)
			if (!at) return []
			const held = new Set(ai.squads.of(id).squads.flatMap((squad) => squad.data.units))
			return available
				.units()
				.alive()
				.near(at, reach(ai))
				.where((entity) => !held.has(entity.id) && !ai.goals.holder(entity.id) && fits(ai, entity)).items
		}
		/** Whether the gathered make a wave now: the group whole, or the time come with enough of it */
		const ready = (ai: Brain, gathered: readonly EntityState[]) => {
			if (!gathered.length) return false
			const whole =
				typeof group === 'number'
					? gathered.length >= group
					: Object.entries(group).every(
							([kind, n]) => gathered.filter((entity) => entity.type === kind || ai.view.hasRole(entity, kind as AiRole)).length >= n
						)
			const last = memory.last ?? ai.tick
			const wait = (memory.sent ?? 0) === 0 ? (options.first ?? options.every ?? 0) : (options.every ?? 0)
			const time = ai.tick - last >= Math.round(wait * ai.session.tickRate)
			if (!time) return false
			if (whole) return true
			return options.every !== undefined && gathered.length >= Math.max(1, Math.ceil(size * (options.minForces ?? 0)))
		}
		return {
			goal: defineGoal({
				id,
				weight: options.weight,
				considerations: [...whenOf(options.when), consider('it knows where the spawner is', (ai) => (from(ai) ? 1 : 0), curve.step(1))],
				claims: { units: (ai, available) => come(ai, available) },
				run: (ai, claimed) => {
					memory.last ??= ai.tick
					memory.took = true
					const at = from(ai)!
					// what came out since: into the gathering, on hold where it stands
					const fresh = come(ai, ai.goals.pool())
					let gathering = ai.squads.named(id)
					const waves = ai.squads.of(id).squads.filter((squad) => squad !== gathering)
					const sent = new Set(waves.flatMap((squad) => squad.data.units))
					const waiting = [...[...claimed.units.ids()].filter((unit) => !sent.has(unit)), ...fresh.map((entity) => entity.id)]
					if (waiting.length) {
						if (!gathering) gathering = claimed.squad(id, waiting).hold()
						else gathering.add(waiting, 'came out')
					}
					memory.units = [...new Set([...sent, ...(gathering?.data.units ?? [])])].sort((a, b) => a - b)
					// a wave that cleared what it went for goes for the next; with nothing known, it stands where it is
					for (const wave of waves) {
						if (!wave.idle || !wave.centre()) continue
						const next = targetOf(ai, options.target, wave.centre()!)
						if (next) wave.attack(next)
						else wave.hold()
					}
					const gathered = gathering?.units().items ?? []
					if (!gathering || !ready(ai, gathered)) return
					const target = targetOf(ai, options.target, at)
					if (!target) return
					const n = (memory.sent ?? 0) + 1
					memory.sent = n
					memory.last = ai.tick
					claimed.squad(`${id} ${n}`, gathered).attack(target)
					ai.decide(`${id} sends wave ${n} of ${gathered.length} at ${where(target)}`, { kind: 'mission' })
				}
			}),
			inspect: () => ({ source: typeof source === 'string' ? source : point(source), sent: memory.sent ?? 0, last: memory.last })
		}
	})
}

/**
 * When the condition holds, its units run: to `to` (a place), else home, else away from the nearest rival; and stand
 * there while it holds. Once it no longer does, they are let go of, and the parts that had them take them back. An
 * urgent goal worth 10: it takes its units from any other. Its units: its fighters, or what `units` say
 *
 * @beta
 */
export function fleeWhen(condition: AiCondition, options: Omit<MissionPartOptions, 'refill'> & { to?: MissionPlace } = {}): AiModuleDef {
	const id = options.id ?? 'mission.flee'
	return part(id, 'flee', () => {
		/** Where to run: the place, home, or away from the nearest rival, on the map */
		const refuge = (ai: Brain, squad: Squad): Vec2 | undefined => {
			const to = options.to !== undefined ? placeOf(ai, options.to) : undefined
			if (to) return to
			const home = ai.view.home()
			if (home) return point(home)
			const middle = squad.centre()
			const foe = middle && ai.view.enemies.units().alive().nearest(middle)
			if (!middle || !foe) return undefined
			const dx = middle.x - foe.x
			const dz = middle.z - foe.z
			const length = Math.sqrt(dx * dx + dz * dz) || 1
			const { width, depth } = ai.session.terrain
			return {
				x: Math.min(width - 1, Math.max(1, middle.x + (dx / length) * FLEE_AWAY)),
				z: Math.min(depth - 1, Math.max(1, middle.z + (dz / length) * FLEE_AWAY))
			}
		}
		return {
			goal: defineGoal({
				id,
				weight: options.weight ?? 10,
				urgent: true,
				considerations: [consider('it is time to run', (ai) => (evaluate(condition, ai) ? 1 : 0), curve.step(1)), ...whenOf(options.when)],
				claims: { units: (ai, available) => choose(ai, options.units ?? {}, available, ai.view.home(), REACH) },
				commitment: 0,
				run: (ai, claimed) => {
					if (!claimed.first) {
						// those that ran and stand there now: on hold
						const squad = ai.squads.named(id)
						if (squad?.idle) squad.hold()
						return
					}
					const squad = claimed.squad(id, claimed.units)
					const to = refuge(ai, squad)
					ai.decide(`${id}: ${claimed.units.length} run${to ? ` to ${where(to)}` : ''}`, { kind: 'mission' })
					if (to) squad.retreat(to, 'told to run')
					else squad.hold()
				}
			})
		}
	})
}

/**
 * When the condition holds, the computer gives up: the engine's `surrender` command, as a player's, once. Out of the
 * game as if beaten
 *
 * @beta
 */
export function surrenderWhen(condition: AiCondition, options: { id?: string } = {}): AiModuleDef {
	const id = options.id ?? 'mission.surrender'
	return part(id, 'surrender', (ai, memory) => ({
		think: () => {
			if (memory.done || !evaluate(condition, ai)) return
			memory.done = true
			ai.decide(`${id}: gives up`, { kind: 'mission' })
			ai.send({ type: 'surrender' })
		},
		inspect: () => ({ done: !!memory.done })
	}))
}

/**
 * A computer player for a mission: a brain (`defineBrain`) of what every mission's computer has (its rules, the words
 * every brain may be told, the goals' picker, squads, micro) and the parts it is given (`modules`: `holdPosition`,
 * `patrol`, `guard`, `ambush`, `waveFrom`, `fleeWhen`, `surrenderWhen`, any module of the kit's or of its own). Nothing
 * builds, trains, gathers, scouts or answers raids on its bases unless a module for it is given (`economy()`,
 * `scouting()`, `defence()`). Everything else of `BrainDef` as for any brain (`goals`, `micro`, `without`, `knowledge`)
 *
 * @public
 */
export function missionBrain(def: MissionBrainDef): BrainDef {
	const { modules = [], ...rest } = def
	return defineBrain({
		...rest,
		modules: [
			// its own rules first, as the melee brain's: what a rule takes is not given orders by the rest
			defineModule({ id: 'rules', make: (ai: Brain) => (rules(ai.def.rules ?? []) as (ai: Brain) => AiModule)(ai) }),
			words(),
			...modules,
			goals(),
			squads(),
			micro()
		]
	})
}
