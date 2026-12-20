/**
 * The client's own renderers a game puts another in the place of, or takes away (`GameView.replace`), on the renderer
 * of our own: what the lite client draws by itself of them (the items on the ground, the shots) is made where the game
 * says nothing of it, left out where it says `null`, and a game's own in its place where it gives one for this renderer
 * (`GameView.lite.replace`: a renderer made from `lite/kit`'s kit). A Babylon renderer the game gives (`replace`) is
 * not run here: what it replaces is not drawn, and the log says so once.
 */
import type { CoreRenderer, GameView } from '#client/client/view'
import type { LiteRendererFactory } from '../kit'
import { notYet } from './notYet'

/** What a game's view says replaces the client's own on this renderer (`GameView.lite.replace`) @beta */
export type LiteReplace = Partial<Record<CoreRenderer, LiteRendererFactory | null>>

/**
 * The client's own the game says anything of (taken away, a Babylon renderer or one for this renderer in its place):
 * what the lite client leaves undrawn. The units, the statics, the rings under the selection and the marks on the
 * ground are drawn by the lite client's own views (`UnitsView`, `LiteSelectionRings`, `GrowingRings` and the ground's
 * marks), not by a renderer of the list: each named here is left out of them (C16), and the game's own in its place
 * provides its service (`units`, `statics`, `rings`, `marks`) to what asks
 */
export function replacedOf(view: Pick<GameView, 'replace'>, lite: LiteReplace | undefined): Set<CoreRenderer> {
	const names = new Set<CoreRenderer>()
	for (const said of [view.replace, lite]) for (const [name, made] of Object.entries(said ?? {})) if (made !== undefined) names.add(name as CoreRenderer)
	return names
}

/**
 * The renderers drawn in the place of the client's own, by name: each of `own` (what the lite client makes) unless the
 * game replaced it, the game's own for this renderer in its place; a game's for this renderer in the place of one the
 * lite client draws nothing of too (`blood`)
 */
export function coreRenderers(
	view: Pick<GameView, 'replace'>,
	lite: LiteReplace | undefined,
	own: Partial<Record<CoreRenderer, LiteRendererFactory>>,
	log?: Parameters<typeof notYet>[0]
): Map<CoreRenderer, LiteRendererFactory> {
	const made = new Map<CoreRenderer, LiteRendererFactory>()
	const names = new Set([...Object.keys(own), ...Object.keys(lite ?? {}), ...Object.keys(view.replace ?? {})] as CoreRenderer[])
	for (const name of names) {
		const mine = lite?.[name]
		if (mine !== undefined) {
			if (mine) made.set(name, mine)
			continue
		}
		const said = view.replace?.[name]
		if (said === null) continue
		if (said) {
			notYet(log, `GameView.replace.${name}: the game's own renderer is Babylon's (none under GameView.lite.replace), and the client's is not drawn`)
			continue
		}
		const make = own[name]
		if (make) made.set(name, make)
	}
	return made
}
