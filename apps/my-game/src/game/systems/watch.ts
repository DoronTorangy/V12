import {
	type AbilityDef,
	defineComponent,
	defineEffect,
	defineEvent,
	type EffectType,
	type Entity,
	type GamePack,
	inShape,
	type World
} from '@v12-engine/engine'
import { MSG, UNIT } from '../../ids'
import { holdsFire, standingOrders } from './orders'

/*
 * The Watch (`book-two.md` §6, `campaign.md` II.1 and II.4 on): a standing order for Wardens at a post (`standWatch`,
 * or `setWatch` by a mission). At night (the hour of the map's day 20 and after, or before 5) a Warden on watch fires
 * at whoever crosses the fence near him (a fence of the Compact's, or a region of the map named `fence…`), unless his
 * player's standing order is hold fire: then he does not, and the restraint is counted. II.1's shot is the mission's
 * (`watchFire`): the order did not reach that Kinsman, and the game says so
 */

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.standWatch': object
	}
}

/** On watch: this unit fires at night at what crosses the fence near it */
export const onWatch = defineComponent<boolean>({ id: 'warden.onWatch', replicate: 'everyone', index: true })

/** A Warden on watch fired at someone crossing the fence: by the watch's order, or the mission's (`scripted`) */
export const watchFired = defineEvent<{ watcher: number; target: number; scripted: boolean }>({ id: 'warden.watchFired', replicate: 'everyone' })
/** A Warden on watch held his fire at someone crossing, under the standing order */
export const watchHeld = defineEvent<{ watcher: number; target: number }>({ id: 'warden.watchHeld', replicate: 'everyone' })

/** The hours of the night, by the map's day */
export const NIGHT = { from: 20, until: 5 }
/** How near the fence a unit is crossing it */
export const AT_THE_FENCE = 1.5

/** Whether it is night by the watch's hours */
export const isNight = (world: World) => world.clock.hour >= NIGHT.from || world.clock.hour < NIGHT.until

/** Puts a unit on watch, or takes it off */
export function setWatch(entity: Entity, on = true): void {
	if (on) entity.set(onWatch, true)
	else entity.remove(onWatch)
}

/** Those already fired at or held for, by watcher: a watch fires once at a crosser */
const answered = defineComponent<Record<number, number[]>>({ id: 'warden.watchAnswered', default: () => ({}) })

/** The fence's cells near a point: a fence piece, or a region of the map named for a fence */
function atTheFence(world: World, at: { x: number; z: number }): boolean {
	for (const each of world.spatial.query(at.x, at.z, AT_THE_FENCE + 0.6, [])) if (each.alive && each.def.id === UNIT.fence) return true
	return world.map.regions.some((region) => region.name.startsWith('fence') && inShape(region.shape, at))
}

/** Whether a unit is one the watch fires at: a man of another side, not cattle, not a bird */
const crosser = (world: World, watcher: Entity, other: Entity) =>
	other.alive &&
	other.def.kind === 'unit' &&
	!other.def.invulnerable &&
	!other.def.ignored &&
	other.def.id !== UNIT.cow &&
	!world.areAllies(watcher.owner, other.owner)

/** A Warden on watch fires at a crosser: the mission's shot (II.1) fires whatever the order */
export function watchFire(world: World, watcher: Entity, target: Entity, scripted = false): void {
	world.issue({ type: 'order', player: watcher.owner, entities: [watcher.id], order: { type: 'attack', target: target.id } })
	world.events.emit(watchFired, { watcher: watcher.id, target: target.id, scripted })
}

/** Twice a second, at night: every Warden on watch, and who crosses the fence in his sight */
const watchSystem = {
	name: 'warden.watch',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		if (!isNight(world)) return
		const done = { ...world.state(answered) }
		let changed = false
		for (const watcher of world.index.with(onWatch)) {
			if (!watcher.alive || !watcher.get(onWatch)) continue
			const seen = done[watcher.id] ?? []
			for (const other of world.spatial.query(watcher.pos.x, watcher.pos.z, watcher.def.sight ?? 9, [])) {
				if (seen.includes(other.id) || !crosser(world, watcher, other) || !atTheFence(world, other.pos)) continue
				done[watcher.id] = [...(done[watcher.id] ?? []), other.id]
				changed = true
				if (holdsFire(world, watcher.owner)) {
					const orders = world.state(standingOrders)
					world.setState(standingOrders, {
						...orders,
						restraint: { ...orders.restraint, [watcher.owner]: (orders.restraint[watcher.owner] ?? 0) + 1 }
					})
					world.events.emit(watchHeld, { watcher: watcher.id, target: other.id })
					continue
				}
				watchFire(world, watcher, other)
				break
			}
		}
		if (changed) world.setState(answered, done)
	}
}

export const watchAbilities: AbilityDef[] = [
	{
		id: 'standWatch',
		name: 'Stand Watch',
		description: 'On watch at the fence: at night he fires at whoever crosses it, unless the standing order is hold fire. Again to stand down',
		hotkey: 'T',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'warden.standWatch' }]
	}
]

export const watchEffects: EffectType[] = [
	defineEffect({ type: 'warden.standWatch', run: ({ world, caster }) => {
		setWatch(caster, !caster.get(onWatch))
		if (caster.get(onWatch)) world.hint(caster.owner, MSG['b2.fences.hint.holdFire'], { seconds: 6 })
	} })
]

/** The Watch, as a pack of the rules */
export function withWatch(): GamePack {
	return { id: 'warden.watch', components: [onWatch, answered], events: [watchFired, watchHeld], systems: [watchSystem] }
}
