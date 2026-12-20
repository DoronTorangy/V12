import { defineIds, type UnitTypeDef } from '@v12-engine/engine'

/** The dragon fight's own unit types: the dragon, the helper it starts with, and what it calls up */
export const DRAGON_UNIT = defineIds('showcaseDragon', 'showcaseCaterpillar', 'showcaseBotchling')

/** The dragon's abilities, in the order of its card */
export const DRAGON_ABILITY = defineIds('dragonEmberBreath', 'dragonCallBrood', 'dragonHellOnEarth', 'dragonExecution', 'dragonWingShield')

/**
 * The boss: far-reaching, thick-skinned, a little quicker than who hunts it. It shoots fire from well outside a sword's reach, and its brain
 * (`./brain`) keeps it there
 */
export const dragon: UnitTypeDef = {
	id: DRAGON_UNIT.showcaseDragon,
	name: 'Black Dragon',
	kind: 'unit',
	radius: 1.6,
	stats: {
		health: 9000,
		healthRegen: 2,
		attackDamage: 120,
		attackSpeed: 0.55,
		attackRange: 10,
		armor: 35,
		magicResist: 35,
		// a little faster than the party: a step back gains it ground
		moveSpeed: 4.5
	},
	sight: 18,
	// quick to turn for its size: it shoots between steps back, and each shot begins with a turn to its target
	turnRate: 7,
	attacks: [{ damageType: 'magic', damagePoint: 0.45, acquisitionRange: 14, projectileSpeed: 16, targets: ['ground', 'air'] }],
	abilities: Object.values(DRAGON_ABILITY)
}

/** The dragon's helper, there from the start: a slow bruiser that walks into the fight for it */
export const caterpillar: UnitTypeDef = {
	id: DRAGON_UNIT.showcaseCaterpillar,
	name: 'Horned Caterpillar',
	kind: 'unit',
	radius: 0.9,
	stats: { health: 1100, healthRegen: 1, attackDamage: 42, attackSpeed: 0.7, attackRange: 0.8, armor: 25, magicResist: 15, moveSpeed: 3.1 },
	sight: 10,
	attacks: [{ damageType: 'physical', damagePoint: 0.4, acquisitionRange: 9 }]
}

/** What the dragon calls up (Call the Brood): quick, weak, many, gone in half a minute */
export const botchling: UnitTypeDef = {
	id: DRAGON_UNIT.showcaseBotchling,
	name: 'Botchling',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 260, attackDamage: 24, attackSpeed: 1.2, attackRange: 0.6, armor: 5, magicResist: 5, moveSpeed: 5.2 },
	sight: 9,
	attacks: [{ damageType: 'physical', damagePoint: 0.25, acquisitionRange: 9 }]
}

export const dragonUnits: UnitTypeDef[] = [dragon, caterpillar, botchling]
