/**
 * Floating combat text, on the rules' side: the brute and a dummy for him to hit. The words themselves are the
 * screen's: what each kind of event floats (`./floats.look.ts`), and words put up in code
 */
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { BRUTE } from './feel'

export const FLOATS_AT = { x: 24, z: 24 }

export const floats: ExampleDef = {
	id: 'fx-floats',
	category: 'fx',
	title: 'Floating combat text',
	summary:
		'Numbers and words over units: damage, critical strikes, heals, misses, experience, gold, a level up, a heal that counts up as it ticks, and words of your own. Press one to float it, or let the brute fight to see the damage floats merge.',
	tags: ['floats', 'floating text', 'damage numbers', 'combat text', 'presetFloats', 'FloatDef'],
	map: () => exampleField({ name: 'Yard', players: 2 }),
	start: (world) => {
		world.spawn(BRUTE, { at: FLOATS_AT, owner: PLAYER })
		world.spawn(UNIT.dummy, { at: { x: FLOATS_AT.x + 1.6, z: FLOATS_AT.z + 0.8 }, owner: ENEMY })
	},
	source: ['examples/fx/floats.ts', 'examples/fx/floats.look.ts']
}
