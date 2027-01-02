/** Ashka, the Cinderhart: a fighter who dives in. She comes with heat saved up, and does not stay down */
import type { AbilityDef, BuffDef, EffectDef, Entity, UnitTypeDef, World } from '@v12-engine/engine'
import { applyBuff, defineComponent, endZone, exactMath, hasBuff, removeBuff, runEffects, walkingChannel } from '@v12-engine/engine'
import { along, great, innate, self, spot } from '../kit'
import { builtPool } from '../resources'
import { builds } from './built'
import type { HeroPart } from './part'

/** The fire she pours: how far and how wide, and for how long */
export const POURS = { length: 4.8, angle: 0.9, seconds: 1.5 } as const
const POUR = { amount: [12, 19, 26, 33], scaling: { abilityPower: 0.1, attackDamage: 0.055 } }
/** The fire she leaves while she is one: how wide a patch is, how far apart they lie, how long each burns, and how old one is that is hers to run on */
const TRAIL = { radius: 1.2, apart: 1.3, seconds: 4, old: 0.8 } as const
/** Where she left the last patch of it */
const trail = defineComponent<{ x: number; z: number }>({ id: 'rc.trail' })
const patch: EffectDef[] = [
	{
		type: 'zone',
		radius: TRAIL.radius,
		duration: TRAIL.seconds,
		affects: 'enemies',
		effects: [{ type: 'buff', buff: 'rc.alight', radius: TRAIL.radius, affects: 'enemies' }]
	}
]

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
		attackDamage: 60,
		attackSpeed: 0.68,
		attackRange: 1.4,
		armor: 31,
		magicResist: 31,
		moveSpeed: 4.35
	},
	sight: 13,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }],
	pools: builtPool('heat', 'Heat', '#e8622c', 'rc.whitehot'),
	hero: {
		growth: {
			stats: { health: 98, attackDamage: 3.4, armor: 4.2, magicResist: 1.4, healthRegen: 0.14 },
			percent: { attackSpeed: 0.022 }
		},
		learns: ['heartfire', 'burntquills', 'cinderleap', 'phoenixfire'],
		innate: 'bankedcoals'
	}
}

/** Blows given and taken heat her up (`built.ts`) */
const heat = builds({
	hero: unit.id,
	pool: 'heat',
	buff: { id: 'rc.whitehot', name: 'White Hot' },
	spend: ['heartfire', 'burntquills', 'cinderleap']
})

/** The ember is closed before its time: somebody stunned her */
function closes(world: World, one: Entity): void {
	for (const zone of world.zones.filter(({ caster, ability }) => caster === one && ability.id === 'heartfire')) endZone(world, zone)
	removeBuff(world, one, 'rc.pouring')
}

const abilities: AbilityDef[] = [
	innate({
		id: 'bankedcoals',
		name: 'Banked Coals',
		description:
			'Out of fights for 4 seconds she begins to store heat, up to four coals. Each of her next blows spends one: {damage} more, it sets alight, and gives her back {back} health',
		values: {
			damage: { amount: 12, scaling: { level: 3, abilityPower: 0.1 } },
			back: { amount: 16, scaling: { level: 4, abilityPower: 0.1 } }
		},
		effects: [{ type: 'outOfFights', buff: 'rc.banking', after: 4 }]
	}),
	along({
		id: 'heartfire',
		name: 'Heartfire',
		description:
			'Opens the ember at her heart: for a second and a half fire pours out of it to where you point, and turns as you turn it. {damage} every quarter of a second to all in it, who are set alight. She walks slowly meanwhile and does not strike',
		hotkey: 'Q',
		range: POURS.length,
		cooldown: [8, 7.5, 7, 6.5],
		aim: { shape: 'cone', length: POURS.length, angle: POURS.angle },
		effects: [
			{ type: 'buff', buff: 'rc.pouring', on: 'caster' },
			{
				type: 'zone',
				follow: 'caster',
				shape: 'cone',
				length: POURS.length,
				angle: POURS.angle,
				duration: POURS.seconds,
				affects: 'enemies',
				effects: [
					{ type: 'damage', ...POUR, shape: 'cone', length: POURS.length, angle: POURS.angle, affects: 'enemies' },
					{ type: 'buff', buff: 'rc.alight', shape: 'cone', length: POURS.length, angle: POURS.angle, affects: 'enemies' }
				]
			}
		],
		channel: { duration: POURS.seconds, effects: [], aimed: true, walks: true, interrupted: closes }
	}),
	along({
		id: 'burntquills',
		name: 'Burnt Quills',
		description: 'A fan of burning feathers through everybody before her: {damage}. Whoever burns already is slowed, and the rest are set alight',
		hotkey: 'W',
		range: 7,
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
				'She is a fire for 8 seconds: all near her burn, and her blows are faster. The ground burns where she has walked: it sets enemies alight, and back on it she is faster and heals. If she falls, she gets up again with a third of her health',
			hotkey: 'R',
			manaCost: 0,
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
		percent: { attackSpeed: [0.25, 0.35, 0.45], moveSpeed: 0.08 },
		onTick: {
			every: 0.5,
			effects: [{ type: 'damage', amount: [12, 19, 26], scaling: { abilityPower: 0.07, attackDamage: 0.05 }, radius: 3.2, affects: 'enemies' }]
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
	{
		id: 'rc.pouring',
		name: 'Heartfire',
		description: 'Slow, and does not strike',
		duration: POURS.seconds,
		disarm: true,
		percent: { moveSpeed: -0.35 }
	},
	{
		id: 'rc.ownfire',
		name: 'Her own fire',
		description: 'Faster, and heals',
		duration: 0.5,
		stacking: 'refresh',
		percent: { moveSpeed: 0.2 },
		onTick: { every: 0.5, effects: [{ type: 'heal', amount: [12, 19, 26], scaling: { abilityPower: 0.05 }, on: 'caster' }] }
	},
	{ id: 'rc.ashka.risen', name: 'Risen', description: 'Cannot be hurt yet', duration: 0.75, invulnerable: true }
]

/** She faces where she pours, wherever she walks */
function faces(one: Entity, { x, z }: { x: number; z: number }): void {
	const [dx, dz] = [x - one.pos.x, z - one.pos.z]
	if (dx * dx + dz * dz > 0.25) one.facing = exactMath.atan2(dx, dz)
}
/** Leaves fire where she walks, and is at home where it has burnt a while */
function treads(world: World, one: Entity): void {
	const level = one.abilities.find(({ id }) => id === 'phoenixfire')?.level || 1
	const near = ({ x, z }: { x: number; z: number }, reach: number) => (x - one.pos.x) ** 2 + (z - one.pos.z) ** 2 < reach * reach
	const last = one.get(trail)
	if (!last || !near(last, TRAIL.apart)) {
		const point = { x: one.pos.x, z: one.pos.z }
		one.set(trail, point)
		runEffects({ world, caster: one, ability: world.registry.ability('phoenixfire'), level, point }, patch)
	}
	const old = TRAIL.seconds - TRAIL.old
	if (world.zones.some((zone) => zone.caster === one && zone.ability.id === 'phoenixfire' && zone.left < old && near(zone, TRAIL.radius)))
		applyBuff(world, one, 'rc.ownfire', undefined, one, level, 'phoenixfire')
}

export const ashka: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs: [...buffs, ...heat.buffs],
	components: [trail, ...heat.components],
	hooks: heat.hooks,
	systems: [
		{
			name: 'rc.ashka.pours',
			phase: 'cleanup',
			update(world) {
				for (const one of world.index.with(walkingChannel)) {
					const channel = one.get(walkingChannel)
					if (channel?.ability === 'heartfire' && channel.point) faces(one, channel.point)
				}
			}
		},
		{
			name: 'rc.ashka.trail',
			every: 6,
			update(world) {
				for (const one of world.units.values()) {
					if (one.def.id !== unit.id || !one.alive) continue
					if (hasBuff(one, 'rc.aflame')) treads(world, one)
					else if (one.has(trail)) one.remove(trail)
				}
			}
		}
	]
}
