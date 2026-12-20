import { valueOf } from './abilities/amounts'
import { defineEffect, type EffectContext, removeMissile } from './abilities/effects'
import { effectOrigin, land } from './abilities/land'
import { effectHeading } from './abilities/shapes'
import { defineComponent } from './components'
import { footprintOf, type SpawnLine } from './defs'
import { distanceToEdge, type Entity, type EntityId, moving } from './entity'
import { cos, hypot, sin } from './exactMath'
import { defineHook } from './hooks'
import type { Vec2 } from './math'
import { createOrder, giveOrder } from './orders/queue'
import type { GamePack } from './packs/pack'
import type { OrderBehavior, OrderParams, System } from './registry'
import { moveToEntity } from './systems/movement'
import type { World } from './world'

/*
 * Ground objects, an opt-in pack (E2E-PLAN AB13): what an ability puts down that stays and is acted on: lines and rings
 * of it (walls of ice, of rock, of wind, a ring of earth), traps and pickups set off by who comes near, things others
 * click on and use (a lantern, a portal), walls that stop missiles, and barrels that burst and set each other off. A game
 * without it keeps the engine's `spawn`, and pays nothing for these
 */

/**
 * The ground objects pack's id
 *
 * @beta
 */
export const GROUND_OBJECTS = 'core.groundObjects'

/**
 * Who put a unit down, for one made by a `spawn` of the ground objects pack: in whose name what it does goes off (`by`),
 * by which ability and at what level, and the others put down with it (`group`, in order: a portal's other end)
 *
 * @beta
 */
export interface MadeBy {
	/** Who put it down */
	by: EntityId
	/** The ability it was put down by */
	ability: string
	/** The level it was cast at */
	level: number
	/** Those put down with it, itself among them, in the order they were laid: where there were more than one */
	group?: EntityId[]
}

/**
 * What a ground object keeps of what it does (`UnitTypeDef.trigger`, `use`): seconds before it is armed, times it went
 * off or was used, and who is within its reach now (each sets it off as it comes, not again while it stays)
 *
 * @beta
 */
export interface GroundObjectState {
	/** Seconds before its trigger works */
	arm?: number
	/** Times it went off, or was used */
	went?: number
	/** Who is within its trigger's reach now, by id */
	inside?: EntityId[]
}

/**
 * Who put a unit down (`MadeBy`): on what a `spawn` of the pack makes
 *
 * @beta
 */
export const madeBy = /* @__PURE__ */ defineComponent<MadeBy>({
	id: 'core.madeBy',
	refs: (saved) => ({ abilities: [(saved as MadeBy).ability] })
})

/** Whether a unit type is something the pack looks after: a trap, a thing used, a missile wall, a barrel */
const isGroundObject = (entity: Entity): boolean => {
	const { def } = entity
	return !!(def.trigger || def.use || def.blocksMissiles || def.burst)
}

/**
 * What a ground object keeps (`GroundObjectState`): on every unit whose type has a `trigger`, a `use`,
 * `blocksMissiles` or a `burst`, from the moment it is made
 *
 * @beta
 */
export const groundObject = /* @__PURE__ */ defineComponent<GroundObjectState>({
	id: 'core.groundObject',
	index: true,
	onSpawn: (entity) => {
		if (!isGroundObject(entity)) return
		const arm = entity.def.trigger?.arm
		entity.set(groundObject, arm ? { arm } : {})
	}
})

/** The spots of a line or a ring of a `spawn`, worked out where it landed */
function spots(context: EffectContext, line: SpawnLine | undefined, ring: { count: number; radius: number } | undefined): Vec2[] {
	const { point } = context
	const heading = effectHeading(context)
	if (ring) {
		const count = Math.max(1, Math.round(ring.count))
		return Array.from({ length: count }, (_, i) => {
			const turn = heading + (i * 2 * Math.PI) / count
			return { x: point.x + sin(turn) * ring.radius, z: point.z + cos(turn) * ring.radius }
		})
	}
	if (!line) return [point]
	const count = Math.max(1, Math.round(line.count))
	if (count === 1) return [point]
	let from: Vec2
	let to: Vec2
	if (line.length === undefined) {
		from = effectOrigin(context)
		to = point
	} else {
		const way = heading + (line.across ? Math.PI / 2 : 0)
		const half = line.length / 2
		from = { x: point.x - sin(way) * half, z: point.z - cos(way) * half }
		to = { x: point.x + sin(way) * half, z: point.z + cos(way) * half }
	}
	return Array.from({ length: count }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / (count - 1), z: from.z + ((to.z - from.z) * i) / (count - 1) }))
}

/** A `spawn` that lays its units along a `line` or round a `ring`, each knowing who put it down (`madeBy`) */
const spawnHere = /* @__PURE__ */ defineEffect({
	type: 'spawn',
	run: (context, effect) => {
		const { world, caster, ability, level } = context
		if (!effect.unit) return
		const def = world.registry.unit(effect.unit)
		const lifetime = effect.duration === undefined ? undefined : valueOf(context, effect.duration)
		const looksLike = effect.looksLike === 'target' ? context.target : effect.looksLike === 'caster' ? caster : undefined
		// the form a save keeps a component in: what its `load` reads
		const data =
			effect.data &&
			Object.fromEntries(
				Object.entries(effect.data).map(([id, value]) => {
					const component = world.registry.component(id)
					return [id, component?.load ? component.load(value, world.registry) : value]
				})
			)
		const owner = effect.owner === 'neutral' ? world.neutral : caster.owner
		const made: Entity[] = []
		const taken = new Set<number>()
		for (const spot of spots(context, effect.line, effect.ring)) {
			if (def.kind !== 'unit') {
				// a building to a cell: where one stands already, none
				const fp = footprintOf(def)
				const cell = world.grid.cellFor(spot.x, spot.z, fp.w, fp.d)
				const key = cell.z * world.terrain.width + cell.x
				if (taken.has(key) || !free(world, cell, fp)) continue
				taken.add(key)
			}
			made.push(world.spawn(effect.unit, owner, spot, { facing: caster.facing, lifetime, looksLike, data }))
		}
		const group = made.length > 1 ? made.map((entity) => entity.id) : undefined
		for (const entity of made) entity.set(madeBy, { by: caster.id, ability: ability.id, level, ...(group && { group }) })
	},
	fields: [
		'unit',
		'duration',
		'owner',
		'looksLike',
		{ path: 'line.count', kind: 'integer', min: 1, hint: 'So many along a line, ends included' },
		{ path: 'line.length', kind: 'number', min: 0, hint: 'How long the line is, around where it landed: from the caster to there when left out' },
		{ path: 'line.across', kind: 'boolean', hint: 'The line lies across the way it was aimed (a wall in front), not along it' },
		{ path: 'ring.count', kind: 'integer', min: 1, hint: 'So many round a circle about where it landed' },
		{ path: 'ring.radius', kind: 'number', min: 0, hint: 'How far out the circle is' }
	]
})

/** Whether the cells of a footprint are free to stand a building on */
function free(world: World, cell: { x: number; z: number }, fp: { w: number; d: number }): boolean {
	for (let z = cell.z; z < cell.z + fp.d; z++) for (let x = cell.x; x < cell.x + fp.w; x++) if (!world.grid.isFree(x, z)) return false
	return true
}

/** Whether one is of those a ground object is for (`by`), as its owner and maker go */
function isFor(world: World, object: Entity, other: Entity, by: 'enemies' | 'allies' | 'all' | 'maker'): boolean {
	if (by === 'all') return true
	if (by === 'maker') return object.get(madeBy)?.by === other.id
	return by === 'enemies' ? world.areEnemies(object.owner, other.owner) : world.areAllies(object.owner, other.owner)
}

/**
 * What a ground object's ability does (a trap's, a thing used's, a barrel's): its effects in the name of its maker (its
 * own where there is none any more), from it, to `target`, at `point`
 */
function goOff(world: World, object: Entity, id: string, target: Entity | undefined, point: Vec2): void {
	if (!world.registry.abilities.has(id)) return
	const made = object.get(madeBy)
	const maker = made && world.get(made.by)
	const caster = maker?.alive ? maker : object
	const ability = world.registry.ability(id)
	land({ world, caster, ability, level: made?.level ?? 1, target, point: { x: point.x, z: point.z }, origin: object }, ability.effects)
}

const near: Entity[] = []

/** Who has come within a trap's reach, and sets it off once each; gone after so many times */
function watch(world: World, object: Entity, state: GroundObjectState, dt: number): void {
	const trigger = object.def.trigger!
	if (state.arm !== undefined) {
		state.arm -= dt
		if (state.arm > 0) return
		delete state.arm
	}
	const radius = trigger.radius ?? 1
	const by = trigger.by ?? 'enemies'
	const now: Entity[] = []
	for (const other of world.spatial.query(object.pos.x, object.pos.z, radius + 2, near)) {
		if (other === object || !other.alive || other.hidden || !other.isUnit || isGroundObject(other)) continue
		if (distanceToEdge(object.pos, other) > radius || !isFor(world, object, other, by)) continue
		now.push(other)
	}
	now.sort((a, b) => a.id - b.id)
	const before = new Set(state.inside ?? [])
	state.inside = now.length ? now.map((entity) => entity.id) : undefined
	const times = trigger.times ?? 1
	for (const other of now) {
		if (before.has(other.id) || !object.alive) continue
		state.went = (state.went ?? 0) + 1
		goOff(world, object, trigger.ability, other, object.pos)
		if (times > 0 && state.went >= times) {
			if (object.alive) world.kill(object, undefined, false, 'depleted')
			return
		}
	}
}

/** Missiles about to meet a wall of the pack (`blocksMissiles`): gone, nothing happening */
function stopMissiles(world: World, walls: Entity[], dt: number): void {
	for (const missile of [...world.missiles]) {
		if (missile.delay > 0 || missile.effect.arc) continue
		const step = missile.speed * dt
		const next = { x: missile.x + missile.dx * step, z: missile.z + missile.dz * step }
		for (const wall of walls) {
			if (!wall.alive || wall.hidden) continue
			if (wall.def.blocksMissiles === 'enemies' && !world.areEnemies(wall.owner, missile.owner)) continue
			const reach = wall.def.radius + missile.radius
			if (gap({ x: missile.prevX, z: missile.prevZ }, missile, wall.pos) > reach && gap(missile, next, wall.pos) > reach) continue
			removeMissile(world, missile)
			break
		}
	}
}

/** How near a step from `a` to `b` comes to `p` */
function gap(a: Vec2, b: Vec2, p: Vec2): number {
	const dx = b.x - a.x
	const dz = b.z - a.z
	const length = dx * dx + dz * dz
	const t = length > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length)) : 0
	return hypot(a.x + dx * t - p.x, a.z + dz * t - p.z)
}

/** Traps watched, walls of wind standing in missiles' way: before the missiles move */
const groundObjectsSystem: System = {
	name: 'groundObjects',
	phase: 'decide',
	before: ['abilities'],
	update(world, dt) {
		const walls: Entity[] = []
		for (const object of [...world.index.with(groundObject)]) {
			const state = object.get(groundObject)
			if (!state || !object.alive) continue
			if (object.def.blocksMissiles) walls.push(object)
			if (object.def.trigger) watch(world, object, state, dt)
		}
		if (walls.length && world.missiles.length) stopMissiles(world, walls, dt)
	}
}

/** How near a thing used one has to come */
const reachOf = (object: Entity): number => object.def.use?.range ?? 1

/**
 * Uses a ground object (`UnitTypeDef.use`), as the `useObject` order does once there: its ability goes off, the user
 * its target, and it is gone after its `times`. False where it is no such thing, or not for this one
 *
 * @beta
 */
export function useObject(world: World, user: Entity, object: Entity): boolean {
	const use = object.def.use
	if (!use || !object.alive || object.hidden || !user.alive || !isFor(world, object, user, use.by ?? 'allies')) return false
	const state = object.get(groundObject)
	const went = (state?.went ?? 0) + 1
	if (state) state.went = went
	// the next of those put down with it, where there is one: a portal's other end
	const group = object.get(madeBy)?.group ?? []
	const others = group.map((id) => world.get(id)).filter((each): each is Entity => !!each?.alive && each !== object)
	const index = group.indexOf(object.id)
	const next = others.find((each) => group.indexOf(each.id) > index) ?? others[0]
	goOff(world, object, use.ability, user, (next ?? object).pos)
	if (use.times && went >= use.times && object.alive) world.kill(object, undefined, false, 'depleted')
	return true
}

/** A thing others use standing on a point, as a right-click on one of an enemy's sends a unit onto it */
function usableAt(world: World, point: Vec2): Entity | undefined {
	for (const object of world.index.with(groundObject))
		if (object.def.use && object.alive && Math.abs(object.pos.x - point.x) < 0.01 && Math.abs(object.pos.z - point.z) < 0.01) return object
	return undefined
}

/** Walking up to a thing others use, and using it */
const useOrder: OrderBehavior<{ tried?: number }, Pick<OrderParams, 'target'>> = {
	type: 'useObject',
	accepts(world, entity, init) {
		const object = world.get(init.target)
		return !!entity.get(moving) && !!object?.def.use && isFor(world, object, entity, object.def.use.by ?? 'allies')
	},
	update(world, entity, order) {
		const object = world.get(order.init.target)
		if (!object?.alive || object.hidden) return 'failed'
		if (distanceToEdge(entity.pos, object) - entity.def.radius <= reachOf(object)) return useObject(world, entity, object) ? 'done' : 'failed'
		const m = entity.get(moving)!
		if (m.status === 'moving') return 'running'
		if (m.status === 'failed' && order.state.tried === world.tick - 1) return 'failed'
		order.state.tried = world.tick
		moveToEntity(world, entity, object, reachOf(object) * 0.5)
		return 'running'
	}
}

/**
 * Ground objects: what a game with it (`Rules.packs`) gets for what abilities put down. Its `spawn` lays units along a
 * `line` or round a `ring` (buildings one to a cell, standing in the way as any building does), each knowing who put it
 * down (`madeBy`); a unit type may be a trap or a pickup (`trigger`: its ability goes off as one it is for comes near,
 * armed after `arm`, gone after `times`), a thing others use (`use`: right-clicked, walked up to and used, the
 * `useObject` order; `useObject` in code), a wall that stops missiles (`blocksMissiles`) or a barrel that bursts as it
 * dies and sets off those of its kind near it (`burst`)
 *
 * @beta
 */
export function groundObjectsPack(): GamePack {
	// told to walk up to (or attack, where it cannot be hurt) a thing it may use: it uses it
	const toUse = defineHook({
		hook: 'beforeOrder',
		id: 'groundObjects',
		run(world, event) {
			const { order, entity } = event
			if (order.type !== 'move' && order.type !== 'attack') return
			// right-clicked: told to it, or (as one of its enemies is: `smartOrder`) onto where it stands
			const object = order.init.target !== undefined ? world.get(order.init.target) : order.init.point && usableAt(world, order.init.point)
			const use = object?.def.use
			if (!object || !use || (order.type === 'attack' && !object.def.invulnerable)) return
			if (!entity.get(moving) || !isFor(world, object, entity, use.by ?? 'allies')) return
			event.rejected = true
			giveOrder(world, entity, createOrder(world, { type: 'useObject', target: object.id }, order.groupId), event.queued)
		}
	})
	// a barrel: its ability where it dies, and those of its kind near it go too
	const bursts = defineHook({
		hook: 'death',
		id: 'groundObjects',
		run(world, death) {
			const { entity, killer } = death
			const burst = entity.def.burst
			if (!burst) return
			goOff(world, entity, burst.ability, killer, entity.pos)
			if (!burst.chain) return
			const chained = world.spatial
				.query(entity.pos.x, entity.pos.z, burst.chain + 2)
				.filter((other) => other !== entity && other.alive && other.def.id === entity.def.id && other.owner === entity.owner)
				.filter((other) => hypot(other.pos.x - entity.pos.x, other.pos.z - entity.pos.z) <= burst.chain!)
				.sort((a, b) => a.id - b.id)
			for (const other of chained) if (other.alive) world.kill(other, killer, false)
		}
	})
	return {
		id: GROUND_OBJECTS,
		components: [madeBy, groundObject],
		effects: [spawnHere],
		orders: [useOrder],
		systems: [groundObjectsSystem],
		hooks: [toUse, bursts]
	}
}
