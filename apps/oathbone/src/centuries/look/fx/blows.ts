/** The plain blows of heroes who strike by hand, as this mode shows them: a file of heroes says its own (`topBlows.ts`), by the unit's id */
import type { EntityView } from '@v12-engine/client'
import { supportBlows } from './supportBlows'
import { jungleBlows } from './jungleBlows'
import { topBlows } from './topBlows'

/** Effects by name, all turned the way of the blow. Those of who strikes are played on them, those of who is struck on those */
export interface Blow {
	/** The weapon's way through the air, one blow after another; and the heavy one's */
	swings: readonly string[]
	swingsHard?: string
	/**
	 * What the weapon leaves on its way, for each of their clips in turn (three, the last one heavy): played as the swing begins, told when the blow lands
	 * (the mark `hit`). For who has these, which blow is heavy is counted by swings, as their clips are
	 */
	trails?: readonly string[]
	/** On whoever is struck */
	hits: string
	hitsHard: string
	/** Which are heavy: every third when left out */
	when?: (source: EntityView, target: EntityView) => boolean
	/** How much larger it is drawn than usual */
	grows?: (source: EntityView) => number
}
export const BLOWS: Readonly<Record<string, Blow | undefined>> = { ...topBlows, ...jungleBlows, ...supportBlows }
