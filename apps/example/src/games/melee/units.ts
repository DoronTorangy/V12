import { rubbleType, type UnitTypeDef, type UpgradeDef } from '@v12-engine/engine'
import { catalogue } from './items'
import { heroes, HOLLOW_HEROES, KINGDOM_HEROES } from './heroes'
import { undeadUnits, undeadUpgrades } from './undead'

export const peasant: UnitTypeDef = {
	id: 'peasant',
	race: 'human',
	name: 'Peasant',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 250, attackDamage: 8, attackSpeed: 0.6, attackRange: 0.4, moveSpeed: 4.05 },
	sight: 8,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 0, targets: ['unit', 'building'] }],
	cost: { gold: 75 },
	supply: 1,
	buildTime: 10,
	harvester: { capacity: 10, gatherTime: 1.5 },
	builds: ['townhall', 'farm', 'barracks', 'altar', 'lumbermill', 'tower', 'blacksmith', 'alchemist', 'armory', 'aviary', 'stoneWall', 'stoneGate'],
	hotkey: 'P',
	threat: 1
}

export const footman: UnitTypeDef = {
	id: 'footman',
	race: 'human',
	name: 'Footman',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 480, attackDamage: 12, attackSpeed: 1.25, attackRange: 0.5, armor: 10, moveSpeed: 4.05 },
	sight: 10,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }],
	cost: { gold: 135 },
	supply: 2,
	buildTime: 14,
	abilities: ['defend'],
	hotkey: 'F'
}

export const rifleman: UnitTypeDef = {
	id: 'rifleman',
	race: 'human',
	name: 'Rifleman',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 300, attackDamage: 23, attackSpeed: 0.667, attackRange: 6.9, moveSpeed: 4.05 },
	sight: 11,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 9, projectileSpeed: 22, targets: ['ground', 'air'] }],
	cost: { gold: 205, lumber: 30 },
	supply: 3,
	buildTime: 18,
	requires: ['blacksmith'],
	hotkey: 'R'
}

export const catapult: UnitTypeDef = {
	id: 'catapult',
	race: 'human',
	name: 'Catapult',
	kind: 'unit',
	radius: 0.7,
	stats: { health: 900, attackDamage: 60, attackSpeed: 0.28, attackRange: 13, armor: 15, armorPenetration: 0.4, moveSpeed: 2.6 },
	sight: 10,
	turnRate: 2.5,
	attacks: [
		{
			damagePoint: 0.6,
			acquisitionRange: 11,
			projectileSpeed: 11,
			splash: 2.2,
			ground: true,
			fells: true
		}
	],
	cost: { gold: 220, lumber: 120 },
	supply: 4,
	buildTime: 30,
	requires: ['blacksmith', 'lumbermill'],
	hotkey: 'C'
}

export const gryphon: UnitTypeDef = {
	id: 'gryphon',
	race: 'human',
	name: 'Gryphon Rider',
	kind: 'unit',
	radius: 0.6,
	flying: true,
	stats: { health: 700, attackDamage: 45, attackSpeed: 0.5, attackRange: 4.5, armor: 10, magicResist: 20, moveSpeed: 5 },
	sight: 12,
	turnRate: 6,
	attacks: [{ damageType: 'magic', damagePoint: 0.5, acquisitionRange: 8, projectileSpeed: 14, targets: ['ground', 'air'] }],
	cost: { gold: 280, lumber: 70 },
	supply: 4,
	buildTime: 35,
	hotkey: 'G'
}

export const priest: UnitTypeDef = {
	id: 'priest',
	race: 'human',
	name: 'Priest',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 290, mana: 200, manaRegen: 0.7, attackDamage: 10, attackSpeed: 0.6, attackRange: 6, moveSpeed: 4.05 },
	initialMana: 75,
	sight: 10,
	attacks: [{ damageType: 'magic', damagePoint: 0.4, acquisitionRange: 7, projectileSpeed: 16, targets: ['ground', 'air'] }],
	abilities: ['heal', 'innerFire', 'raiseDead', 'dispelMagic'],
	cost: { gold: 145, lumber: 10 },
	supply: 2,
	buildTime: 18,
	requires: ['keep'],
	hotkey: 'T'
}

export const sorceress: UnitTypeDef = {
	id: 'sorceress',
	race: 'human',
	name: 'Sorceress',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 325, mana: 200, manaRegen: 0.7, attackDamage: 12, attackSpeed: 0.6, attackRange: 6, moveSpeed: 4.05 },
	initialMana: 75,
	sight: 10,
	attacks: [{ damageType: 'magic', damagePoint: 0.4, acquisitionRange: 7, projectileSpeed: 16, targets: ['ground', 'air'] }],
	abilities: ['slow', 'arcaneBlast', 'manaShield', 'mirrorImage'],
	cost: { gold: 165, lumber: 20 },
	supply: 2,
	buildTime: 20,
	requires: ['keep'],
	hotkey: 'S'
}

export const altar: UnitTypeDef = {
	id: 'altar',
	race: 'human',
	name: 'Hero Altar',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1350, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 180, lumber: 50 },
	buildTime: 30,
	// the Kingdom's heroes (`heroes.ts`)
	trains: KINGDOM_HEROES,
	revives: true,
	hotkey: 'L'
}

/** Put down by a hero from the Sentry Ward item: sees around it for a minute, and enemies only see it being put down */
export const ward: UnitTypeDef = {
	id: 'ward',
	name: 'Sentry Ward',
	kind: 'unit',
	radius: 0.3,
	stats: { health: 3 },
	sight: 12,
	sightNight: 12,
	lifetime: 60,
	invisible: { after: 2 },
	uses: 3,
	bounty: [15, 15],
	xp: 15
}

/** Raised from a corpse by a priest's Raise Dead: weak, and gone after a while */
export const skeleton: UnitTypeDef = {
	id: 'skeleton',
	name: 'Skeleton Warrior',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 180, attackDamage: 9, attackSpeed: 0.75, attackRange: 1, moveSpeed: 3.5, armor: 5 },
	sight: 8,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }],
	// bones leave no corpse to raise again
	corpse: false,
	abilities: ['burrow'],
	xp: 10
}

// ---- creeps

export const gnoll: UnitTypeDef = {
	id: 'gnoll',
	name: 'Gnoll',
	kind: 'unit',
	radius: 0.42,
	stats: { health: 400, attackDamage: 16, attackSpeed: 0.7, attackRange: 0.5, moveSpeed: 4 },
	sight: 8,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 5 }],
	level: 1,
	bounty: [8, 12],
	xp: 25
}

export const troll: UnitTypeDef = {
	id: 'troll',
	name: 'Forest Troll',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 500, attackDamage: 25, attackSpeed: 0.6, attackRange: 6, armor: 10, magicResist: 10, moveSpeed: 4 },
	sight: 9,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 5, projectileSpeed: 18, targets: ['ground', 'air'] }],
	level: 2,
	bounty: [14, 20],
	xp: 40,
	drops: [{ item: 'healingDraught', chance: 0.25 }]
}

export const ogre: UnitTypeDef = {
	id: 'ogre',
	name: 'Ogre Lord',
	kind: 'unit',
	radius: 0.75,
	stats: {
		health: 1800,
		healthRegen: 1,
		magicResist: 20,
		tenacity: 0.3,
		mana: 200,
		manaRegen: 0.8,
		attackDamage: 60,
		attackSpeed: 0.5,
		attackRange: 0.7,
		armor: 20,
		moveSpeed: 3.6
	},
	sight: 9,
	attacks: [{ damagePoint: 0.55, acquisitionRange: 5 }],
	abilities: ['clap'],
	level: 5,
	bounty: [45, 60],
	xp: 115,
	threat: 3,
	// what it leaves behind, and now and then a relic of the default items: found, never sold
	drops: [
		{ item: 'ironSword', chance: 0.5 },
		{ item: 'paddedCoat', chance: 0.5 },
		{ item: 'manaDraught', chance: 0.5 },
		{ item: 'emberIdol', chance: 0.05 },
		{ item: 'ringOfTheOldKing', chance: 0.05 },
		{ item: 'wolfhideCharm', chance: 0.05 }
	]
}

export const creeps = [gnoll, troll, ogre]

export const townhall: UnitTypeDef = {
	id: 'townhall',
	race: 'human',
	name: 'Town Hall',
	kind: 'building',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 2250, armor: 40, magicResist: 40 },
	sight: 12,
	cost: { gold: 385, lumber: 205 },
	buildTime: 45,
	supplyGiven: 12,
	trains: ['peasant'],
	dropOff: true,
	upgradesTo: 'keep',
	hotkey: 'H'
}

export const keep: UnitTypeDef = {
	id: 'keep',
	race: 'human',
	name: 'Keep',
	kind: 'building',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 3000, armor: 40, magicResist: 40 },
	sight: 12,
	cost: { gold: 320, lumber: 210 },
	buildTime: 50,
	supplyGiven: 12,
	trains: ['peasant'],
	dropOff: true,
	provides: ['townhall'],
	upgradesTo: 'castle',
	hotkey: 'U'
}

export const castle: UnitTypeDef = {
	id: 'castle',
	race: 'human',
	name: 'Castle',
	kind: 'building',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 3750, armor: 40, magicResist: 40 },
	sight: 12,
	cost: { gold: 360, lumber: 210 },
	buildTime: 60,
	supplyGiven: 12,
	trains: ['peasant'],
	dropOff: true,
	provides: ['townhall', 'keep'],
	hotkey: 'U'
}

export const farm: UnitTypeDef = {
	id: 'farm',
	race: 'human',
	name: 'Farm',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 750, armor: 40, magicResist: 40, attackSpeed: 0.8, attackRange: 7 },
	sight: 6,
	cost: { gold: 80, lumber: 20 },
	buildTime: 12,
	supplyGiven: 6,
	hotkey: 'F',
	// up to four peasants take cover in it, and shoot out of it: it attacks only with them inside, as an orc burrow does
	transport: { capacity: 4, takes: (def) => def.id === 'peasant', armed: 9 },
	attacks: [{ damagePoint: 0.3, acquisitionRange: 7, projectileSpeed: 24, targets: ['ground', 'air'] }]
}

export const barracks: UnitTypeDef = {
	id: 'barracks',
	race: 'human',
	name: 'Barracks',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 2250, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 160, lumber: 60 },
	buildTime: 25,
	trains: ['footman', 'rifleman', 'priest', 'sorceress', 'catapult'],
	hotkey: 'B'
}

export const tower: UnitTypeDef = {
	id: 'tower',
	race: 'human',
	name: 'Guard Tower',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 1500, attackDamage: 60, attackSpeed: 0.83, attackRange: 8, armor: 40, magicResist: 40 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 8, projectileSpeed: 24, targets: ['ground', 'air'] }],
	cost: { gold: 110, lumber: 50 },
	buildTime: 20,
	requires: ['barracks'],
	hotkey: 'T'
}

/**
 * A piece of stone wall: a cell of it, laid in a line by a drag (`wallsPack`), each piece joined with those beside it
 * and drawn by the shape that makes (its look: `stoneWallLooks`)
 */
export const stoneWall: UnitTypeDef = {
	id: 'stoneWall',
	race: 'human',
	name: 'Stone Wall',
	kind: 'building',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 400, armor: 40, magicResist: 40 },
	sight: 2,
	cost: { gold: 5, lumber: 10 },
	buildTime: 4,
	requires: ['barracks'],
	wall: { family: 'stone' },
	// nobody picks a fight with a wall on their own
	ignored: true,
	hotkey: 'W'
}

/**
 * A gate of stone wall: a gatehouse of 3 by 3 in a line of the wall, joined and turned along it, that its owner opens
 * and shuts for everyone (`wallsPack`' `wallGateCommand`): open, whoever walks goes through. A cell's gap would let
 * nobody by
 */
export const stoneGate: UnitTypeDef = {
	id: 'stoneGate',
	race: 'human',
	name: 'Stone Gate',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 600, armor: 40, magicResist: 40 },
	sight: 2,
	cost: { gold: 20, lumber: 30 },
	buildTime: 6,
	requires: ['barracks'],
	wall: { family: 'stone', gate: true },
	ignored: true,
	hotkey: 'Q'
}

export const blacksmith: UnitTypeDef = {
	id: 'blacksmith',
	race: 'human',
	name: 'Blacksmith',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1800, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 140, lumber: 60 },
	buildTime: 25,
	requires: ['barracks'],
	researches: ['swords', 'gunpowder', 'plating'],
	hotkey: 'S'
}

export const alchemist: UnitTypeDef = {
	id: 'alchemist',
	race: 'human',
	name: 'Alchemist',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1350, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 130, lumber: 30 },
	buildTime: 22,
	requires: ['keep'],
	sells: catalogue,
	hotkey: 'A'
}

/**
 * A transport ship: it sails the deep water alone (`naval`), and carries up to eight of its side across (`transport`):
 * they board it from the shore, and it lets them out on the land it comes to. Of no race: a goblin shipyard hires it out
 */
export const transportShip: UnitTypeDef = {
	id: 'transportShip',
	name: 'Transport Ship',
	kind: 'unit',
	radius: 1,
	naval: true,
	transport: { capacity: 8 },
	stats: { health: 600, armor: 20, moveSpeed: 5 },
	sight: 9,
	cost: { gold: 170, lumber: 50 },
	supply: 2,
	hotkey: 'T'
}

/**
 * A goblin shipyard: neutral and indestructible, by the water, hiring out transport ships to whoever has
 * someone by it (`hires`): each comes out onto the deep water nearest it
 */
export const goblinShipyard: UnitTypeDef = {
	id: 'goblinShipyard',
	name: 'Goblin Shipyard',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1300, armor: 40, magicResist: 40 },
	sight: 9,
	invulnerable: true,
	hires: ['transportShip']
}

export const armory: UnitTypeDef = {
	id: 'armory',
	race: 'human',
	name: 'Armory',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1350, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 150, lumber: 40 },
	buildTime: 25,
	requires: ['blacksmith'],
	sells: catalogue,
	hotkey: 'R'
}

export const aviary: UnitTypeDef = {
	id: 'aviary',
	race: 'human',
	name: 'Aviary',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1800, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 140, lumber: 150 },
	buildTime: 35,
	requires: ['keep', 'lumbermill'],
	trains: ['gryphon'],
	hotkey: 'G'
}

export const lumbermill: UnitTypeDef = {
	id: 'lumbermill',
	race: 'human',
	name: 'Lumber Mill',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1350, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 120 },
	buildTime: 20,
	dropOff: ['lumber'],
	hotkey: 'M'
}

export const tree: UnitTypeDef = {
	id: 'tree',
	name: 'Tree',
	kind: 'resource',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	fellable: true,
	resource: { id: 'lumber', amount: 50, slots: 1, gatherTime: 8 }
}

export const goldmine: UnitTypeDef = {
	id: 'goldmine',
	name: 'Gold Mine',
	kind: 'resource',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	resource: { id: 'gold', amount: 12500, slots: 1, entered: true }
}

/**
 * A tavern: neutral, and it cannot be destroyed. It hires out every hero, of either side, to whoever has someone of
 * theirs by it (`hires`, the `hire` command): each once, and no more heroes than a player may have
 */
export const tavern: UnitTypeDef = {
	id: 'tavern',
	name: 'Tavern',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1500, armor: 40, magicResist: 40 },
	sight: 9,
	invulnerable: true,
	hires: [...KINGDOM_HEROES, ...HOLLOW_HEROES]
}

/**
 * The ruins a fallen building leaves where it stood, by its size (`remainsPack`): they block the way until workers clear
 * them, gathering their timber as lumber
 */
export const ruins = [2, 3, 4].map((size) =>
	rubbleType({ id: `ruins${size}`, name: 'Ruins', footprint: { w: size, d: size }, kind: 'lumber', amount: size * 25 })
)

/** Something to try abilities on. It stands where it is put, cannot die, and is whole again a moment after it was last hit */
export const dummy: UnitTypeDef = {
	id: 'dummy',
	name: 'Training Dummy',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 3000, moveSpeed: 3 },
	sight: 2,
	undying: true,
	recovers: 3,
	ignored: true,
	threat: 0
}

export const units = [
	peasant,
	footman,
	rifleman,
	priest,
	sorceress,
	catapult,
	gryphon,
	...heroes,
	dummy,
	ward,
	skeleton,
	altar,
	townhall,
	keep,
	castle,
	farm,
	barracks,
	tower,
	stoneWall,
	stoneGate,
	goblinShipyard,
	transportShip,
	blacksmith,
	alchemist,
	armory,
	aviary,
	tavern,
	...ruins,
	goldmine,
	tree,
	lumbermill,
	...undeadUnits,
	...creeps
]

export const upgrades: UpgradeDef[] = [
	{
		id: 'swords',
		race: 'human',
		// the second level asks for a keep, the third for a castle
		requires: [[], ['keep'], ['castle']],
		name: 'Forged Swords',
		description: '+2 damage for footmen and peasants',
		cost: { gold: 100, lumber: 50 },
		researchTime: 20,
		maxLevel: 3,
		hotkey: 'W',
		effects: [{ units: ['footman', 'peasant'], stats: { attackDamage: 2 } }]
	},
	{
		id: 'gunpowder',
		race: 'human',
		// the second level asks for a keep, the third for a castle
		requires: [[], ['keep'], ['castle']],
		name: 'Black Gunpowder',
		description: '+3 damage for riflemen and guard towers',
		cost: { gold: 120, lumber: 50 },
		researchTime: 20,
		maxLevel: 3,
		hotkey: 'G',
		effects: [{ units: ['rifleman', 'tower'], stats: { attackDamage: 3 } }]
	},
	{
		id: 'plating',
		race: 'human',
		// the second level asks for a keep, the third for a castle
		requires: [[], ['keep'], ['castle']],
		name: 'Iron Plating',
		description: '+12 armor for footmen and riflemen',
		cost: { gold: 125, lumber: 75 },
		researchTime: 25,
		maxLevel: 3,
		hotkey: 'P',
		effects: [{ units: ['footman', 'rifleman'], stats: { armor: 12 } }]
	},
	...undeadUpgrades
]
