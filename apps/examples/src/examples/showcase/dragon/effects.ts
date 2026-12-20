import { defineEffect, type EffectDef, effectTargets, exactMath, gust, landEffects, valueOf } from '@v12-engine/engine'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		/**
		 * Fire that jumps on from who was struck: its `effects` land on those in its area behind them (a `cone` of its
		 * `length` and `angle`, opening away from the caster), at most `limit`, never on who was struck
		 */
		spreadFire: { effects: EffectDef[] }
		/** A gust of wind where it lands, its `radius` across: the grass and the trees there bend away from it */
		windGust: { strength: number; lasts?: number }
	}
}

/** Turns as every engine gives them: where the fire spreads is the simulation's */
const { atan2, cos, sin } = exactMath

/** How far a gust reaches that says no `radius` */
const GUST_RADIUS = 6

/** The dragon's fire spreading past its target, to those standing behind it */
export const spreadFire = defineEffect({
	type: 'spreadFire',
	run(context, effect) {
		const struck = context.target
		if (!struck) return
		const { caster } = context
		// the way the fire was going as it struck: on from the caster through who it hit
		const heading = atan2(struck.pos.x - caster.pos.x, struck.pos.z - caster.pos.z)
		const beyond = { x: struck.pos.x + sin(heading), z: struck.pos.z + cos(heading) }
		const behind = effectTargets(
			{ ...context, origin: struck, point: beyond, target: undefined },
			{ ...effect, where: (_context, unit) => unit !== struck },
			'enemies'
		)
		for (const reached of behind)
			landEffects({ ...context, origin: struck, target: reached, point: { x: reached.pos.x, z: reached.pos.z } }, effect.effects)
	},
	fields: ['effects']
})

/** Wind for the screen: nothing it does decides anything (`gust`) */
export const windGust = defineEffect({
	type: 'windGust',
	run(context, effect) {
		const radius = effect.radius === undefined ? GUST_RADIUS : valueOf(context, effect.radius)
		gust(context.world, context.point, { radius, strength: effect.strength, ...(effect.lasts !== undefined && { lasts: effect.lasts }) })
	},
	fields: [
		{ path: 'strength', kind: 'number', min: 0, max: 3 },
		{ path: 'lasts', kind: 'number', min: 0, max: 5 }
	]
})

export const dragonEffects = [spreadFire, windGust]
