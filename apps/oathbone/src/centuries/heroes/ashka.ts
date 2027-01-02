/** Ashka, the Cinderhart: a fighter who dives in. She comes with heat saved up, and does not stay down */
import type { BuffDef, UnitTypeDef } from '@v12-engine/engine'
import { hasBuff } from '@v12-engine/engine'
import { along, great, innate, self, spot } from '../kit'
import type { HeroPart } from './part'

const unit: UnitTypeDef = {
	id: 'cinderhart',
	name: 'Ashka',
	description: 'Queen of Coldforge. She made the bargain, because the children were freezing that night.',
	kind: 'unit',
	radius: 0.55,
	tags: ['hero', 'fighter'],
	stats: {
		health: 610,
		healthRegen: 1.5,
		mana: 310,
		manaRegen: 1.7,
		attackDamage: 60,
		attackSpeed: 0.68,
		attackRange: 1.4,
		armor: 31,
		magicResist: 31,
		moveSpeed: 4.35
	},
	sight: 13,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }],
	hero: {
		growth: {
			stats: { health: 98, mana: 40, attackDamage: 3.4, armor: 4.2, magicResist: 1.4, healthRegen: 0.14, manaRegen: 0.1 },
			percent: { attackSpeed: 0.022 }
		},
		learns: ['heartfire', 'burntquills', 'cinderleap', 'phoenixfire'],
		innate: 'bankedcoals'
	}
}

const abilities = [
	innate({
		id: 'bankedcoals',
		name: 'Banked Coals',
		description:
			'Out of fights for 4 seconds she begins to store heat, up to four coals. Each of her next blows spends one: it hurts more, sets alight, and warms her back',
		effects: [{ type: 'outOfFights', buff: 'rc.banking', after: 4 }]
	}),
	self({
		id: 'heartfire',
		name: 'Heartfire',
		description: 'Opens the ember at her heart: {damage} to all around her, who are set alight',
		hotkey: 'Q',
		manaCost: [50, 55, 60, 65],
		cooldown: [8, 7.5, 7, 6.5],
		effects: [
			{ type: 'damage', amount: [65, 105, 145, 185], scaling: { abilityPower: 0.55, attackDamage: 0.3 }, radius: 3.2, affects: 'enemies' },
			{ type: 'buff', buff: 'rc.alight', radius: 3.2, affects: 'enemies' }
		]
	}),
	along({
		id: 'burntquills',
		name: 'Burnt Quills',
		description: 'A fan of burning feathers through everybody before her: {damage}. Whoever burns already is slowed, and the rest are set alight',
		hotkey: 'W',
		range: 7,
		manaCost: 50,
		cooldown: [10, 9, 8, 7],
		// (all seven of them, and not the one in the middle)
		aim: { shape: 'cone', length: 7, angle: 0.93 },
		effects: [
			{
				type: 'missile',
				count: 7,
				spread: 0.8,
				speed: 18,
				distance: 7,
				radius: 0.45,
				effects: [
					{
						type: 'if',
						// (Marrow's fire is a fire too)
						target: (_context, one) => hasBuff(one, 'rc.alight') || hasBuff(one, 'rc.charred'),
						effects: [{ type: 'buff', buff: 'rc.scorched' }]
					},
					{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.5, attackDamage: 0.3 } },
					{ type: 'buff', buff: 'rc.alight' }
				]
			}
		]
	}),
	spot({
		id: 'cinderleap',
		name: 'Cinderleap',
		description: 'Over their heads and down among them: {damage} where she lands, and the ground burns for 3 seconds',
		hotkey: 'E',
		target: 'direction',
		range: 5.5,
		manaCost: 60,
		cooldown: [16, 14.5, 13, 11.5],
		castTime: 0.1,
		effects: [
			{
				type: 'dash',
				distance: 5.5,
				speed: 14,
				leap: 2.2,
				effects: [
					{ type: 'damage', amount: [60, 100, 140, 180], scaling: { abilityPower: 0.5, attackDamage: 0.3 }, radius: 2.3, affects: 'enemies' },
					{
						type: 'zone',
						radius: 2.3,
						duration: 3,
						affects: 'enemies',
						effects: [{ type: 'buff', buff: 'rc.alight', radius: 2.3, affects: 'enemies' }]
					}
				]
			}
		]
	}),
	great(
		self({
			id: 'phoenixfire',
			name: 'Phoenixfire',
			description:
				'She is a fire for 8 seconds: all near her burn, and her blows are faster. If she falls in it, she gets up again with a third of her health',
			hotkey: 'R',
			cooldown: [110, 95, 80],
			castTime: 0.4,
			effects: [{ type: 'buff', buff: 'rc.aflame', on: 'caster' }]
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.banking',
		name: 'Banked Coals',
		description: 'Storing heat',
		onTick: { every: 1.5, effects: [{ type: 'buff', buff: 'rc.coals', stack: true, on: 'caster' }] }
	},
	{
		id: 'rc.coals',
		name: 'Coals',
		description: 'Her next blows burn, and warm her back',
		maxStacks: 4,
		dispellable: false,
		passive: [
			{
				type: 'onHit',
				whileBuff: 'rc.coals',
				consumes: true,
				effects: [
					{ type: 'damage', amount: 12, scaling: { level: 3, abilityPower: 0.1 } },
					{ type: 'buff', buff: 'rc.alight' },
					{ type: 'heal', amount: 16, scaling: { level: 4, abilityPower: 0.1 }, on: 'caster' }
				]
			}
		]
	},
	{
		id: 'rc.alight',
		name: 'Alight',
		harmful: true,
		duration: 3,
		stacking: 'refresh',
		tags: ['fire'],
		onTick: { every: 0.5, effects: [{ type: 'damage', amount: 4, scaling: { level: 0.9, abilityPower: 0.03 } }] }
	},
	{ id: 'rc.scorched', name: 'Burnt Quills', harmful: true, duration: 1.75, stacking: 'refresh', percent: { moveSpeed: [-0.3, -0.35, -0.4, -0.45] } },
	{
		id: 'rc.aflame',
		name: 'Phoenixfire',
		duration: 8,
		percent: { attackSpeed: [0.25, 0.35, 0.45], moveSpeed: 0.12 },
		onTick: {
			every: 0.5,
			effects: [{ type: 'damage', amount: [14, 22, 30], scaling: { abilityPower: 0.08, attackDamage: 0.05 }, radius: 3.2, affects: 'enemies' }]
		},
		passive: [
			{
				type: 'onFatal',
				health: 1 / 3,
				cooldown: 20,
				effects: [
					{ type: 'damage', amount: [100, 160, 220], scaling: { abilityPower: 0.4 }, radius: 4, affects: 'enemies' },
					{ type: 'buff', buff: 'rc.ashka.risen', on: 'caster' }
				]
			}
		]
	},
	{ id: 'rc.ashka.risen', name: 'Risen', description: 'Cannot be hurt yet', duration: 0.75, invulnerable: true }
]

export const ashka: HeroPart = { unit, build: 'attack', abilities, buffs }
