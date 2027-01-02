/** How the middle's heroes' abilities and states look (`heroes/middle.ts`), a file each. Names of effects begin with the hero's: `<hero>:<what>` */
import type { UnitLook } from '@v12-engine/client'
import * as fusewick from './middleFusewick'
import * as malcor from './middleMalcor'
import * as skarneth from './middleSkarneth'
import * as torrun from './middleTorrun'
import * as vaela from './middleVaela'
import type { Effects, Spells } from './style'

const ALL = [torrun, vaela, fusewick, malcor, skarneth]
export const effects: Effects = Object.assign({}, ...ALL.map((one) => one.effects))
export const spells: Spells = Object.assign({}, ...ALL.map((one) => one.spells))

/** What is on some of those they call, over the looks of whoever those are drawn as (`view.ts`) */
export const calledLooks: Readonly<Record<string, Partial<UnitLook> | undefined>> = {
	'rc.mirrorimage': { death: { none: true, fx: 'duskregent:image-breaks' } },
	'rc.strikingarm': { damaged: [{ below: 2, fx: vaela.armStrikes }] },
	// (they burst where they die, and nothing tells of the ability they burst with: it is drawn as their death)
	'rc.keg': { damaged: [{ below: 2, fx: fusewick.kegBurns }], death: { none: true, fx: 'fusewick:kegburst' } },
	'rc.charge': { damaged: [{ below: 2, fx: fusewick.chargeBurns }], death: { none: true, fx: 'fusewick:chargeburst' } }
}
