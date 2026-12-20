/**
 * How the dev sandbox's grass looks (`sandboxGrass.ts` is what it is to the rules): the client's ready-made looks by
 * the names of the rules' styles (`presetFoliage`), the thicket drawn as the forest's bushes, and grass that lies down
 * under feet and leaves a trail
 */
import { foliage, type FoliageLook, presetFoliage } from '@v12-engine/client'
import { GRASS_STYLE } from './sandboxGrass'

/**
 * The look, as data: what the sandbox's view draws the layer with (`sandboxGrassView`). Each style its own whole, the
 * layer's look only what they share (laid down under feet, standing again over twelve seconds, a trail behind whoever
 * goes through): a look's colours under the bushes would tint the models too
 */
export const sandboxGrassLook: FoliageLook = {
	walked: { flatten: 0.6, recover: 12, trail: true },
	styles: {
		[GRASS_STYLE.meadow]: presetFoliage.meadow,
		[GRASS_STYLE.tallGrass]: { ...presetFoliage.tallGrass, walked: { flatten: 0.8, recover: 20 } },
		[GRASS_STYLE.dryField]: presetFoliage.dryGrass,
		// the forest's green bushes in flower, drawn as models in the same chunks (not its `bush_common.glb`, whose leaves
		// are the twisted trees' red: an autumn bush)
		[GRASS_STYLE.thicket]: {
			draw: 'models',
			models: [{ src: 'forest/bush_common_flowers.glb' }],
			density: 1,
			height: 1.2
		},
		[GRASS_STYLE.wheat]: presetFoliage.wheat
	}
}

/** The sandbox's grass for its view's `ground.cellLayers` */
export const sandboxGrassView = foliage(sandboxGrassLook)
