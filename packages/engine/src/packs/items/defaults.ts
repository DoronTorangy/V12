/**
 * The engine's default items (items-and-spells plan, phase 5): a whole tree of about fifty, from the draughts to the
 * twelve legendaries and the relics, with the abilities, buffs, unit types and tags they use. A game takes them with
 * `useDefaults(rules, [defaultItemSet])`, all, some, changed, or none (`SetChoice`). Their passives name general
 * things (a hero, a creep, a structure, an ally, a kill), never lanes, minions or towers, so that they hold in a melee
 * game, a campaign and a game of lanes alike. Prices: basic 250 to 1,000, intermediate 900 to 1,600, legendary 2,500
 * to 3,500, each price for all of it (`ItemDef.from`)
 */
import type { AbilityDef, BuffDef, ItemDef, TagDef, UnitTypeDef } from '#engine/defs'

/** A creep, in what a passive asks of its target: a unit that is neither a hero nor a structure */
const CREEP = { hero: false, structure: false }

/** The stock of a shop of what is used up: a few at a time, one more every so many seconds */
const few = (max: number, restock: number) => ({ max, restock })

/** Move speed, in cells a second, of what the words call 25 (a hero arena game's units of move speed are 80 to a cell) */
const speed = (points: number) => points / 80

/**
 * The default tags of items, named and coloured: the shop's filters (`TagDef.filter`) and its words. A game adds to
 * them or puts its own in their place (`Rules.tags`)
 *
 * @beta
 */
export const defaultItemTags: TagDef[] = [
	{ id: 'attack', name: 'Attack', description: 'Attack damage', color: '#e07a4f', filter: true },
	{ id: 'attack-speed', name: 'Attack speed', description: 'Attacks more often', color: '#e0b04f', filter: true },
	{ id: 'crit', name: 'Critical strike', description: 'Critical strikes, and how hard they land', color: '#e04f4f', filter: true },
	{ id: 'defence', name: 'Defence', description: 'Armor, against attacks', color: '#9aa3ad', filter: true },
	{ id: 'magic', name: 'Magic', description: 'Ability power and magic penetration', color: '#8f6fe0', filter: true },
	{ id: 'magic-resist', name: 'Magic resist', description: 'Against spells', color: '#5fa0d8', filter: true },
	{ id: 'health', name: 'Health', color: '#4fbf6a', filter: true },
	{ id: 'mana', name: 'Mana', description: 'Mana, and mana coming back', color: '#4f7fe0', filter: true },
	{ id: 'sustain', name: 'Sustain', description: 'Health coming back: life steal, omnivamp, regeneration', color: '#3fae8f', filter: true },
	{ id: 'anti-heal', name: 'Anti-heal', description: 'Less healing for the enemies it hurts', color: '#a04060', filter: true },
	{ id: 'movement', name: 'Movement', description: 'Moving faster, or through units', color: '#d8d06a', filter: true },
	{ id: 'vision', name: 'Vision', description: 'Wards, and finding what hides', color: '#c9b8f0', filter: true },
	{ id: 'support', name: 'Support', description: 'Heals, shields and help for allies', color: '#f0d890', filter: true },
	{ id: 'jungle', name: 'Jungle', description: 'Clearing creeps’ camps', color: '#6f9f3f', filter: true },
	{ id: 'consumable', name: 'Consumable', description: 'Used up', color: '#c8a070' },
	{ id: 'early', name: 'Early', description: 'For the first minutes', color: '#b0b0b0' },
	{ id: 'late', name: 'Late', description: 'For a long game', color: '#707070' }
]

/**
 * The unit types the default items bring into the world: the Sight Ward's ward and the Wolfhide Charm's wolf. A game's
 * own of the same id comes in their place
 *
 * @beta
 */
export const defaultItemUnits: UnitTypeDef[] = [
	{
		id: 'ward',
		name: 'Sight Ward',
		kind: 'unit',
		radius: 0.3,
		stats: { health: 3 },
		sight: 12,
		sightNight: 12,
		lifetime: 60,
		invisible: { after: 2 },
		bounty: [15, 15],
		xp: 15
	},
	{
		id: 'spiritWolf',
		name: 'Spirit Wolf',
		kind: 'unit',
		radius: 0.45,
		stats: { health: 420, attackDamage: 18, attackSpeed: 1.1, attackRange: 1, moveSpeed: 5, armor: 2 },
		sight: 10,
		attacks: [{ damagePoint: 0.35, acquisitionRange: 7 }],
		corpse: false,
		bounty: [10, 10],
		xp: 20
	}
]

/**
 * The buffs of the default items: what their abilities and passives put on, and what their passives keep on the
 * carrier
 *
 * @beta
 */
export const defaultItemBuffs: BuffDef[] = [
	{
		id: 'healingDraught',
		name: 'Healing Draught',
		description: 'Regaining 20 health a second',
		duration: 12,
		tags: ['heal'],
		onTick: { every: 1, effects: [{ type: 'heal', amount: 20 }] }
	},
	{
		id: 'elixirOfMight',
		name: 'Elixir of Might',
		description: '+20 attack damage, +30 ability power, +200 health',
		duration: 180,
		tags: ['elixir'],
		stats: { attackDamage: 20, abilityPower: 30, health: 200 }
	},
	{
		id: 'stoneheartWound',
		name: 'Thornhide',
		description: 'Heals 40% less',
		duration: 3,
		harmful: true,
		tags: ['anti-heal'],
		stats: { incomingHealing: -0.4 }
	},
	{
		id: 'oathhornRallied',
		name: 'Rallied',
		description: 'Runs 30% faster and takes 15% less damage',
		duration: 3,
		tags: ['haste'],
		stats: { incomingDamage: -0.15 },
		percent: { moveSpeed: 0.3 }
	},
	{
		id: 'dawnStasis',
		name: 'Stasis',
		description: 'Held out of time: nothing reaches it, and it does nothing',
		duration: 2,
		tags: ['stasis'],
		stun: true,
		invulnerable: true,
		untargetable: true,
		dispellable: false
	},
	{
		id: 'secondDawnWard',
		name: 'Second Dawn',
		description: 'About to die, it is held in stasis instead',
		tags: ['save'],
		dispellable: false,
		passive: [
			{
				type: 'onFatal',
				health: 0.05,
				effects: [
					{ type: 'buff', buff: 'dawnStasis', on: 'caster' },
					{ type: 'wardSpent', buff: 'secondDawnWard', spent: 'secondDawnSpent', duration: 120 }
				]
			}
		]
	},
	{
		id: 'secondDawnSpent',
		name: 'Second Dawn spent',
		description: 'Its Second Dawn comes back when this ends',
		duration: 120,
		tags: ['cooldown'],
		dispellable: false
	},
	{
		id: 'rimeChill',
		name: 'Rime',
		description: 'Moves 20% slower',
		duration: 1.5,
		harmful: true,
		tags: ['slow'],
		percent: { moveSpeed: -0.2 }
	},
	{
		id: 'bloodreaverFrenzy',
		name: 'Frenzy',
		description: 'The lower its health, the faster it attacks: up to 60% faster near death',
		tags: ['attack-speed'],
		dispellable: false,
		// asked as the stats are added up, which the tick below has done every quarter of a second
		change: (_world, carrier) => ({ percent: { attackSpeed: 0.6 * Math.max(0, 1 - carrier.health / Math.max(carrier.maxHealth, 1)) } }),
		onTick: { every: 0.25, run: (_world, carrier) => (carrier.statsCache = null) }
	},
	{
		id: 'shadowveilVeiled',
		name: 'Shadowveil',
		description: 'Unseen, and walks through units. Attacking or casting ends it',
		duration: 2,
		tags: ['invisible'],
		invisible: true,
		phasing: true,
		breaksOn: ['attack', 'cast']
	},
	{
		id: 'emberBurn',
		name: 'Embers',
		description: 'Heals 40% less',
		duration: 3,
		harmful: true,
		tags: ['fire', 'anti-heal'],
		stats: { incomingHealing: -0.4 }
	},
	{
		id: 'voidglassSundered',
		name: 'Sundered',
		description: 'Takes 10% more magic damage',
		duration: 4,
		harmful: true,
		tags: ['sunder'],
		stats: { incomingMagicDamage: 0.1 }
	},
	{
		id: 'brambleBurn',
		name: 'Bramble',
		description: 'Burning: 8 damage a second',
		duration: 3,
		harmful: true,
		tags: ['fire'],
		onTick: { every: 1, effects: [{ type: 'damage', amount: 8, damageType: 'magic' }] }
	},
	{
		id: 'wanderersStride',
		name: 'Wandering',
		description: 'Out of fights: runs 25% faster',
		tags: ['haste'],
		percent: { moveSpeed: 0.25 }
	},
	{
		id: 'shadowCowlShroud',
		name: 'Shroud',
		description: 'Out of fights: runs 15% faster',
		tags: ['haste'],
		percent: { moveSpeed: 0.15 }
	},
	{
		id: 'kingsTithe',
		name: 'Old King’s Tithe',
		description: 'Dying near the Ring of the Old King pays its carrier 25 gold',
		harmful: true,
		tags: ['mark'],
		dispellable: false,
		onCarrierDeath: [{ type: 'reward', amount: 25 }]
	},
	{
		id: 'emberIdolBurst',
		name: 'Ember Idol',
		description: 'On death, a burst of fire hurts the enemies around for 250',
		tags: ['fire'],
		dispellable: false,
		onCarrierDeath: [{ type: 'damage', amount: 250, damageType: 'magic', radius: 5, affects: 'enemies' }]
	}
]

/**
 * The abilities of the default items: what using one does (`ItemDef.ability`), and their passives (`ItemDef.passive`)
 *
 * @beta
 */
export const defaultItemAbilities: AbilityDef[] = [
	// ---- used
	{
		id: 'drinkHealingDraught',
		name: 'Drink',
		description: 'Regains 240 health over 12 seconds',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'buff', buff: 'healingDraught', on: 'caster' }]
	},
	{ id: 'drinkManaDraught', name: 'Drink', description: 'Regains 150 mana', target: 'none', cooldown: 1, effects: [{ type: 'mana', amount: 150, on: 'caster' }] },
	{
		id: 'drinkElixirOfMight',
		name: 'Drink',
		description: '+20 attack damage, +30 ability power and +200 health for 3 minutes',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'buff', buff: 'elixirOfMight', on: 'caster' }]
	},
	{
		id: 'plantSightWard',
		name: 'Plant',
		description: 'Puts down a ward that sees around it for 60 seconds',
		target: 'point',
		range: 6,
		cooldown: 1,
		effects: [{ type: 'spawn', unit: 'ward' }]
	},
	{
		id: 'scatterSeersDust',
		name: 'Scatter',
		description: 'Finds what is invisible around the hero: it can be seen, and struck, for 8 seconds',
		target: 'none',
		cooldown: 4,
		effects: [{ type: 'detect', radius: 10, duration: 8 }]
	},
	{
		id: 'readReturnScroll',
		name: 'Read',
		description: 'After 4 seconds standing, the hero is home. Being hurt breaks it',
		target: 'none',
		cooldown: 10,
		effects: [],
		channel: { duration: 4, breaksOnDamage: true, finished: [{ type: 'teleport', to: 'home' }] }
	},
	{
		id: 'rallyingHorn',
		name: 'Rallying Horn',
		description: 'Allies near run 30% faster and take 15% less damage for 3 seconds',
		target: 'none',
		cooldown: 60,
		effects: [{ type: 'buff', buff: 'oathhornRallied', radius: 8, affects: 'allies' }]
	},
	{
		id: 'shadowveilVeil',
		name: 'Shadowveil',
		description: 'Unseen for 2 seconds, walking through units. Attacking or casting ends it',
		target: 'none',
		cooldown: 45,
		effects: [{ type: 'buff', buff: 'shadowveilVeiled', on: 'caster' }]
	},

	// ---- passives
	{
		id: 'huntersKnifePassive',
		name: 'Hunter',
		description: 'Attacks on creeps heal for 8% of their damage more',
		target: 'passive',
		effects: [{ type: 'onHit', slot: 'creeps', priority: 1, effects: [{ type: 'if', target: CREEP, effects: [{ type: 'heal', byDamage: 0.08, on: 'caster' }] }] }]
	},
	{
		id: 'brambleCharmPassive',
		name: 'Bramble',
		description: 'Attacks on creeps burn them for 24 over 3 seconds and heal for 8',
		target: 'passive',
		effects: [
			{
				type: 'onHit',
				slot: 'creeps',
				priority: 2,
				effects: [{ type: 'if', target: CREEP, effects: [{ type: 'buff', buff: 'brambleBurn' }, { type: 'heal', amount: 8, on: 'caster' }] }]
			}
		]
	},
	{
		id: 'shadowCowlShroud',
		name: 'Shroud',
		description: 'Out of fights for 5 seconds: runs 15% faster',
		target: 'passive',
		effects: [{ type: 'outOfFights', buff: 'shadowCowlShroud', after: 5 }]
	},
	{
		id: 'wanderersBootsStride',
		name: 'Wanderer',
		description: 'Out of fights for 5 seconds: runs 25% faster',
		target: 'passive',
		effects: [{ type: 'outOfFights', buff: 'wanderersStride', after: 5 }]
	},
	{
		id: 'stoneheartThornhide',
		name: 'Thornhide',
		description: 'Who strikes it takes 30 magic damage (more with its armor) and heals 40% less for 3 seconds',
		target: 'passive',
		effects: [
			{
				type: 'onDamaged',
				attack: true,
				effects: [
					{ type: 'damage', amount: 30, scaling: { armor: 0.25 }, damageType: 'magic' },
					{ type: 'buff', buff: 'stoneheartWound' }
				]
			}
		]
	},
	{
		id: 'dawnmenderSecondDawn',
		name: 'Second Dawn',
		description: 'An ally near about to die is held in stasis for 2 seconds instead. Once every 120 seconds',
		target: 'passive',
		effects: [{ type: 'allyWard', buff: 'secondDawnWard', spent: 'secondDawnSpent', radius: 8 }]
	},
	{
		id: 'rimecallerRime',
		name: 'Rime',
		description: 'Harmful spells slow by 20% for 1.5 seconds',
		target: 'passive',
		effects: [{ type: 'onAbilityHit', effects: [{ type: 'buff', buff: 'rimeChill' }] }]
	},
	{
		id: 'bloodreaverFrenzy',
		name: 'Frenzy',
		description: 'The lower its health, the faster it attacks: up to 60% faster near death',
		target: 'passive',
		effects: [{ type: 'buff', buff: 'bloodreaverFrenzy' }]
	},
	{
		id: 'nightfangHunt',
		name: 'Nightfang',
		description: 'Killing a hero makes its abilities ready again, but its ultimate',
		target: 'passive',
		effects: [{ type: 'onKill', only: 'heroes', effects: [{ type: 'refreshAbilities' }] }]
	},
	{
		id: 'kingsedgeExecution',
		name: 'Execution',
		description: 'Attacks finish a unit left under 10% of its health',
		target: 'passive',
		effects: [
			{
				type: 'onHit',
				effects: [{ type: 'if', target: { healthBelow: 0.1, structure: false }, effects: [{ type: 'damage', amount: 0, byCurrentHealth: 1, damageType: 'true' }] }]
			}
		]
	},
	{
		id: 'galeshotVolley',
		name: 'Galeshot',
		description: 'Every third attack strikes again',
		target: 'passive',
		effects: [{ type: 'onHit', every: 3, effects: [{ type: 'damage', amount: 0, scaling: { attackDamage: 1 }, damageType: 'physical' }] }]
	},
	{
		id: 'embercrownEmbers',
		name: 'Embers',
		description: 'Spells burn for 20 more magic damage, and who they burn heals 40% less for 3 seconds',
		target: 'passive',
		effects: [
			{
				type: 'onAbilityHit',
				effects: [
					{ type: 'damage', amount: 20, scaling: { abilityPower: 0.05 }, damageType: 'magic' },
					{ type: 'buff', buff: 'emberBurn' }
				]
			}
		]
	},
	{
		id: 'voidglassSunder',
		name: 'Sunder',
		description: 'Spells sunder: who they hit takes 10% more magic damage for 4 seconds',
		target: 'passive',
		effects: [{ type: 'onAbilityHit', effects: [{ type: 'buff', buff: 'voidglassSundered' }] }]
	},
	{
		id: 'wildheartPassive',
		name: 'Wildheart',
		description: 'Attacks deal 40% more to creeps; Reap cools down half again as fast',
		target: 'passive',
		effects: [
			{
				type: 'onHit',
				slot: 'creeps',
				priority: 3,
				effects: [{ type: 'if', target: CREEP, effects: [{ type: 'damage', amount: 0, scaling: { attackDamage: 0.4 }, damageType: 'physical' }] }]
			},
			{ type: 'quicken', spell: 'reap', part: 0.5 }
		]
	},
	{
		id: 'oldKingsTithe',
		name: 'Old King’s Tithe',
		description: 'Each enemy unit that dies near pays 25 gold',
		target: 'passive',
		effects: [{ type: 'aura', buff: 'kingsTithe', radius: 9, affects: 'enemies' }]
	},
	{
		id: 'emberIdolBurst',
		name: 'Ember Idol',
		description: 'On death, a burst of fire hurts the enemies around for 250',
		target: 'passive',
		effects: [{ type: 'buff', buff: 'emberIdolBurst' }]
	},
	{
		id: 'wolfhideCompanion',
		name: 'Wolfhide',
		description: 'At night a spirit wolf walks at its side',
		target: 'passive',
		effects: [{ type: 'nightCompanion', unit: 'spiritWolf' }]
	}
]

/**
 * The engine's default items: six consumables, three to start with, ten basic, twelve intermediate and four pairs of
 * boots built of them, twelve legendaries, and three relics, found and never sold
 *
 * @beta
 */
export const defaultItems: ItemDef[] = [
	// ---- used up
	{
		id: 'healingDraught',
		name: 'Healing Draught',
		description: 'Regains 240 health over 12 seconds. Five go in a slot',
		tier: 'consumable',
		cost: { gold: 50 },
		charges: 1,
		stack: 5,
		ability: 'drinkHealingDraught',
		stock: few(5, 30),
		tags: ['consumable', 'health', 'sustain', 'early']
	},
	{
		id: 'manaDraught',
		name: 'Mana Draught',
		description: 'Regains 150 mana. Five go in a slot',
		tier: 'consumable',
		cost: { gold: 75 },
		charges: 1,
		stack: 5,
		ability: 'drinkManaDraught',
		stock: few(5, 30),
		tags: ['consumable', 'mana', 'early']
	},
	{
		id: 'elixirOfMight',
		name: 'Elixir of Might',
		description: '+20 attack damage, +30 ability power and +200 health for 3 minutes',
		tier: 'consumable',
		cost: { gold: 500 },
		charges: 1,
		ability: 'drinkElixirOfMight',
		stock: few(2, 120),
		tags: ['consumable', 'attack', 'magic', 'health', 'late']
	},
	{
		id: 'sightWard',
		name: 'Sight Ward',
		description: 'Puts down a ward that sees around it for 60 seconds. Its enemies see it put down, then only what finds it does. Three go in a slot',
		tier: 'consumable',
		cost: { gold: 75 },
		charges: 1,
		stack: 3,
		ability: 'plantSightWard',
		stock: few(3, 60),
		tags: ['consumable', 'vision', 'support']
	},
	{
		id: 'seersDust',
		name: 'Seer’s Dust',
		description: 'Finds what is invisible around the hero for 8 seconds. Two uses',
		tier: 'consumable',
		cost: { gold: 100 },
		charges: 2,
		ability: 'scatterSeersDust',
		stock: few(2, 60),
		tags: ['consumable', 'vision']
	},
	{
		id: 'returnScroll',
		name: 'Return Scroll',
		description: 'After 4 seconds standing still, the hero is home. Being hurt breaks it. Three go in a slot',
		tier: 'consumable',
		cost: { gold: 100 },
		charges: 1,
		stack: 3,
		ability: 'readReturnScroll',
		stock: few(3, 60),
		tags: ['consumable', 'movement']
	},

	// ---- to start with
	{
		id: 'squiresBlade',
		name: 'Squire’s Blade',
		description: '+10 attack damage, +80 health; 2.5% of all damage dealt comes back as health',
		tier: 'starter',
		cost: { gold: 400 },
		bonus: { stats: { attackDamage: 10, health: 80, omnivamp: 0.025 } },
		tags: ['attack', 'health', 'sustain', 'early'],
		suits: ['reaver', 'stalker', 'ranger', 'roamer']
	},
	{
		id: 'squiresShield',
		name: 'Squire’s Shield',
		description: '+110 health, +6 armor, 1 health back a second',
		tier: 'starter',
		cost: { gold: 400 },
		bonus: { stats: { health: 110, armor: 6, healthRegen: 1 } },
		tags: ['health', 'defence', 'sustain', 'early'],
		suits: ['vanguard', 'keeper']
	},
	{
		id: 'squiresRing',
		name: 'Squire’s Ring',
		description: '+18 ability power, +90 health, 1 mana back a second',
		tier: 'starter',
		cost: { gold: 400 },
		bonus: { stats: { abilityPower: 18, health: 90, manaRegen: 1 } },
		tags: ['magic', 'health', 'mana', 'early'],
		suits: ['arcanist', 'binder', 'keeper']
	},

	// ---- basic
	{ id: 'ironSword', name: 'Iron Sword', description: '+10 attack damage', tier: 'basic', cost: { gold: 350 }, bonus: { stats: { attackDamage: 10 } }, tags: ['attack'] },
	{
		id: 'quickDagger',
		name: 'Quick Dagger',
		description: 'Attacks 12% faster',
		tier: 'basic',
		cost: { gold: 300 },
		bonus: { percent: { attackSpeed: 0.12 } },
		tags: ['attack-speed']
	},
	{ id: 'paddedCoat', name: 'Padded Coat', description: '+15 armor', tier: 'basic', cost: { gold: 300 }, bonus: { stats: { armor: 15 } }, tags: ['defence'] },
	{
		id: 'wardingCloak',
		name: 'Warding Cloak',
		description: '+25 magic resist',
		tier: 'basic',
		cost: { gold: 450 },
		bonus: { stats: { magicResist: 25 } },
		tags: ['magic-resist']
	},
	{ id: 'rubyShard', name: 'Ruby Shard', description: '+150 health', tier: 'basic', cost: { gold: 400 }, bonus: { stats: { health: 150 } }, tags: ['health'] },
	{ id: 'spellTome', name: 'Spell Tome', description: '+20 ability power', tier: 'basic', cost: { gold: 435 }, bonus: { stats: { abilityPower: 20 } }, tags: ['magic'] },
	{ id: 'sapphire', name: 'Sapphire', description: '+250 mana', tier: 'basic', cost: { gold: 350 }, bonus: { stats: { mana: 250 } }, tags: ['mana'] },
	{
		id: 'keenGlass',
		name: 'Keen Glass',
		description: '15% chance to strike critically',
		tier: 'basic',
		cost: { gold: 600 },
		bonus: { stats: { critChance: 0.15 } },
		tags: ['crit']
	},
	{
		id: 'faithCharm',
		name: 'Faith Charm',
		description: 'Mana comes back 50% faster; heals and shields 5% stronger',
		tier: 'basic',
		cost: { gold: 250 },
		bonus: { stats: { healShieldPower: 0.05 }, percent: { manaRegen: 0.5 } },
		tags: ['mana', 'support']
	},
	{
		id: 'boots',
		name: 'Boots',
		description: '+25 move speed. One pair at a time',
		tier: 'basic',
		cost: { gold: 300 },
		group: 'boots',
		bonus: { stats: { moveSpeed: speed(25) } },
		tags: ['movement', 'early']
	},

	// ---- intermediate
	{
		id: 'huntersKnife',
		name: 'Hunter’s Knife',
		description: '+15 attack damage, 8% life steal; on creeps, life steal twice over',
		tier: 'intermediate',
		cost: { gold: 1000 },
		from: ['ironSword', 'ironSword'],
		bonus: { stats: { attackDamage: 15, lifeSteal: 0.08 } },
		passive: 'huntersKnifePassive',
		unique: 'hunter',
		tags: ['attack', 'sustain', 'jungle'],
		suits: ['reaver', 'roamer']
	},
	{
		id: 'serratedEdge',
		name: 'Serrated Edge',
		description: '+20 attack damage, ignores 10 armor',
		tier: 'intermediate',
		cost: { gold: 1100 },
		from: ['ironSword', 'ironSword'],
		bonus: { stats: { attackDamage: 20, lethality: 10 } },
		tags: ['attack'],
		suits: ['stalker']
	},
	{
		id: 'recurveBow',
		name: 'Recurve Bow',
		description: 'Attacks 25% faster, +10 attack damage',
		tier: 'intermediate',
		cost: { gold: 1000 },
		from: ['quickDagger', 'quickDagger'],
		bonus: { stats: { attackDamage: 10 }, percent: { attackSpeed: 0.25 } },
		tags: ['attack-speed', 'attack'],
		suits: ['ranger']
	},
	{
		id: 'chainVest',
		name: 'Chain Vest',
		description: '+40 armor',
		tier: 'intermediate',
		cost: { gold: 900 },
		from: ['paddedCoat'],
		bonus: { stats: { armor: 40 } },
		tags: ['defence'],
		suits: ['vanguard']
	},
	{
		id: 'spellwardMantle',
		name: 'Spellward Mantle',
		description: '+40 magic resist, +200 health',
		tier: 'intermediate',
		cost: { gold: 1250 },
		from: ['wardingCloak', 'rubyShard'],
		bonus: { stats: { magicResist: 40, health: 200 } },
		tags: ['magic-resist', 'health'],
		suits: ['vanguard', 'keeper']
	},
	{
		id: 'giantsBelt',
		name: 'Giant’s Belt',
		description: '+350 health',
		tier: 'intermediate',
		cost: { gold: 900 },
		from: ['rubyShard'],
		bonus: { stats: { health: 350 } },
		tags: ['health'],
		suits: ['vanguard', 'reaver']
	},
	{
		id: 'brutalAxe',
		name: 'Brutal Axe',
		description: '+20 attack damage, +200 health',
		tier: 'intermediate',
		cost: { gold: 1100 },
		from: ['ironSword', 'rubyShard'],
		bonus: { stats: { attackDamage: 20, health: 200 } },
		tags: ['attack', 'health'],
		suits: ['reaver', 'roamer']
	},
	{
		id: 'arcaneLens',
		name: 'Arcane Lens',
		description: '+25 ability power, ignores 13% of magic resist',
		tier: 'intermediate',
		cost: { gold: 1100 },
		from: ['spellTome'],
		bonus: { stats: { abilityPower: 25, magicPenetrationPercent: 0.13 } },
		tags: ['magic'],
		suits: ['arcanist', 'binder']
	},
	{
		id: 'runeCodex',
		name: 'Rune Codex',
		description: '+30 ability power, 10 ability haste',
		tier: 'intermediate',
		cost: { gold: 1000 },
		from: ['spellTome'],
		bonus: { stats: { abilityPower: 30, abilityHaste: 10 } },
		tags: ['magic'],
		suits: ['arcanist', 'keeper']
	},
	{
		id: 'mendersIdol',
		name: 'Mender’s Idol',
		description: 'Heals and shields 10% stronger, mana back twice as fast, 10 ability haste',
		tier: 'intermediate',
		cost: { gold: 900 },
		from: ['faithCharm'],
		bonus: { stats: { healShieldPower: 0.1, abilityHaste: 10 }, percent: { manaRegen: 1 } },
		tags: ['support', 'mana'],
		suits: ['keeper']
	},
	{
		id: 'brambleCharm',
		name: 'Bramble Charm',
		description: '+10 attack damage; attacks on creeps burn them for 24 over 3 seconds and heal for 8',
		tier: 'intermediate',
		cost: { gold: 950 },
		from: ['ironSword'],
		bonus: { stats: { attackDamage: 10 } },
		passive: 'brambleCharmPassive',
		unique: 'bramble',
		tags: ['jungle', 'sustain', 'attack'],
		suits: ['roamer']
	},
	{
		id: 'shadowCowl',
		name: 'Shadow Cowl',
		description: '+18 attack damage, ignores 6 armor; out of fights for 5 seconds, runs 15% faster',
		tier: 'intermediate',
		cost: { gold: 1000 },
		from: ['ironSword'],
		bonus: { stats: { attackDamage: 18, lethality: 6 } },
		passive: 'shadowCowlShroud',
		unique: 'shroud',
		tags: ['attack', 'movement'],
		suits: ['stalker', 'roamer']
	},

	// ---- boots: one pair at a time
	{
		id: 'greavesOfHaste',
		name: 'Greaves of Haste',
		description: '+45 move speed, attacks 30% faster',
		tier: 'intermediate',
		cost: { gold: 1100 },
		from: ['boots', 'quickDagger'],
		group: 'boots',
		bonus: { stats: { moveSpeed: speed(45) }, percent: { attackSpeed: 0.3 } },
		tags: ['movement', 'attack-speed'],
		suits: ['ranger', 'stalker']
	},
	{
		id: 'ironTreads',
		name: 'Iron Treads',
		description: '+45 move speed, +20 armor, stuns and slows 30% shorter',
		tier: 'intermediate',
		cost: { gold: 1100 },
		from: ['boots', 'paddedCoat'],
		group: 'boots',
		bonus: { stats: { moveSpeed: speed(45), armor: 20, tenacity: 0.3 } },
		tags: ['movement', 'defence'],
		suits: ['vanguard', 'reaver', 'binder']
	},
	{
		id: 'sorcerersSandals',
		name: 'Sorcerer’s Sandals',
		description: '+45 move speed, ignores 18 magic resist',
		tier: 'intermediate',
		cost: { gold: 1100 },
		from: ['boots'],
		group: 'boots',
		bonus: { stats: { moveSpeed: speed(45), magicPenetration: 18 } },
		tags: ['movement', 'magic'],
		suits: ['arcanist', 'binder']
	},
	{
		id: 'wanderersBoots',
		name: 'Wanderer’s Boots',
		description: '+45 move speed; out of fights for 5 seconds, runs 25% faster',
		tier: 'intermediate',
		cost: { gold: 900 },
		from: ['boots'],
		group: 'boots',
		bonus: { stats: { moveSpeed: speed(45) } },
		passive: 'wanderersBootsStride',
		tags: ['movement'],
		suits: ['roamer', 'keeper']
	},

	// ---- legendary: each a way of playing
	{
		id: 'stoneheart',
		name: 'Stoneheart',
		description: '+400 health, +60 armor. Thornhide: who strikes it takes magic damage and heals 40% less for 3 seconds',
		tier: 'legendary',
		cost: { gold: 2700 },
		from: ['chainVest', 'giantsBelt', 'paddedCoat'],
		bonus: { stats: { health: 400, armor: 60 } },
		passive: 'stoneheartThornhide',
		unique: 'thornhide',
		tags: ['defence', 'health', 'anti-heal'],
		suits: ['vanguard']
	},
	{
		id: 'oathhorn',
		name: 'Oathhorn',
		description: '+450 health, +50 magic resist. Used: allies near run 30% faster and take 15% less damage for 3 seconds. Every 60 seconds',
		tier: 'legendary',
		cost: { gold: 2600 },
		from: ['spellwardMantle', 'giantsBelt'],
		bonus: { stats: { health: 450, magicResist: 50 } },
		ability: 'rallyingHorn',
		tags: ['health', 'magic-resist', 'support'],
		suits: ['vanguard', 'keeper']
	},
	{
		id: 'dawnmender',
		name: 'Dawnmender',
		description: '+40 ability power, 20 ability haste, heals and shields 12% stronger. Second Dawn: an ally near about to die is held in stasis for 2 seconds instead, once every 120 seconds',
		tier: 'legendary',
		cost: { gold: 2700 },
		from: ['mendersIdol', 'runeCodex'],
		bonus: { stats: { abilityPower: 40, abilityHaste: 20, healShieldPower: 0.12 } },
		passive: 'dawnmenderSecondDawn',
		unique: 'secondDawn',
		tags: ['magic', 'support'],
		suits: ['keeper']
	},
	{
		id: 'rimecaller',
		name: 'Rimecaller',
		description: '+60 ability power, +300 health. Rime: harmful spells slow by 20%',
		tier: 'legendary',
		cost: { gold: 2600 },
		from: ['arcaneLens', 'rubyShard'],
		bonus: { stats: { abilityPower: 60, health: 300 } },
		passive: 'rimecallerRime',
		unique: 'rime',
		tags: ['magic', 'health'],
		suits: ['binder', 'arcanist']
	},
	{
		id: 'bloodreaver',
		name: 'Bloodreaver',
		description: '+45 attack damage, +300 health, 10% of all damage back as health. Frenzy: the lower its health, the faster it attacks',
		tier: 'legendary',
		cost: { gold: 3100 },
		from: ['brutalAxe', 'huntersKnife'],
		bonus: { stats: { attackDamage: 45, health: 300, omnivamp: 0.1 } },
		passive: 'bloodreaverFrenzy',
		unique: 'frenzy',
		tags: ['attack', 'health', 'sustain'],
		suits: ['reaver']
	},
	{
		id: 'nightfang',
		name: 'Nightfang',
		description: '+55 attack damage, ignores 18 armor. A hero killed makes its abilities ready again, but its ultimate',
		tier: 'legendary',
		cost: { gold: 2900 },
		from: ['serratedEdge', 'ironSword'],
		bonus: { stats: { attackDamage: 55, lethality: 18 } },
		passive: 'nightfangHunt',
		unique: 'nightfang',
		tags: ['attack'],
		suits: ['stalker']
	},
	{
		id: 'shadowveil',
		name: 'Shadowveil',
		description: '+50 attack damage, ignores 15 armor; out of fights, runs 15% faster. Used: unseen for 2 seconds, walking through units. Every 45 seconds',
		tier: 'legendary',
		cost: { gold: 3000 },
		from: ['shadowCowl', 'serratedEdge'],
		bonus: { stats: { attackDamage: 50, lethality: 15 } },
		ability: 'shadowveilVeil',
		passive: 'shadowCowlShroud',
		unique: 'shroud',
		tags: ['attack', 'movement'],
		suits: ['stalker', 'roamer']
	},
	{
		id: 'kingsedge',
		name: 'Kingsedge',
		description: '+55 attack damage, 25% critical chance, critical strikes deal 30% more. Execution: attacks finish a unit left under 10% of its health',
		tier: 'legendary',
		cost: { gold: 3400 },
		from: ['recurveBow', 'ironSword', 'keenGlass'],
		bonus: { stats: { attackDamage: 55, critChance: 0.25, critDamage: 0.3 } },
		passive: 'kingsedgeExecution',
		unique: 'execution',
		tags: ['attack', 'crit', 'late'],
		suits: ['ranger']
	},
	{
		id: 'galeshot',
		name: 'Galeshot',
		description: 'Attacks 40% faster, 20% critical chance, runs 7% faster. Every third attack strikes again',
		tier: 'legendary',
		cost: { gold: 2800 },
		from: ['recurveBow', 'quickDagger'],
		bonus: { stats: { critChance: 0.2 }, percent: { attackSpeed: 0.4, moveSpeed: 0.07 } },
		passive: 'galeshotVolley',
		unique: 'galeshot',
		tags: ['attack-speed', 'crit', 'movement'],
		suits: ['ranger']
	},
	{
		id: 'embercrown',
		name: 'Embercrown',
		description: '+70 ability power, +400 mana. Embers: spells burn, and who they burn heals 40% less for 3 seconds',
		tier: 'legendary',
		cost: { gold: 2900 },
		from: ['runeCodex', 'sapphire'],
		bonus: { stats: { abilityPower: 70, mana: 400 } },
		passive: 'embercrownEmbers',
		unique: 'embers',
		tags: ['magic', 'mana', 'anti-heal'],
		suits: ['arcanist']
	},
	{
		id: 'voidglass',
		name: 'Voidglass',
		description: '+65 ability power, ignores 20% of magic resist. Sunder: who spells hit takes 10% more magic damage for 4 seconds',
		tier: 'legendary',
		cost: { gold: 2800 },
		from: ['arcaneLens', 'spellTome'],
		bonus: { stats: { abilityPower: 65, magicPenetrationPercent: 0.2 } },
		passive: 'voidglassSunder',
		unique: 'sunder',
		tags: ['magic', 'late'],
		suits: ['arcanist', 'stalker']
	},
	{
		id: 'wildheart',
		name: 'Wildheart',
		description: '+35 attack damage, +350 health. Attacks deal 40% more to creeps; Reap cools down half again as fast',
		tier: 'legendary',
		cost: { gold: 2700 },
		from: ['brambleCharm', 'brutalAxe'],
		bonus: { stats: { attackDamage: 35, health: 350 } },
		passive: 'wildheartPassive',
		unique: 'bramble',
		tags: ['attack', 'health', 'jungle'],
		suits: ['roamer']
	},

	// ---- relics: found, never sold
	{
		id: 'emberIdol',
		name: 'Ember Idol',
		description: '+30 ability power. On death, a burst of fire hurts the enemies around for 250',
		tier: 'relic',
		cost: { gold: 800 },
		bonus: { stats: { abilityPower: 30 } },
		passive: 'emberIdolBurst',
		unique: 'emberIdol',
		tags: ['magic']
	},
	{
		id: 'ringOfTheOldKing',
		name: 'Ring of the Old King',
		description: '+5 armor. Each enemy unit that dies near pays 25 gold',
		tier: 'relic',
		cost: { gold: 1000 },
		bonus: { stats: { armor: 5 } },
		passive: 'oldKingsTithe',
		unique: 'oldKingsTithe',
		tags: ['defence']
	},
	{
		id: 'wolfhideCharm',
		name: 'Wolfhide Charm',
		description: '+150 health. At night a spirit wolf walks at its side',
		tier: 'relic',
		cost: { gold: 900 },
		bonus: { stats: { health: 150 } },
		passive: 'wolfhideCompanion',
		unique: 'wolfhide',
		tags: ['health', 'jungle']
	}
]
