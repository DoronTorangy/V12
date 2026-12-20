import { manaChanged, missileHit, missileRemoved } from '#engine/engineEvents'
import { dashing } from '../dashing'
import {
	type AbilityDef,
	at,
	type EffectCommon,
	type EffectDef,
	type EffectFields,
	type EffectOf,
	type EffectTypes
} from '#engine/defs'
import type { EditableField } from '#engine/gameData'
import { EFFECT_FIELDS } from './effectFields'
import { type Dash, distanceToEdge, type Entity } from '#engine/entity'
import { dist, type Vec2 } from '#engine/math'
import type { EntityId } from '#engine/entity'
import { halt, setGhost } from '#engine/systems/movement'
import type { Missile, World, Zone } from '#engine/world'
import { agentParamsOf } from '#engine/navigation/agentParams'
import { avoids, hasBuff, isUntargetable, layerOf, removeBuff } from './buffs'
import { conditionHolds, hasTag } from './chance'
import { sortTargets } from '#engine/query'
import { land, reached, run } from './land'
import { areaReach, edgeRadius, effectArea, inArea } from './shapes'
import { atan2, cos, hypot, sin } from '#engine/exactMath'
import { heroState } from '#engine/hero'
import { moving } from '../entity'
import { replicateEvent, snapshotField } from '../replication'
import type { MissileState } from '../session/protocol'
import { effectIndex } from './effectIndex'

/** Where an effect is in an ability of the registry, for the screen (`effectIndex`) */
const effectIndexOf = (world: World, ability: string, effect: EffectDef): number | undefined =>
	world.registry.abilities.has(ability) ? effectIndex(world.registry.ability(ability), effect) : undefined

/**
 * What an effect is run with: the world, the caster, the ability and its level, the target and where it landed
 *
 * @beta
 */
export interface EffectContext {
	/** The world the ability is cast in */
	world: World
	/** The unit that cast the ability */
	caster: Entity
	/** The definition of the ability being cast */
	ability: AbilityDef
	/** Level the ability was cast at */
	level: number
	/** The unit the ability was cast on, if any */
	target?: Entity
	/** Where the ability landed: the target, the chosen spot, or the caster */
	point: Vec2
	/**
	 * What the effects go off from, when not the caster: a unit of its (a ball, a shadow, a soldier) or a place. A
	 * missile starts there and aims from there, an area of the effects never takes it in, and the strike the screens
	 * hear says it came from there; the caster stays who does it (whose the damage and the kills are, whose stats scale
	 * it). The caster when left out (`effectOrigin`)
	 *
	 * @beta
	 */
	origin?: Entity | Vec2
	/**
	 * The way the effects face, for those with a shape (`EffectCommon.shape`): radians, as a unit's `facing`. From where
	 * they go off from to where they landed when left out (`effectHeading`): a zone keeps the way it was cast, or the way
	 * the unit it follows faces
	 *
	 * @beta
	 */
	heading?: number
	/** How far what carried the effect here has come, for what a missile does */
	distance?: number
	/**
	 * What part of their amounts the effects come to (`damage`, `heal`, `mana`): less on every spring of a missile that
	 * bounces (`EffectFields.bounce`). All of it when left out; a game's own effect with an amount multiplies by it too
	 */
	share?: number
	/** How many of the buff that ran out there were, for what happens when it does */
	stacks?: number
	/** The ability went off charged, see `charge` on the ability */
	charged?: boolean
	/**
	 * For an ability held to charge and let go (`AbilityDef.hold`): how full it was, 0 let go at once to 1 full. Its
	 * amounts are grown by it (`HoldDef.scale`); a game's own amounts read it. Carried by its missiles
	 *
	 * @beta
	 */
	held?: number
	/**
	 * For the effects of a trigger set off by damage (`onDamaged`, `onAbilityHit`, an `onHit`): the damage that did,
	 * after armor and shields, for the formula `byDamage` and a game's own amounts
	 *
	 * @beta
	 */
	damage?: number
	/**
	 * For an effect that is kept up all the time (a passive asked every round): the seconds since it was last asked.
	 * Something that works per second multiplies by this, rather than counting on how often it is asked
	 */
	interval?: number
}

/**
 * Carries out an effect, whatever its type: what the registry hands for a type (`registry.effect`), to call with an
 * effect of that type
 *
 * @beta
 */
export type EffectHandler = (context: EffectContext, effect: EffectDef) => void

/**
 * A kind of effect: its type and what it does (`defineEffect`). The engine's are the game's from the start; a game
 * lists its own in `Rules.effects`, and one of a type the engine has takes its place
 *
 * @beta
 */
export interface EffectType<K extends keyof EffectTypes = keyof EffectTypes> {
	/** The effect type this is the definition of: the `type` an effect of it carries in an ability's list */
	readonly type: K
	/** Carries out an effect of the type, for a cast (or a passive asked, a missile's hit...) */
	run(context: EffectContext, effect: EffectOf<K>): void
	/** An effect of the type, for an ability's list: `pull.of({ distance: 3 })` is `{ type: 'pull', distance: 3 }` */
	of(fields: EffectCommon & EffectTypes[K]): EffectOf<K>
	/**
	 * The fields an effect of the type reads, besides those every effect has (`EffectCommon`): what the editor's Data
	 * panel offers on a row of the type (campaign plan RC2). None said, it offers those a row has
	 */
	readonly fields?: readonly EditableField[]
}

/**
 * What a kind of effect says besides what it does (`defineEffect`): the fields it reads, each the name of one of the
 * engine's (`EffectFields`) or said in full, its path the field's name in the effect (`{ path: 'pull', kind: 'number' }`)
 *
 * @beta
 */
export interface EffectTypeOptions {
	/** The fields an effect of the type reads, each the name of an engine field (`EffectFields`) or a full `EditableField` */
	fields?: readonly (keyof EffectFields | EditableField)[]
}

/**
 * A kind of effect, its type and what it does together: `defineEffect({ type: 'pull', run: (context, effect) => ... })`, listed in
 * `Rules.effects`. Its fields are said by declaring the type in `EffectTypes`
 * (`declare module '@v12-engine/engine' { interface EffectTypes { pull: { distance: number } } }`), so that a handler
 * reads them typed, and an ability's effect of the type is checked for them
 *
 * @public
 */
export function defineEffect<K extends keyof EffectTypes>(
	def: { type: K; run: (context: EffectContext, effect: EffectOf<K>) => void } & EffectTypeOptions
): EffectType<K> {
	const { type, run, ...options } = def
	const fields = options.fields?.flatMap((field) => (typeof field === 'string' ? (EFFECT_FIELDS[field] ?? []) : [field]))
	return { type, run, of: (fields) => ({ ...fields, type }) as EffectOf<K>, ...(fields && { fields }) }
}

/** The unit effects go off from, where that is one and not the caster */
const originUnit = (context: EffectContext): Entity | undefined =>
	context.origin && 'pos' in context.origin && context.origin !== context.caster ? (context.origin as Entity) : undefined

const found: Entity[] = []

/**
 * Whether an effect may reach a target, as the game says (the `beforeEffect` hook): what a game's own effect asks of
 * each unit it does something to without `effectTargets` (which asks it of every one it gives). True where no handler is
 * there. `missile`: the missile that reached it, for a missile's hit
 *
 * @beta
 */
export function mayReach(context: EffectContext, effect: EffectDef, target: Entity, missile?: Missile): boolean {
	const { world, caster, ability, level, origin, point } = context
	if (!world.hooks.has('beforeEffect')) return true
	const event = { caster, ability, level, effect, target, origin, point, missile, cancelled: false }
	return !world.hooks.run('beforeEffect', event).cancelled
}

/**
 * Who an effect applies to: the caster (`on: 'caster'`), the target or the caster (no `radius`), or who is within its
 * `radius` of where it landed, as `affects` (`fallback` when it says nothing), `layers`, `kinds`, `tags`, `ifBuff`, `only` and
 * what keeps out of the ability's way (`avoids`) say, the unit it went off from aside (`EffectContext.origin`); and of
 * those, who the game lets it reach (`beforeEffect`, `mayReach`). A handler of a game's own effect calls it as the
 * engine's do: who it gives is told to `effectLanded` once the handler is done
 *
 * @beta
 */
export function effectTargets(context: EffectContext, effect: EffectDef, fallback: 'enemies' | 'allies'): Entity[] {
	const given = chosen(context, effect, candidates(context, effect, fallback))
	const result = context.world.hooks.has('beforeEffect') ? given.filter((target) => mayReach(context, effect, target)) : given
	reached(result)
	return result
}

/**
 * Of who an effect's area reaches, those it goes to: in its `sort` (the nearest to the middle of its area, where it
 * landed, or the caster for a cone, a line and an arc, where it has a `limit` alone), as many as its `limit`, before
 * the game has its say
 */
function chosen(context: EffectContext, effect: EffectDef, given: Entity[]): Entity[] {
	const { sort, limit } = effect
	if ((sort === undefined && limit === undefined) || effect.on === 'caster' || given.length === 0) return given
	const area = effectArea(context, effect)
	if (!area) return given
	sortTargets(context.world, given, sort ?? 'nearest', { x: area.x, z: area.z })
	if (limit !== undefined) given.length = Math.min(given.length, Math.max(0, Math.floor(at(limit, context.level))))
	return given
}

/** Whether an entity is one an effect applies to by its `ifBuff`, `only`, `kinds`, `tags` and `where` */
const fitsCommon = (context: EffectContext, effect: EffectDef, entity: Entity): boolean =>
	(!effect.ifBuff || hasBuff(entity, effect.ifBuff)) &&
	(effect.only !== 'heroes' || entity.has(heroState)) &&
	(!effect.kinds || effect.kinds.includes(entity.def.kind)) &&
	(!effect.tags || hasTag(entity, effect.tags)) &&
	(!effect.where || conditionHolds(context, effect.where, entity))

/**
 * Of what an effect found to act on by itself (the `burn` effect: what burns where it lands, trees among it, which
 * `effectTargets` leaves out as resources), those it applies to as its fields of whom say (`EffectCommon`): `layers`,
 * `affects` (`fallback` when it says nothing), `ifBuff`, `only`, `kinds` (everything, resources too, when left out),
 * `tags`, `where`, and what keeps out of the ability's way (`avoids`); in its `sort`, as many as its `limit`; and of
 * those, who the game lets it reach (`beforeEffect`). Told to `effectLanded` as `effectTargets`'s are
 *
 * @internal
 */
export function effectFilter(context: EffectContext, effect: EffectDef, things: readonly Entity[], fallback: 'enemies' | 'allies' | 'all'): Entity[] {
	const { world, caster } = context
	const { layers } = effect
	const affects = effect.affects ?? fallback
	const given = things.filter(
		(entity) =>
			(!layers || layers.includes(layerOf(world, entity))) &&
			(affects !== 'enemies' || world.areEnemies(caster.owner, entity.owner)) &&
			(affects !== 'allies' || world.areAllies(caster.owner, entity.owner)) &&
			(entity === caster || !avoids(world, entity, context.ability)) &&
			(entity === caster || !entity.buffs.length || !isUntargetable(world, entity)) &&
			fitsCommon(context, effect, entity)
	)
	const picked = chosen(context, effect, given)
	const result = world.hooks.has('beforeEffect') ? picked.filter((target) => mayReach(context, effect, target)) : picked
	reached(result)
	return result
}

/** Who an effect applies to, by what it says (`effectTargets`), before the game has its say */
function candidates(context: EffectContext, effect: EffectDef, fallback: 'enemies' | 'allies'): Entity[] {
	const { world, caster, target, point } = context
	if (effect.on === 'caster') return [caster]
	const { layers } = effect
	const area = effectArea(context, effect)
	const fits = (entity: Entity) => fitsCommon(context, effect, entity)
	if (!area) {
		const one = target ?? caster
		if (one !== caster && avoids(world, one, context.ability)) return []
		// out of everyone else's reach (AB9)
		if (one !== caster && one.buffs.length && isUntargetable(world, one)) return []
		return (!layers || layers.includes(layerOf(world, one))) && fits(one) ? [one] : []
	}

	const affects = effect.affects ?? fallback
	const result: Entity[] = []
	const origin = originUnit(context)
	// a circle as it always was, to the edge of what it reaches; another shape by `inArea`
	const circle = area.shape === 'circle'
	const radius = area.radius
	for (const entity of world.spatial.query(area.x, area.z, circle ? radius : areaReach(area), found)) {
		if (!entity.alive || entity.hidden || entity.isResource || entity === origin) continue
		if (circle ? distanceToEdge(point, entity) > radius : !inArea(area, entity.pos, edgeRadius(entity))) continue
		if (layers && !layers.includes(layerOf(world, entity))) continue
		if (affects === 'enemies' && !world.areEnemies(caster.owner, entity.owner)) continue
		if (affects === 'allies' && !world.areAllies(caster.owner, entity.owner)) continue
		if (entity !== caster && avoids(world, entity, context.ability)) continue
		if (entity !== caster && entity.buffs.length && isUntargetable(world, entity)) continue
		if (fits(entity)) result.push(entity)
	}
	return result
}

/** Whether an ability of the caster is charged: its `charge` buff is on it with as many stacks as it can have */
export function isCharged(world: World, caster: Entity, ability: AbilityDef): boolean {
	if (!ability.charge) return false
	const instance = caster.buffs.find((carried) => carried.id === ability.charge)
	return !!instance && (instance.stacks ?? 0) >= (world.registry.buff(ability.charge).maxStacks ?? 1)
}

/**
 * Takes someone off the ground for a leap or a throw. Up there it is nobody's obstacle: it pushes no one
 * on its way over them, and goes straight over what cannot be walked
 */
/**
 * Sends an entity rushing to a spot (`dash.x`, `dash.z`): nothing stops it on the way, its orders wait, and what
 * `dash.effects` do happens where it ends. A leap (`dash.height`) takes it off the ground until it comes down
 *
 * @beta
 */
export function startDash(world: World, entity: Entity, dash: Omit<Dash, 'from'>): void {
	if (entity.isStructure) throw new Error(`${entity.def.id}#${entity.id} is a structure: it cannot rush anywhere`)
	world.wake(entity)
	entity.set(dashing, { ...dash, from: { x: entity.pos.x, z: entity.pos.z } })
	if (dash.height) takeOff(world, entity)
}

function takeOff(world: World, entity: Entity): void {
	if (!entity.get(moving)) return
	halt(world, entity)
	world.nav.removeAgent(entity.id)
}

/** Back on the ground, where it came down */
function touchDown(world: World, entity: Entity): void {
	const m = entity.get(moving)
	if (!m) return
	world.nav.addAgent(entity.id, entity.pos, agentParamsOf(entity, m.speed))
	// the agent is new, so it lost its flags
	const { ghost } = m
	m.ghost = false
	// phasing is seen to again on the next tick (`BuffDef.phasing`)
	delete m.phased
	m.anchored = false
	m.status = 'idle'
	setGhost(world, entity, ghost)
	// what it was doing starts over from here: on its way again, after whom it was after
	const order = entity.orders[0]
	if (order) order.started = false
}

const crossed: Entity[] = []
/** Seconds between two rounds of a zone seeing to what is inside */
const ZONE_INTERVAL = 0.25

/** Missiles taken out of the world while the missiles were being moved along: the round passes them by */
const gone = new WeakSet<Missile>()

/** Takes a missile out of the world, and tells it: false for one that was not in it */
function drop(world: World, missile: Missile): boolean {
	const index = world.missiles.indexOf(missile)
	if (index < 0) return false
	world.missiles.splice(index, 1)
	gone.add(missile)
	world.events.emit(missileRemoved, missile)
	return true
}

/**
 * Takes a missile of an ability out of the world before it is done: blocked by a wall of wind, caught, swallowed. It
 * hits nothing more, and every screen is told (`missileRemoved`). With `end`, what happens where it ends
 * (`EffectFields.onEnd`) happens where it is, as if it had come to the end of its way. False for one that is not in the
 * world (`world.missiles`) any more
 *
 * @beta
 */
export function removeMissile(world: World, missile: Missile, options: { end?: boolean } = {}): boolean {
	if (!drop(world, missile)) return false
	const caster = world.get(missile.source)
	const ability = world.registry.abilities.has(missile.ability) ? world.registry.ability(missile.ability) : undefined
	if (options.end && caster && ability && missile.effect.onEnd) {
		const point = { x: missile.x, z: missile.z }
		land({ world, caster, ability, level: missile.level, point, distance: missile.travelled, share: shareOf(missile), held: missile.held }, missile.effect.onEnd)
	}
	return true
}

/**
 * Ends a zone of an ability (`world.zones`) before its time: what happens at its end (`onEnd`) happens now, unless
 * `onEnd` is false (a zone called off, not finished). False for one that is not in the world any more
 *
 * @beta
 */
export function endZone(world: World, zone: Zone, options: { onEnd?: boolean } = {}): boolean {
	const index = world.zones.indexOf(zone)
	if (index < 0) return false
	world.zones.splice(index, 1)
	if (options.onEnd !== false) land(zoneContext(world, zone), zone.effect.onEnd)
	return true
}

/**
 * What a zone's effects run with: its caster, its place, the way it was cast (AB10)
 *
 * @internal
 */
export const zoneContext = (world: World, zone: Zone): EffectContext => ({
	world,
	caster: zone.caster,
	ability: zone.ability,
	level: zone.level,
	point: { x: zone.x, z: zone.z },
	// the way it was cast, for what it holds with a shape (AB10)
	...(zone.from && { origin: { x: zone.from.x, z: zone.from.z } }),
	...(zone.heading !== undefined && { heading: zone.heading })
})

/** Whether a missile may hit an entity, as its effect says: who it is for, of what kind, where, and once */
function mayHit(world: World, missile: Missile, caster: Entity, ability: AbilityDef, entity: Entity): boolean {
	const { effect } = missile
	if (!entity.alive || entity.hidden || entity.isResource || entity === caster || missile.hit.has(entity.id)) return false
	if (effect.layers && !effect.layers.includes(layerOf(world, entity))) return false
	if (effect.kinds && !effect.kinds.includes(entity.def.kind)) return false
	if (effect.tags && !hasTag(entity, effect.tags)) return false
	if (avoids(world, entity, ability)) return false
	if (entity.buffs.length && isUntargetable(world, entity)) return false
	const affects = effect.affects ?? 'enemies'
	if (affects === 'enemies' && !world.areEnemies(missile.owner, entity.owner)) return false
	if (affects === 'allies' && !world.areAllies(missile.owner, entity.owner)) return false
	return true
}

/**
 * What a missile's effects come to after it sprang on as many times as it has (`bounce.falloff` less each time), and went
 * through as many as it has (`falloff` less for each)
 */
function shareOf(missile: Missile): number | undefined {
	const falloff = missile.effect.bounce?.falloff
	let share: number | undefined
	if (missile.bounces && falloff) {
		share = 1
		for (let i = 0; i < missile.bounces; i++) share *= Math.max(1 - falloff, 0)
	}
	const through = missile.effect.falloff
	if (missile.struck && through) {
		share ??= 1
		for (let i = 0; i < missile.struck; i++) share *= Math.max(1 - through, 0)
	}
	return share
}

/** Whether a missile that goes through so many (`pierce`) is used up by what it hit last */
function usedUp(missile: Missile): boolean {
	const { pierce } = missile.effect
	return pierce === false || (typeof pierce === 'number' && (missile.struck ?? 0) > pierce)
}

/** Whether counting what a missile went through matters to it (`pierce` a number, `falloff`) */
const counts = (missile: Missile): boolean => typeof missile.effect.pierce === 'number' || !!missile.effect.falloff

/**
 * What a missile does to one it hits: its effects, as much of them as is left after its springs. False where the game
 * would not let it reach that one (`beforeEffect`)
 */
function strike(world: World, missile: Missile, caster: Entity, ability: AbilityDef, target: Entity): boolean {
	missile.hit.add(target.id)
	const point = { x: target.pos.x, z: target.pos.z }
	const context = { world, caster, ability, level: missile.level, target, point, distance: missile.travelled, share: shareOf(missile), held: missile.held }
	// the game's say (`beforeEffect`): a spell shield, a parry. It passes that one by, and is not asked of it again
	if (!mayReach(context, missile.effect, target, missile)) return false
	if (counts(missile)) missile.struck = (missile.struck ?? 0) + 1
	if (missile.effect.onWall) missile.last = target.id
	land(context, missile.effect.effects)
	world.events.emit(missileHit, { missile, target })
	return true
}

/** The nearest a missile may hit within `range` of where it is, the lowest id among those as near */
function nearestFor(world: World, missile: Missile, caster: Entity, ability: AbilityDef, range: number): Entity | undefined {
	let next: Entity | undefined
	let nearest = Infinity
	for (const entity of world.spatial.query(missile.x, missile.z, range, crossed)) {
		if (!mayHit(world, missile, caster, ability, entity)) continue
		const gap = distanceToEdge(missile, entity)
		if (gap > range || gap > nearest || (gap === nearest && next && entity.id > next.id)) continue
		nearest = gap
		next = entity
	}
	return next
}

/**
 * What a missile passes through where it is now: each it may hit, once. True when one used it up (`pierce`) or it is
 * gone; `back`: on its way back (`hitsOnReturn`), when nothing uses it up
 */
function passThrough(world: World, missile: Missile, caster: Entity, ability: AbilityDef, back = false): boolean {
	for (const entity of [...world.spatial.query(missile.x, missile.z, missile.radius, crossed)]) {
		if (!mayHit(world, missile, caster, ability, entity) || distanceToEdge(missile, entity) > missile.radius) continue
		const struck = strike(world, missile, caster, ability, entity)
		if (gone.has(missile)) return true
		if (!back && struck && usedUp(missile)) return true
	}
	return false
}

/** What a missile's split sends off from where it is, the way it flew (`split`) */
function splitOff(world: World, missile: Missile, caster: Entity, ability: AbilityDef): void {
	const { split } = missile.effect
	if (!split) return
	const origin = { x: missile.x, z: missile.z }
	const point = { x: missile.x + missile.dx, z: missile.z + missile.dz }
	run({ world, caster, ability, level: missile.level, point, origin, heading: atan2(missile.dx, missile.dz), distance: missile.travelled }, split)
}

/**
 * Splits a missile where it is now (`EffectFields.split`), as it would once done: what a game's own recast does (a bolt
 * that splits). It is gone, its `onEnd` not happening; false for one not in the world, or with no caster or ability left
 *
 * @beta
 */
export function splitMissile(world: World, missile: Missile): boolean {
	const caster = world.get(missile.source)
	const ability = world.registry.abilities.has(missile.ability) ? world.registry.ability(missile.ability) : undefined
	if (!caster || !ability || !drop(world, missile)) return false
	splitOff(world, missile, caster, ability)
	return true
}

/**
 * Turns a missile that is steered (`EffectFields.steer`) towards a point, as its owner's `steer` command does: it turns
 * that way as it flies, as fast as its `rate` lets it. False for one that is not steered, or not in the world
 *
 * @beta
 */
export function steerMissile(world: World, missile: Missile, point: Vec2): boolean {
	if (!missile.effect.steer || !world.missiles.includes(missile)) return false
	missile.steerTo = { x: point.x, z: point.z }
	return true
}

/** Turns a steered missile towards where it is steered, at most its rate this round */
function steer(missile: Missile, dt: number): void {
	const to = missile.steerTo
	if (!to) return
	const dx = to.x - missile.x
	const dz = to.z - missile.z
	if (hypot(dx, dz) < 0.05) return
	const now = atan2(missile.dx, missile.dz)
	let turn = atan2(dx, dz) - now
	while (turn > Math.PI) turn -= Math.PI * 2
	while (turn < -Math.PI) turn += Math.PI * 2
	const most = (missile.effect.steer?.rate ?? Math.PI) * dt
	const heading = now + Math.max(-most, Math.min(most, turn))
	missile.dx = sin(heading)
	missile.dz = cos(heading)
}

/**
 * Whether a missile is at a wall (`onWall`): off the play area, on ground nothing walks, on a cliff above where it set
 * off, or at a building or a tree
 */
function atWall(world: World, missile: Missile): boolean {
	const { terrain } = world
	const { x, z } = missile
	if (x < 0 || z < 0 || x >= terrain.width || z >= terrain.depth) return true
	const cx = Math.floor(x)
	const cz = Math.floor(z)
	if (!terrain.inPlay(cx, cz)) return true
	const cell = cz * terrain.width + cx
	if (terrain.blocked[cell] === 2 || terrain.levels[cell] > (missile.floor ?? 0)) return true
	for (const entity of world.spatial.query(x, z, missile.radius, crossed))
		if (entity.alive && !entity.hidden && entity.def.kind !== 'unit' && distanceToEdge(missile, entity) <= missile.radius) return true
	return false
}

/**
 * Where a missile that bounces would be done, it springs on (`EffectFields.bounce`): after the nearest one within its
 * range of where it is that it may hit and has not, the lowest id among those as near. False when it has sprung as many
 * times as it may, or there is nobody to spring on to
 */
function springOn(world: World, missile: Missile, caster: Entity, ability: AbilityDef): boolean {
	const { bounce, arc } = missile.effect
	if (!bounce || missile.bounces >= Math.round(at(bounce.count, missile.level))) return false
	const next = nearestFor(world, missile, caster, ability, bounce.range)
	if (!next) return false
	missile.target = next.id
	missile.bounces++
	missile.leg = 0
	missile.left = Infinity
	missile.stopped = false
	// thrown again in the same time, however far the next one is
	if (arc?.time && arc.time > 0) missile.speed = dist(missile, next.pos) / arc.time
	return true
}

/** A missile that comes back (`EffectFields.returns`) turns for the caster where it would be done */
function turnBack(missile: Missile): void {
	// to hit each again on the way back, a list of its own of whom it hit (`hitsOnReturn`)
	if (missile.effect.hitsOnReturn) missile.hit = new Set()
	missile.returning = true
	missile.target = 0
	missile.left = Infinity
	missile.leg = 0
	missile.height = 0
}

/** How high a missile's arc carries it, `leg` along a way that has `left` to go: highest halfway */
const arcHeight = (arc: EffectFields['arc'], leg: number, left: number): number => {
	if (!arc || !(leg + left > 0) || !Number.isFinite(left)) return 0
	const way = leg / (leg + left)
	return 4 * arc.height * way * (1 - way)
}

/** Moves the missiles of abilities along, and lets them do what they do to what they pass through and where they come down */
export function updateMissiles(world: World, dt: number): void {
	if (!world.missiles.length) return
	// as they were when the round began: what a hit sets off may take one out (`removeMissile`) or send more
	const missiles = world.missiles.slice()
	for (let i = missiles.length - 1; i >= 0; i--) {
		const missile = missiles[i]
		if (gone.has(missile)) continue
		if (missile.delay > 0) {
			// taking shape: it goes nowhere and touches nobody yet
			missile.delay -= dt
			missile.prevX = missile.x
			missile.prevZ = missile.z
			continue
		}
		const caster = world.entities.get(missile.source)
		const { effect } = missile
		const ability = world.registry.abilities.has(missile.ability) ? world.registry.ability(missile.ability) : undefined
		missile.prevX = missile.x
		missile.prevZ = missile.z

		if (missile.returning) {
			// back to the caster, wherever it went, past everyone: what happens at its end happens there
			if (!caster?.alive || caster.hidden || !ability) {
				drop(world, missile)
				continue
			}
			const gap = dist(missile, caster.pos)
			const step = missile.speed * dt
			if (gap > 0.01) {
				missile.dx = (caster.pos.x - missile.x) / gap
				missile.dz = (caster.pos.z - missile.z) / gap
			}
			if (gap > step + caster.def.radius * 0.5) {
				missile.x += missile.dx * step
				missile.z += missile.dz * step
				missile.travelled += step
				// and through everyone again, for one that hits on its way back
				if (effect.hitsOnReturn && effect.effects?.length) passThrough(world, missile, caster, ability, true)
				continue
			}
			missile.x = caster.pos.x
			missile.z = caster.pos.z
			missile.travelled += gap
			if (effect.onEnd) {
				const point = { x: caster.pos.x, z: caster.pos.z }
				land({ world, caster, ability, level: missile.level, point, distance: missile.travelled, share: shareOf(missile), held: missile.held }, effect.onEnd)
			}
			drop(world, missile)
			continue
		}

		// one that finds its own: after the nearest it may hit, while it has nobody; another, if that one is gone first
		if (effect.seek && caster && ability) {
			const sought = missile.target ? world.get(missile.target) : undefined
			if (missile.target && (!sought?.alive || sought.hidden || missile.hit.has(missile.target))) missile.target = 0
			if (!missile.target) missile.target = nearestFor(world, missile, caster, ability, effect.seek)?.id ?? 0
		}

		if (missile.target) {
			// after its target, wherever that goes, until it has it
			const target = world.get(missile.target)
			if (!target || target.hidden || !caster || !ability) {
				if (effect.returns && caster && ability) turnBack(missile)
				else drop(world, missile)
				continue
			}
			const gap = dist(missile, target.pos)
			const step = missile.speed * dt
			if (gap > 0.01) {
				missile.dx = (target.pos.x - missile.x) / gap
				missile.dz = (target.pos.z - missile.z) / gap
			}
			if (gap <= step + target.def.radius * 0.5) {
				missile.x = target.pos.x
				missile.z = target.pos.z
				missile.travelled += gap
				missile.leg += gap
				missile.height = 0
				strike(world, missile, caster, ability, target)
				if (gone.has(missile) || springOn(world, missile, caster, ability)) continue
				if (effect.returns) turnBack(missile)
				else {
					drop(world, missile)
					splitOff(world, missile, caster, ability)
				}
				continue
			}
			missile.x += missile.dx * step
			missile.z += missile.dz * step
			missile.travelled += step
			missile.leg += step
			missile.height = arcHeight(effect.arc, missile.leg, gap - step)
			continue
		}

		if (effect.steer) steer(missile, dt)
		const step = Math.min(missile.speed * dt, missile.left)
		missile.x += missile.dx * step
		missile.z += missile.dz * step
		missile.left -= step
		missile.travelled += step
		missile.leg += step
		missile.height = arcHeight(effect.arc, missile.leg, missile.left)

		// what is thrown flies over everyone and everything, and comes down on what is where it lands
		if (!effect.arc) {
			// what has nothing to do to anyone passes everyone by
			if (caster && ability && effect.effects?.length && passThrough(world, missile, caster, ability) && !gone.has(missile)) {
				// used up by what it hit last, unless it springs on from it; split where it is
				if (!springOn(world, missile, caster, ability)) {
					missile.left = 0
					missile.stopped = true
					splitOff(world, missile, caster, ability)
				}
			}
			if (missile.target || gone.has(missile)) continue
			// at a wall: it stops there, and what it does there happens (`onWall`), to the last one it hit
			if (effect.onWall && !missile.stopped && caster && ability && atWall(world, missile)) {
				missile.left = 0
				missile.stopped = true
				const last = missile.last ? world.get(missile.last) : undefined
				const point = { x: missile.x, z: missile.z }
				const target = last?.alive && !last.hidden ? last : undefined
				land({ world, caster, ability, level: missile.level, point, target, heading: atan2(missile.dx, missile.dz), distance: missile.travelled }, effect.onWall)
				if (gone.has(missile)) continue
			}
			// buildings and trees stand in its way, whoever's they are, and nothing happens to them
			if (effect.blocked && !missile.stopped) {
				for (const entity of world.spatial.query(missile.x, missile.z, missile.radius, crossed)) {
					if (!entity.alive || entity.hidden || entity.def.kind === 'unit' || distanceToEdge(missile, entity) > missile.radius) continue
					missile.left = 0
					missile.stopped = true
					break
				}
			}
		}
		if (missile.left <= 0) {
			if (effect.arc && caster && ability && effect.effects?.length) {
				for (const entity of [...world.spatial.query(missile.x, missile.z, missile.radius, crossed)]) {
					if (mayHit(world, missile, caster, ability, entity) && distanceToEdge(missile, entity) <= missile.radius)
						strike(world, missile, caster, ability, entity)
					if (gone.has(missile)) break
				}
				if (gone.has(missile)) continue
			}
			if (!missile.stopped && caster && ability && springOn(world, missile, caster, ability)) continue
			if (effect.returns && caster && ability) {
				turnBack(missile)
				continue
			}
			if (caster && ability && !missile.stopped) splitOff(world, missile, caster, ability)
			if (caster && ability && effect.onEnd && !missile.stopped) {
				const point = { x: missile.x, z: missile.z }
				land({ world, caster, ability, level: missile.level, point, distance: missile.travelled, share: shareOf(missile), held: missile.held }, effect.onEnd)
			}
			drop(world, missile)
		}
	}
}

/** What abilities left behind to happen later, and the ground they go on working on */
export function updateLingering(world: World, dt: number): void {
	const { delayed } = world
	for (let i = delayed.length - 1; i >= 0; i--) {
		const entry = delayed[i]
		entry.left -= dt
		if (entry.left > 0) continue
		delayed.splice(i, 1)
		const { caster, ability, level, point, from, heading } = entry
		land({ world, caster, ability, level, point, ...(from && { origin: from }), ...(heading !== undefined && { heading }) }, entry.effects, entry.impact)
	}
	if (!world.zones.length) return
	// as they were when the round began: what one does may end another (`endZone`) or make more
	const zones = world.zones.slice()
	for (let i = zones.length - 1; i >= 0; i--) {
		const zone = zones[i]
		if (!world.zones.includes(zone)) continue
		// one that goes with a unit: where it is, the way it faces; done with it
		if (zone.follows) {
			const followed = world.get(zone.follows)
			if (!followed?.alive || followed.hidden) {
				endZone(world, zone)
				continue
			}
			zone.x = followed.pos.x
			zone.z = followed.pos.z
			zone.from = { x: zone.x, z: zone.z }
			zone.heading = followed.facing
		}
		const { onEnter, onLeave, edge } = zone.effect
		if (onEnter || onLeave || edge) comesAndGoes(world, zone)
		if (!world.zones.includes(zone)) continue
		const context = zoneContext(world, zone)
		zone.left -= dt
		zone.next -= dt
		if (zone.left <= 0) {
			world.zones.splice(world.zones.indexOf(zone), 1)
			land(context, zone.effect.onEnd)
		} else if (zone.next <= 0) {
			zone.next = ZONE_INTERVAL
			run(context, zone.effect.effects)
		}
	}
}

/**
 * Who comes into a zone and goes out of it (`onEnter`, `onLeave`, `edge`): its own area (`radius`, `shape`) as `affects`
 * says, seen to every round. Those inside as it is laid come in, and have not crossed its edge
 */
function comesAndGoes(world: World, zone: Zone): void {
	const context = zoneContext(world, zone)
	const { effect } = zone
	const now = effectArea(context, effect) ? candidates(context, effect, 'enemies').map((entity) => entity.id) : []
	now.sort((a, b) => a - b)
	const before = zone.inside
	zone.inside = now
	const was = new Set(before ?? [])
	const is = new Set(now)
	const to = (id: EntityId, effects: readonly EffectDef[] | undefined) => {
		const entity = world.get(id)
		if (!effects || !entity?.alive || entity.hidden || !world.zones.includes(zone)) return
		run({ ...context, target: entity, point: { x: entity.pos.x, z: entity.pos.z } }, effects)
	}
	for (const id of now) {
		if (was.has(id)) continue
		to(id, effect.onEnter)
		if (before) to(id, effect.edge)
	}
	for (const id of before ?? []) {
		if (is.has(id)) continue
		to(id, effect.onLeave)
		to(id, effect.edge)
	}
}

/** What was waiting for a pull to end (its order) starts over from where the unit was dragged to */
function letGo(entity: Entity): void {
	const order = entity.orders[0]
	if (order) order.started = false
}

/** Carries those who rush somewhere towards where they are going. Nothing holds them up, and what it does happens when they arrive */
export function updateDashes(world: World, dt: number): void {
	for (const entity of world.index.with(dashing)) {
		const dash = entity.get(dashing)
		if (!dash || !entity.alive) continue
		const { pulled } = dash
		// dragged: after whoever drags it, up to its edge; let go where it is when they are gone
		const by = pulled && world.get(pulled.by)
		let edge = 0
		if (pulled?.follows) {
			if (!by?.alive || by.hidden) {
				entity.remove(dashing)
				letGo(entity)
				continue
			}
			dash.x = by.pos.x
			dash.z = by.pos.z
			edge = by.def.radius + entity.def.radius
		}
		const gap = dist(entity.pos, dash)
		const step = dash.speed * dt
		if (gap - edge > step) {
			world.place(entity, { x: entity.pos.x + ((dash.x - entity.pos.x) / gap) * step, z: entity.pos.z + ((dash.z - entity.pos.z) / gap) * step })
			continue
		}
		if (!edge) world.place(entity, dash)
		else if (gap > edge)
			world.place(entity, { x: dash.x + ((entity.pos.x - dash.x) / gap) * edge, z: dash.z + ((entity.pos.z - dash.z) / gap) * edge })
		entity.remove(dashing)
		if (dash.buff) removeBuff(world, entity, dash.buff)
		if (dash.height) touchDown(world, entity)
		if (pulled) letGo(entity)
		if (!world.registry.abilities.has(dash.ability)) continue
		const ability = world.registry.ability(dash.ability)
		const point = { x: entity.pos.x, z: entity.pos.z }
		// a pull's effects happen to who was pulled, in the name of who pulled it, while they are there
		// a rush to a unit lands on it, while it is there
		const to = dash.target ? world.get(dash.target) : undefined
		if (!pulled) land({ world, caster: entity, ability, level: dash.level, point, target: to?.alive && !to.hidden ? to : undefined }, dash.effects)
		else if (by?.alive) land({ world, caster: by, ability, level: dash.level, target: entity, point }, dash.effects)
	}
}

/** A missile reaching what it hits, to those who see what it hits */
export const toldMissileHit = replicateEvent(missileHit, 'missileHit', ({ missile, target }, view) =>
	view.knows(target) ? { type: 'missileHit', missile: missile.id, target: target.id } : undefined
)

/** Mana given or taken: its side's alone */
export const toldMana = replicateEvent(manaChanged, 'mana', ({ entity, amount, ability }, view) =>
	view.isAlly(entity.owner) ? { type: 'mana', id: entity.id, amount, ability } : undefined
)

/** The missiles of abilities in flight the player is told of: their side's, and those where they see (`Snapshot.missiles`); none to a computer */
export const missilesPart = snapshotField('missiles', (view) => {
	const missiles: MissileState[] = []
	if (view.forComputer) return missiles
	const { world } = view
	for (const m of world.missiles) {
		if (!view.isAlly(m.owner) && !view.sees(m.x, m.z)) continue
		const source = world.get(m.source)
		missiles.push({
			id: m.id,
			ability: m.ability,
			level: m.level,
			source: source && view.knows(source) ? source.id : undefined,
			x: m.x,
			z: m.z,
			radius: m.radius,
			heading: atan2(m.dx, m.dz),
			forming: m.delay > 0 ? 1 - m.delay / m.forms : undefined,
			progress: Number.isFinite(m.left) ? m.travelled / (m.travelled + m.left || 1) : undefined,
			arc: m.height || undefined,
			returning: m.returning || undefined,
			effect: effectIndexOf(world, m.ability, m.effect),
			// one its owner turns as it flies: told to its side, whose screen steers it
			steered: (m.effect.steer && view.isAlly(m.owner)) || undefined
		})
	}
	return missiles
})
