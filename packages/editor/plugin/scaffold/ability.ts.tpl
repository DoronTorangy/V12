import type { AbilityDef } from '@v12-engine/engine'

/**
 * The ability `{{id}}`: list it in the rules (`abilities: [{{const}}Ability]`) and name it in a unit type's `abilities`.
 * What the game's `data.json` says of `{{id}}` lies over what is written here. See docs: How do I add an ability or a spell?
 */
export const {{const}}Ability: AbilityDef = {
	id: '{{id}}',
	name: {{name}},
	// aimed at a point of the ground, within 8 cells, after half a second of casting
	target: 'point',
	range: 8,
	castTime: 0.5,
	cooldown: 6,
	// what happens where it lands
	effects: [{ type: 'damage', amount: 60, radius: 2, affects: 'enemies', damageType: 'magic' }]
}
