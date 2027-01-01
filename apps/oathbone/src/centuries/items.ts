/** The items of the mode's first step (`design/red-centuries/items.md`): every great one is made of two parts */
import type { AbilityDef, BuffDef, ItemDef } from '@v12-engine/engine'

export const items: ItemDef[] = [
	// ---- parts
	{
		id: 'rc.rustblade',
		name: 'Rust Blade',
		description: '12 attack',
		tier: 'basic',
		cost: { gold: 400 },
		bonus: { stats: { attackDamage: 12 } },
		tags: ['attack']
	},
	{
		id: 'rc.quickstring',
		name: 'Quickstring',
		description: '15% attack speed',
		tier: 'basic',
		cost: { gold: 400 },
		bonus: { percent: { attackSpeed: 0.15 } },
		tags: ['attack']
	},
	{
		id: 'rc.barbedpoint',
		name: 'Barbed Point',
		description: '12% chance to hit twice as hard',
		tier: 'basic',
		cost: { gold: 600 },
		bonus: { stats: { critChance: 0.12 } },
		tags: ['attack']
	},
	{
		id: 'rc.cinderrod',
		name: 'Cinder Rod',
		description: '25 magic power',
		tier: 'basic',
		cost: { gold: 500 },
		bonus: { stats: { abilityPower: 25 } },
		tags: ['magic']
	},
	{
		id: 'rc.blacksand',
		name: 'Black Sand',
		description: 'Abilities ready 8% sooner',
		tier: 'basic',
		cost: { gold: 500 },
		bonus: { stats: { abilityHaste: 8.7 } },
		tags: ['magic']
	},
	{
		id: 'rc.oxheart',
		name: 'Ox Heart',
		description: '200 health',
		tier: 'basic',
		cost: { gold: 500 },
		bonus: { stats: { health: 200 } },
		tags: ['defence']
	},
	// ---- boots
	{
		id: 'rc.wornboots',
		name: 'Worn Boots',
		description: 'A little faster',
		tier: 'basic',
		group: 'boots',
		cost: { gold: 300 },
		bonus: { stats: { moveSpeed: 0.35 } },
		tags: ['boots']
	},
	// ---- great ones
	{
		id: 'rc.ninefoldstring',
		name: 'Ninefold String',
		description: '35% attack speed, 20% chance to hit twice as hard. Every third attack strikes two more enemies near for half',
		tier: 'legendary',
		cost: { gold: 2700 },
		from: ['rc.quickstring', 'rc.barbedpoint'],
		bonus: { stats: { critChance: 0.2 }, percent: { attackSpeed: 0.35 } },
		passive: 'rc.ninefold',
		unique: 'ninefold',
		tags: ['attack']
	},
	{
		id: 'rc.echoskull',
		name: 'Echo Skull',
		description: '60 magic power, abilities ready 15% sooner. Every 10 seconds, the first ability that hits hits a second time, half as hard',
		tier: 'legendary',
		cost: { gold: 2700 },
		from: ['rc.cinderrod', 'rc.blacksand'],
		bonus: { stats: { abilityPower: 60, abilityHaste: 17.6 } },
		passive: 'rc.echo',
		unique: 'echo',
		tags: ['magic']
	},
	{
		id: 'rc.skipstone',
		name: 'Skipstone',
		description: '300 health, abilities ready 10% sooner. Use: you are over there. Not within 3 seconds of being hurt by a hero',
		tier: 'legendary',
		cost: { gold: 2600 },
		from: ['rc.oxheart', 'rc.blacksand'],
		bonus: { stats: { health: 300, abilityHaste: 11.1 } },
		ability: 'rc.skip',
		tags: ['defence']
	}
]

export const itemAbilities: AbilityDef[] = [
	{
		id: 'rc.ninefold',
		name: 'Ninefold String',
		description: 'Every third attack strikes two more near',
		target: 'passive',
		effects: [
			{
				type: 'onHit',
				every: 3,
				effects: [{ type: 'damage', amount: 0, scaling: { attackDamage: 0.5 }, damageType: 'physical', radius: 3.5, affects: 'enemies', limit: 3 }]
			}
		]
	},
	{
		id: 'rc.echo',
		name: 'Echo Skull',
		description: 'The first ability that hits hits a second time',
		target: 'passive',
		effects: [{ type: 'onAbilityHit', cooldown: 10, effects: [{ type: 'damage', amount: 0, byDamage: 0.5 }] }]
	},
	{
		id: 'rc.skip',
		name: 'Skipstone',
		description: 'At once {distance} cells away. Not within 3 seconds of being hurt by a hero',
		target: 'direction',
		cooldown: 16,
		effects: [{ type: 'blink', distance: 5.5 }]
	}
]

export const itemBuffs: BuffDef[] = []
