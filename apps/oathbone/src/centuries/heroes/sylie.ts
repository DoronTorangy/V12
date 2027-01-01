/** Sylie, the Palewing: a healer for the bottom lane. What she gives her own, a moth takes out of the other side */
import { type BuffDef, defineComponent, defineListener, healed, heroState, launchMissile, type UnitTypeDef } from '@v12-engine/engine'
import { along, great, heroesNear, innate, self, spot } from '../kit'
import type { HeroPart } from './part'

/** When a moth last left somebody: one of them lets go of one every few seconds */
const moth = defineComponent<{ at: number }>({ id: 'rc.moth' })
const REST = 2.5
const FLIES = 7

const unit: UnitTypeDef = {
	id: 'palewing',
	name: 'Sylie',
	description: 'Born in the wood, never told what for: the whitest thing in it.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'support'],
	stats: {
		health: 560,
		healthRegen: 1.2,
		mana: 420,
		manaRegen: 2.6,
		attackDamage: 50,
		attackSpeed: 0.66,
		attackRange: 1.4,
		armor: 28,
		magicResist: 32,
		moveSpeed: 4.35
	},
	sight: 13,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }],
	hero: {
		growth: { stats: { health: 90, mana: 50, attackDamage: 3, armor: 4, magicResist: 1.4, healthRegen: 0.12, manaRegen: 0.16 } },
		learns: ['boneneedle', 'moonwell', 'moonfall', 'moonrise'],
		innate: 'totheflame'
	}
}

const abilities = [
	innate({
		id: 'totheflame',
		name: 'To the Flame',
		description:
			'Whenever she heals a hero, a moth leaves them for the nearest enemy hero: 15 damage and 5 for each of her levels, and a fifth of her magic power',
		effects: []
	}),
	along({
		id: 'boneneedle',
		name: 'Bone Needle',
		description: 'A needle that hurts the first enemy it meets for {damage} and slows them. A second one into the same enemy holds them for a second',
		hotkey: 'Q',
		range: 9,
		manaCost: 45,
		cooldown: [6, 5.5, 5, 4.5],
		effects: [
			{
				type: 'missile',
				speed: 19,
				distance: 9,
				radius: 0.4,
				pierce: false,
				effects: [
					{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.5 } },
					{
						type: 'if',
						target: { buff: 'rc.needled' },
						effects: [
							{ type: 'buff', buff: 'rc.rooted', duration: 1 },
							{ type: 'removeBuff', buff: 'rc.needled' }
						],
						otherwise: [{ type: 'buff', buff: 'rc.needled' }]
					}
				]
			}
		]
	}),
	spot({
		id: 'moonwell',
		name: 'Moonwell',
		description: 'A pool of light for 5 seconds: allies who stand in it get back {heal} health every quarter of a second',
		hotkey: 'W',
		range: 7,
		manaCost: [70, 80, 90, 100],
		cooldown: [15, 14, 13, 12],
		effects: [
			{
				type: 'zone',
				radius: 2.4,
				duration: 5,
				affects: 'allies',
				effects: [{ type: 'heal', amount: [5, 7.5, 10, 12.5], scaling: { abilityPower: 0.035 }, radius: 2.4, affects: 'allies' }]
			}
		]
	}),
	self({
		id: 'moonfall',
		name: 'Moonfall',
		description: 'Moonlight falls around her: {damage} to enemies in it, and {heal} health to her own',
		hotkey: 'E',
		manaCost: [60, 70, 80, 90],
		cooldown: [10, 9.5, 9, 8.5],
		effects: [
			{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.5 }, radius: 3.4, affects: 'enemies' },
			{ type: 'heal', amount: [45, 70, 95, 120], scaling: { abilityPower: 0.35 }, radius: 3.4, affects: 'allies' }
		]
	}),
	great(
		self({
			id: 'moonrise',
			name: 'Moonrise',
			description: 'For 3 seconds no hero of hers near her can die, whatever is done to them',
			hotkey: 'R',
			cooldown: [110, 95, 80],
			castTime: 0.3,
			effects: [{ type: 'buff', buff: 'rc.moonlit', radius: 7, affects: 'allies', only: 'heroes' }]
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.needled',
		name: 'Bone Needle',
		description: 'The next needle holds',
		harmful: true,
		duration: 4,
		stacking: 'refresh',
		percent: { moveSpeed: -0.25 }
	},
	{
		id: 'rc.moonlit',
		name: 'Moonrise',
		description: 'Cannot die',
		duration: 3,
		stacking: 'refresh',
		minHealth: 1,
		onEnd: [{ type: 'heal', amount: [100, 175, 250], scaling: { abilityPower: 0.4 } }]
	}
]

export const sylie: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	components: [moth],
	listeners: [
		defineListener({
			id: 'rc.sylie.moth',
			event: healed,
			run(world, { target: entity, source }) {
				if (source?.def.id !== unit.id || !entity.alive || !entity.has(heroState)) return
				if (world.time - (entity.get(moth)?.at ?? -REST) < REST) return
				const [enemy] = heroesNear(world, entity, FLIES, 'enemies')
					.filter((one) => world.isVisibleTo(one, world.player(source.owner).team))
					.sort(
						(a, b) => (a.pos.x - entity.pos.x) ** 2 + (a.pos.z - entity.pos.z) ** 2 - (b.pos.x - entity.pos.x) ** 2 - (b.pos.z - entity.pos.z) ** 2
					)
				if (!enemy) return
				entity.set(moth, { at: world.time })
				launchMissile(
					{ world, caster: source, ability: world.registry.ability('totheflame'), level: 1, target: enemy, point: { ...enemy.pos }, origin: entity },
					{ type: 'missile', homing: true, speed: 9, effects: [{ type: 'damage', amount: 15, scaling: { level: 5, abilityPower: 0.2 } }] }
				)
			}
		})
	]
}
