/** What one mission hands on to those after it, besides its heroes: kept with the campaign's progress, so plain data only */

import type { Grown } from '../lib/grown'

/** The families the Drowned Road can save */
export type Family = 'weir' | 'loft' | 'kiln'

/** The villages under the dyke in chapter 1 */
export type Village = 'lowhaven' | 'saltmarsh' | 'eelend'

export interface Carried {
	/** From chapter 1: whose people were out of the fields before the gate was opened */
	savedVillages?: Village[]
	/** From mission I: who came through the gate. Missing where mission II is played by itself: all three did */
	savedFamilies?: Family[]
	/** How far the player's heroes had come as each chapter was won, by its id: where those of the next begin (`lib/grown.ts`) */
	grown?: Record<string, Grown>
}
