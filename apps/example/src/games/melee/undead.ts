import type { AbilityDef, BuffDef, UnitTypeDef, UpgradeDef } from '@v12-engine/engine'
import { HOLLOW_HEROES } from './heroes'
import { catalogue } from './items'

/*
 * The Restless: melee's second race (features-plan C4), on the KayKit skeletons (minion, rogue, warrior) and their
 * axe, blade, crossbow, shield and staff. Everything here is of the race `undead`: only its players make it
 */

const RACE = 'undead'

// ---- units

export const acolyte: UnitTypeDef = {
	id: 'acolyte',
	race: RACE,
	name: 'Acolyte',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 220, attackDamage: 8, attackSpeed: 0.6, attackRange: 0.4, moveSpeed: 4.05 },
	sight: 8,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 0, targets: ['unit', 'building'] }],
	cost: { gold: 75 },
	supply: 1,
	buildTime: 10,
	// gold, and only at a cursed mine: round it, handed in on the spot (`undeadHooks`)
	harvester: { capacity: 10, gatherTime: 2, ids: ['gold'] },
	builds: ['gravehold', 'cursedMine', 'boneSpire', 'crypt', 'graveyard', 'darkAltar', 'slaughterhouse', 'temple', 'spiritTower', 'tomb'],
	hotkey: 'C',
	threat: 1
}

export const ghoul: UnitTypeDef = {
	id: 'ghoul',
	race: RACE,
	name: 'Ghoul',
	kind: 'unit',
	radius: 0.4,
	// fast and cheap, in numbers
	stats: { health: 340, attackDamage: 13, attackSpeed: 1.4, attackRange: 0.5, armor: 0, moveSpeed: 4.6 },
	sight: 10,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 8 }],
	// the Restless' lumber: a ghoul carries twice what a peasant does
	harvester: { capacity: 20, gatherTime: 1.5, ids: ['lumber'] },
	// to the computer player, both at once: it chops, and it fights (what the kit would infer too; said, so that a
	// change to the kit's rules never makes it one or the other)
	ai: { role: ['gatherer', 'soldier'] },
	cost: { gold: 120 },
	supply: 2,
	buildTime: 13,
	hotkey: 'G'
}

export const cryptCrawler: UnitTypeDef = {
	id: 'cryptCrawler',
	race: RACE,
	name: 'Crypt Crawler',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 550, attackDamage: 26, attackSpeed: 0.5, attackRange: 5.5, armor: 5, moveSpeed: 3.8 },
	sight: 11,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 8, projectileSpeed: 20, targets: ['ground', 'air'] }],
	abilities: ['web'],
	cost: { gold: 215, lumber: 40 },
	supply: 3,
	buildTime: 20,
	requires: ['graveyard'],
	hotkey: 'F'
}

export const abomination: UnitTypeDef = {
	id: 'abomination',
	race: RACE,
	name: 'Abomination',
	kind: 'unit',
	radius: 0.65,
	stats: { health: 1080, healthRegen: 1, attackDamage: 34, attackSpeed: 0.55, attackRange: 0.6, armor: 20, moveSpeed: 3.6 },
	sight: 10,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 8 }],
	cost: { gold: 240, lumber: 70 },
	supply: 4,
	buildTime: 30,
	requires: ['hallOfBones'],
	hotkey: 'A'
}

export const necromancer: UnitTypeDef = {
	id: 'necromancer',
	race: RACE,
	name: 'Necromancer',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 280, mana: 200, manaRegen: 0.7, attackDamage: 11, attackSpeed: 0.6, attackRange: 6, moveSpeed: 4.05 },
	initialMana: 75,
	sight: 10,
	attacks: [{ damageType: 'magic', damagePoint: 0.4, acquisitionRange: 7, projectileSpeed: 16, targets: ['ground', 'air'] }],
	abilities: ['raiseDead', 'unholyFrenzy', 'cripple'],
	cost: { gold: 145, lumber: 10 },
	supply: 2,
	buildTime: 18,
	requires: ['hallOfBones'],
	hotkey: 'N'
}

export const gargoyle: UnitTypeDef = {
	id: 'gargoyle',
	race: RACE,
	name: 'Gargoyle',
	kind: 'unit',
	radius: 0.55,
	flying: true,
	stats: { health: 450, attackDamage: 30, attackSpeed: 0.6, attackRange: 3.5, armor: 15, magicResist: 15, moveSpeed: 5 },
	sight: 12,
	turnRate: 6,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8, projectileSpeed: 16, targets: ['ground', 'air'] }],
	cost: { gold: 185, lumber: 30 },
	supply: 2,
	buildTime: 25,
	requires: ['hallOfBones', 'graveyard'],
	hotkey: 'R'
}

// ---- buildings

// gold is handed in at the cursed mine: a hall takes the lumber
const HALL: Pick<UnitTypeDef, 'kind' | 'radius' | 'footprint' | 'sight' | 'supplyGiven' | 'trains' | 'dropOff' | 'buildsItself'> = {
	kind: 'building',
	radius: 2,
	footprint: { w: 4, d: 4 },
	sight: 12,
	supplyGiven: 12,
	trains: ['acolyte'],
	dropOff: ['lumber'],
	buildsItself: true
}

export const gravehold: UnitTypeDef = {
	...HALL,
	id: 'gravehold',
	race: RACE,
	name: 'Gravehold',
	trains: ['acolyte'],
	stats: { health: 2100, armor: 40, magicResist: 40 },
	cost: { gold: 385, lumber: 185 },
	buildTime: 45,
	upgradesTo: 'hallOfBones',
	hotkey: 'N'
}

export const hallOfBones: UnitTypeDef = {
	...HALL,
	id: 'hallOfBones',
	race: RACE,
	name: 'Hall of Bones',
	trains: ['acolyte'],
	stats: { health: 2850, armor: 40, magicResist: 40 },
	cost: { gold: 320, lumber: 210 },
	buildTime: 50,
	provides: ['gravehold'],
	upgradesTo: 'duskCitadel',
	hotkey: 'U'
}

export const duskCitadel: UnitTypeDef = {
	...HALL,
	id: 'duskCitadel',
	race: RACE,
	name: 'Dusk Citadel',
	trains: ['acolyte'],
	stats: { health: 3600, armor: 40, magicResist: 40 },
	cost: { gold: 360, lumber: 210 },
	buildTime: 60,
	provides: ['gravehold', 'hallOfBones'],
	hotkey: 'U'
}

export const cursedMine: UnitTypeDef = {
	id: 'cursedMine',
	race: RACE,
	buildsItself: true,
	name: 'Cursed Mine',
	kind: 'building',
	radius: 2,
	// over a gold mine, its very ground: the mine is the Restless', its acolytes gather round it
	footprint: { w: 4, d: 4 },
	builtOn: 'gold',
	dropOff: ['gold'],
	gatherers: 5,
	stats: { health: 800, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 255, lumber: 120 },
	buildTime: 30,
	hotkey: 'H'
}

export const boneSpire: UnitTypeDef = {
	id: 'boneSpire',
	race: RACE,
	buildsItself: true,
	name: 'Bone Spire',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 650, armor: 40, magicResist: 40 },
	sight: 8,
	cost: { gold: 150 },
	buildTime: 15,
	// more food than a farm, for more gold and no lumber
	supplyGiven: 8,
	hotkey: 'Z'
}

export const crypt: UnitTypeDef = {
	id: 'crypt',
	race: RACE,
	buildsItself: true,
	name: 'Crypt',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1300, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 200, lumber: 50 },
	buildTime: 25,
	trains: ['ghoul', 'cryptCrawler'],
	hotkey: 'C'
}

export const graveyard: UnitTypeDef = {
	id: 'graveyard',
	race: RACE,
	buildsItself: true,
	name: 'Graveyard',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1200, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 215 },
	buildTime: 25,
	requires: ['crypt'],
	// where lumber is brought, and where the dead are made stronger
	dropOff: ['lumber'],
	researches: ['unholyStrength', 'creatureAttack', 'unholyArmor'],
	hotkey: 'G'
}

export const darkAltar: UnitTypeDef = {
	id: 'darkAltar',
	race: RACE,
	buildsItself: true,
	name: 'Dark Altar',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1350, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 180, lumber: 50 },
	buildTime: 30,
	// the Restless' heroes (`heroes.ts`)
	trains: HOLLOW_HEROES,
	revives: true,
	hotkey: 'A'
}

export const slaughterhouse: UnitTypeDef = {
	id: 'slaughterhouse',
	race: RACE,
	buildsItself: true,
	name: 'Slaughterhouse',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1200, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 140, lumber: 135 },
	buildTime: 30,
	requires: ['hallOfBones', 'graveyard'],
	trains: ['abomination', 'gargoyle'],
	hotkey: 'S'
}

export const temple: UnitTypeDef = {
	id: 'temple',
	race: RACE,
	buildsItself: true,
	name: 'Temple of Shades',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1250, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 155, lumber: 140 },
	buildTime: 30,
	requires: ['hallOfBones'],
	trains: ['necromancer'],
	hotkey: 'T'
}

export const spiritTower: UnitTypeDef = {
	id: 'spiritTower',
	race: RACE,
	buildsItself: true,
	name: 'Spirit Tower',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 1300, attackDamage: 55, attackSpeed: 0.9, attackRange: 8, armor: 40, magicResist: 40 },
	sight: 12,
	attacks: [{ damageType: 'magic', damagePoint: 0.3, acquisitionRange: 8, projectileSpeed: 22, targets: ['ground', 'air'] }],
	cost: { gold: 145, lumber: 40 },
	buildTime: 20,
	requires: ['crypt'],
	hotkey: 'W'
}

export const tomb: UnitTypeDef = {
	id: 'tomb',
	race: RACE,
	buildsItself: true,
	name: 'Reliquary',
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1300, armor: 40, magicResist: 40 },
	sight: 9,
	cost: { gold: 130, lumber: 30 },
	buildTime: 22,
	requires: ['hallOfBones'],
	sells: catalogue,
	hotkey: 'O'
}

export const undeadUnits: UnitTypeDef[] = [
	acolyte,
	ghoul,
	cryptCrawler,
	abomination,
	necromancer,
	gargoyle,
	gravehold,
	hallOfBones,
	duskCitadel,
	cursedMine,
	boneSpire,
	crypt,
	graveyard,
	darkAltar,
	slaughterhouse,
	temple,
	spiritTower,
	tomb
]

// ---- research

/** The second level asks for the Hall of Bones, the third for the Dusk Citadel */
const LEVELS = [[], ['hallOfBones'], ['duskCitadel']]

export const undeadUpgrades: UpgradeDef[] = [
	{
		id: 'unholyStrength',
		race: RACE,
		requires: LEVELS,
		name: 'Unholy Strength',
		description: '+2 damage for ghouls and abominations',
		cost: { gold: 100, lumber: 50 },
		researchTime: 20,
		maxLevel: 3,
		hotkey: 'S',
		effects: [{ units: ['ghoul', 'abomination'], stats: { attackDamage: 2 } }]
	},
	{
		id: 'creatureAttack',
		race: RACE,
		requires: LEVELS,
		name: 'Creature Attack',
		description: '+3 damage for crypt crawlers and gargoyles',
		cost: { gold: 120, lumber: 50 },
		researchTime: 20,
		maxLevel: 3,
		hotkey: 'C',
		effects: [{ units: ['cryptCrawler', 'gargoyle'], stats: { attackDamage: 3 } }]
	},
	{
		id: 'unholyArmor',
		race: RACE,
		requires: LEVELS,
		name: 'Unholy Armor',
		description: '+12 armor for ghouls, abominations and crypt crawlers',
		cost: { gold: 125, lumber: 75 },
		researchTime: 25,
		maxLevel: 3,
		hotkey: 'A',
		effects: [{ units: ['ghoul', 'abomination', 'cryptCrawler'], stats: { armor: 12 } }]
	}
]

// ---- what they do

export const undeadBuffs: BuffDef[] = [
	{
		id: 'unholyFrenzy',
		name: 'Unholy Frenzy',
		description: 'Attacks 50% faster, and loses 4 health a second',
		duration: 20,
		percent: { attackSpeed: 0.5 },
		stats: { healthRegen: -4 }
	},
	{
		id: 'crippled',
		name: 'Cripple',
		description: 'Moves 50% and attacks 35% slower, and hits 25% softer',
		duration: 20,
		harmful: true,
		percent: { moveSpeed: -0.5, attackSpeed: -0.35, attackDamage: -0.25 }
	},
	{
		id: 'webbed',
		name: 'Web',
		description: 'Pulled down and stuck: cannot move, and can be hit from the ground',
		harmful: true,
		root: true,
		grounds: true
	}
]

export const undeadAbilities: AbilityDef[] = [
	// ---- the rest
	{
		id: 'unholyFrenzy',
		name: 'Unholy Frenzy',
		description: 'A friendly unit attacks 50% faster for 20 seconds, and loses 4 health a second',
		hotkey: 'U',
		target: 'unit',
		targets: { allies: true, self: false },
		manaCost: 50,
		cooldown: 2,
		range: 7,
		castTime: 0.3,
		effects: [{ type: 'buff', buff: 'unholyFrenzy' }]
	},
	{
		id: 'cripple',
		name: 'Cripple',
		description: 'An enemy moves 50% and attacks 35% slower, and hits 25% softer, for 20 seconds',
		hotkey: 'C',
		target: 'unit',
		targets: { enemies: true },
		manaCost: 125,
		cooldown: 8,
		range: 7,
		castTime: 0.3,
		effects: [{ type: 'buff', buff: 'crippled' }]
	},
	{
		id: 'web',
		name: 'Web',
		description: 'Pulls a flying enemy down and holds it for 4 seconds, where the ground can hit it',
		hotkey: 'W',
		target: 'unit',
		targets: { enemies: true, layers: ['air'] },
		cooldown: 12,
		range: 6,
		castTime: 0.2,
		effects: [{ type: 'buff', buff: 'webbed', duration: 4 }]
	}
]
