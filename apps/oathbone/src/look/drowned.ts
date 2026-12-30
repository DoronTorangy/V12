/** How what only the drowned road has looks (`game/missions/drowned/powder.ts`): Fusewick's powder, a heap of kegs that is gone when it goes off */
import type { UnitLook } from '@v12-engine/client'
import { POWDER } from '../game/missions/drowned/powder'

export const drownedLooks: Record<string, UnitLook> = {
	powderstack: {
		height: 1.5,
		model: { src: 'drowned/powder_stack.glb', scale: 1.25 },
		blood: false,
		// (it stands while its fuse runs, and is not there after the bang)
		death: { corpse: { lie: POWDER.fuse, fade: 0.05 } },
		shapes: [{ shape: 'box', size: [1.4, 1.2, 1.4], offset: [0, 0.6, 0], color: [0.55, 0.25, 0.18] }]
	}
}
