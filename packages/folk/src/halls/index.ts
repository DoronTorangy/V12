/** How everything that stands looks, by the ids of the rules (`../buildings`): a file a race, each made with `look.ts` */
import type { UnitLook } from '@v12-engine/client'
import { NOBODY } from './nobody'
import { COLDFORGE } from './coldforge'
import { DREADMARROW } from './dreadmarrow'
import { MOTHVEIL } from './mothveil'
import { BRINEHOLD } from './brinehold'
import { WINDHOLLOW } from './windhollow'

export const hallLooks: Record<string, UnitLook> = { ...NOBODY, ...BRINEHOLD, ...COLDFORGE, ...WINDHOLLOW, ...MOTHVEIL, ...DREADMARROW }
