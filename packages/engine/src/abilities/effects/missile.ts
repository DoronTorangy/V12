/**
 * Missiles: the engine's effect that sends what flies (`EffectTypes.missile`), shot or thrown in an arc; what they do
 * on the way, and where they spring on to, is `updateMissiles`'
 */
import { missileSpawned } from '#engine/engineEvents'
import { at, type EffectOf } from '#engine/defs'
import { dist } from '#engine/math'
import { atan2, cos, hypot, sin } from '#engine/exactMath'
import type { Missile } from '#engine/world'
import { defineEffect, type EffectContext } from '../effects'
import { effectOrigin } from '../land'
import { valueOf } from '../amounts'

/**
 * Sends the missiles of a missile effect (`EffectTypes.missile`) off, as the engine's `missile` effect does, and hands
 * them back: what a game's own effect does that wraps a missile (and keeps it, to steer it, or take it out with
 * `removeMissile`). They go off from the context's `origin` (a ball, a shadow) when it has one, the caster's place
 * otherwise, towards its `point` (its `target`, homing); they are the caster's, and what they hit is in its name
 *
 * @beta
 */
export function launchMissile(context: EffectContext, effect: EffectOf<'missile'>): Missile[] {
	const { world, caster, ability, level, point, target } = context
	const from = effectOrigin(context)
	const aim = effect.homing && target ? target.pos : point
	const dx = aim.x - from.x
	const dz = aim.z - from.z
	const length = hypot(dx, dz)
	// aimed at its own feet: the way it looks then
	const heading = length > 0.01 ? atan2(dx, dz) : caster.facing
	const count = Math.max(Math.round(at(effect.count, level, 1)), 1)
	const range = at(effect.distance, level, effect.toPoint ? Infinity : 10)
	const hit = new Set<number>()
	const homing = effect.homing && target
	const left = homing ? Infinity : effect.toPoint ? Math.min(length, range) : range
	// thrown in a time of its own: as fast as it takes to come down then, at its target or at the end of its way
	const time = effect.arc?.time
	const way = homing ? dist(from, target.pos) : left
	const speed = time && time > 0 && Number.isFinite(way) ? way / time : (effect.speed ?? 10)
	const sent: Missile[] = []
	for (let i = 0; i < count; i++) {
		const angle = heading + (count > 1 ? (effect.spread ?? 0) * (i / (count - 1) - 0.5) : 0)
		const missile: Missile = {
			id: world.newId(),
			owner: caster.owner,
			source: caster.id,
			ability: ability.id,
			level,
			x: from.x,
			z: from.z,
			prevX: from.x,
			prevZ: from.z,
			dx: sin(angle),
			dz: cos(angle),
			speed,
			left,
			delay: at(effect.delay, level),
			forms: at(effect.delay, level),
			radius: valueOf(context, effect.radius, undefined, 1),
			effect,
			hit,
			target: homing ? target.id : 0,
			travelled: 0,
			leg: 0,
			height: 0,
			bounces: 0,
			stopped: false,
			// what a cliff is to one that stops at walls: higher than the ground it set off from
			...(effect.onWall && { floor: world.terrain.levelAt(from.x, from.z) }),
			// how full what sent it was held (AB15): what it lands is grown by it
			...(context.held !== undefined && { held: context.held })
		}
		world.missiles.push(missile)
		world.events.emit(missileSpawned, missile)
		sent.push(missile)
	}
	return sent
}

export const missileEffect = defineEffect({
	type: 'missile',
	run: (context, effect) => void launchMissile(context, effect),
	fields: [
		'speed',
		'distance',
		'count',
		'spread',
		'homing',
		'toPoint',
		'delay',
		'sight',
		'blocked',
		'pierce',
		'falloff',
		'arc',
		'bounce',
		'returns',
		'hitsOnReturn',
		'seek',
		'steer',
		'effects',
		'onEnd',
		'onWall',
		'split'
	]
})
