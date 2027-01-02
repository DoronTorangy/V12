/** Who of one's own side stands in tall grass, as the match says it: they are drawn half seen through (`GameView.units.unseen`) */
import type { EntityView, GameFramePhase } from '@v12-engine/client'
import type { MatchTold } from '../report'

/** Read by every unit every frame, and made anew only when the match says something else */
let hidden: ReadonlySet<number> = new Set()
let from: MatchTold | undefined

export const inGrass = (entity: EntityView): boolean => hidden.has(entity.id)

export const grassPhase: GameFramePhase = {
	name: 'rc.grass',
	run(_frame, { state }) {
		const match = (state.report as { match?: MatchTold }).match
		if (match === from) return
		from = match
		hidden = new Set(match?.heroes.flatMap(({ id, grass }) => (grass === 'hidden' && id !== undefined ? [id] : [])))
	}
}
