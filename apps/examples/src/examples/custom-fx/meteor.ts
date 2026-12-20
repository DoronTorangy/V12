/**
 * A meteor, on the rules' side: footmen standing about a field for it to fall among. The meteor is the view's effect
 * (`./meteor.look.ts`); the rules could call one down for every player with `world.fx('customFx.meteor', { at })`
 */
import { exactMath } from '@v12-engine/engine'
import { PLAYER, UNIT } from '../common/units'
import type { ExampleDef } from '../define'

export const METEOR_AT = { x: 24, z: 25 }

export const meteor: ExampleDef = {
	id: 'custom-fx-meteor',
	category: 'custom-fx',
	title: 'A meteor',
	summary:
		'An effect with a way of its own (`path`): a burning rock falls from the sky trailing fire and light, then the blast, a ring thrown out, rocks flung that trail smoke as they fly (particles that emit particles), the ground cracked and burning. Call one down, or a shower.',
	tags: ['path', 'meteor', 'sub-emitters', 'trail', 'shake', 'decal', 'explosion', 'FxDef'],
	environment: 'dusk',
	start: (world) => {
		for (let i = 0; i < 8; i++) {
			const angle = (i / 8) * Math.PI * 2
			world.spawn(UNIT.footman, { at: { x: METEOR_AT.x + exactMath.cos(angle) * 6, z: METEOR_AT.z + exactMath.sin(angle) * 6 }, owner: PLAYER })
		}
	},
	source: ['examples/custom-fx/meteor.ts', 'examples/custom-fx/meteor.look.ts']
}
