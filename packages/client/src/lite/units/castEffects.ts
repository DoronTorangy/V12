/**
 * What plays on a caster while it casts (`CastLook.fx`): at each point the look names (`at`), a glow in both hands, from
 * the start of its wind-up until it goes off, is called off, or the caster is gone. A cast with no wind-up has none.
 */
import type { FxDef, FxPlay } from '#client/client/fx/types'
import type { CastLook } from '#client/client/looks'
import { shotEffect } from '../projectiles/shotLooks'

/** An effect playing, as far as a cast needs it (`FxHandle`) */
export interface CastEffect {
	stop(): void
}
/** Plays an effect: what it gives is stopped as the cast is over, nothing where it cannot be */
export type PlaysEffect = (effect: string | FxDef, options: FxPlay) => CastEffect | void

/** Who casts, as far as its effects read it */
interface Caster {
	id: number
	/** Half its height, where an effect with no point plays */
	middle: number
}

export class CastEffects {
	/** What plays on each caster, by its id */
	private readonly playing = new Map<number, { ability: string; effects: CastEffect[] }>()

	constructor(private readonly play: PlaysEffect | undefined) {}

	/** One starts to cast, for `seconds`: what its last cast played gives way. The effect knows the seconds as its knob `time` */
	begin(caster: Caster, ability: string, look: CastLook | undefined, seconds: number): void {
		this.end(caster.id)
		if (!this.play || !look?.fx || seconds <= 0) return
		const { fx, params, scale } = shotEffect(look.fx)
		const given: FxPlay = { on: caster.id, params: { time: seconds, ...params }, scale }
		const { at = [] } = look
		const points = typeof at === 'string' ? [at] : at
		const places: FxPlay[] = points.length ? points.map((point) => ({ ...given, point })) : [{ ...given, offset: [0, caster.middle, 0] }]
		const effects: CastEffect[] = []
		for (const place of places) {
			const effect = this.play(fx, place)
			if (effect) effects.push(effect)
		}
		this.playing.set(caster.id, { ability, effects })
	}

	/** The cast went off, was called off, or its caster is gone. With `ability`, only if that is the one it is casting */
	end(caster: number, ability?: string): void {
		const casting = this.playing.get(caster)
		if (!casting || (ability !== undefined && casting.ability !== ability)) return
		this.playing.delete(caster)
		for (const effect of casting.effects) effect.stop()
	}

	dispose(): void {
		for (const caster of [...this.playing.keys()]) this.end(caster)
	}
}
