/**
 * The two brains of the Paladin fight, each one module playing its side from what its seat sees:
 *
 * - the Paladin's (`paladinBrain`): he fights who is in front of him, rushes who stands back and shoots, leaps onto
 *   crowds, spins and roars when surrounded, and gives ground shield up, still facing them, when there are too many;
 *   what he does at all is his tuning (`./tuning.ts`), which the example's card switches;
 * - the party's (`partyBrain`): each of the five plays its part: the vanguard holds him, the swordsman changes stance
 *   by how he fares, the ranger and the sorceress keep their distance, backing off facing him, the priestess heals.
 *   The card switches it off, for the player to lead the party
 */
import { type EntityState, exactMath, type Vec2 } from '@v12-engine/engine'
import { type AiModule, type Brain, defineBrain } from '@v12-engine/engine/ai'
import { PALADIN_BUFF, PALADIN_REACH } from './abilities'
import { defaultTuning, paladinTuning, type PaladinTuning } from './tuning'
import { PALADIN_ABILITY, PALADIN_UNIT, PARTY_ABILITY, STANCE } from './units'

const { atan2, cos, hypot, sin } = exactMath

/** Seconds between two thinks */
const EVERY = 0.4

const distance = (a: Vec2, b: Vec2): number => hypot(a.x - b.x, a.z - b.z)
const point = (at: Vec2): Vec2 => ({ x: at.x, z: at.z })

/**
 * How much of its health a unit has left, 0 to 1. Its most is its type's where the picture says none (it says one only
 * where it is not the type's)
 */
const share = (ai: Brain, unit: EntityState): number => unit.health / (unit.maxHealth ?? ai.registry.unit(unit.type).stats.health ?? unit.health)

/** Whether a unit may use an ability now: it has it, off its cooldown, with the mana */
function ready(ai: Brain, unit: EntityState, ability: string): boolean {
	const state = unit.own?.abilities?.find((each) => each.id === ability)
	if (!state || state.level < 1 || state.cooldown > 0) return false
	const cost = ai.registry.ability(ability).manaCost
	return typeof cost !== 'number' || (unit.mana ?? 0) >= cost
}

/** The nearest of some to a point */
const nearestTo = (to: Vec2, among: readonly EntityState[]): EntityState | undefined =>
	among.reduce<EntityState | undefined>((best, each) => (!best || distance(to, each) < distance(to, best) ? each : best), undefined)

/** How many of some stand within so far of a point */
const within = (to: Vec2, among: readonly EntityState[], reach: number): number => among.filter((each) => distance(to, each) <= reach).length

/** A spot `step` cells from `from`, straight away from `foe` */
function awayFrom(from: Vec2, foe: Vec2, step: number): Vec2 {
	const angle = atan2(from.x - foe.x, from.z - foe.z)
	return { x: from.x + sin(angle) * step, z: from.z + cos(angle) * step }
}

/** Where a crowd is thickest, among the points of its members: the one with the most others within `radius` */
function thickest(among: readonly EntityState[], radius: number): { at: Vec2; count: number } | undefined {
	return among
		.map((each) => ({ at: point(each), count: within(each, among, radius) }))
		.reduce<{ at: Vec2; count: number } | undefined>((best, each) => (!best || each.count > best.count ? each : best), undefined)
}

/**
 * What a module tells its units, kept so as not to tell them again every think: a swing cut off and started again
 * looks broken. By unit, the last order's key
 */
class Orders {
	private readonly told = new Map<number, string>()

	constructor(private readonly ai: () => Brain) {}

	/** Casts an ability, at a unit or a point or round itself */
	cast(unit: EntityState, ability: string, at?: EntityState | Vec2): void {
		const target = at && 'id' in at ? (at as EntityState) : undefined
		const where = at ? point(at) : point(unit)
		this.ai().send({ type: 'cast', entities: [unit.id], ability, point: where, ...(target && { target: target.id }) })
		this.told.set(unit.id, `cast:${ability}`)
	}

	/** Attacks a foe, unless told so already and at it */
	attack(unit: EntityState, foe: EntityState): void {
		const key = `attack:${foe.id}`
		if (this.told.get(unit.id) === key && unit.own?.order === 'attack') return
		this.ai().send({ type: 'attack', entities: [unit.id], point: point(foe), target: foe.id })
		this.told.set(unit.id, key)
	}

	/** Walks to a spot still facing a foe (backing off, sideways), unless on such a walk already */
	backOff(unit: EntityState, foe: EntityState, to: Vec2): void {
		if (this.told.get(unit.id)?.startsWith('back') && unit.own?.order === 'move') return
		this.ai().send({ type: 'order', entities: [unit.id], order: { type: 'move', point: to, faces: foe.id } })
		this.told.set(unit.id, 'back')
	}

	/** Whether the unit is at something it was told that is not over: a cast winding up, a step back */
	busy(unit: EntityState): boolean {
		return unit.own?.order === 'cast' || (this.told.get(unit.id) === 'back' && unit.own?.order === 'move')
	}
}

/** With nobody in sight: those standing idle go looking, toward where the other side began (`AiOptions.enemyBases`) */
function seek(ai: Brain, units: readonly EntityState[], orders: Orders): void {
	const base = ai.options.enemyBases?.[0]
	const idle = units.filter((unit) => !unit.own?.order && !orders.busy(unit))
	if (base && idle.length) ai.send({ type: 'attack', entities: idle.map((unit) => unit.id), point: base })
}

// ---- the Paladin

/** How near they must come before he goes for them, while nobody has hurt him */
const GUARDS = 9

/** How close a foe crowds him, and how many crowding him make him give ground or spin */
const CROWD = { reach: 2.6, many: 3 }
/** What his party's members are, to him: who stands back and must be reached */
const BACKLINE = new Set<string>([PALADIN_UNIT.showcaseRanger, PALADIN_UNIT.showcaseSorceress, PALADIN_UNIT.showcasePriestess])

/** One of his abilities to his brain: the switch that allows it, and where he would cast it now, if at all */
interface Cast {
	ability: string
	allowed: (tuning: PaladinTuning) => boolean
	aim: (fight: Fight) => EntityState | Vec2 | 'self' | undefined
}

/** The fight as he sees it this think */
interface Fight {
	paladin: EntityState
	tuning: PaladinTuning
	foes: readonly EntityState[]
	nearest: EntityState | undefined
	crowd: number
	/** How much of his health he has left, 0 to 1 */
	hurt: number
}

/** His abilities, in the order he would rather: the first allowed, ready and with somewhere to go is cast, one a think */
const PALADIN_CASTS: readonly Cast[] = [
	{
		ability: PALADIN_ABILITY.paladinBladeStorm,
		allowed: (tuning) => tuning.bladeStorm,
		aim: (fight) => (within(fight.paladin, fight.foes, PALADIN_REACH.bladeStorm.radius) >= 2 ? 'self' : undefined)
	},
	{
		ability: PALADIN_ABILITY.paladinBattleCry,
		allowed: (tuning) => tuning.battleCry,
		// the backline at his heels, or his health going: they must fight him
		aim: (fight) =>
			fight.foes.some((foe) => BACKLINE.has(foe.type) && distance(foe, fight.paladin) < 5) || fight.hurt < 0.6
				? within(fight.paladin, fight.foes, PALADIN_REACH.battleCry.radius) >= 2
					? 'self'
					: undefined
				: undefined
	},
	{
		ability: PALADIN_ABILITY.paladinShieldCharge,
		allowed: (tuning) => tuning.shieldCharge,
		// whoever stands back and shoots, farthest within reach
		aim: (fight) =>
			fight.foes
				.filter(
					(foe) => BACKLINE.has(foe.type) && distance(foe, fight.paladin) > 4 && distance(foe, fight.paladin) <= PALADIN_REACH.shieldCharge.range
				)
				.sort((a, b) => distance(b, fight.paladin) - distance(a, fight.paladin))[0]
	},
	{
		ability: PALADIN_ABILITY.paladinJudgementLeap,
		allowed: (tuning) => tuning.judgementLeap,
		aim(fight) {
			const crowd = thickest(
				fight.foes.filter((foe) => distance(foe, fight.paladin) > 4 && distance(foe, fight.paladin) <= PALADIN_REACH.judgementLeap.range),
				PALADIN_REACH.judgementLeap.radius
			)
			return crowd && crowd.count >= 2 ? crowd.at : undefined
		}
	},
	{
		ability: PALADIN_ABILITY.paladinConsecration,
		allowed: (tuning) => tuning.consecration,
		aim: (fight) => (within(fight.paladin, fight.foes, PALADIN_REACH.consecration.radius) >= 2 || fight.hurt < 0.5 ? 'self' : undefined)
	},
	{
		ability: PALADIN_ABILITY.paladinShieldToss,
		allowed: (tuning) => tuning.shieldToss,
		aim: (fight) => fight.foes.find((foe) => distance(foe, fight.paladin) > 3 && distance(foe, fight.paladin) <= PALADIN_REACH.shieldToss.range)
	}
]

/** Who he swings at: a backline foe in his reach first, else the nearest */
function swingAt(fight: Fight): EntityState | undefined {
	const close = fight.foes.filter((foe) => distance(foe, fight.paladin) < 2.5)
	return close.find((foe) => BACKLINE.has(foe.type)) ?? fight.nearest
}

const paladinMind = (): AiModule => {
	let brain: Brain
	const orders = new Orders(() => brain)
	return {
		id: 'showcase.paladinMind',
		think(ai) {
			brain = ai
			const paladin = ai.view.mine.ofType(PALADIN_UNIT.showcasePaladin).first()
			// down (Guardian Protector) or gone: nothing to do
			if (!paladin || paladin.buffs?.includes(PALADIN_BUFF.fallen)) return
			const foes = ai.view.enemies.units().alive().visible().items
			const nearest = nearestTo(paladin, foes)
			if (!nearest) return seek(ai, [paladin], orders)
			const tuning = { ...defaultTuning(), ...ai.view.component(paladin, paladinTuning) }
			const fight: Fight = { paladin, tuning, foes, nearest, crowd: within(paladin, foes, CROWD.reach), hurt: share(ai, paladin) }
			// he holds his ground until they come near, or strike him from afar
			if (fight.hurt >= 1 && distance(paladin, nearest) > GUARDS) return
			if (orders.busy(paladin)) return
			for (const cast of PALADIN_CASTS) {
				if (!cast.allowed(tuning) || !ready(ai, paladin, cast.ability)) continue
				const aim = cast.aim(fight)
				if (!aim) continue
				orders.cast(paladin, cast.ability, aim === 'self' ? undefined : aim)
				ai.decide(`paladin casts ${cast.ability}`)
				return
			}
			// too many on him: a step back, shield up, still facing them
			if (tuning.givesGround && fight.crowd >= CROWD.many) {
				orders.backOff(paladin, nearest, awayFrom(paladin, nearest, 3))
				return
			}
			const target = swingAt(fight)
			if (target) orders.attack(paladin, target)
		}
	}
}

/** The Paladin's brain: seat it for his player */
export const paladinBrain = defineBrain({ id: 'showcase.paladin', modules: [paladinMind], every: EVERY })

// ---- the party

/** How far each of the party stands from him: the ranged keep away, backing off when he comes closer than `near` */
const KEEPS = {
	[PALADIN_UNIT.showcaseRanger]: { near: 5, step: 4 },
	[PALADIN_UNIT.showcaseSorceress]: { near: 4.5, step: 4 },
	[PALADIN_UNIT.showcasePriestess]: { near: 4.5, step: 3.5 }
} as Record<string, { near: number; step: number } | undefined>

/** The swordsman's health shares at which he turns defensive, and aggressive again */
const STANCE_AT = { defensive: 0.4, aggressive: 0.75 }

/** What one of the party does this think, given the boss and his friends */
type Part = (unit: EntityState, boss: EntityState, party: readonly EntityState[], orders: Orders, ai: Brain) => void

/** Casts the first ready ability of a list whose aim it has, else gives nothing: true when it cast */
function castFirst(ai: Brain, orders: Orders, unit: EntityState, casts: [string, EntityState | Vec2 | 'self' | undefined][]): boolean {
	for (const [ability, aim] of casts) {
		if (!aim || !ready(ai, unit, ability)) continue
		orders.cast(unit, ability, aim === 'self' ? undefined : aim)
		return true
	}
	return false
}

/** Keeps its distance: steps back facing him when he is too close; true when it did */
function keepAway(unit: EntityState, boss: EntityState, orders: Orders): boolean {
	const keep = KEEPS[unit.type]
	if (!keep || distance(unit, boss) >= keep.near) return false
	orders.backOff(unit, boss, awayFrom(unit, boss, keep.step))
	return true
}

const PARTS: Record<string, Part> = {
	[PALADIN_UNIT.showcaseVanguard]: (unit, boss, _party, orders, ai) => {
		const close = distance(unit, boss) < 3
		if (
			!castFirst(ai, orders, unit, [
				[PARTY_ABILITY.vanguardChallenge, close ? 'self' : undefined],
				[PARTY_ABILITY.vanguardCleave, close ? boss : undefined]
			])
		)
			orders.attack(unit, boss)
	},
	[STANCE.defensive]: (unit, boss, _party, orders, ai) => {
		if (share(ai, unit) > STANCE_AT.aggressive && castFirst(ai, orders, unit, [[PARTY_ABILITY.swordsmanStance, 'self']])) return
		const close = distance(unit, boss) < 2.5
		const hurt = share(ai, unit) < 0.5
		if (
			!castFirst(ai, orders, unit, [
				[PARTY_ABILITY.swordsmanHoldTheLine, close && hurt ? 'self' : undefined],
				[PARTY_ABILITY.swordsmanShieldBash, close ? boss : undefined]
			])
		)
			orders.attack(unit, boss)
	},
	[STANCE.aggressive]: (unit, boss, _party, orders, ai) => {
		if (share(ai, unit) < STANCE_AT.defensive && castFirst(ai, orders, unit, [[PARTY_ABILITY.swordsmanStance, 'self']])) return
		const gap = distance(unit, boss)
		if (
			!castFirst(ai, orders, unit, [
				[PARTY_ABILITY.swordsmanLunge, gap > 3 ? boss : undefined],
				[PARTY_ABILITY.swordsmanWhirlwind, gap < 2.2 ? 'self' : undefined]
			])
		)
			orders.attack(unit, boss)
	},
	[PALADIN_UNIT.showcaseRanger]: (unit, boss, _party, orders, ai) => {
		if (distance(unit, boss) < 2.5 && castFirst(ai, orders, unit, [[PARTY_ABILITY.rangerTumble, awayFrom(unit, boss, 5)]])) return
		if (keepAway(unit, boss, orders)) return
		if (!castFirst(ai, orders, unit, [[PARTY_ABILITY.rangerPowerShot, boss]])) orders.attack(unit, boss)
	},
	[PALADIN_UNIT.showcaseSorceress]: (unit, boss, _party, orders, ai) => {
		// a wall of fire before him as he comes for her
		const coming = distance(unit, boss) < 6
		if (keepAway(unit, boss, orders)) return
		if (
			!castFirst(ai, orders, unit, [
				[PARTY_ABILITY.sorceressFireWall, coming ? point(boss) : undefined],
				[PARTY_ABILITY.sorceressFireball, boss]
			])
		)
			orders.attack(unit, boss)
	},
	[PALADIN_UNIT.showcasePriestess]: (unit, boss, party, orders, ai) => {
		const hurt = [...party].filter((each) => share(ai, each) < 0.7).sort((a, b) => share(ai, a) - share(ai, b))[0]
		const front = nearestTo(
			boss,
			party.filter((each) => each.id !== unit.id)
		)
		const shielded = front?.buffs?.includes(PALADIN_BUFF.barrier)
		if (
			castFirst(ai, orders, unit, [
				[PARTY_ABILITY.priestessMend, hurt],
				[PARTY_ABILITY.priestessBarrier, front && !shielded && share(ai, front) < 0.8 ? front : undefined]
			])
		)
			return
		if (!keepAway(unit, boss, orders)) orders.attack(unit, boss)
	}
}

const partyMind = (): AiModule => {
	let brain: Brain
	const orders = new Orders(() => brain)
	return {
		id: 'showcase.partyMind',
		think(ai) {
			brain = ai
			const boss = ai.view.enemies.ofType(PALADIN_UNIT.showcasePaladin).alive().visible().first()
			const party = ai.view.mine.units().alive().items
			if (!boss) return seek(ai, party, orders)
			for (const unit of party) {
				const part = PARTS[unit.type]
				if (!part || orders.busy(unit)) continue
				part(unit, boss, party, orders, ai)
			}
		}
	}
}

/** The party's brain: seat it for the party's player, paused while the player leads it */
export const partyBrain = defineBrain({ id: 'showcase.paladinParty', modules: [partyMind], every: EVERY })
