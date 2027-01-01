/** Vaela, the Krakenbride: a mage who holds ground. Whoever stays where she wants them gets wet, and what is below comes for the wet */
import {
	applyBuff,
	type BuffDef,
	defineHook,
	type EffectDef,
	type Entity,
	hasBuff,
	heroState,
	statsOf,
	summoned,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, great, innate, spot } from '../kit'
import type { HeroPart } from './part'

/** An arm that fights, and one that only comes up to strike */
const ARM = 'rc.krakenarm'
const STRIKES = 'rc.strikingarm'
/** The part of their attacks that goes wide in the ink */
const MISSES = 0.6

const unit: UnitTypeDef = {
	id: 'krakenbride',
	name: 'Vaela',
	description: 'Orsen’s daughter, wed to what lies under the harbor so that it would leave the harbor alone.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'mage'],
	stats: {
		health: 570,
		healthRegen: 1,
		mana: 430,
		manaRegen: 2.4,
		attackDamage: 51,
		attackSpeed: 0.63,
		attackRange: 5.9,
		armor: 23,
		magicResist: 30,
		moveSpeed: 4.2
	},
	sight: 13,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8, projectileSpeed: 16 }],
	hero: {
		growth: {
			stats: { health: 95, mana: 48, attackDamage: 3, armor: 4, magicResist: 1.2, healthRegen: 0.1, manaRegen: 0.14 },
			percent: { attackSpeed: 0.015 }
		},
		learns: ['blackwater', 'grasp', 'inkcloud', 'krakenrise'],
		innate: 'wedbelow'
	}
}

/** One more wet mark, on whom an ability of hers reached; each says it once a cast, however often it hurts */
const wets = (area: Pick<EffectDef, 'radius' | 'affects'> = {}): EffectDef => ({ type: 'buff', buff: 'rc.wet', stack: true, ...area })

const abilities = [
	innate({
		id: 'wedbelow',
		name: 'Wed Below',
		description:
			'Her abilities leave a wet mark for 6 seconds. At the third an arm comes up and strikes that enemy: 40 damage and 9 for each of her levels, and a third of her magic power',
		effects: []
	}),
	along({
		id: 'blackwater',
		name: 'Black Water',
		description: 'A spear of dark water through everybody in line: {damage} up close, and up to two thirds more at its far end',
		hotkey: 'Q',
		range: 9,
		manaCost: [50, 60, 70, 80],
		cooldown: [7, 6.5, 6, 5.5],
		effects: [
			{
				type: 'missile',
				speed: 18,
				distance: 9,
				radius: 0.6,
				effects: [{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.55 }, byDistance: { per: 0.075, most: 1.67 } }, wets()]
			}
		]
	}),
	spot({
		id: 'grasp',
		name: 'Grasp',
		description: 'Two arms come up and fight there for 8 seconds. As they come, {damage} to enemies on that spot',
		hotkey: 'W',
		range: 6.5,
		manaCost: [70, 80, 90, 100],
		cooldown: [16, 15, 14, 13],
		effects: [
			{ type: 'damage', amount: [60, 90, 120, 150], scaling: { abilityPower: 0.4 }, radius: 2, affects: 'enemies' },
			wets({ radius: 2, affects: 'enemies' }),
			{ type: 'spawn', unit: ARM, duration: 8, ring: { count: 2, radius: 1.4 } }
		]
	}),
	spot({
		id: 'inkcloud',
		name: 'Inkcloud',
		description: 'A cloud of ink for 4 seconds: enemies in it are slow, and most of their attacks miss. {damage} to who comes into it',
		values: { damage: { amount: [60, 90, 120, 150], scaling: { abilityPower: 0.4 } } },
		hotkey: 'E',
		range: 7.5,
		manaCost: 70,
		cooldown: [16, 15, 14, 13],
		effects: [
			{
				type: 'zone',
				radius: 2.8,
				duration: 4,
				affects: 'enemies',
				effects: [{ type: 'buff', buff: 'rc.inked', radius: 2.8, affects: 'enemies' }],
				onEnter: [{ type: 'damage', amount: [60, 90, 120, 150], scaling: { abilityPower: 0.4 } }, wets()]
			}
		]
	}),
	great(
		spot({
			id: 'krakenrise',
			name: 'Krakenrise',
			description: 'It comes up itself: {damage} to everybody within, thrown into the air for a second, and a ring of five arms stays for 10',
			hotkey: 'R',
			range: 8,
			castTime: 0.5,
			effects: [
				{
					type: 'after',
					delay: 0.5,
					effects: [
						{ type: 'damage', amount: [180, 290, 400], scaling: { abilityPower: 0.8 }, radius: 3.4, affects: 'enemies' },
						{ type: 'buff', buff: 'rc.thrown', duration: 1, radius: 3.4, affects: 'enemies' },
						wets({ radius: 3.4, affects: 'enemies' }),
						{ type: 'spawn', unit: ARM, duration: 10, ring: { count: 5, radius: 3 } }
					]
				}
			]
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.wet',
		name: 'Wed Below',
		description: 'At the third mark an arm comes up',
		harmful: true,
		duration: 6,
		stacking: 'refresh',
		maxStacks: 3,
		onMaxStacks: [
			{ type: 'removeBuff', buff: 'rc.wet' },
			{ type: 'spawn', unit: STRIKES, duration: 1.2 },
			{ type: 'damage', amount: 40, scaling: { level: 9, abilityPower: 0.33 } }
		]
	},
	{
		id: 'rc.inked',
		name: 'Inked',
		description: 'Slow, and most attacks miss',
		harmful: true,
		duration: 0.5,
		stacking: 'refresh',
		percent: { moveSpeed: [-0.25, -0.3, -0.35, -0.4] }
	},
	{
		id: 'rc.armstrong',
		name: 'Of the deep',
		dispellable: false,
		stats: { health: [0, 90, 180, 270], attackDamage: [0, 12, 24, 36] },
		change: (world, _arm, { source }) => {
			const bride = world.get(source)
			return bride && { stats: { attackDamage: statsOf(world, bride).abilityPower * 0.15 } }
		}
	}
]

const arm = (id: string, more: Partial<UnitTypeDef>): UnitTypeDef => ({
	id,
	name: 'Arm',
	kind: 'unit',
	radius: 0.45,
	tags: ['arm'],
	stats: { health: 280, attackDamage: 28, attackSpeed: 0.7, attackRange: 2, armor: 20, magicResist: 20 },
	sight: 6,
	supply: 0,
	corpse: false,
	...more
})

/** An arm is as strong as Grasp is learnt, and what it kills is hers */
function grow(world: World, one: Entity): void {
	for (const bride of world.index.with(heroState, one.owner)) {
		if (bride.def.id !== unit.id) continue
		one.set(summoned, { by: bride.id })
		applyBuff(world, one, 'rc.armstrong', Infinity, bride, Math.max(bride.abilities.find(({ id }) => id === 'grasp')?.level ?? 1, 1))
	}
}

export const vaela: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	units: [
		arm(ARM, { attacks: [{ damagePoint: 0.45, acquisitionRange: 3 }], bounty: [10, 10], xp: 15 }),
		arm(STRIKES, { stats: { health: 1 }, sight: 1, invulnerable: true, ignored: true })
	],
	looksAs: { [ARM]: 'krakenarm', [STRIKES]: 'krakenarm' },
	hooks: [
		defineHook({
			hook: 'spawn',
			id: 'rc.vaela.arms',
			run(world, one) {
				if (one.def.id === ARM) grow(world, one)
			}
		}),
		defineHook({
			hook: 'beforeAttack',
			id: 'rc.vaela.ink',
			run(world, event) {
				if (event.attacker.buffs.length && hasBuff(event.attacker, 'rc.inked') && world.rng.next() < MISSES) event.miss = true
			}
		})
	]
}
