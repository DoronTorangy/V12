/**
 * The MOBA examples' units and abilities: two heroes (a caster of skillshots and a blade), lane minions, a tower, a
 * shop, creeps of the jungle and a target that walks side to side. Data alone; how each looks is `./looks.ts`
 */
import { type AbilityDef, type BuffDef, defaultItems, itemTier, type UnitTypeDef } from '@v12-engine/engine'
import { HERO_SPELLS } from './spells'

/** The four abilities a hero learns, Q, W, E and R, the last its ultimate */
export const abilities: AbilityDef[] = [
	{
		// a skillshot: flies where it was aimed, not at a unit, and stops at the first enemy it meets (`pierce: false`)
		id: 'mobaArcaneBolt',
		name: 'Arcane Bolt',
		description: 'A bolt along the aim: {damage} to the first enemy it meets. It hits nothing that stepped aside',
		hotkey: 'Q',
		target: 'direction',
		range: 11,
		manaCost: 30,
		cooldown: 1.2,
		castTime: 0.15,
		effects: [
			{ type: 'missile', speed: 20, distance: 11, radius: 0.5, pierce: false, effects: [{ type: 'damage', amount: [90, 130, 170, 210, 250] }] }
		],
		maxLevel: 5
	},
	{
		// a hook: the first enemy met is dragged back to the caster, held, and hurt as it arrives (a `when` chain)
		id: 'mobaChain',
		name: 'Grasping Chain',
		description: 'A chain along the aim: the first enemy it meets is dragged back and held, and takes {damage} as it arrives',
		hotkey: 'W',
		target: 'direction',
		range: 9,
		manaCost: 60,
		cooldown: 4,
		castTime: 0.25,
		effects: [
			{ type: 'missile', speed: 26, distance: 9, radius: 0.6, pierce: false, returns: true },
			{ type: 'pull', seconds: 0.5, when: 'hit' },
			{ type: 'buff', buff: 'mobaHeld', when: 'hit' },
			{ type: 'damage', amount: [80, 120, 160, 200, 240], when: 'arrived' }
		],
		maxLevel: 5
	},
	{
		// a dash: rushes along the aim, no target needed, and keeps walking after
		id: 'mobaShadowStep',
		name: 'Shadow Step',
		description: 'Rushes {distance} along the aim, through enemies, hurting each on the way',
		hotkey: 'E',
		target: 'direction',
		range: 5,
		manaCost: 40,
		cooldown: 3,
		effects: [{ type: 'dash', distance: 5, speed: 24, collide: [{ type: 'damage', amount: [60, 90, 120, 150, 180] }] }],
		maxLevel: 5
	},
	{
		// the ultimate: learned at level 6, a wide lance that goes through all
		id: 'mobaStarLance',
		name: 'Star Lance',
		description: 'A wide lance of light through everything along the aim: {damage} to each',
		hotkey: 'R',
		target: 'direction',
		range: 14,
		manaCost: 100,
		cooldown: 12,
		castTime: 0.4,
		ultimate: true,
		effects: [{ type: 'missile', speed: 30, distance: 14, radius: 1.4, pierce: true, effects: [{ type: 'damage', amount: [300, 450, 600] }] }]
	}
]

export const buffs: BuffDef[] = [{ id: 'mobaHeld', name: 'Held', harmful: true, duration: 0.8, stun: true }]

/** What a hero learns: its four, Q W E R */
const learns = abilities.map((each) => each.id)

/** A hero's stats and what grows of them with each level */
const hero = (callings: Record<string, 1 | 2 | 3>, spells = ['mobaFlash', 'mobaBarrier']): UnitTypeDef['hero'] => ({
	learns,
	spells,
	callings,
	growth: { stats: { health: 90, mana: 40, attackDamage: 4, armor: 3 } },
	maxLevel: 18
})

export const units: UnitTypeDef[] = [
	{
		id: 'mobaStormcaller',
		name: 'Stormcaller',
		kind: 'unit',
		radius: 0.45,
		stats: { health: 620, healthRegen: 3, mana: 420, manaRegen: 8, attackDamage: 34, attackSpeed: 0.9, attackRange: 6, armor: 18, moveSpeed: 4.6 },
		sight: 13,
		attacks: [{ damagePoint: 0.4, acquisitionRange: 7, projectileSpeed: 22 }],
		hero: hero({ arcanist: 3, binder: 2 }),
		inventory: 6,
		level: 1,
		bounty: [250, 300]
	},
	{
		id: 'mobaDuskblade',
		name: 'Duskblade',
		kind: 'unit',
		radius: 0.5,
		stats: { health: 760, healthRegen: 4, mana: 300, manaRegen: 6, attackDamage: 48, attackSpeed: 1, attackRange: 0.6, armor: 26, moveSpeed: 4.6 },
		sight: 12,
		attacks: [{ damagePoint: 0.35, acquisitionRange: 7 }],
		hero: hero({ stalker: 3, reaver: 2 }, ['mobaFlash', 'mobaBrand']),
		inventory: 6,
		level: 1,
		bounty: [250, 300]
	},
	{
		id: 'mobaMinion',
		name: 'Melee minion',
		kind: 'unit',
		radius: 0.4,
		stats: { health: 420, attackDamage: 14, attackSpeed: 1.2, attackRange: 0.5, armor: 5, moveSpeed: 3.4 },
		sight: 8,
		attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }],
		cost: { gold: 80 },
		bounty: [20, 22]
	},
	{
		id: 'mobaCasterMinion',
		name: 'Caster minion',
		kind: 'unit',
		radius: 0.4,
		stats: { health: 280, attackDamage: 22, attackSpeed: 1.4, attackRange: 5.5, moveSpeed: 3.4 },
		sight: 9,
		attacks: [{ damagePoint: 0.5, acquisitionRange: 6, projectileSpeed: 18 }],
		cost: { gold: 60 },
		bounty: [14, 16]
	},
	{
		// a lane's tower: strikes minions first, and the hero who hits one of its side's heroes (`lanesPack`)
		id: 'mobaTower',
		name: 'Tower',
		kind: 'building',
		radius: 1,
		footprint: { w: 2, d: 2 },
		stats: { health: 3000, attackDamage: 140, attackSpeed: 1.2, attackRange: 7.5, armor: 40 },
		sight: 11,
		attacks: [{ damagePoint: 0.2, acquisitionRange: 7.5, projectileSpeed: 24 }],
		bounty: [250, 250]
	},
	{
		// sells the engine's whole tree of items but its relics, to a hero within reach (`SHOP_RANGE`)
		id: 'mobaShop',
		name: 'Shop',
		kind: 'building',
		radius: 1.5,
		footprint: { w: 3, d: 3 },
		stats: { health: 2000, armor: 50 },
		invulnerable: true,
		sight: 8,
		sells: defaultItems.filter((item) => itemTier(item) !== 'relic').map((item) => item.id)
	},
	{
		id: 'mobaRaider',
		name: 'Grave raider',
		kind: 'unit',
		radius: 0.45,
		stats: { health: 480, attackDamage: 16, attackSpeed: 1.2, attackRange: 0.5, armor: 8, moveSpeed: 4.2 },
		sight: 8,
		attacks: [{ damagePoint: 0.35, acquisitionRange: 5 }],
		level: 2,
		bounty: [30, 36]
	},
	{
		id: 'mobaBrute',
		name: 'Ancient brute',
		kind: 'unit',
		radius: 0.8,
		stats: { health: 1800, healthRegen: 4, attackDamage: 55, attackSpeed: 0.7, attackRange: 0.8, armor: 30, moveSpeed: 3 },
		sight: 8,
		attacks: [{ damagePoint: 0.5, acquisitionRange: 5 }],
		level: 5,
		bounty: [100, 120]
	},
	{
		// what a skillshot is tried on: an enemy who walks side to side and never strikes back
		id: 'mobaStrafer',
		name: 'Dodging duelist',
		kind: 'unit',
		radius: 0.5,
		stats: { health: 1400, healthRegen: 25, moveSpeed: 3.6, armor: 10 },
		sight: 8
	}
]

/** Every ability of the MOBA examples, the hero spells among them */
export const allAbilities: AbilityDef[] = [...abilities, ...HERO_SPELLS.abilities]
export const allBuffs: BuffDef[] = [...buffs, ...HERO_SPELLS.buffs]
