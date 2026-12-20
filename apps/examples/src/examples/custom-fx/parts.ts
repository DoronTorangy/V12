/**
 * An effect made of parts, on the rules' side: a knight to stand by it. The effect is the view's (`./parts.look.ts`);
 * the rules could play it too, for every player, with `world.fx('customFx.blast', { at, params })`
 */
import { PLAYER, UNIT } from '../common/units'
import type { ExampleDef } from '../define'

export const BLAST_AT = { x: 25.5, z: 25 }

export const parts: ExampleDef = {
	id: 'custom-fx-parts',
	category: 'custom-fx',
	title: 'An effect from parts',
	summary:
		'A blast of your own, written as a timeline of parts: a flash, sparks that throw sparks of their own as they die, a fireball, a light, a shake, a scorch, smoke after. Its knobs (size, colour) are sliders here; a ready-made fire is made frost with `fx.extend`.',
	tags: ['FxDef', 'parts', 'knobs', 'params', 'particles', 'sub-emitters', 'fx.extend', 'timeline', 'shake', 'decal'],
	start: (world) => {
		world.spawn(UNIT.knight, { at: { x: BLAST_AT.x - 4, z: BLAST_AT.z - 1 }, owner: PLAYER })
	},
	source: ['examples/custom-fx/parts.ts', 'examples/custom-fx/parts.look.ts']
}
