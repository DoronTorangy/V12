/** Sylie, the Palewing: a healer for the bottom lane. What she gives her own, a moth takes out of the other side */
import {
	type AbilityAiView,
	type BuffDef,
	defineComponent,
	defineListener,
	type EffectDef,
	type Entity,
	healed,
	heroState,
	launchMissile,
	missileHit,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, great, heroesNear, innate, self, spot } from '../kit'
import type { HeroPart } from './part'

/** When a moth last left somebody: one of them lets go of one every few seconds */
const moth = defineComponent<{ at: number }>({ id: 'rc.moth' })
const REST = 2.5
const FLIES = 7

/** Her lantern's moths: how often they go on to somebody else, how far off that may be, and how fast they are */
export const SWARM = { jumps: 5, reach: 6.5, speed: 11 } as const
/** Her road of moonlight: how long, how far to either side of its middle, and for how long */
export const ROAD = { length: 14, width: 1.75, time: 3.5 } as const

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

/** What the moth that leaves a healed hero does */
const MOTH = { amount: 15, scaling: { level: 5, abilityPower: 0.2 } }
/** What the moths do to whoever they come to, one of hers or one of theirs */
const TOUCH: EffectDef[] = [
	{
		type: 'if',
		target: { is: 'ally' },
		effects: [{ type: 'heal', amount: [22, 35, 48, 61], scaling: { abilityPower: 0.17 } }],
		otherwise: [{ type: 'damage', amount: [30, 48, 66, 84], scaling: { abilityPower: 0.22 } }]
	}
]
/** The swarm on its way to the first of them, and to each after that: which one it is says how often it has gone on */
const hop = (): EffectDef & { type: 'missile' } => ({ type: 'missile', homing: true, speed: SWARM.speed, effects: TOUCH })
const HOPS = Array.from({ length: SWARM.jumps }, hop)

/** From whom they are at to the nearest other hero they can find, of either side */
function fliesOn(world: World, sylie: Entity, from: Entity, level: number, next: number): void {
	const { team } = world.player(sylie.owner)
	const [to] = (['allies', 'enemies'] as const)
		.flatMap((whose) => heroesNear(world, from, SWARM.reach, whose))
		.filter((one) => world.areAllies(one.owner, sylie.owner) || world.isVisibleTo(one, team))
		.sort(
			(a, b) => (a.pos.x - from.pos.x) ** 2 + (a.pos.z - from.pos.z) ** 2 - (b.pos.x - from.pos.x) ** 2 - (b.pos.z - from.pos.z) ** 2 || a.id - b.id
		)
	if (to)
		launchMissile(
			{ world, caster: sylie, ability: world.registry.ability('moonfall'), level, target: to, point: { ...to.pos }, origin: from },
			HOPS[next]
		)
}

/** The computer sends them at an enemy hero beside whom somebody else is, or at the worst off of hers with an enemy near */
function lantern({ registry, enemies, friends }: AbilityAiView) {
	const near = (a: { x: number; z: number }, b: { x: number; z: number }) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < SWARM.reach ** 2
	const foe = enemies.find((one) => registry.unit(one.type).hero)
	const [hurt] = friends
		.filter((one) => registry.unit(one.type).hero && one.health < (one.maxHealth ?? one.health) * 0.75)
		.sort((a, b) => a.health / (a.maxHealth ?? 1) - b.health / (b.maxHealth ?? 1))
	const one = hurt && (!foe || near(hurt, foe)) ? hurt : foe
	return one ? { point: { x: one.x, z: one.z }, target: one.id } : null
}

const abilities = [
	innate({
		id: 'totheflame',
		name: 'To the Flame',
		description: 'Whenever she heals a hero, a moth leaves them for the nearest enemy hero, and hurts them for {damage}',
		values: { damage: MOTH },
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
	{
		...self({
			id: 'moonfall',
			name: 'Moth Lantern',
			description:
				'Opens her lantern at anyone, friend or enemy or herself. The moths go on to the nearest hero, five times over: each of hers they come to gets {mends} health, each enemy takes {bites}',
			values: {
				mends: { amount: [22, 35, 48, 61], scaling: { abilityPower: 0.17 } },
				bites: { amount: [30, 48, 66, 84], scaling: { abilityPower: 0.22 } }
			},
			hotkey: 'E',
			range: 7.5,
			manaCost: [60, 70, 80, 90],
			cooldown: [10, 9.5, 9, 8.5],
			effects: [hop()]
		}),
		target: 'unit' as const,
		targets: { allies: true, enemies: true, self: true, kinds: ['unit' as const] },
		ai: lantern
	},
	great(
		along({
			id: 'moonrise',
			name: 'Moonrise',
			description:
				'Lays a road of moonlight on the ground for 3.5 seconds. No hero of hers can die while they stand on it, and they walk faster. Whoever is on it at the end gets {heal} health',
			hotkey: 'R',
			range: ROAD.length,
			cooldown: [110, 95, 80],
			castTime: 0.3,
			effects: [
				{
					type: 'zone',
					duration: ROAD.time,
					shape: 'line',
					length: ROAD.length,
					width: ROAD.width,
					affects: 'allies',
					// (a little longer than until it looks again)
					effects: [
						{
							type: 'buff',
							buff: 'rc.moonlit',
							duration: 0.35,
							shape: 'line',
							length: ROAD.length,
							width: ROAD.width,
							affects: 'allies',
							only: 'heroes'
						}
					],
					onEnd: [
						{
							type: 'heal',
							amount: [100, 175, 250],
							scaling: { abilityPower: 0.4 },
							shape: 'line',
							length: ROAD.length,
							width: ROAD.width,
							affects: 'allies',
							only: 'heroes'
						}
					]
				}
			]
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
		description: 'Cannot die while on the road of moonlight, and walks faster',
		duration: 0.35,
		stacking: 'refresh',
		minHealth: 1,
		percent: { moveSpeed: [0.2, 0.27, 0.35] }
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
			id: 'rc.sylie.swarm',
			event: missileHit,
			run(world, { missile, target }) {
				if (missile.ability !== 'moonfall') return
				const sylie = world.get(missile.source)
				const next = HOPS.indexOf(missile.effect as (typeof HOPS)[number]) + 1
				if (sylie?.def.id === unit.id && next < HOPS.length) fliesOn(world, sylie, target, missile.level, next)
			}
		}),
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
					{ type: 'missile', homing: true, speed: 9, effects: [{ type: 'damage', ...MOTH }] }
				)
			}
		})
	]
}
