/**
 * Effects laid on the map, on the rules' side: a night, and footmen round where the fire will be. The fire, the
 * torches, the lights and the marks on the ground are the map's look (`MapEnvironment.fx`, `lights`, `decals`), which
 * the rules never see: `./map.look.ts` lays them as the map's file would
 */
import { exactMath } from '@v12-engine/engine'
import { PLAYER, UNIT } from '../common/units'
import type { ExampleDef } from '../define'

/** The middle of the camp: where the fire burns */
export const CAMP = { x: 24, z: 24 }

export const map: ExampleDef = {
	id: 'fx-map',
	category: 'fx',
	title: 'A camp at night',
	summary:
		"Effects that play for as long as the map does: a campfire, torches that light at night, smoke, mist, a portal, wisps; the map's own lights; runes, scorches and cracks laid on the ground. Turn day on to see what is lit only at night; turn the fire up.",
	tags: ['map fx', 'MapFx', 'decals', 'lights', 'night', 'campfire', 'torch', 'environment', 'placed'],
	environment: 'night',
	start: (world) => {
		for (let i = 0; i < 5; i++) {
			const angle = (i / 5) * Math.PI * 2 + 0.3
			world.spawn(UNIT.footman, {
				at: { x: CAMP.x + exactMath.cos(angle) * 2.6, z: CAMP.z + exactMath.sin(angle) * 2.6 },
				owner: PLAYER,
				// each facing the fire
				facing: exactMath.atan2(-exactMath.cos(angle), -exactMath.sin(angle))
			})
		}
	},
	source: ['examples/fx/map.ts', 'examples/fx/map.look.ts']
}
