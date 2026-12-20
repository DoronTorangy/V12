/**
 * Every example on the client's side: their looks and controls by id, and what each category adds to the game's look.
 * Fetched with the game's look (`src/view.ts`), never with the list's page
 */
import type { CategoryLooks } from '../shell/look'
import { category as mechanics } from './mechanics/looks'
import { category as abilities } from './abilities/looks'
import { category as moba } from './moba/looks'
import { category as rts } from './rts/looks'
import { category as fx } from './fx/looks'
import { category as customFx } from './custom-fx/looks'
import { category as animation } from './animation/looks'
import { category as customAnimation } from './custom-animation/looks'
import { category as destruction } from './destruction/looks'
import { category as construction } from './construction/looks'
import { category as nature } from './nature/looks'
import { category as post } from './post/looks'
import { category as dynamicMap } from './dynamic-map/looks'
import { category as cinematics } from './cinematics/looks'
import { category as dialogs } from './dialogs/looks'
import { category as gui } from './gui/looks'
import { category as showcase } from './showcase/looks'
import { category as performance } from './performance/looks'

/** The categories' looks, in the list's order */
export const categoryLooks: readonly CategoryLooks[] = [
	mechanics,
	abilities,
	moba,
	rts,
	fx,
	customFx,
	animation,
	customAnimation,
	destruction,
	construction,
	nature,
	post,
	dynamicMap,
	cinematics,
	dialogs,
	gui,
	showcase,
	performance
]
