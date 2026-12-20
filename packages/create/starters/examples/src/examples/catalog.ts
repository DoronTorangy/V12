/**
 * Every example on the rules' side, by category: what the list shows, and what each adds to the game's rules (`src/rules.ts`
 * registers them). The engine alone, as the rules are. A category's examples are its folder's `index.ts`; their looks
 * its `looks.ts` (`./looks.ts` lists those)
 */
import { CATEGORIES, type CategoryId, type ExampleCategory, type ExampleDef } from './define'
import { category as mechanics } from './mechanics/index'
import { category as abilities } from './abilities/index'
import { category as moba } from './moba/index'
import { category as rts } from './rts/index'
import { category as fx } from './fx/index'
import { category as customFx } from './custom-fx/index'
import { category as animation } from './animation/index'
import { category as customAnimation } from './custom-animation/index'
import { category as destruction } from './destruction/index'
import { category as construction } from './construction/index'
import { category as nature } from './nature/index'
import { category as post } from './post/index'
import { category as dynamicMap } from './dynamic-map/index'
import { category as cinematics } from './cinematics/index'
import { category as dialogs } from './dialogs/index'
import { category as gui } from './gui/index'
import { category as showcase } from './showcase/index'
import { category as performance } from './performance/index'

/** The categories' rules and examples, by category id */
export const categories: Record<CategoryId, ExampleCategory> = {
	mechanics,
	abilities,
	moba,
	rts,
	fx,
	'custom-fx': customFx,
	animation,
	'custom-animation': customAnimation,
	destruction,
	construction,
	nature,
	post,
	'dynamic-map': dynamicMap,
	cinematics,
	dialogs,
	gui,
	showcase,
	performance
}

/** Every example, in the list's order */
export const examples: readonly ExampleDef[] = CATEGORIES.flatMap((each) => categories[each.id].examples)

/** An example by its id */
export const exampleNamed = (id: string): ExampleDef | undefined => examples.find((each) => each.id === id)
