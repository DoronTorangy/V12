/**
 * The dragon's brain: one module that plays the boss and its brood from what its seat sees. Each think it
 *
 *  1. remembers who has hurt the dragon (`Grudges`): who struck first, who struck last, who hurt it most;
 *  2. reads the fight (`readFight`): who to shoot, who the brood goes for, how crowded it is;
 *  3. casts at most one ability (`ABILITIES`, in their order: the first that wants to);
 *  4. else shoots, taking a step back from who is too close after each shot (`manoeuvre`);
 *  5. points its brood at their target (`commandBrood`).
 *
 * What it does at all and how it weighs it is the dragon's tuning (`./tuning`), read from the dragon each think: the
 * example's card changes it while the fight goes on
 */
import { type EntityState, exactMath, type Vec2 } from '@v12-engine/engine'
import { type AiModule, type Brain, defineBrain } from '@v12-engine/engine/ai'
import { DRAGON_BUFF, DRAGON_REACH } from './abilities'
import { defaultTuning, type DragonTuning, dragonTuning } from './tuning'
import { DRAGON_ABILITY, DRAGON_UNIT } from './units'

/** Lengths and turns as every engine gives them: a brain's choices are part of the game */
const { cos, hypot, sin } = exactMath

/** Seconds between two thinks */
const EVERY = 0.5
/** Seconds without a hit after which what someone dealt is forgotten (who they are is not) */
const GRUDGE_FADES = 8
/** How far from the dragon's edge someone crowds it, and how many of them make it wrap itself in its wings */
const CROWD = { within: 3.5, many: 3 }
/** With its brood out the dragon keeps this much farther away: they fight for it */
const BEHIND_BROOD = 1.25
/**
 * A retreat: how far a step goes, how many ways it weighs, how long it walks one at most (held up by those around
 * it, it gives the step up and shoots), and how long at most it stands where a step ended before the next (it steps
 * again as soon as a shot of its own has landed)
 */
const RETREAT = { step: 4, ways: 12, walk: 1.5, stand: 3 }
/** How near the map's edge the dragon lets a retreat take it */
const EDGE = 4
/** The brood keeps this many alive before the dragon calls more */
const BROOD_ENOUGH = 2
/** A brood's prey: who has this share of their health left or less */
const BROOD_PREY = 0.3
/** Hell on Earth is cast where it catches this much: a unit counts 1, a building 2 */
const HELL_WORTH = 3
const BUILDING_WORTH = 2

const distance = (a: Vec2, b: Vec2): number => hypot(a.x - b.x, a.z - b.z)

/** One who has hurt the dragon */
interface Grudge {
	id: number
	/** When they first hurt it, and last, in the game's seconds */
	since: number
	last: number
	/** What they dealt it of late */
	dealt: number
}

/** Who has hurt the dragon, in the order they first did: its memory between thinks, kept in a save */
class Grudges {
	private list: Grudge[] = []

	/** The hits the dragon took since the last think */
	hear(ai: Brain, dragon: EntityState): void {
		for (const hit of ai.view.events.of('damage')) {
			if (hit.id !== dragon.id || hit.source === undefined) continue
			const known = this.list.find((grudge) => grudge.id === hit.source)
			if (!known) this.list.push({ id: hit.source, since: ai.time, last: ai.time, dealt: hit.amount })
			else {
				known.dealt = (ai.time - known.last > GRUDGE_FADES ? 0 : known.dealt) + hit.amount
				known.last = ai.time
			}
		}
	}

	/** Those of them still to be fought, each with its grudge */
	private among(foes: readonly EntityState[]): { foe: EntityState; grudge: Grudge }[] {
		return this.list.flatMap((grudge) => {
			const foe = foes.find((each) => each.id === grudge.id)
			return foe ? [{ foe, grudge }] : []
		})
	}

	/** Who struck it first */
	first(foes: readonly EntityState[]): EntityState | undefined {
		return this.among(foes)[0]?.foe
	}

	/** Who struck it last */
	latest(foes: readonly EntityState[]): EntityState | undefined {
		return this.among(foes).reduce<{ foe: EntityState; grudge: Grudge } | undefined>(
			(best, each) => (!best || each.grudge.last > best.grudge.last ? each : best),
			undefined
		)?.foe
	}

	/** Who has hurt it most of late */
	worst(foes: readonly EntityState[], now: number): EntityState | undefined {
		return this.among(foes)
			.filter(({ grudge }) => now - grudge.last <= GRUDGE_FADES)
			.reduce<{ foe: EntityState; grudge: Grudge } | undefined>(
				(best, each) => (!best || each.grudge.dealt > best.grudge.dealt ? each : best),
				undefined
			)?.foe
	}

	save(): Grudge[] {
		return this.list
	}

	restore(data: unknown): void {
		this.list = Array.isArray(data) ? (data as Grudge[]) : []
	}
}

/** The fight as the dragon sees it this think */
interface Fight {
	dragon: EntityState
	tuning: DragonTuning
	/** The enemy's units in sight, and its buildings */
	foes: readonly EntityState[]
	buildings: readonly EntityState[]
	/** The dragon's own that fight for it: the caterpillars it began with and the botchlings it called */
	brood: readonly EntityState[]
	/** How many of the brood it called up are alive */
	called: number
	/** Who the dragon shoots */
	target: EntityState | undefined
	/** Who the brood goes for */
	prey: EntityState | undefined
	/** Whether a shot of the dragon's own landed since the last think */
	shot: boolean
	/** The foe nearest the dragon, and how many crowd it */
	nearest: EntityState | undefined
	crowd: number
	grudges: Grudges
}

/** A stat of a unit as it is now: what changed of it, else its type's */
const stat = (ai: Brain, unit: EntityState, name: 'attackDamage' | 'attackRange'): number =>
	unit.stats?.[name] ?? ai.registry.unit(unit.type).stats[name] ?? 0

/** From edge to edge: how far apart two units stand */
const gap = (ai: Brain, a: EntityState, b: EntityState): number => distance(a, b) - ai.registry.unit(a.type).radius - ai.registry.unit(b.type).radius

/** The nearest of some to a point */
const nearestTo = (to: Vec2, among: readonly EntityState[]): EntityState | undefined =>
	among.reduce<EntityState | undefined>((best, each) => (!best || distance(to, each) < distance(to, best) ? each : best), undefined)

/** The one with the least health of some */
const weakest = (among: readonly EntityState[]): EntityState | undefined =>
	among.reduce<EntityState | undefined>((best, each) => (!best || each.health < best.health ? each : best), undefined)

/**
 * Who the dragon shoots, of those it can shoot from where it stands (it does not walk into a fight to reach someone):
 * whoever a few of its shots would kill (the weakest of them), else whoever struck it first, else the nearest. With
 * nobody in reach, the nearest of all: it closes in
 */
function pickTarget(ai: Brain, dragon: EntityState, foes: readonly EntityState[], grudges: Grudges, tuning: DragonTuning): EntityState | undefined {
	const reach = stat(ai, dragon, 'attackRange')
	const inReach = foes.filter((foe) => gap(ai, dragon, foe) <= reach)
	if (tuning.finishes) {
		const kills = tuning.finishShots * stat(ai, dragon, 'attackDamage')
		const finishable = weakest(inReach.filter((foe) => foe.health <= kills))
		if (finishable) return finishable
	}
	return grudges.first(inReach) ?? nearestTo(dragon, inReach) ?? nearestTo(dragon, foes)
}

/** Who the brood goes for: who is nearly dead, else who struck the dragon last, else who the dragon shoots */
function pickPrey(foes: readonly EntityState[], grudges: Grudges, target: EntityState | undefined): EntityState | undefined {
	const dying = weakest(foes.filter((foe) => foe.health <= (foe.maxHealth ?? foe.health) * BROOD_PREY))
	return dying ?? grudges.latest(foes) ?? target
}

function readFight(ai: Brain, dragon: EntityState, grudges: Grudges): Fight {
	const { view } = ai
	const tuning = { ...defaultTuning(), ...view.component(dragon, dragonTuning) }
	const foes = view.enemies.units().alive().visible().items
	const target = pickTarget(ai, dragon, foes, grudges, tuning)
	return {
		dragon,
		tuning,
		foes,
		buildings: view.enemies.buildings().alive().visible().items,
		brood: [...view.mine.ofType(DRAGON_UNIT.showcaseCaterpillar), ...view.mine.ofType(DRAGON_UNIT.showcaseBotchling)],
		called: view.mine.ofType(DRAGON_UNIT.showcaseBotchling).length,
		target,
		prey: pickPrey(foes, grudges, target),
		shot: view.events.of('damage').some((hit) => hit.source === dragon.id && hit.attack),
		nearest: nearestTo(dragon, foes),
		crowd: foes.filter((foe) => gap(ai, dragon, foe) <= CROWD.within).length,
		grudges
	}
}

/** Whether the dragon may use an ability now: learned, off its cooldown */
function ready(dragon: EntityState, ability: string): boolean {
	const state = dragon.own?.abilities?.find((each) => each.id === ability)
	return !!state && state.level > 0 && state.cooldown <= 0
}

/** Where a cast goes: a unit, a point, or nowhere (around the dragon) */
type Aim = { target: EntityState } | { point: Vec2 } | 'self'

/** One of the dragon's abilities to its brain: the switch that allows it, and where it would cast it now, if at all */
interface Cast {
	ability: string
	allowed: (tuning: DragonTuning) => boolean
	aim: (ai: Brain, fight: Fight) => Aim | undefined
	/** What the brain's log says as it casts */
	says: string
}

/** Where Hell on Earth catches the most, among the places its enemies and their buildings stand: worth casting, or nothing */
function hellSpot(fight: Fight): Vec2 | undefined {
	const { range, radius } = DRAGON_REACH.hellOnEarth
	const marks = [...fight.foes.map((foe) => ({ at: foe, worth: 1 })), ...fight.buildings.map((building) => ({ at: building, worth: BUILDING_WORTH }))]
	const caught = (spot: Vec2) => marks.reduce((sum, mark) => sum + (distance(spot, mark.at) <= radius ? mark.worth : 0), 0)
	const best = marks
		.filter((mark) => distance(fight.dragon, mark.at) <= range)
		.map((mark) => ({ at: mark.at, worth: caught(mark.at) }))
		.reduce<{ at: Vec2; worth: number } | undefined>((most, each) => (!most || each.worth > most.worth ? each : most), undefined)
	return best && best.worth >= HELL_WORTH ? { x: best.at.x, z: best.at.z } : undefined
}

/**
 * The dragon's abilities, in the order it would rather: its skin first, then the kill, then its brood, then the
 * ground. The first that is allowed, ready and has somewhere to go is cast, one a think
 */
const ABILITIES: readonly Cast[] = [
	{
		ability: DRAGON_ABILITY.dragonWingShield,
		allowed: (tuning) => tuning.wingShield,
		aim: (_ai, fight) => (fight.crowd >= CROWD.many ? 'self' : undefined),
		says: 'crowded: wraps itself in its wings'
	},
	{
		ability: DRAGON_ABILITY.dragonExecution,
		allowed: (tuning) => tuning.execution,
		aim(ai, fight) {
			const victim = fight.grudges.worst(fight.foes, ai.time) ?? fight.target
			if (!victim || gap(ai, fight.dragon, victim) > DRAGON_REACH.execution.range) return undefined
			// not on who its next shots would kill anyway
			const cheap = fight.tuning.finishShots * stat(ai, fight.dragon, 'attackDamage')
			return victim.health > cheap ? { target: victim } : undefined
		},
		says: 'executes who hurt it most'
	},
	{
		ability: DRAGON_ABILITY.dragonCallBrood,
		allowed: (tuning) => tuning.callsBrood,
		aim: (_ai, fight) => (fight.foes.length > 0 && fight.called < BROOD_ENOUGH ? 'self' : undefined),
		says: 'calls its brood'
	},
	{
		ability: DRAGON_ABILITY.dragonHellOnEarth,
		allowed: (tuning) => tuning.hellOnEarth,
		aim(_ai, fight) {
			const point = hellSpot(fight)
			return point && { point }
		},
		says: 'sets the ground alight'
	}
]

/** Casts the first ability that wants to be cast. True when one was */
function castOne(ai: Brain, fight: Fight): boolean {
	const { dragon, tuning } = fight
	for (const cast of ABILITIES) {
		if (!cast.allowed(tuning) || !ready(dragon, cast.ability)) continue
		const aim = cast.aim(ai, fight)
		if (!aim) continue
		const at = aim === 'self' ? dragon : 'target' in aim ? aim.target : aim.point
		ai.send({
			type: 'cast',
			entities: [dragon.id],
			ability: cast.ability,
			point: { x: at.x, z: at.z },
			...(aim !== 'self' && 'target' in aim && { target: aim.target.id })
		})
		ai.decide(`dragon ${cast.says}`)
		return true
	}
	return false
}

/**
 * Where the dragon steps back to: of the ways around it, the one whose end is farthest from every foe, on open ground
 * (off the map's edge, clear of trees and buildings: it is too big to walk among them). Nothing when no way is better
 * than where it stands
 */
function retreatTo(ai: Brain, fight: Fight): Vec2 | undefined {
	const { dragon, foes } = fight
	const { view } = ai
	const { width, depth } = view.session.terrain
	const room = ai.registry.unit(dragon.type).radius + 1
	const open = (spot: Vec2) =>
		spot.x >= EDGE &&
		spot.z >= EDGE &&
		spot.x <= width - EDGE &&
		spot.z <= depth - EDGE &&
		view.resources.near(spot, room).length === 0 &&
		view.all.buildings().near(spot, room).length === 0
	const clearOf = (spot: Vec2) => Math.min(...foes.map((foe) => distance(spot, foe)))
	let best: { spot: Vec2; clear: number } | undefined
	for (let way = 0; way < RETREAT.ways; way++) {
		const angle = (way / RETREAT.ways) * Math.PI * 2
		const spot = { x: dragon.x + sin(angle) * RETREAT.step, z: dragon.z + cos(angle) * RETREAT.step }
		if (!open(spot)) continue
		const clear = clearOf(spot)
		if (!best || clear > best.clear) best = { spot, clear }
	}
	return best && best.clear > clearOf(dragon) ? best.spot : undefined
}

/** What the module remembers of the orders it gave, not to give them again every think */
interface Orders {
	/**
	 * A step back: until when it walks it at most; and once it is over, until when it stands and shoots at most before
	 * it may take another (a shot of its own landing ends the wait)
	 */
	stepEnds: number | undefined
	standsUntil: number
	/** Who the dragon was last told to shoot, and the brood to go for */
	target: number | undefined
	prey: number | undefined
}

/** The dragon backs away from who is too close, or shoots its target */
function manoeuvre(ai: Brain, fight: Fight, orders: Orders): void {
	const { dragon, tuning, target, nearest } = fight
	if (!target) return
	if (orders.stepEnds !== undefined) {
		// on a step back still: it thinks of the next where this one ends, and shoots from there first
		if (dragon.own?.order === 'move' && ai.time < orders.stepEnds) return
		orders.stepEnds = undefined
		orders.standsUntil = ai.time + RETREAT.stand
		orders.target = undefined
	} else if (fight.shot) orders.standsUntil = ai.time
	const wanted = tuning.distance * (fight.brood.length > 0 ? BEHIND_BROOD : 1)
	const crowded = tuning.keepsAway && ai.time >= orders.standsUntil && !!nearest && gap(ai, dragon, nearest) < wanted
	const spot = crowded ? retreatTo(ai, fight) : undefined
	if (spot) {
		// a step back, then at its target again from there
		ai.send({ type: 'order', entities: [dragon.id], order: { type: 'move', point: spot } })
		ai.send({ type: 'attack', entities: [dragon.id], point: { x: target.x, z: target.z }, target: target.id, queue: true })
		orders.stepEnds = ai.time + RETREAT.walk
		orders.target = target.id
		return
	}
	if (orders.target === target.id && dragon.own?.order === 'attack') return
	ai.send({ type: 'attack', entities: [dragon.id], point: { x: target.x, z: target.z }, target: target.id })
	orders.target = target.id
}

/** The brood sent at its prey: all of it when the prey changes, and whoever stands idle */
function commandBrood(ai: Brain, fight: Fight, orders: Orders): void {
	const { prey, brood } = fight
	if (!prey) return
	const sent = orders.prey === prey.id ? brood.filter((unit) => !unit.own?.order) : brood
	orders.prey = prey.id
	if (sent.length === 0) return
	ai.send({ type: 'attack', entities: sent.map((unit) => unit.id), point: { x: prey.x, z: prey.z }, target: prey.id })
}

/** With nobody in sight the dragon and its brood go looking: toward where its enemy began (`AiOptions.enemyBases`) */
function seek(ai: Brain, fight: Fight, orders: Orders): void {
	const base = ai.options.enemyBases?.[0]
	const idle = [fight.dragon, ...fight.brood].filter((unit) => !unit.own?.order)
	orders.target = orders.prey = undefined
	if (base && idle.length > 0) ai.send({ type: 'attack', entities: idle.map((unit) => unit.id), point: base })
}

/** The dragon's mind: its own module, made for each seat (two dragons never share a memory) */
const dragonMind = (): AiModule => {
	const grudges = new Grudges()
	const orders: Orders = { stepEnds: undefined, standsUntil: 0, target: undefined, prey: undefined }
	return {
		id: 'showcase.dragonMind',
		think(ai) {
			const dragon = ai.view.mine.ofType(DRAGON_UNIT.showcaseDragon).first()
			if (!dragon) return
			grudges.hear(ai, dragon)
			const fight = readFight(ai, dragon, grudges)
			if (fight.foes.length === 0) return seek(ai, fight, orders)
			commandBrood(ai, fight, orders)
			// casting, or wrapped in its wings: it does nothing else until that is over
			if (dragon.own?.order === 'cast' || dragon.buffs?.includes(DRAGON_BUFF.wingShield)) return
			if (!castOne(ai, fight)) manoeuvre(ai, fight, orders)
		},
		save: () => grudges.save(),
		restore: (data) => grudges.restore(data)
	}
}

/** The brain of the dragon: seat it for the dragon's player */
export const dragonBrain = defineBrain({ id: 'showcase.dragon', modules: [dragonMind], every: EVERY })
