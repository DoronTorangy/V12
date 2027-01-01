/** Harrow, the Whalebane: a hunter of the largest one there is. His irons are for whoever has the most health */
import { type BuffDef, defineHook, type EntityState, heroState, type UnitTypeDef } from '@v12-engine/engine'
import { along, foe, great, innate } from '../kit'
import type { HeroPart } from './part'

/** From so much health on an enemy is big game: a part more for each hundred beyond, and no more than the most */
export const BIG = { from: 500, perHundred: 0.012, most: 0.3 } as const
export const bigger = (health: number): number => Math.min(Math.max(((health - BIG.from) / 100) * BIG.perHundred, 0), BIG.most)

const unit: UnitTypeDef = {
	id: 'whalebane',
	name: 'Harrow',
	description: 'The last of a crew of forty. The rope about his hand is the one he should have let go.',
	kind: 'unit',
	radius: 0.55,
	tags: ['hero', 'marksman'],
	stats: {
		health: 600,
		healthRegen: 1,
		mana: 300,
		manaRegen: 1.5,
		attackDamage: 62,
		attackSpeed: 0.64,
		attackRange: 5.8,
		armor: 26,
		magicResist: 30,
		moveSpeed: 4.25
	},
	sight: 13,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 7.5, projectileSpeed: 22 }],
	hero: {
		growth: {
			stats: { health: 96, mana: 38, attackDamage: 3.4, armor: 4, magicResist: 1.2, healthRegen: 0.1, manaRegen: 0.08 },
			percent: { attackSpeed: 0.026 }
		},
		learns: ['runthrough', 'sealegs', 'reelin', 'lastiron'],
		innate: 'biggame'
	}
}

const abilities = [
	innate({
		id: 'biggame',
		name: 'Big Game',
		description: 'The more health an enemy can have, the harder his irons hit: 1.2% for each 100 of it past 500, and 30% at the most',
		effects: []
	}),
	along({
		id: 'runthrough',
		name: 'Run Through',
		description: 'A lance thrown flat through everybody in line: {damage} physical damage',
		hotkey: 'Q',
		range: 10,
		manaCost: [55, 60, 65, 70],
		cooldown: [9, 8, 7, 6],
		castTime: 0.35,
		effects: [
			{
				type: 'missile',
				speed: 22,
				distance: 10,
				radius: 0.6,
				kinds: ['unit'],
				effects: [{ type: 'damage', amount: [70, 115, 160, 205], scaling: { attackDamage: 0.75 }, damageType: 'physical' }]
			}
		]
	}),
	along({
		id: 'sealegs',
		name: 'Sea Legs',
		description:
			'Rolls {distance} cells. His next iron is thrown at once, and whoever it hits bleeds for 3 seconds: 10, 16, 22 or 28 physical damage every half second, and a tenth of his attack',
		hotkey: 'W',
		range: 3.2,
		manaCost: 40,
		cooldown: [12, 10.5, 9, 7.5],
		castTime: 0,
		// away from who is on top of him, and never towards anybody
		ai: ({ enemies }, caster) => {
			const near = enemies.find((one) => (one.x - caster.x) ** 2 + (one.z - caster.z) ** 2 < 16)
			return near ? { point: { x: caster.x * 2 - near.x, z: caster.z * 2 - near.z } } : null
		},
		effects: [{ type: 'dash', distance: 3.2, speed: 14 }, { type: 'resetAttack' }, { type: 'buff', buff: 'rc.sealegs', on: 'caster' }],
		passive: [{ type: 'onHit', whileBuff: 'rc.sealegs', consumes: true, effects: [{ type: 'buff', buff: 'rc.bleeding' }] }]
	}),
	along({
		id: 'reelin',
		name: 'Reel In',
		description: 'An iron on a line. The first enemy hero it meets takes {damage} physical damage and is dragged to his feet, slowed for a second',
		hotkey: 'E',
		range: 8.5,
		manaCost: 70,
		cooldown: [18, 16.5, 15, 13.5],
		castTime: 0.3,
		effects: [
			{
				type: 'missile',
				speed: 21,
				distance: 8.5,
				radius: 0.5,
				pierce: false,
				only: 'heroes',
				effects: [
					{ type: 'damage', amount: [60, 95, 130, 165], scaling: { attackDamage: 0.5 }, damageType: 'physical' },
					{ type: 'pull', seconds: 0.5, effects: [{ type: 'buff', buff: 'rc.slowed', duration: 1 }] }
				]
			}
		]
	}),
	great(
		foe({
			id: 'lastiron',
			name: 'The Last Iron',
			description:
				'The one he has kept, across half a screen at an enemy hero: {damage} physical damage, and a quarter, 30% or 35% of the health they have lost',
			hotkey: 'R',
			targets: { enemies: true, heroes: true, kinds: ['unit'] },
			range: 14,
			castTime: 0.7,
			// for the end of somebody
			ai: ({ enemies, registry }, caster) => {
				const left = (one: EntityState) => one.health / (one.maxHealth ?? one.health)
				const [worst] = enemies
					.filter((one) => registry.unit(one.type).hero && left(one) < 0.45 && (one.x - caster.x) ** 2 + (one.z - caster.z) ** 2 < 14 ** 2)
					.sort((a, b) => left(a) - left(b))
				return worst ? { point: { x: worst.x, z: worst.z }, target: worst.id } : null
			},
			effects: [
				{
					type: 'missile',
					homing: true,
					speed: 24,
					effects: [
						{
							type: 'damage',
							amount: [200, 300, 400],
							scaling: { attackDamage: 0.7 },
							byMissingHealth: [0.25, 0.3, 0.35],
							damageType: 'physical'
						}
					]
				}
			]
		})
	)
]

const buffs: BuffDef[] = [
	{ id: 'rc.sealegs', name: 'Sea Legs', description: 'The next iron bleeds', duration: 4, stacking: 'refresh' },
	{
		id: 'rc.bleeding',
		name: 'Bleeding',
		harmful: true,
		duration: 3,
		stacking: 'refresh',
		onTick: { every: 0.5, effects: [{ type: 'damage', amount: [10, 16, 22, 28], scaling: { attackDamage: 0.1 }, damageType: 'physical' }] }
	}
]

export const harrow: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	hooks: [
		defineHook({
			hook: 'beforeDamage',
			id: 'rc.harrow.biggame',
			run(_world, event) {
				const { source, target, ability } = event
				if (source?.def.id !== unit.id || !source.has(heroState) || !target.isUnit) return
				// (his irons, not what he bought)
				if (event.attack || (ability && unit.hero!.learns.includes(ability))) event.amount *= 1 + bigger(target.maxHealth)
			}
		})
	]
}
