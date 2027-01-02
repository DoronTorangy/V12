/** How the middle's heroes' abilities and states look (`heroes/middle.ts`), a file each. Names of effects begin with the hero's: `<hero>:<what>` */
import type { UnitLook } from '@v12-engine/client'
import { looks } from 'folk/view'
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
	// (as thick as a tower: as long as the strip it falls on)
	'rc.greatarm': { height: 9, model: { ...looks.krakenarm.model!, scale: 4 }, damaged: [{ below: 2, fx: vaela.greatArmRises }] },
	'rc.stormrod': {
		// (half as tall again as a hero. Its file is made about its middle)
		height: 6,
		blood: false,
		shapes: [],
		model: { src: 'folk/wind_staff.glb', scale: 3.4, raise: 2.5 },
		damaged: [{ below: 2, fx: torrun.rodHums }],
		death: { none: true, fx: 'stormshepherd:rod-goes' }
	},
	// (nothing to see of it: the storm is its zone's)
	'rc.stormeye': { height: 2, blood: false, shapes: [], death: { none: true } },
	// (neither is a body: a place, and what is seen there)
	'rc.eclipse': { height: 2, blood: false, shapes: [], death: { none: true } },
	'rc.opengate': {
		height: 3.4,
		blood: false,
		shapes: [],
		damaged: [{ below: 2, fx: skarneth.gateStands }],
		death: { none: true, fx: 'skarneth:gate-closes' }
	},
	'rc.strikingarm': { damaged: [{ below: 2, fx: vaela.armStrikes }] },
	// (they burst where they die, and nothing tells of the ability they burst with: it is drawn as their death)
	'rc.keg': { damaged: [{ below: 2, fx: fusewick.kegBurns }], death: { none: true, fx: 'fusewick:kegburst' } },
	'rc.charge': { damaged: [{ below: 2, fx: fusewick.chargeBurns }], death: { none: true, fx: 'fusewick:chargeburst' } }
}
