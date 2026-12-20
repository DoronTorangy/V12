/**
 * Every ready-made effect, on the rules' side: a footman to play them on, and an archer for those drawn between two.
 * The effects themselves are the client's alone (`./gallery.look.ts`): nothing here knows of them
 */
import { PLAYER, UNIT } from '../common/units'
import type { ExampleDef } from '../define'

/** Where the gallery's three places are: the footman effects play on, the archer links reach, where missiles leave from */
export const STAGE = { target: { x: 24, z: 24 }, other: { x: 29, z: 26 }, thrower: { x: 16, z: 21 } }

export const gallery: ExampleDef = {
	id: 'fx-gallery',
	category: 'fx',
	title: 'Every ready-made effect',
	summary:
		'All the effects the client ships, from fire to blood. Pick one and press Play: it plays on the footman, flies at him if it is a missile, or reaches from him to the archer if it is drawn between two. Play them all runs through every one.',
	tags: ['presetFx', 'linkFx', 'particles', 'fire', 'explosion', 'magic', 'smoke', 'water', 'blood', 'gallery'],
	start: (world) => {
		world.spawn(UNIT.footman, { at: STAGE.target, owner: PLAYER, facing: Math.PI })
		world.spawn(UNIT.archer, { at: STAGE.other, owner: PLAYER, facing: Math.PI })
	},
	source: ['examples/fx/gallery.ts', 'examples/fx/gallery.look.ts']
}
