import type { EffectFields } from '@v12-engine/engine'
import {
	type AbilityDef,
	type BuffDef,
	defaultItemTags,
	defineEffect,
	effectAmount,
	type EffectType,
	type ItemDef,
	type TagDef,
	type UnitTypeDef
} from '@v12-engine/engine'
import { UNIT } from './ids'

// the game's own effects, each with the fields it reads (`EffectTypes`)
declare module '@v12-engine/engine' {
	interface EffectTypes {
		'campaign.judgement': Pick<EffectFields, 'amount' | 'scaling'>
	}
}

/*
 * What there is: the player's workers, soldiers and buildings, the hero, the Red Hand, the creeps of the woods, and
 * what the maps are dressed with. Each is data (`UnitTypeDef`): what the editor's Data panel changes of it is kept in
 * `data.json` (`editable`, in index.ts), and the look of each is the view's (`view/index.ts`)
 */

// ---- the player's

/** Digs gold at a mine and carries it home, and puts up the buildings */
export const peasant: UnitTypeDef = {
	id: UNIT.peasant,
	name: 'Peasant',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 220, attackDamage: 6, attackSpeed: 0.6, attackRange: 0.4, moveSpeed: 4 },
	sight: 8,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 0 }],
	cost: { gold: 60 },
	buildTime: 8,
	harvester: { capacity: 10, gatherTime: 1.5 },
	builds: [UNIT.farm, UNIT.barracks, UNIT.tower, UNIT.wall],
	hotkey: 'P'
}

/** Sword and shield: the line that holds */
export const footman: UnitTypeDef = {
	id: UNIT.footman,
	name: 'Footman',
	kind: 'unit',
	radius: 0.45,
	stats: { health: 420, attackDamage: 14, attackSpeed: 1.1, attackRange: 0.5, armor: 12, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }],
	cost: { gold: 90 },
	buildTime: 12,
	hotkey: 'F'
}

/** Shoots over the line, and falls fast when reached */
export const archer: UnitTypeDef = {
	id: UNIT.archer,
	name: 'Archer',
	kind: 'unit',
	radius: 0.42,
	stats: { health: 260, attackDamage: 18, attackSpeed: 1, attackRange: 7, moveSpeed: 4.2 },
	sight: 11,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 8, projectileSpeed: 26 }],
	cost: { gold: 110 },
	buildTime: 14,
	hotkey: 'A'
}

/**
 * The hero: Aldric, the map names him `hero`. He grows with every level (`hero.growth`), is a Vanguard and a Keeper
 * (`hero.callings`), learns three abilities with his skill points, carries six items, and goes from one mission to
 * the next with all of it (the campaign carries him: `carryOut`, `carryIn`)
 */
export const knight: UnitTypeDef = {
	id: UNIT.knight,
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	stats: {
		health: 650,
		healthRegen: 1,
		mana: 200,
		manaRegen: 1.5,
		attackDamage: 42,
		attackSpeed: 0.8,
		attackRange: 0.6,
		armor: 30,
		moveSpeed: 4.4
	},
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }],
	hero: {
		growth: { stats: { health: 80, mana: 30, attackDamage: 3, armor: 3 } },
		// what he is good at (the engine's callings, `defaultCallings`): in front, taking the blows; keeping his men up
		callings: { vanguard: 3, keeper: 2 },
		learns: ['holyLight', 'warCry', 'judgement'],
		// two of the engine's hero spells, on D and F (the set taken in `index.ts`, `defaultHeroSpellSet`): a shield, and
		// a way out of a stun
		spells: ['barrier', 'purify'],
		maxLevel: 10
	},
	inventory: 6,
	level: 1,
	hotkey: 'K'
}

const building = (def: Omit<UnitTypeDef, 'kind'>): UnitTypeDef => ({ kind: 'building', ...def })

/** The hall: it trains peasants, and takes the gold they bring. The mission is lost when it falls */
export const hall = building({
	id: UNIT.hall,
	name: 'Town Hall',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 2200, armor: 40 },
	sight: 12,
	trains: [UNIT.peasant],
	dropOff: true,
	hotkey: 'H'
})

/** A farm: it feeds the men, and is the first thing a raid burns */
export const farm = building({
	id: UNIT.farm,
	name: 'Farm',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 600, armor: 20 },
	sight: 6,
	cost: { gold: 80 },
	buildTime: 12,
	hotkey: 'F'
})

/** The barracks: footmen and archers */
export const barracks = building({
	id: UNIT.barracks,
	name: 'Barracks',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1600, armor: 30 },
	sight: 9,
	cost: { gold: 180 },
	buildTime: 25,
	trains: [UNIT.footman, UNIT.archer],
	hotkey: 'B'
})

/** A guard tower: it shoots what comes near */
export const tower = building({
	id: UNIT.tower,
	name: 'Guard Tower',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 1100, attackDamage: 40, attackSpeed: 0.9, attackRange: 9, armor: 40 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 9, projectileSpeed: 24 }],
	cost: { gold: 140 },
	buildTime: 20,
	hotkey: 'T'
})

/** A stretch of wall: nothing walks through it until it is down */
export const wall = building({
	id: UNIT.wall,
	name: 'Wall',
	radius: 1,
	footprint: { w: 2, d: 1 },
	stats: { health: 700, armor: 60 },
	sight: 2,
	cost: { gold: 25 },
	buildTime: 5,
	hotkey: 'W'
})

/** A trader on the road: sells to whoever comes by, and cannot be hurt */
export const trader = building({
	id: UNIT.trader,
	name: 'Trader',
	radius: 1.2,
	footprint: { w: 2, d: 2 },
	stats: { health: 1000 },
	invulnerable: true,
	sight: 8,
	sells: ['healingPotion', 'steelSword', 'swiftBoots']
})

// ---- the Red Hand's

const enemy = (def: Omit<UnitTypeDef, 'kind' | 'sight'> & Partial<Pick<UnitTypeDef, 'sight'>>): UnitTypeDef => ({ kind: 'unit', sight: 8, ...def })

/** The common raider: an axe and a shield */
export const raider = enemy({
	id: UNIT.raider,
	name: 'Raider',
	radius: 0.45,
	stats: { health: 380, attackDamage: 15, attackSpeed: 1, attackRange: 0.5, armor: 8, moveSpeed: 4 },
	attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }],
	level: 1,
	bounty: [6, 10],
	xp: 24
})

/** Throws fire from behind the raiders */
export const warlock = enemy({
	id: UNIT.warlock,
	name: 'Warlock',
	radius: 0.42,
	stats: { health: 240, attackDamage: 24, attackSpeed: 0.8, attackRange: 7, moveSpeed: 3.8 },
	attacks: [{ damagePoint: 0.5, acquisitionRange: 8, projectileSpeed: 18 }],
	level: 2,
	bounty: [10, 14],
	xp: 36
})

/** Twice a raider, slow, with a two-handed axe that hits all round where it comes down (`splash`: an `impact` event) */
export const brute = enemy({
	id: UNIT.brute,
	name: 'Brute',
	radius: 0.6,
	stats: { health: 900, attackDamage: 34, attackSpeed: 0.7, attackRange: 0.7, armor: 20, moveSpeed: 3.4 },
	attacks: [{ damagePoint: 0.5, acquisitionRange: 8, splash: 1.2 }],
	level: 4,
	bounty: [24, 30],
	xp: 90
})

/** Varga, who leads them: the last mission is won when he falls */
export const warlord = enemy({
	id: UNIT.warlord,
	name: 'Warlord',
	radius: 0.7,
	stats: { health: 2400, healthRegen: 2, attackDamage: 60, attackSpeed: 0.8, attackRange: 0.8, armor: 35, moveSpeed: 4 },
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 9 }],
	level: 8,
	bounty: [200, 250],
	xp: 600
})

// ---- the woods'

/** The creeps of the forest: in camps by the road, with a bounty for clearing them */
export const gnoll = enemy({
	id: UNIT.gnoll,
	name: 'Gnoll',
	radius: 0.42,
	stats: { health: 300, attackDamage: 12, attackSpeed: 0.8, attackRange: 0.5, moveSpeed: 4 },
	attacks: [{ damagePoint: 0.4, acquisitionRange: 5 }],
	level: 1,
	bounty: [5, 9],
	xp: 20
})

/** Villagers the Red Hand took: they fight for nobody until they are freed, and then they are the player's */
export const prisoner: UnitTypeDef = {
	id: UNIT.prisoner,
	name: 'Prisoner',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 160, moveSpeed: 3.8 },
	sight: 6
}

/** For the look of the maps */
export const tree: UnitTypeDef = {
	id: UNIT.tree,
	name: 'Tree',
	kind: 'resource',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true
}

/** Where the gold comes from: a peasant goes in with nothing and out with ten */
export const goldmine: UnitTypeDef = {
	id: UNIT.goldmine,
	name: 'Gold Mine',
	kind: 'resource',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	resource: { id: 'gold', amount: 8000, slots: 1, entered: true }
}

export const units = [
	peasant,
	footman,
	archer,
	knight,
	hall,
	farm,
	barracks,
	tower,
	wall,
	trader,
	raider,
	warlock,
	brute,
	warlord,
	gnoll,
	prisoner,
	tree,
	goldmine
]

// ---- what the hero can do, and what he can carry

export const buffs: BuffDef[] = [
	{ id: 'rallied', name: 'Rallied', description: 'Hits 20% harder and 15% faster', percent: { attackDamage: 0.2, attackSpeed: 0.15 } }
]

/**
 * Effects the engine does not have, by the type an ability's effect names (`effects` of the module): a function given
 * the caster, the target and the level, with the world's own damage and healing, so that armour, death, bounty and
 * experience happen as for any hit
 */
export const effects: EffectType[] = [
	/** Judgement: the enemy struck, and the caster healed for what it took */
	defineEffect({
		type: 'campaign.judgement',
		run: (context, effect) => {
			const { world, caster, target } = context
			if (!target?.alive) return
			// its amount at its level, with what the caster's stats add, as the engine's damage works it out
			const amount = effectAmount(context, effect, target)
			const before = target.health
			world.damage(target, amount, caster, { damageType: 'magic' })
			world.heal(caster, Math.max(0, before - Math.max(target.health, 0)), caster)
		}
	})
]

/**
 * The hero's three abilities, learned a level at a time (`hero.learns`), and the one a potion gives. Two are made of
 * the engine's effects (`heal`, `buff`); Judgement is an effect of the game's own (`effects` above)
 */
export const abilities: AbilityDef[] = [
	{
		id: 'holyLight',
		name: 'Holy Light',
		description: 'Heals a friendly unit for 150, 250 or 350',
		hotkey: 'Q',
		target: 'unit',
		targets: { allies: true, self: true },
		manaCost: 50,
		cooldown: 6,
		range: 8,
		castTime: 0.3,
		effects: [{ type: 'heal', amount: [150, 250, 350] }]
	},
	{
		id: 'warCry',
		name: 'War Cry',
		description: 'Friends within 7 hit harder and faster for 10 seconds',
		hotkey: 'W',
		target: 'none',
		manaCost: 60,
		cooldown: 20,
		effects: [{ type: 'buff', buff: 'rallied', radius: 7, affects: 'allies', duration: 10 }]
	},
	{
		id: 'judgement',
		name: 'Judgement',
		description: 'Strikes an enemy for 120, 200 or 280 and heals the knight for as much',
		hotkey: 'E',
		target: 'unit',
		targets: { enemies: true },
		manaCost: 70,
		cooldown: 10,
		range: 6,
		castTime: 0.4,
		effects: [{ type: 'campaign.judgement', amount: [120, 200, 280] }]
	},
	{
		id: 'drinkPotion',
		name: 'Drink',
		description: 'Heals 200 at once',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'heal', amount: 200, on: 'caster' }]
	}
]

/**
 * What the trader sells (`trader.sells`): each with its tags (what the shop's search and filters find it by) and the
 * callings it suits (what the shop puts first for the knight)
 */
export const items: ItemDef[] = [
	{
		id: 'healingPotion',
		name: 'Healing Potion',
		description: 'Drunk, heals 200. Three in the bottle',
		cost: { gold: 60 },
		charges: 3,
		ability: 'drinkPotion',
		tier: 'consumable',
		tags: ['consumable', 'health']
	},
	{
		id: 'steelSword',
		name: 'Steel Sword',
		description: '+12 attack damage',
		cost: { gold: 180 },
		bonus: { stats: { attackDamage: 12 } },
		tags: ['attack'],
		suits: ['vanguard']
	},
	{
		id: 'swiftBoots',
		name: 'Swift Boots',
		description: '+0.8 move speed',
		cost: { gold: 120 },
		bonus: { stats: { moveSpeed: 0.8 } },
		tags: ['movement']
	}
]

/** The tags its items say, named and coloured: the engine's own (`defaultItemTags`), those its items use */
export const itemTags: TagDef[] = defaultItemTags.filter((tag) => items.some((item) => item.tags?.includes(tag.id)))
