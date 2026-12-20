/**
 * Ribbons and orbits, on the rules' side: a mage to wind them round. The ribbons are the view's effects
 * (`./ribbons.look.ts`)
 */
import { PLAYER, UNIT } from '../common/units'
import type { ExampleDef } from '../define'

export const RIBBONS_AT = { x: 24, z: 24 }

export const ribbons: ExampleDef = {
	id: 'custom-fx-ribbons',
	category: 'custom-fx',
	title: 'Ribbons and orbits',
	summary:
		'Parts that go round where the effect is (`orbit`) leave a ribbon behind them (`trail`): a braid of three strands, a spiral climbing, a figure of eight, a halo, comets on their own path. Pick one; each is a few lines of data.',
	tags: ['trail', 'ribbon', 'orbit', 'path', 'FxTrail', 'FxOrbit', 'spiral', 'braid'],
	environment: 'dusk',
	start: (world) => {
		world.spawn(UNIT.mage, { at: RIBBONS_AT, owner: PLAYER })
	},
	source: ['examples/custom-fx/ribbons.ts', 'examples/custom-fx/ribbons.look.ts']
}
