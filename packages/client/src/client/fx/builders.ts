/** The helpers effects are written with (`fx`), apart from the code that plays them: what an entry that loads no Babylon names (`@v12-engine/client/common`) */
import type { FxDef, FxPart, FxParams, ParticleDef, PartTiming } from './types'

/**
 * Helpers to write effects with (`fx.extend`, `fx.particles`): what they make is a plain `FxDef`, the same as one
 * written out
 *
 * @beta
 */
export const fx = {
	/**
	 * An effect that is another one with knobs of its own over it: `fx.extend('fire', { color: '#ff7a1a', size: 1.4 })`.
	 * By name, its parts are found as it plays (a preset, the game's, a mod's); as it is, they are copied in now
	 */
	extend(base: string | FxDef, params: FxParams, more: Omit<FxDef, 'extends' | 'params'> = {}): FxDef {
		if (typeof base === 'string') return { ...more, extends: base, params }
		return { ...base, ...more, params: { ...base.params, ...params } }
	},
	/** An effect of particles alone: one emitter, played as the timing says */
	particles(particles: ParticleDef, timing: PartTiming & Omit<FxDef, 'parts'> = {}): FxDef {
		const { at, for: lasts, point, offset, when, ...def } = timing
		const part: FxPart = { particles, at, for: lasts, point, offset, when }
		return { ...def, parts: [part] }
	}
}
