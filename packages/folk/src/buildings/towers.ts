/** The five towers: each guards in its race's own way. What theirs do on a hit are the abilities of `towerAbilities` */
import type { AbilityDef, BuffDef, UnitTypeDef } from '@v12-engine/engine'
import { BASE_RULE } from './rule'

/** An attack of a tower: how it lets go, how far it looks, how fast what it shoots flies */
const shoots = (range: number, speed: number, air = true): UnitTypeDef['attacks'] => [
	{ damagePoint: 0.3, acquisitionRange: range, projectileSpeed: speed, targets: air ? ['ground', 'air'] : ['ground'] }
]

export const towers: Record<string, Partial<UnitTypeDef>> = {
	gibbetlight: {
		stats: { health: 820, attackDamage: 30, attackSpeed: 1 / 1.5, attackRange: 8 },
		attacks: shoots(8, 18),
		abilities: ['spoutbrine']
	},
	slagspout: {
		stats: { health: 900, attackDamage: 34, attackSpeed: 1 / 1.9, attackRange: 7 },
		attacks: [{ damagePoint: 0.3, acquisitionRange: 7, projectileSpeed: 13, targets: ['ground'], splash: 1.8 }],
		abilities: ['flueburn']
	},
	impaler: {
		stats: { health: 660, attackDamage: 62, attackSpeed: 1 / 2.4, attackRange: 11 },
		attacks: shoots(11, 34),
		abilities: ['packup']
	},
	watchingtree: {
		stats: { health: 590, attackDamage: 15, attackSpeed: 2, attackRange: 7 },
		attacks: shoots(7, 26),
		abilities: ['needlehush']
	},
	gazingskull: {
		stats: { health: 780, attackDamage: 27, attackSpeed: 1 / 1.5, attackRange: 8 },
		attacks: [{ damagePoint: 0.3, acquisitionRange: 8, projectileSpeed: 22, damageType: 'magic', targets: ['ground', 'air'] }],
		trueSight: 9,
		abilities: ['stare']
	}
}

export const towerAbilities: AbilityDef[] = [
	{
		id: 'spoutbrine',
		name: 'Brine',
		description: 'Whoever it hits is 30% slower for 2.5 seconds',
		target: 'passive',
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'brined' }] }]
	},
	{
		id: 'flueburn',
		name: 'Slag',
		description: 'Whoever it splashes burns for 7 a second, 4 seconds long',
		target: 'passive',
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'burning', radius: 1.8, affects: 'enemies', layers: ['ground'] }] }]
	},
	{
		id: 'needlehush',
		name: 'Among the trees',
		description: `Enemies see it from within ${BASE_RULE.blindlantern.seen}, or once it shoots`,
		target: 'passive',
		effects: [{ type: 'buff', buff: 'hushed' }]
	},
	{
		id: 'stare',
		name: 'Stare',
		description: 'It sees the unseen, and whoever it has looked at is hurt more by everyone, up to five times',
		target: 'passive',
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'soured', stack: true }] }]
	}
]

export const towerBuffs: BuffDef[] = [{ id: 'hushed', name: 'Among the trees', camouflage: BASE_RULE.blindlantern.seen }]
