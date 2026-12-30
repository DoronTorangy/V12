/**
 * How the dev sandbox's grass looks (`sandboxGrass.ts` is what it is to the rules): the ready-made looks by the names of
 * the rules' styles, grass that lies down under feet and leaves a trail. The thicket's bushes as models are not drawn
 * yet (a style's `models`)
 */
import type { FoliageLook } from '@v12-engine/client'
import { foliage, presetFoliage } from '@v12-engine/client'
import { GRASS_STYLE } from './sandboxGrass'

export const sandboxGrassLook: FoliageLook = {
	walked: { flatten: 0.6, recover: 12, trail: true },
	styles: {
		[GRASS_STYLE.meadow]: presetFoliage.meadow,
		[GRASS_STYLE.tallGrass]: { ...presetFoliage.tallGrass, walked: { flatten: 0.8, recover: 20 } },
		[GRASS_STYLE.dryField]: presetFoliage.dryGrass,
		[GRASS_STYLE.thicket]: { draw: 'models', models: [{ src: 'wilds/bush_flowers.glb', scale: 0.65 }], density: 1, height: 1.2 },
		[GRASS_STYLE.wheat]: presetFoliage.wheat
	}
}

/** The sandbox's grass for its view's layers (`lite.layers`) */
export const sandboxGrassView = foliage(sandboxGrassLook)
