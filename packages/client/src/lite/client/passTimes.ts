/**
 * The card's passes timed for the quality's offer of a lower preset (the client's `PerfStats.timePasses`, `passesNow`,
 * `QualityParts.passes`): the renderer's own timestamps on its passes (`Renderer.timePasses`, `stats().passTimes`),
 * switched on from the first slow stretch until the offer, named as the client named them: the view's passes `main`
 * (the scene), the sun's cascades `shadows (sun)`, the rest by their own names (the picture's, the layers', a side
 * view's). The offer then says which takes the most of the card's frame (`QualitySlowness.pass`)
 */
import type { Renderer } from '@v12-engine/render'
import type { PassTimes } from '#client/client/quality'

/** What the client called a pass of the renderer's (its frame graph's task by name) */
export const passGroup = (name: string): string => {
	if (name === 'view' || name.startsWith('view,')) return 'main'
	if (name.startsWith('cascade ')) return 'shadows (sun)'
	return name
}

/** Who wants the renderer's frame timed, by renderer: the quality's offer, the stats window */
const wanting = new WeakMap<object, Set<string>>()

/**
 * The renderer's frame timed while anyone wants it (`Renderer.timePasses`: a timestamp a pass, a read back a frame):
 * `who` wants it, or no longer does, and it is timed while one does. The quality's offer and the stats window each
 * switch it without switching it off under the other
 *
 * @internal
 */
export function wantFrameTimes(renderer: Pick<Renderer, 'timePasses'>, who: string, on: boolean): void {
	let wants = wanting.get(renderer)
	if (!wants) wanting.set(renderer, (wants = new Set()))
	const before = wants.size > 0
	if (on) wants.add(who)
	else wants.delete(who)
	if (wants.size > 0 !== before) renderer.timePasses(wants.size > 0)
}

/**
 * The renderer's passes timed, as the quality asks for them: none until timed, then the card's time of a frame (the
 * span of its passes where the renderer gives it, the passes' summed else) and the passes grouped by what the client
 * called them, heaviest first
 *
 * @beta
 */
export function litePassTimes(renderer: Pick<Renderer, 'timePasses' | 'stats'>): PassTimes {
	return {
		timePasses: (on) => wantFrameTimes(renderer, 'quality', on),
		passesNow() {
			const { passTimes: passes, gpuMs } = renderer.stats()
			if (!passes?.length) return undefined
			const grouped = new Map<string, number>()
			for (const pass of passes) grouped.set(passGroup(pass.name), (grouped.get(passGroup(pass.name)) ?? 0) + pass.ms)
			const named = [...grouped].map(([name, ms]) => ({ name, ms })).sort((a, b) => b.ms - a.ms)
			return { gpu: gpuMs ?? named.reduce((sum, pass) => sum + pass.ms, 0), passes: named }
		}
	}
}
