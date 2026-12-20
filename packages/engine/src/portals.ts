import { defineEffect } from './abilities/effects'
import { at } from './defs'
import { valueOf } from './abilities/amounts'
import { defineComponent } from './components'
import { defineEngineEvent } from './events'
import { distanceToEdge, type Entity, moving } from './entity'
import { homeOf } from './home'
import { defineHook } from './hooks'
import { distSq, type Vec2 } from './math'
import { createOrder, giveOrder } from './orders/queue'
import type { GamePack } from './packs/pack'
import type { OrderBehavior, OrderParams } from './registry'
import { halt, moveToEntity } from './systems/movement'
import type { World } from './world'

/*
 * Portals, an opt-in pack (review RV95): waygates, buildings a unit walks into to be elsewhere at once (`waygate`), and
 * the town portal, which takes a hero and its army to their side's home (`townPortal`)
 */

/**
 * The portals pack's id
 *
 * @beta
 */
export const PORTALS = 'core.portals'

/**
 * Where a waygate leads: a point of the map by its name (as the editor's field keeps it), or a place. A waygate without
 * it, or with `null`, is shut
 *
 * @beta
 */
export const waygate = defineComponent<string | Vec2 | null>({ id: 'core.waygate', field: { name: 'Leads to', hint: 'The point of the map a unit that walks in comes out at', kind: 'point', for: (def) => !!def.waygate } })

/**
 * A unit went through a waygate, or a town portal: told to everyone who sees either end, for a sound and a flash
 *
 * @beta
 */
export const portalUsed = defineEngineEvent<{ entity: number; from: Vec2; to: Vec2; gate?: number }>({ id: 'core.portalUsed', replicate: 'everyone' })

/** How near a waygate's edge a unit is in it */
const REACH = 0.6

/**
 * Where a waygate leads, or nothing for one that is shut or leads to a point the map does not have
 *
 * @beta
 */
export function waygateTarget(world: World, gate: Entity): Vec2 | undefined {
	const to = gate.get(waygate)
	if (!to || !gate.alive) return undefined
	if (typeof to !== 'string') return to
	return world.map.points.some((point) => point.name === to) ? world.map.point(to) : undefined
}

/**
 * Says where a waygate leads (a point of the map by its name, or a place), or shuts it (`null`): what the editor's
 * "Leads to" field says of a placed one, in code. Any building can be made a waygate so
 *
 * @beta
 */
export function setWaygate(gate: Entity, to: string | Vec2 | null): void {
	gate.set(waygate, typeof to === 'object' && to ? { x: to.x, z: to.z } : to)
}

/**
 * Puts a unit somewhere at once, on the nearest ground it can stand on: what a waygate and a town portal do, for a game's
 * own rules. Told to everyone (`portalUsed`)
 *
 * @beta
 */
export function portal(world: World, entity: Entity, to: Vec2, gate?: Entity): void {
	const from = { x: entity.pos.x, z: entity.pos.z }
	const spot = (entity.flying ? world.air : world.nav).closestPoint(to, 6) ?? to
	halt(world, entity)
	world.place(entity, spot)
	entity.prevPos.x = spot.x
	entity.prevPos.z = spot.z
	world.events.emit(portalUsed, { entity: entity.id, from, to: { x: spot.x, z: spot.z }, gate: gate?.id })
}

/** Going through a waygate: walking into it, then out where it leads. Failed when it is shut, or there is no way to it */
const enterOrder: OrderBehavior<{ tried?: number }, Pick<OrderParams, 'target'>> = {
	type: 'enterWaygate',
	accepts(world, entity, init) {
		const gate = world.get(init.target)
		return !!entity.get(moving) && !!gate && !!waygateTarget(world, gate)
	},
	update(world, entity, order) {
		const gate = world.get(order.init.target)
		const to = gate && waygateTarget(world, gate)
		if (!gate || !to) return 'failed'
		if (distanceToEdge(entity.pos, gate) - entity.def.radius <= REACH) {
			portal(world, entity, to, gate)
			return 'done'
		}
		const m = entity.get(moving)!
		if (m.status === 'moving') return 'running'
		if (m.status === 'failed' && order.state.tried === world.tick - 1) return 'failed'
		order.state.tried = world.tick
		moveToEntity(world, entity, gate, REACH * 0.5)
		return 'running'
	}
}

/** Offsets around a spot, nearest first: where those a town portal brings stand */
const AROUND: readonly Vec2[] = (() => {
	const all: Vec2[] = []
	for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) all.push({ x: dx * 1.2, z: dz * 1.2 })
	return all.sort((a, b) => a.x * a.x + a.z * a.z - (b.x * b.x + b.z * b.z))
})()

/**
 * Takes a unit and as many as `count` of its owner's units within `radius` of it, nearest first, to its side's home
 * nearest `near` (`homeOf`), spread around it: what the `townPortal` effect does, in code. Gives back who went, none
 * when the side has no home
 *
 * @beta
 */
export function townPortal(world: World, caster: Entity, near: Vec2, radius = 7, count = 12): Entity[] {
	const home = homeOf(world, caster.owner, near)
	if (!home) return []
	const others = world.spatial
		.query(caster.pos.x, caster.pos.z, radius)
		.filter(
			(entity) =>
				entity !== caster &&
				entity.alive &&
				!entity.hidden &&
				entity.owner === caster.owner &&
				!!entity.get(moving) &&
				distanceToEdge(caster.pos, entity) <= radius
		)
		.map((entity) => ({ entity, d: distSq(entity.pos, caster.pos) }))
		.sort((a, b) => a.d - b.d || a.entity.id - b.entity.id)
		.slice(0, Math.max(0, count))
		.map(({ entity }) => entity)
	const going = [caster, ...others]
	going.forEach((entity, i) => {
		const offset = AROUND[i % AROUND.length]
		portal(world, entity, { x: home.x + offset.x, z: home.z + offset.z })
	})
	return going
}

const townPortalEffect = defineEffect({ type: 'townPortal', run: (context, effect) => {
		const { world, caster, point, level } = context
		townPortal(world, caster, point, valueOf(context, effect.radius, undefined, 7), Math.round(at(effect.count, level, 12)))
	}, fields: ['count'] })

/**
 * Portals, as in classic RTS games: waygates (`UnitTypeDef.waygate`), which a unit told to (a right-click, as any building is
 * walked up to) walks into and comes out of where the gate leads (the "Leads to" field of a placed one, a point of the
 * map; `setWaygate` in code), and the `townPortal` effect (`EffectTypes.townPortal`), which takes the caster and its
 * units around it to its side's home nearest where it was aimed (`homeOf`: the map's `home.<team>` point, or the
 * nearest of its buildings). `portal` and `townPortal` do them in code
 *
 * @beta
 */
export function portalsPack(): GamePack {
	// told to walk up to a waygate that leads somewhere: through it
	const intoGate = defineHook({
		hook: 'beforeOrder',
		id: 'portals',
		run(world, event) {
			const { order, entity } = event
			if (order.type !== 'move' || order.init.target === undefined) return
			const gate = world.get(order.init.target)
			if (!gate?.def.waygate || !waygateTarget(world, gate) || !entity.get(moving)) return
			event.rejected = true
			giveOrder(world, entity, createOrder(world, { type: 'enterWaygate', target: gate.id }, order.groupId), event.queued)
		}
	})
	return {
		id: PORTALS,
		orders: [enterOrder],
		components: [waygate],
		events: [portalUsed],
		effects: [townPortalEffect],
		hooks: [intoGate]
	}
}
