import { effectRef, type EffectRef, resolveEffect } from './effectRefs'
import { valueOf } from './abilities/amounts'
import { isUnstoppable } from './abilities/buffs'
import { defineEffect, effectTargets, startDash } from './abilities/effects'
import { dashEffect, screenOf } from './abilities/effects/moves'
import { effectOrigin, land } from './abilities/land'
import { effectHeading } from './abilities/shapes'
import { defineComponent } from './components'
import { dashing } from './dashing'
import { anyEffect, at, type EffectDef } from './defs'
import { type Entity, type EntityId, moving } from './entity'
import { atan2, cos, hypot, sin } from './exactMath'
import { defineHook } from './hooks'
import { dist, type Vec2 } from './math'
import type { EditableField } from './gameData'
import type { GamePack } from './packs/pack'
import type { System } from './registry'
import type { World } from './world'

/*
 * Moves, an opt-in pack (E2E-PLAN AB12): a dash to a unit (after it, or through it), a knockback that throws the way it
 * is told, what the one moved meets on its way and at a wall, two units trading places, and one riding another. A game
 * without it keeps the engine's `dash` and `knockback`, and pays nothing for these
 */

/**
 * The moves pack's id
 *
 * @beta
 */
export const MOVES = 'core.moves'

/**
 * Someone moved by a `dash` or a `knockback` of the moves pack while it rushes (`dashing`): in whose name (`by`), by
 * which effect, after whom (`chase`), whom it met already (`met`) and the ground it set off from (`floor`), above which
 * is a wall to it
 *
 * @beta
 */
export interface Moved {
	/** In whose name what it meets and the wall happen: who dashed, or who threw it */
	by: EntityId
	/** The ability that moved it */
	ability: string
	/** The level it was cast at */
	level: number
	/** The `dash` or `knockback` that moved it, whose `collide`, `stops` and `onWall` it goes by */
	effect: EffectDef
	/** The unit it rushes after, to its edge (`to: 'target'`) */
	chase?: EntityId
	/** Whom it met already, each once */
	met?: EntityId[]
	/** The level of the ground it set off from: higher ground is a wall to it */
	floor: number
}

/**
 * One unit riding another (`attach`): its `host`, who cast it (`caster`), the ability and level, the seconds `left` (until
 * it is let go otherwise when left out), the cooldown put off until it is let go (`held`) and what happens then (`onEnd`)
 *
 * @beta
 */
export interface Riding {
	/** Whom it rides */
	host: EntityId
	/** Who cast it: whose casting the ability again lets it go */
	caster: EntityId
	/** The ability it rides by */
	ability: string
	/** The level it was cast at */
	level: number
	/** Seconds until it is let go, when it has a `duration` */
	left?: number
	/** The ability's cooldown, put off until it is let go */
	held?: number
	/** What happens as it is let go, in its name */
	onEnd?: EffectDef[]
}

const refsOf = (saved: unknown) => ({ abilities: [(saved as { ability: string }).ability] })

/**
 * Who is being moved by the moves pack's `dash` or `knockback`, and how (`Moved`): on while the rush lasts
 *
 * @beta
 */
export const movedBy = /* @__PURE__ */ defineComponent<Moved>({
	id: 'core.moved',
	index: true,
	refs: refsOf,
	save: (value, world) => ({ ...value, effect: effectRef(world.registry, value.ability, value.effect) }),
	load: (saved, registry) => {
		const value = saved as Moved & { effect: EffectRef }
		return { ...value, effect: resolveEffect(registry, value.ability, value.effect) }
	}
})

/**
 * Who rides another (`attach`, `Riding`), out of the world while it does
 *
 * @beta
 */
export const riding = /* @__PURE__ */ defineComponent<Riding>({
	id: 'core.riding',
	index: true,
	refs: refsOf,
	save: (value, world) => ({ ...value, ...(value.onEnd && { onEnd: effectRef(world.registry, value.ability, value.onEnd) }) }),
	load: (saved, registry) => {
		const value = saved as Riding & { onEnd?: EffectRef }
		return { ...value, ...(value.onEnd && { onEnd: resolveEffect(registry, value.ability, value.onEnd) }) }
	}
})

/** Nothing moves it that it does not want to (`BuffDef.unstoppable`) */
const unmoved = (world: World, entity: Entity): boolean => entity.buffs.length > 0 && isUnstoppable(world, entity)

/** What may be thrown or traded: a unit that walks, on no rush already, not unstoppable */
const movable = (world: World, entity: Entity): boolean =>
	entity.isUnit && !!entity.get(moving) && !entity.get(dashing) && !entity.hidden && !unmoved(world, entity)

/** The height of the ground's level under a place: what stands higher is a wall to what set off there */
const levelAt = (world: World, point: Vec2): number => {
	const { terrain } = world
	const x = Math.floor(point.x)
	const z = Math.floor(point.z)
	return x < 0 || z < 0 || x >= terrain.width || z >= terrain.depth ? Infinity : terrain.levels[z * terrain.width + x]
}

const near: Entity[] = []

/**
 * Whether a unit moved to a place would be at a wall: off the play area, on ground nothing walks, on a level above where
 * it set off, or at a building or a tree. As a missile's `onWall` sees one
 */
function wallAt(world: World, entity: Entity, point: Vec2, floor: number): boolean {
	const { terrain } = world
	const x = Math.floor(point.x)
	const z = Math.floor(point.z)
	if (x < 0 || z < 0 || x >= terrain.width || z >= terrain.depth || !terrain.inPlay(x, z)) return true
	const cell = z * terrain.width + x
	if (terrain.blocked[cell] === 2 || terrain.levels[cell] > floor) return true
	const radius = entity.def.radius
	for (const other of world.spatial.query(point.x, point.z, radius + 2, near))
		if (other !== entity && other.alive && !other.hidden && other.def.kind !== 'unit' && hypot(other.pos.x - point.x, other.pos.z - point.z) - other.def.radius <= radius)
			return true
	return false
}

/** The Data panel's fields of what one moved meets, of a `dash` and a `knockback` */
const MET: readonly EditableField[] = [
	{ path: 'collide', kind: 'rows', hint: 'What happens to each enemy the one moved meets on its way, once each, in the caster’s name' },
	{ path: 'stops', kind: 'boolean', hint: 'The one moved stops at the first one it meets' },
	{ path: 'onWall', kind: 'rows', hint: 'The one moved stops at a wall (a cliff, ground nothing walks, a building, a tree), and this happens to it there' }
]

/** How finely the way of one moved is looked over for a wall */
const WALL_STEP = 0.25

/**
 * A `dash` that can go to a unit (`to: 'target'`: after it to its edge, or `through` it) and see to what it meets
 * (`collide`, `stops`) and walls (`onWall`). Otherwise the engine's own
 */
const packDash = /* @__PURE__ */ defineEffect({
	type: 'dash',
	run: (context, effect) => {
		const { world, caster, target, ability, level } = context
		const unit = effect.to === 'target' && target && target !== caster && target.alive && !target.hidden ? target : undefined
		let point = context.point
		if (unit) {
			const dx = unit.pos.x - caster.pos.x
			const dz = unit.pos.z - caster.pos.z
			const gap = hypot(dx, dz)
			const ux = gap > 0.01 ? dx / gap : sin(caster.facing)
			const uz = gap > 0.01 ? dz / gap : cos(caster.facing)
			const past = effect.through ?? -(caster.def.radius + unit.def.radius)
			point = { x: unit.pos.x + ux * past, z: unit.pos.z + uz * past }
		}
		dashEffect.run(point === context.point ? context : { ...context, point }, effect)
		const rush = caster.get(dashing)
		if (!rush || rush.pulled) return
		if (unit) rush.target = unit.id
		const chase = unit && effect.through === undefined ? unit.id : undefined
		if (chase || effect.collide?.length || effect.onWall?.length)
			caster.set(movedBy, { by: caster.id, ability: ability.id, level, effect, ...(chase && { chase }), floor: levelAt(world, caster.pos) })
	},
	fields: [
		'distance',
		'leap',
		'climb',
		'speed',
		'effects',
		'buff',
		{ path: 'to', options: ['point', 'target'], hint: 'Where it rushes: where it was aimed, or to the unit it was cast on, after it as it moves' },
		{ path: 'through', kind: 'number', hint: 'Of a rush to a unit: it goes on through it, this far past its middle' },
		...MET
	]
})

/** Throws what it reaches `distance` the way `direction` says, and sees to what the thrown meet (`collide`, `onWall`) */
const packKnockback = /* @__PURE__ */ defineEffect({
	type: 'knockback',
	run: (context, effect) => {
		const { world, caster, ability, level } = context
		const far = at(effect.distance, level, 4)
		const from = effectOrigin(context)
		const way = effect.direction ?? 'away'
		const heading = way === 'aim' ? effectHeading(context) : 0
		// to the edge of what it goes off from, where that is a unit
		const edge = from === caster.pos ? caster.def.radius : context.origin && 'pos' in context.origin ? (context.origin as Entity).def.radius : 0
		const sees = !!(effect.collide?.length || effect.onWall?.length)
		for (const entity of effectTargets(context, effect, 'enemies')) {
			if (entity === caster || !movable(world, entity)) continue
			const dx = entity.pos.x - from.x
			const dz = entity.pos.z - from.z
			const gap = hypot(dx, dz) || 1
			let to: Vec2
			if (way === 'aim') to = { x: entity.pos.x + sin(heading) * far, z: entity.pos.z + cos(heading) * far }
			else if (way === 'over') to = { x: from.x - (dx / gap) * far, z: from.z - (dz / gap) * far }
			else if (way === 'towards') {
				const step = Math.min(far, Math.max(gap - edge - entity.def.radius, 0))
				to = { x: entity.pos.x - (dx / gap) * step, z: entity.pos.z - (dz / gap) * step }
			} else to = { x: entity.pos.x + (dx / gap) * far, z: entity.pos.z + (dz / gap) * far }
			const spot = (entity.flying ? world.air : world.nav).closestPoint(to, 4) ?? to
			const floor = levelAt(world, entity.pos)
			startDash(world, entity, {
				x: spot.x,
				z: spot.z,
				speed: effect.speed ?? 22,
				ability: ability.id,
				level,
				...screenOf(ability, effect),
				effects: [],
				height: effect.leap
			})
			if (sees) entity.set(movedBy, { by: caster.id, ability: ability.id, level, effect, floor })
		}
	},
	fields: [
		'distance',
		'speed',
		'leap',
		{ path: 'direction', options: ['away', 'aim', 'over', 'towards'], hint: 'Which way it throws: away from the caster, the way it aimed, over it, or towards it' },
		...MET
	]
})

/** The caster and the unit it was cast on trade places */
const swapEffect = /* @__PURE__ */ defineEffect({
	type: 'swap',
	run: (context, effect) => {
		const { world, caster } = context
		if (!caster.isUnit || !caster.get(moving) || caster.get(dashing) || caster.hidden) return
		for (const other of effectTargets(context, effect, 'enemies')) {
			if (other === caster || !movable(world, other)) continue
			const mine = { x: caster.pos.x, z: caster.pos.z }
			const theirs = { x: other.pos.x, z: other.pos.z }
			for (const [entity, to] of [
				[caster, theirs],
				[other, mine]
			] as const) {
				world.place(entity, to)
				entity.prevPos.x = to.x
				entity.prevPos.z = to.z
			}
			return
		}
	}
})

/** One unit rides another: or, cast again by who cast it while it holds, the rider is let go */
const attachEffect = /* @__PURE__ */ defineEffect({
	type: 'attach',
	run: (context, effect) => {
		const { world, caster, target, ability, level, point } = context
		const held = ridingOf(world, caster, ability.id)
		if (held) {
			letGo(world, held, point)
			return
		}
		if (!target || target === caster) return
		const [rider, host] = effect.rider === 'target' ? [target, caster] : [caster, target]
		if (!host.isUnit || !host.alive || host.hidden || host.has(riding) || rider.has(riding) || !movable(world, rider)) return
		const left = effect.duration === undefined ? undefined : valueOf(context, effect.duration)
		world.setHidden(rider, true)
		rider.set(riding, { host: host.id, caster: caster.id, ability: ability.id, level, ...(left !== undefined && { left }), ...(effect.onEnd && { onEnd: effect.onEnd }) })
	},
	fields: [
		{ path: 'rider', options: ['caster', 'target'], hint: 'Who rides: the caster on the unit it was cast on, or that unit on the caster' },
		'duration',
		'onEnd'
	]
})

/** Whoever rides by an ability of a caster's, cast by it */
function ridingOf(world: World, caster: Entity, ability: string): Entity | undefined {
	for (const rider of world.index.with(riding)) {
		const ride = rider.get(riding)
		if (ride && ride.caster === caster.id && ride.ability === ability) return rider
	}
	return undefined
}

/**
 * Lets a rider go (`attach`): it is back in the world where its host is (or where it was), the ability's cooldown starts,
 * and `onEnd` happens in its name at `point` (where it is when left out), its host the target. False for one that rides
 * nobody
 *
 * @beta
 */
export function letGo(world: World, rider: Entity, point?: Vec2): boolean {
	const ride = rider.get(riding)
	if (!ride) return false
	rider.remove(riding)
	const host = world.get(ride.host)
	world.setHidden(rider, false, host?.alive ? host.pos : rider.pos)
	const caster = world.get(ride.caster)
	const state = caster?.abilities.find((each) => each.id === ride.ability)
	if (state && ride.held !== undefined) state.cooldown = Math.max(state.cooldown, ride.held)
	if (!rider.alive || !ride.onEnd || !world.registry.abilities.has(ride.ability)) return true
	const ability = world.registry.ability(ride.ability)
	const at = point ? { x: point.x, z: point.z } : { x: rider.pos.x, z: rider.pos.z }
	land({ world, caster: rider, ability, level: ride.level, point: at, target: host?.alive && !host.hidden ? host : undefined }, ride.onEnd)
	return true
}

/** Of a step from `a` to `b`, how far along (0 to 1) it comes nearest to `p`, and how near */
function nearest(a: Vec2, b: Vec2, p: Vec2): { t: number; gap: number } {
	const dx = b.x - a.x
	const dz = b.z - a.z
	const length = dx * dx + dz * dz
	const t = length > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length)) : 0
	return { t, gap: hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) }
}

/**
 * Before the rushes move: one after a unit goes for its edge where it is now; the step each is about to take is looked
 * over for a wall (it stops before it, `onWall`) and for who it meets (`collide`, once each; the first it meets stops it
 * with `stops`)
 */
const movesSystem: System = {
	name: 'moves',
	phase: 'decide',
	before: ['abilities'],
	update(world, dt) {
		for (const entity of [...world.index.with(movedBy)]) {
			const move = entity.get(movedBy)
			const rush = entity.get(dashing)
			if (!move) continue
			if (!rush || !entity.alive) {
				entity.remove(movedBy)
				continue
			}
			if (move.chase) {
				const after = world.get(move.chase)
				if (after?.alive && !after.hidden) {
					const gap = dist(entity.pos, after.pos)
					const edge = entity.def.radius + after.def.radius
					const t = gap > edge ? (gap - edge) / gap : 0
					rush.x = entity.pos.x + (after.pos.x - entity.pos.x) * t
					rush.z = entity.pos.z + (after.pos.z - entity.pos.z) * t
				} else delete move.chase
			}
			const gap = dist(entity.pos, rush)
			if (gap < 1e-6) continue
			const step = Math.min(rush.speed * dt, gap)
			const from = { x: entity.pos.x, z: entity.pos.z }
			const heading = atan2(rush.x - from.x, rush.z - from.z)
			let to = { x: from.x + ((rush.x - from.x) / gap) * step, z: from.z + ((rush.z - from.z) / gap) * step }
			const effect = anyEffect(move.effect)
			const by = world.get(move.by)
			const ability = world.registry.abilities.has(move.ability) ? world.registry.ability(move.ability) : undefined
			const context = by?.alive && ability ? { world, caster: by, ability, level: move.level } : undefined
			// a wall on the way: it stops in front of it
			let wall = false
			if (effect.onWall?.length && !entity.flying) {
				const steps = Math.max(1, Math.ceil(step / WALL_STEP))
				for (let i = 1; i <= steps; i++) {
					const point = { x: from.x + ((to.x - from.x) * i) / steps, z: from.z + ((to.z - from.z) * i) / steps }
					if (!wallAt(world, entity, point, move.floor)) continue
					wall = true
					to = { x: from.x + ((to.x - from.x) * (i - 1)) / steps, z: from.z + ((to.z - from.z) * (i - 1)) / steps }
					break
				}
			}
			// who it meets on the way, nearest first
			if (effect.collide?.length && context) {
				const reach = dist(from, to) / 2 + entity.def.radius + 2
				const met: { other: Entity; t: number }[] = []
				for (const other of world.spatial.query((from.x + to.x) / 2, (from.z + to.z) / 2, reach, near)) {
					if (other === entity || other === by || !other.alive || other.hidden || !other.isUnit || move.met?.includes(other.id)) continue
					if (!world.areEnemies(by!.owner, other.owner)) continue
					const { t, gap: apart } = nearest(from, to, other.pos)
					if (apart <= entity.def.radius + other.def.radius) met.push({ other, t })
				}
				met.sort((a, b) => a.t - b.t || a.other.id - b.other.id)
				for (const { other, t } of met) {
					move.met = [...(move.met ?? []), other.id]
					land({ ...context, target: other, point: { x: other.pos.x, z: other.pos.z }, origin: entity }, effect.collide)
					if (effect.stops) {
						to = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t }
						wall = false
						rush.x = to.x
						rush.z = to.z
						break
					}
				}
			}
			if (wall) {
				rush.x = to.x
				rush.z = to.z
				entity.remove(movedBy)
				if (context)
					land({ ...context, target: entity, point: { x: to.x, z: to.z }, heading }, effect.onWall)
			}
		}
	}
}

/** Riders go where their hosts go; let go as their time is up, or their host is gone */
const ridersSystem: System = {
	name: 'riders',
	phase: 'move',
	after: ['movement'],
	update(world, dt) {
		for (const rider of [...world.index.with(riding)]) {
			const ride = rider.get(riding)
			if (!ride) continue
			const host = world.get(ride.host)
			if (!rider.alive || !host?.alive || host.hidden) {
				letGo(world, rider)
				continue
			}
			// the cooldown waits for it to be let go
			if (ride.held === undefined) {
				const state = world.get(ride.caster)?.abilities.find((each) => each.id === ride.ability)
				ride.held = state?.cooldown ?? 0
				if (state) state.cooldown = 0
			}
			world.place(rider, host.pos)
			if (ride.left === undefined) continue
			ride.left -= dt
			if (ride.left <= 0) letGo(world, rider)
		}
	}
}

/**
 * Moves, as in a MOBA: what a game with it (`Rules.packs`) gets beside the engine's `blink`, `dash`, `knockback` and
 * `pull`. A `dash` to the unit it was cast on (`to: 'target'`: after it as it moves, to its edge, or `through` it), a
 * `knockback` that throws the way it is told (`direction`: `away`, `aim`, `over`, `towards`); for both, what happens to
 * each the one moved meets on its way (`collide`, `stops`) and where it meets a wall (`onWall`). The `swap` effect (two
 * units trade places) and `attach` (one rides another, out of the world, until it is let go: its time, its host gone,
 * the ability cast again; `letGo` in code)
 *
 * @beta
 */
export function movesPack(): GamePack {
	// cast again by who cast it, while one rides by it: let go, at once, where the recast aimed
	const recast = defineHook({
		hook: 'beforeOrder',
		id: 'moves',
		run(world, event) {
			const { order, entity } = event
			const init = order.init as { ability?: string; point?: Vec2; target?: EntityId }
			if (order.type !== 'cast' || !init.ability) return
			const rider = ridingOf(world, entity, init.ability)
			if (!rider) return
			event.rejected = true
			const aimed = init.point ?? (init.target === undefined ? undefined : world.get(init.target)?.pos)
			letGo(world, rider, aimed)
		}
	})
	return {
		id: MOVES,
		components: [movedBy, riding],
		effects: [packDash, packKnockback, swapEffect, attachEffect],
		systems: [movesSystem, ridersSystem],
		hooks: [recast]
	}
}
