/**
 * Lights that move, on the rules' side: a night, a mage in the middle, a footman walking his round. The lights are
 * the screen's (`./lights.look.ts`)
 */
import { PLAYER, UNIT } from '../common/units'
import type { ExampleDef } from '../define'

export const LIGHTS_AT = { x: 24, z: 24 }

export const lights: ExampleDef = {
	id: 'custom-fx-lights',
	category: 'custom-fx',
	title: 'Lights that move',
	summary:
		"Lights added in code (`client.lights.add`), moved every frame: wisps circling the mage, each a glowing ball (`halo`) lighting the ground under it; a lantern carried by a walking footman; a beam sweeping round like a lighthouse's. Change how many wisps, their colours, the flicker.",
	tags: ['lights', 'dynamic lights', 'point light', 'spot light', 'halo', 'night', 'WorldLights', 'LightDef'],
	environment: 'night',
	start: (world) => {
		world.spawn(UNIT.mage, { at: LIGHTS_AT, owner: PLAYER })
		world
			.spawn(UNIT.footman, { at: { x: LIGHTS_AT.x - 8, z: LIGHTS_AT.z + 5 }, owner: PLAYER })
			.order('patrol', { x: LIGHTS_AT.x + 8, z: LIGHTS_AT.z + 5 })
	},
	source: ['examples/custom-fx/lights.ts', 'examples/custom-fx/lights.look.ts']
}
