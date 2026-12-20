/**
 * Moves: the engine's effects that put the caster elsewhere (`EffectTypes.blink`, `teleport`), rush it there (`dash`),
 * throw what it hits (`knockback`) or drag it in (`pull`). Who is being dragged moves itself nowhere
 */
import { at } from '#engine/defs'
import { dashing } from '#engine/dashing'
import { moving } from '#engine/entity'
import { atan2, hypot } from '#engine/exactMath'
import { homeOf } from '#engine/home'
import { dist, type Vec2 } from '#engine/math'
import { cancelSwing } from '#engine/systems/combat'
import { halt } from '#engine/systems/movement'
import type { Entity } from '#engine/entity'
import type { World } from '#engine/world'
import { applyBuff, isGrounded, isUnstoppable } from '../buffs'
import { defineEffect, effectTargets, startDash } from '../effects'
import { effectIndex } from '../effectIndex'
import type { AbilityDef, EffectDef } from '#engine/defs'

/** Which effect of its ability sends a rush, for the screen to draw it by (`Dash.effect`) */
export function screenOf(ability: AbilityDef, effect: EffectDef): { effect?: number } {
	const index = effectIndex(ability, effect)
	return index === undefined ? {} : { effect: index }
}

/** How finely the way of a leap is looked over for ground that stands too high */
const LEAP_STEP = 0.5

/** The last spot on the way from one place to another before the ground rises above `top` */
function beforeWall(world: World, from: Vec2, to: Vec2, top: number): Vec2 {
	const steps = Math.ceil(dist(from, to) / LEAP_STEP)
	let last = { x: from.x, z: from.z }
	for (let i = 1; i <= steps; i++) {
		const t = i / steps
		const point = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t }
		if (world.terrain.heightAt(point.x, point.z) > top) return last
		last = point
	}
	return last
}

/** Being dragged by a `pull`: it goes nowhere of its own, at once or on a rush */
const pulled = (entity: Entity): boolean => !!entity.get(dashing)?.pulled

/** Kept from rushing or jumping of its own (`BuffDef.grounded`), or dragged */
const held = (world: World, entity: Entity): boolean => pulled(entity) || (entity.buffs.length > 0 && isGrounded(world, entity))

/** Nothing moves it that it does not want to (`BuffDef.unstoppable`) */
const unmoved = (world: World, entity: Entity): boolean => entity.buffs.length > 0 && isUnstoppable(world, entity)

/** The caster is somewhere else at once: towards where it was aimed, as far as `distance` lets it */
export const blinkEffect = defineEffect({ type: 'blink', run: (context, effect) => {
		const { world, caster, point, level } = context
		if (held(world, caster)) return
		const dx = point.x - caster.pos.x
		const dz = point.z - caster.pos.z
		const length = hypot(dx, dz)
		if (length < 0.01) return
		const step = Math.min(length, at(effect.distance, level, 5))
		const aim = { x: caster.pos.x + (dx / length) * step, z: caster.pos.z + (dz / length) * step }
		const spot = (caster.flying ? world.air : world.nav).closestPoint(aim, 3) ?? caster.pos
		world.place(caster, spot)
		caster.prevPos.x = spot.x
		caster.prevPos.z = spot.z
		// where it went is where the ability landed, for whoever draws it
		point.x = spot.x
		point.z = spot.z
	}, fields: ['distance'] })

/**
 * The caster is somewhere else at once, however far (`to`): its side's home (`homeOf`, a recall), where it was aimed
 * (`point`, when left out), or by its target. Nothing where there is no such place
 */
export const teleportEffect = defineEffect({ type: 'teleport', run: (context, effect) => {
		const { world, caster, point, target } = context
		if (pulled(caster)) return
		const to = effect.to ?? 'point'
		const aim = to === 'home' ? homeOf(world, caster.owner, caster.pos) : to === 'target' ? target?.pos : point
		if (!aim) return
		const spot = (caster.flying ? world.air : world.nav).closestPoint(aim, 6) ?? aim
		world.place(caster, spot)
		caster.prevPos.x = spot.x
		caster.prevPos.z = spot.z
		point.x = spot.x
		point.z = spot.z
	}, fields: ['to'] })

/** The caster rushes to the spot, through whatever is in the way. `effects` happen around where it ends */
export const dashEffect = defineEffect({ type: 'dash', run: (context, effect) => {
		const { world, caster, ability, level, point } = context
		if (held(world, caster)) return
		// no farther than `distance`, towards where it was aimed
		const gap = dist(caster.pos, point)
		const far = Math.min(gap, at(effect.distance, level, Infinity))
		let aim =
			gap > far ? { x: caster.pos.x + ((point.x - caster.pos.x) / gap) * far, z: caster.pos.z + ((point.z - caster.pos.z) / gap) * far } : point
		const nav = caster.flying ? world.air : world.nav
		let spot = nav.closestPoint(aim, 4) ?? aim
		if (effect.leap && effect.climb !== undefined) {
			// a wall too high to get over: down in front of it, and not on top of it by way of the nearest place to stand
			const top = world.terrain.heightAt(caster.pos.x, caster.pos.z) + effect.climb
			aim = beforeWall(world, caster.pos, aim, top)
			spot = nav.closestPoint(aim, 2) ?? aim
			if (world.terrain.heightAt(spot.x, spot.z) > top) spot = aim
		}
		if (dist(caster.pos, spot) > 0.05) caster.facing = atan2(spot.x - caster.pos.x, spot.z - caster.pos.z)
		startDash(world, caster, {
			x: spot.x,
			z: spot.z,
			speed: effect.speed ?? 18,
			ability: ability.id,
			level,
			...screenOf(ability, effect),
			effects: effect.effects ?? [],
			height: effect.leap,
			buff: effect.buff
		})
		// what it is while it is on its way, like out of reach of the ground
		if (effect.buff) applyBuff(world, caster, effect.buff, Infinity, caster, level)
	}, fields: ['distance', 'leap', 'climb', 'speed', 'effects', 'buff'] })

/** Throws the targets `distance` away from the caster. Nothing stops them on the way, and who is rushing somewhere is not thrown */
export const knockbackEffect = defineEffect({ type: 'knockback', run: (context, effect) => {
		const { world, caster, ability, level } = context
		const far = at(effect.distance, level, 4)
		for (const entity of effectTargets(context, effect, 'enemies')) {
			if (!entity.isUnit || !entity.get(moving) || entity.get(dashing) || unmoved(world, entity)) continue
			const dx = entity.pos.x - caster.pos.x
			const dz = entity.pos.z - caster.pos.z
			const gap = hypot(dx, dz) || 1
			const to = { x: entity.pos.x + (dx / gap) * far, z: entity.pos.z + (dz / gap) * far }
			const spot = (entity.flying ? world.air : world.nav).closestPoint(to, 4) ?? to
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
		}
	}, fields: ['distance', 'speed', 'leap'] })

/**
 * Drags the targets to the caster's edge, after it as it moves, or to where the effect landed (`toPoint`), in `seconds`
 * at the speed that takes from where they are; `effects` happen to each as it arrives, in the caster's name. Meanwhile
 * it is on a rush (`dashing`, `pulled`): its orders wait and start over after, and it neither casts, nor blinks, nor
 * dashes, nor is thrown. Who is rushing somewhere already, and structures, are not pulled
 */
export const pullEffect = defineEffect({ type: 'pull', run: (context, effect) => {
		const { world, caster, ability, level, point } = context
		const seconds = Math.max(at(effect.seconds, level, 0.5), 0.05)
		const follows = !effect.toPoint
		for (const entity of effectTargets(context, effect, 'enemies')) {
			if (entity === caster || !entity.isUnit || !entity.get(moving) || entity.get(dashing) || unmoved(world, entity)) continue
			const to = follows ? caster.pos : point
			const way = Math.max(dist(entity.pos, to) - (follows ? caster.def.radius + entity.def.radius : 0), 0)
			// what it was doing waits for the end of the drag, its swing broken off
			halt(world, entity)
			cancelSwing(world, entity)
			startDash(world, entity, {
				x: to.x,
				z: to.z,
				speed: Math.max(way / seconds, 0.01),
				ability: ability.id,
				level,
				...screenOf(ability, effect),
				effects: effect.effects ?? [],
				pulled: { by: caster.id, follows }
			})
		}
	}, fields: ['seconds', 'toPoint', 'effects'] })
