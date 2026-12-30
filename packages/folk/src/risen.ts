/**
 * How the dead get up on the screen (`dead/unburied.ts` is what they are): who lay there is taken away in the moment their own model comes up out
 * of the same place, under `grave-opens`. A unit that has no torn model of its own yet (`states.ts`) is drawn cold and dark instead.
 * A game puts it among what its view reacts to: `presetView({ on: [risen], … })`
 */
import { type ClientKit, viewListener } from '@v12-engine/client'
import { DEAD } from './dead/rule'
import { unburiedRose } from './dead/unburied'
import { statesOf } from './states'

/** The clips one gets up by (`acting`): each of a crowd takes its own of them. Who has no legs of their own has one alone, `Rise` (`art/rise.py`) */
const UP = ['Rise_Dead_1', 'Rise_Dead_2', 'Rise_Dead_3']
/** Laid over whoever has no model for it: drained, with the cold in it */
const DRAINED = [0.2, 0.25, 0.34] as const

/**
 * Seconds a body goes on lying at most where nothing is there yet to draw who gets up out of it: the first of a kind has its files to load.
 * Until then who got up is not shown, or it would stand over its own body in the client's plain shapes
 */
const WAITS = 2

export const risen = viewListener(unburiedRose, ({ entity, body }, client) => {
	const kit = client.renderer.kit as ClientKit
	const since = performance.now()
	/** Up, once it can be drawn: mostly in the same moment, before the first frame that has it */
	const getsUp = () => {
		const one = client.state.entities.get(entity)
		const waited = (performance.now() - since) / 1000
		const known = one ? kit.clipsOf(entity) : []
		const waits = !!one && !known.length && waited < WAITS
		if (one) kit.hide(entity, waits)
		if (waits) return void requestAnimationFrame(getsUp)
		kit.letGo(body)
		if (!one) return
		const ways = UP.filter((name) => known.includes(name))
		const clip = ways[entity % ways.length] ?? (known.includes('Rise') ? 'Rise' : undefined)
		if (clip) kit.playClip(entity, clip, { seconds: Math.max(DEAD.rises - waited, 1) })
		if (!statesOf(one.def.id).includes('unburied')) kit.tint(entity, DRAINED)
	}
	getsUp()
})
