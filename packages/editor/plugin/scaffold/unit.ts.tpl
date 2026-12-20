import type { UnitTypeDef } from '@v12-engine/engine'

/**
 * The unit type `{{id}}`: list it in the rules (`units: [{{const}}Unit]`) and it is the game's by code. What the game's
 * `data.json` says of `{{id}}` lies over what is written here. See docs: How do I add a unit type?
 */
export const {{const}}Unit: UnitTypeDef = {
	id: '{{id}}',
	name: {{name}},
	kind: 'unit',
	radius: 0.4,
	sight: 9,
	// the numbers the rules read; with `attackDamage` and `attacks` it fights
	stats: { health: 100, moveSpeed: 4 },
	cost: { gold: 90 }
}
