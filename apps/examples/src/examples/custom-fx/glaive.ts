/**
 * A shot drawn your own way, on the rules' side: two glaive throwers and the dummies they throw at. To the rules a
 * glaive is a shot like any; how it flies on the screen is its look's `draw` (`./glaive.look.ts`)
 */
import type { Game } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'

export const GLAIVER = 'customFxGlaiver'
export const GLAIVE_AT = { x: 24, z: 24 }

export const glaive: ExampleDef = {
	id: 'custom-fx-glaive',
	category: 'custom-fx',
	title: 'A shot of your own',
	summary:
		"A shot drawn in code (`ShotDef.draw`): a spinning three-bladed glaive made of meshes, a glowing ribbon behind it, sparks where it lands. The throwers keep throwing; turn the blades' colour.",
	tags: ['ShotDef.draw', 'projectile', 'missile', 'ribbon', 'kit', 'custom shot'],
	environment: 'dusk',
	map: () => exampleField({ name: 'Range', players: 2 }),
	start: (world) => {
		world.spawn(GLAIVER, { at: { x: GLAIVE_AT.x - 5, z: GLAIVE_AT.z - 2 }, owner: PLAYER })
		world.spawn(GLAIVER, { at: { x: GLAIVE_AT.x - 5, z: GLAIVE_AT.z + 2 }, owner: PLAYER })
		for (const dz of [-3, 0, 3]) world.spawn(UNIT.dummy, { at: { x: GLAIVE_AT.x + 5, z: GLAIVE_AT.z + dz }, owner: ENEMY })
	},
	source: ['examples/custom-fx/glaive.ts', 'examples/custom-fx/glaive.look.ts']
}

/** Registers the thrower: slow glaives, from 11 cells away */
export function glaiveRules(game: Game<any>): void {
	game.unit({
		id: GLAIVER,
		name: 'Glaive thrower',
		kind: 'unit',
		radius: 0.42,
		stats: { health: 400, attackDamage: 25, attackSpeed: 0.8, attackRange: 11, moveSpeed: 4 },
		sight: 13,
		attacks: [{ damagePoint: 0.4, acquisitionRange: 12, projectileSpeed: 9 }]
	})
}
