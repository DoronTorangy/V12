/**
 * What the RTS examples play with, as data: workers, soldiers, a hero, the buildings of a base, gold mines and trees,
 * creeps, two upgrades, the hero's spells and a shop's items. A small classic roster, its ids starting `rts` so that no
 * other example's collide. How each looks is `./looks.ts`
 */
import type { AbilityDef, BuffDef, ItemDef, UnitTypeDef, UpgradeDef } from '@v12-engine/engine'

/** The ids, in one place: `RTS.peasant` everywhere else */
export const RTS = {
	peasant: 'rtsPeasant',
	footman: 'rtsFootman',
	rifleman: 'rtsRifleman',
	paladin: 'rtsPaladin',
	townhall: 'rtsTownhall',
	keep: 'rtsKeep',
	farm: 'rtsFarm',
	barracks: 'rtsBarracks',
	blacksmith: 'rtsBlacksmith',
	tower: 'rtsTower',
	altar: 'rtsAltar',
	shop: 'rtsShop',
	goldmine: 'rtsGoldmine',
	tree: 'rtsTree',
	gnoll: 'rtsGnoll',
	brute: 'rtsGnollBrute',
	ogre: 'rtsOgre'
} as const

// ---- units

export const peasant: UnitTypeDef = {
	id: RTS.peasant,
	name: 'Peasant',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 250, attackDamage: 8, attackSpeed: 0.6, attackRange: 0.4, moveSpeed: 4 },
	sight: 8,
	// it fights only when told to: it never goes after an enemy on its own (`acquisitionRange: 0`)
	attacks: [{ damagePoint: 0.4, acquisitionRange: 0, targets: ['unit', 'building'] }],
	cost: { gold: 75 },
	supply: 1,
	buildTime: 8,
	// a worker: it carries 10 a trip, and a load of gold takes 1.5 seconds to dig
	harvester: { capacity: 10, gatherTime: 1.5 },
	builds: [RTS.townhall, RTS.farm, RTS.barracks, RTS.blacksmith, RTS.tower, RTS.altar],
	hotkey: 'P'
}

export const footman: UnitTypeDef = {
	id: RTS.footman,
	name: 'Footman',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 420, attackDamage: 12, attackSpeed: 1.2, attackRange: 0.5, armor: 10, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }],
	cost: { gold: 135 },
	supply: 2,
	buildTime: 6,
	hotkey: 'F'
}

export const rifleman: UnitTypeDef = {
	id: RTS.rifleman,
	name: 'Rifleman',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 300, attackDamage: 20, attackSpeed: 0.7, attackRange: 6.5, moveSpeed: 4 },
	sight: 11,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 9, projectileSpeed: 24, targets: ['ground', 'air'] }],
	cost: { gold: 205, lumber: 30 },
	supply: 3,
	buildTime: 8,
	// a finished blacksmith first
	requires: [RTS.blacksmith],
	hotkey: 'R'
}

/** A hero: it levels up by what it kills, and learns a spell a level from the three it `learns` */
export const paladin: UnitTypeDef = {
	id: RTS.paladin,
	name: 'Paladin',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 700, mana: 280, manaRegen: 1.2, attackDamage: 30, attackSpeed: 0.9, attackRange: 0.6, armor: 25, moveSpeed: 4.4 },
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }],
	hero: {
		learns: ['rtsHolyLight', 'rtsThunderClap', 'rtsBulwarkAura'],
		growth: { stats: { health: 90, mana: 25, attackDamage: 3, armor: 3 } },
		maxLevel: 10
	},
	inventory: 6,
	level: 1,
	cost: { gold: 425, lumber: 100 },
	supply: 5,
	buildTime: 10,
	hotkey: 'P'
}

// ---- buildings

export const townhall: UnitTypeDef = {
	id: RTS.townhall,
	name: 'Town Hall',
	kind: 'building',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 2000, armor: 40 },
	sight: 12,
	cost: { gold: 385, lumber: 205 },
	buildTime: 45,
	supplyGiven: 12,
	trains: [RTS.peasant],
	// workers bring what they gather here
	dropOff: true,
	// it can become a keep, as it stands (`upgradeBuilding`)
	upgradesTo: RTS.keep,
	hotkey: 'H'
}

export const keep: UnitTypeDef = {
	...townhall,
	id: RTS.keep,
	name: 'Keep',
	stats: { health: 2800, armor: 50 },
	cost: { gold: 200, lumber: 100 },
	buildTime: 12,
	// it counts as a town hall for what asks for one
	provides: [RTS.townhall],
	upgradesTo: undefined,
	hotkey: 'U'
}

export const farm: UnitTypeDef = {
	id: RTS.farm,
	name: 'Farm',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 600, armor: 20 },
	sight: 6,
	cost: { gold: 80, lumber: 20 },
	buildTime: 10,
	// room for six more of supply
	supplyGiven: 6,
	hotkey: 'F'
}

export const barracks: UnitTypeDef = {
	id: RTS.barracks,
	name: 'Barracks',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1500, armor: 30 },
	sight: 9,
	cost: { gold: 160, lumber: 60 },
	buildTime: 15,
	trains: [RTS.footman, RTS.rifleman],
	hotkey: 'B'
}

export const blacksmith: UnitTypeDef = {
	id: RTS.blacksmith,
	name: 'Blacksmith',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1200, armor: 30 },
	sight: 9,
	cost: { gold: 140, lumber: 60 },
	buildTime: 15,
	requires: [RTS.barracks],
	researches: ['rtsSwords', 'rtsPlating'],
	hotkey: 'S'
}

export const tower: UnitTypeDef = {
	id: RTS.tower,
	name: 'Guard Tower',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 1000, attackDamage: 25, attackSpeed: 0.9, attackRange: 8, armor: 30 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 8, projectileSpeed: 24, targets: ['ground', 'air'] }],
	cost: { gold: 110, lumber: 50 },
	buildTime: 12,
	requires: [RTS.barracks],
	hotkey: 'T'
}

export const altar: UnitTypeDef = {
	id: RTS.altar,
	name: 'Altar of Kings',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1200, armor: 30 },
	sight: 9,
	cost: { gold: 180, lumber: 50 },
	buildTime: 15,
	// trains the hero, and brings it back when it falls
	trains: [RTS.paladin],
	revives: true,
	hotkey: 'A'
}

/** A goblin merchant: neutral and unbreakable, selling to whoever has a unit near it */
export const shop: UnitTypeDef = {
	id: RTS.shop,
	name: 'Goblin Merchant',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1000, armor: 40 },
	sight: 8,
	invulnerable: true,
	sells: ['rtsHealingSalve', 'rtsClaws', 'rtsRingOfProtection', 'rtsGlovesOfHaste']
}

// ---- what is gathered

export const goldmine: UnitTypeDef = {
	id: RTS.goldmine,
	name: 'Gold Mine',
	kind: 'resource',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	// workers go in one at a time (`entered`) and come out with a load
	resource: { id: 'gold', amount: 12500, slots: 1, entered: true }
}

export const tree: UnitTypeDef = {
	id: RTS.tree,
	name: 'Tree',
	kind: 'resource',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	fellable: true,
	// a worker chops a load in 4 seconds; 50 in all and the tree is gone
	resource: { id: 'lumber', amount: 50, slots: 1, gatherTime: 4 }
}

// ---- creeps

export const gnoll: UnitTypeDef = {
	id: RTS.gnoll,
	name: 'Gnoll Poacher',
	kind: 'unit',
	radius: 0.42,
	stats: { health: 300, attackDamage: 12, attackSpeed: 0.8, attackRange: 0.5, moveSpeed: 4 },
	sight: 8,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 5 }],
	level: 1,
	bounty: [8, 12],
	xp: 40
}

export const brute: UnitTypeDef = {
	...gnoll,
	id: RTS.brute,
	name: 'Gnoll Brute',
	radius: 0.5,
	stats: { health: 600, attackDamage: 20, attackSpeed: 0.7, attackRange: 0.6, armor: 10, moveSpeed: 3.8 },
	level: 3,
	bounty: [18, 24],
	xp: 80,
	drops: [{ item: 'rtsHealingSalve', chance: 1 }]
}

export const ogre: UnitTypeDef = {
	id: RTS.ogre,
	name: 'Ogre Lord',
	kind: 'unit',
	radius: 0.75,
	stats: { health: 1400, healthRegen: 1, attackDamage: 45, attackSpeed: 0.5, attackRange: 0.7, armor: 20, moveSpeed: 3.6 },
	sight: 9,
	attacks: [{ damagePoint: 0.55, acquisitionRange: 5 }],
	level: 5,
	bounty: [45, 60],
	xp: 200,
	drops: [{ item: 'rtsClaws', chance: 1 }]
}

export const rtsUnits: UnitTypeDef[] = [
	peasant,
	footman,
	rifleman,
	paladin,
	townhall,
	keep,
	farm,
	barracks,
	blacksmith,
	tower,
	altar,
	shop,
	goldmine,
	tree,
	gnoll,
	brute,
	ogre
]

// ---- upgrades

export const rtsUpgrades: UpgradeDef[] = [
	{
		id: 'rtsSwords',
		name: 'Forged Swords',
		description: '+4 damage for footmen, each level',
		cost: { gold: 100, lumber: 50 },
		researchTime: 8,
		maxLevel: 3,
		// the second and third levels ask for a keep
		requires: [[], [RTS.keep], [RTS.keep]],
		hotkey: 'W',
		effects: [{ units: [RTS.footman], stats: { attackDamage: 4 } }]
	},
	{
		id: 'rtsPlating',
		name: 'Iron Plating',
		description: '+10 armor for footmen and riflemen, each level',
		cost: { gold: 125, lumber: 75 },
		researchTime: 8,
		maxLevel: 2,
		hotkey: 'P',
		effects: [{ units: [RTS.footman, RTS.rifleman], stats: { armor: 10 } }]
	}
]

// ---- the hero's spells

export const rtsBuffs: BuffDef[] = [
	{ id: 'rtsStunned', name: 'Stunned', description: 'Cannot do anything', harmful: true, stun: true },
	{ id: 'rtsBulwark', name: 'Bulwark Aura', description: 'More armor, near the paladin', stats: { armor: [10, 20, 30] } }
]

export const rtsAbilities: AbilityDef[] = [
	{
		id: 'rtsHolyLight',
		name: 'Holy Light',
		description: 'Heals an ally for 200, 350 or 500',
		hotkey: 'Q',
		target: 'unit',
		targets: { allies: true, self: false },
		manaCost: 65,
		cooldown: 5,
		range: 8,
		castTime: 0.4,
		effects: [{ type: 'heal', amount: [200, 350, 500] }]
	},
	{
		id: 'rtsThunderClap',
		name: 'Thunder Clap',
		description: 'Slams the ground: 60, 110 or 160 damage to enemies around, and they are stunned a second',
		hotkey: 'W',
		target: 'none',
		manaCost: 75,
		cooldown: 8,
		castTime: 0.4,
		effects: [
			{ type: 'damage', amount: [60, 110, 160], radius: 3.5 },
			{ type: 'buff', buff: 'rtsStunned', duration: 1, radius: 3.5 }
		]
	},
	{
		id: 'rtsBulwarkAura',
		name: 'Bulwark Aura',
		description: 'Allies near the paladin have 10, 20 or 30 more armor',
		target: 'passive',
		effects: [{ type: 'aura', buff: 'rtsBulwark', radius: 9 }]
	},
	// what the items use
	{
		id: 'rtsDrinkSalve',
		name: 'Healing Salve',
		description: 'Heals 400 at once',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'heal', amount: 400, on: 'caster' }]
	}
]

// ---- what the shop sells

export const rtsItems: ItemDef[] = [
	{ id: 'rtsHealingSalve', name: 'Healing Salve', description: 'Heals 400 at once', cost: { gold: 100 }, charges: 2, ability: 'rtsDrinkSalve' },
	{ id: 'rtsClaws', name: 'Claws of Attack', description: '+12 damage', cost: { gold: 300 }, bonus: { stats: { attackDamage: 12 } } },
	{ id: 'rtsRingOfProtection', name: 'Ring of Protection', description: '+15 armor', cost: { gold: 250 }, bonus: { stats: { armor: 15 } } },
	{
		id: 'rtsGlovesOfHaste',
		name: 'Gloves of Haste',
		description: 'Attacks 20% faster',
		cost: { gold: 200 },
		bonus: { percent: { attackSpeed: 0.2 } }
	}
]
