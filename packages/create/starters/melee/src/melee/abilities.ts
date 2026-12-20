import type { AbilityDef, BuffDef } from '@v12-engine/engine'

export const buffs: BuffDef[] = [
	{ id: 'stunned', name: 'Stunned', description: 'Cannot do anything', harmful: true, stun: true },
	{
		id: 'burrowed',
		name: 'Burrowed',
		description: 'In the ground: unseen without detection, cannot move or attack, and heals 6 a second',
		invisible: true,
		root: true,
		disarm: true,
		stats: { healthRegen: 6 },
		dispellable: false
	},
	{
		id: 'defend',
		name: 'Defend',
		description: 'Shield raised: +24 armor, 30% slower',
		duration: 10,
		stats: { armor: 24 },
		percent: { moveSpeed: -0.3 }
	},
	{ id: 'innerFire', name: 'Inner Fire', description: '+5 attack damage and +18 armor', duration: 30, stats: { attackDamage: 5, armor: 18 } },
	{
		id: 'slow',
		name: 'Slow',
		description: 'Moves 50% and attacks 25% slower',
		duration: 15,
		harmful: true,
		percent: { moveSpeed: -0.5, attackSpeed: -0.25 }
	},
	{ id: 'knockedUp', name: 'Knocked Up', description: 'Thrown into the air, cannot do anything', harmful: true, airborne: true, duration: 1 },
	{
		id: 'manaShield',
		name: 'Mana Shield',
		description: 'A shield takes the damage',
		duration: 8,
		shield: [90, 150, 210],
		shieldScaling: { abilityPower: 0.5 }
	}
]

export const abilities: AbilityDef[] = [
	// ---- creeps
	{
		id: 'clap',
		tags: ['ground'],
		name: 'Thunder Clap',
		description: 'Hits enemies on the ground around for 60 and slows them',
		target: 'none',
		manaCost: 90,
		cooldown: 12,
		castTime: 0.5,
		effects: [
			{ type: 'damage', amount: 60, layers: ['ground'], radius: 3 },
			{ type: 'buff', buff: 'slow', duration: 5, layers: ['ground'], radius: 3 }
		]
	},

	// ---- units
	{
		id: 'manaShield',
		name: 'Mana Shield',
		description: 'Shields a friendly unit against 90 damage (+50% ability power) for 8 seconds',
		hotkey: 'D',
		target: 'unit',
		targets: { allies: true, self: true },
		manaCost: 50,
		cooldown: 6,
		range: 7,
		castTime: 0.3,
		effects: [{ type: 'buff', buff: 'manaShield' }]
	},
	{
		id: 'defend',
		name: 'Defend',
		description: 'Raises the shield for 10 seconds: +24 armor, but 30% slower',
		hotkey: 'D',
		target: 'none',
		cooldown: 16,
		effects: [{ type: 'buff', buff: 'defend', on: 'caster' }]
	},
	{
		id: 'burrow',
		name: 'Burrow',
		description: 'Goes into the ground: unseen without detection, cannot move or attack, and heals. Again to come out',
		hotkey: 'Z',
		target: 'none',
		cooldown: 1,
		castTime: 0.5,
		effects: [{ type: 'toggle', buff: 'burrowed' }]
	},
	{
		id: 'dispelMagic',
		name: 'Dispel Magic',
		description: 'Takes what is good off enemies and what is bad off friends in an area, and deals 200 to what spells brought',
		hotkey: 'C',
		target: 'point',
		range: 8,
		manaCost: 75,
		cooldown: 6,
		castTime: 0.3,
		aim: { shape: 'circle', radius: 3 },
		effects: [{ type: 'dispel', radius: 3, amount: 200 }]
	},
	{
		id: 'raiseDead',
		name: 'Raise Dead',
		description: 'Two corpses near the priest rise as Skeleton Warriors, for 40 seconds',
		hotkey: 'V',
		target: 'none',
		manaCost: 60,
		cooldown: 8,
		castTime: 0.5,
		effects: [{ type: 'raiseDead', unit: 'skeleton', count: 2, radius: 7, duration: 40 }]
	},
	{
		id: 'mirrorImage',
		name: 'Mirror Image',
		description:
			'Two images of the sorceress appear next to her for 25 seconds. They deal a third of her damage and take twice as much. Enemies cannot tell them from her',
		hotkey: 'X',
		target: 'none',
		manaCost: 80,
		cooldown: 15,
		castTime: 0.3,
		effects: [{ type: 'illusion', count: 2, duration: 25, dealt: 1 / 3, taken: 2 }]
	},
	{
		id: 'heal',
		name: 'Heal',
		description: 'Heals a friendly unit for 25 (+30% ability power)',
		// E belongs to the camera
		hotkey: 'R',
		target: 'unit',
		targets: { allies: true, self: false },
		manaCost: 5,
		cooldown: 1,
		range: 6,
		castTime: 0.3,
		autocast: true,
		effects: [{ type: 'heal', amount: 25, scaling: { abilityPower: 0.3 } }]
	},
	{
		id: 'innerFire',
		name: 'Inner Fire',
		description: 'Gives a friendly unit +5 attack damage and +18 armor for 30 seconds',
		hotkey: 'F',
		target: 'unit',
		targets: { allies: true, self: true },
		manaCost: 35,
		cooldown: 1,
		range: 7,
		castTime: 0.4,
		effects: [{ type: 'buff', buff: 'innerFire' }]
	},
	{
		id: 'slow',
		name: 'Slow',
		description: 'Slows an enemy for 15 seconds: moves 50% and attacks 25% slower',
		hotkey: 'W',
		target: 'unit',
		targets: { enemies: true },
		manaCost: 40,
		cooldown: 1,
		range: 7,
		castTime: 0.3,
		autocast: true,
		effects: [{ type: 'buff', buff: 'slow' }]
	},
	{
		id: 'arcaneBlast',
		name: 'Arcane Blast',
		description: 'Deals 45 damage to enemies in a small area (+50% ability power)',
		hotkey: 'B',
		target: 'point',
		manaCost: 75,
		cooldown: 8,
		range: 8,
		castTime: 0.6,
		effects: [{ type: 'damage', amount: 45, scaling: { abilityPower: 0.5 }, radius: 2.5 }]
	}
]
