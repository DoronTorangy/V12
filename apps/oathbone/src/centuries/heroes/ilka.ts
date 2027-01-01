/** Ilka, the Skyquiver: arrows from afar. She is strongest where she has a moment to stand still */
import type { BuffDef, UnitTypeDef } from '@v12-engine/engine'
import { applyBuff, defineComponent, hasBuff } from '@v12-engine/engine'
import { along, great, innate, spot } from '../kit'
import type { HeroPart } from './part'

/** Where she stood when she was last looked at, and since when */
const standing = defineComponent<{ x: number; z: number; since: number }>({ id: 'rc.standing' })
const STILL = 1

const unit: UnitTypeDef = {
	id: 'skyquiver',
	name: 'Ilka',
	description: 'The best shot on the plateau, and she would rather it were never needed.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'marksman'],
	stats: {
		health: 560,
		healthRegen: 0.8,
		mana: 290,
		manaRegen: 1.5,
		attackDamage: 58,
		attackSpeed: 0.68,
		attackRange: 6.6,
		armor: 24,
		magicResist: 30,
		moveSpeed: 4.25
	},
	sight: 13,
	attacks: [{ damagePoint: 0.28, acquisitionRange: 8, projectileSpeed: 26 }],
	hero: {
		growth: {
			stats: { health: 92, mana: 36, attackDamage: 3, armor: 4, magicResist: 1.2, healthRegen: 0.1, manaRegen: 0.08 },
			percent: { attackSpeed: 0.032 }
		},
		learns: ['fanquill', 'updraft', 'falconstep', 'arrowfall'],
		innate: 'stillair'
	}
}

const abilities = [
	innate({
		id: 'stillair',
		name: 'Still Air',
		description: 'Standing still for a second, her next arrow flies farther and hits for a third more, and 15 on top',
		effects: [
			{
				type: 'onHit',
				whileBuff: 'rc.stillair',
				consumes: true,
				effects: [{ type: 'damage', amount: 15, scaling: { attackDamage: 0.33 }, damageType: 'physical' }]
			}
		]
	}),
	along({
		id: 'fanquill',
		name: 'Fanquill',
		description: 'Nine arrows off one string: {damage} physical damage to the first enemy each of them meets, and nobody is hit twice',
		hotkey: 'Q',
		range: 9,
		manaCost: [55, 60, 65, 70],
		cooldown: [9, 8, 7, 6],
		effects: [
			{
				type: 'missile',
				count: 9,
				spread: 0.9,
				speed: 20,
				distance: 9,
				radius: 0.35,
				pierce: false,
				effects: [{ type: 'damage', amount: [60, 95, 130, 165], scaling: { attackDamage: 0.7 }, damageType: 'physical' }]
			}
		]
	}),
	spot({
		id: 'updraft',
		name: 'Updraft',
		description: 'After a moment the ground wind lifts everybody in a small place for a second, and they take {damage}',
		hotkey: 'W',
		range: 8,
		manaCost: 70,
		cooldown: [16, 15, 14, 13],
		effects: [
			{
				type: 'after',
				delay: 0.45,
				effects: [
					{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.6 }, radius: 1.9, affects: 'enemies' },
					{ type: 'buff', buff: 'rc.thrown', duration: 1, radius: 1.9, affects: 'enemies' }
				]
			}
		]
	}),
	along({
		id: 'falconstep',
		name: 'Falcon Step',
		description: 'Glides {distance} cells, over walls too, and shoots faster for 3 seconds',
		hotkey: 'E',
		range: 4.5,
		manaCost: 50,
		cooldown: [18, 16, 14, 12],
		castTime: 0,
		effects: [
			{ type: 'dash', distance: 4.5, speed: 15, leap: 1.4 },
			{ type: 'buff', buff: 'rc.falcon', on: 'caster' }
		]
	}),
	great(
		spot({
			id: 'arrowfall',
			name: 'Arrowfall',
			description:
				'She shoots at the sun, and it answers: arrows all over a field for 5 seconds, {damage} physical damage every quarter of a second, and it slows',
			hotkey: 'R',
			range: 12,
			castTime: 0.5,
			effects: [
				{
					type: 'after',
					delay: 0.5,
					effects: [
						{
							type: 'zone',
							radius: 4.2,
							duration: 5,
							affects: 'enemies',
							effects: [
								{ type: 'damage', amount: [14, 21, 28], scaling: { attackDamage: 0.1 }, damageType: 'physical', radius: 4.2, affects: 'enemies' },
								{ type: 'buff', buff: 'rc.slowed', duration: 0.5, radius: 4.2, affects: 'enemies' }
							]
						}
					]
				}
			]
		})
	)
]

const buffs: BuffDef[] = [
	{ id: 'rc.stillair', name: 'Still Air', description: 'The next arrow flies farther and hits harder', stats: { attackRange: 1.6 } },
	{ id: 'rc.falcon', name: 'Falcon Step', duration: 3, percent: { attackSpeed: [0.2, 0.3, 0.4, 0.5] } }
]

export const ilka: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	components: [standing],
	systems: [
		{
			name: 'rc.ilka.still',
			every: 3,
			update(world) {
				for (const one of world.units.values()) {
					if (one.def.id !== unit.id || !one.alive) continue
					const was = one.get(standing)
					if (!was || (was.x - one.pos.x) ** 2 + (was.z - one.pos.z) ** 2 > 0.01) one.set(standing, { x: one.pos.x, z: one.pos.z, since: world.time })
					else if (world.time - was.since >= STILL && !hasBuff(one, 'rc.stillair')) {
						applyBuff(world, one, 'rc.stillair', undefined, one)
						// (shot off, it takes another second)
						one.set(standing, { ...was, since: world.time })
					}
				}
			}
		}
	]
}
