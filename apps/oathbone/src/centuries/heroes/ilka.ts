/** Ilka, the Skyquiver: arrows from afar. She is strongest where she has a moment to stand still */
import type { BuffDef, EffectOf, Entity, Missile, UnitTypeDef, Vec2, World } from '@v12-engine/engine'
import { applyBuff, defineComponent, exactMath, fighting, hasBuff, launchMissile, removeMissile } from '@v12-engine/engine'
import { along, great, innate, spot } from '../kit'
import type { HeroPart } from './part'

/** Where she stood when she was last looked at, and since when */
const standing = defineComponent<{ x: number; z: number; since: number }>({ id: 'rc.standing' })
const STILL = 1
const ARROWS = 9
/** The look of a plain arrow that the wind has split already */
const SPLIT = 'rc.split'
/** The wind of her Updraft: how wide it is, how long it stands, and how much farther what she shoots through it goes */
export const COLUMN = { radius: 1.9, seconds: 2.5, farther: 4, reach: 2.2 } as const
/** The rain of her Arrowfall: how long a strip it walks along, how far out on either side, how much of it is under it at a time, and how fast it goes */
export const RAIN = { length: 16, width: 1.7, deep: 4, speed: 5.3, first: 0.3 } as const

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
		description: 'Standing still for a second, her next arrow flies farther and hurts for {more} more',
		values: { more: { amount: 15, scaling: { attackDamage: 0.33 } } },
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
				count: ARROWS,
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
		description:
			'After a moment the ground wind lifts everybody in a small place for a second, and they take {damage}. The wind stands there for 2.5 seconds more: her arrows shot through it fly farther and split in two',
		hotkey: 'W',
		range: 8,
		manaCost: 70,
		cooldown: [16, 15, 14, 13],
		effects: [
			{
				type: 'after',
				delay: 0.45,
				effects: [
					{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.6 }, radius: COLUMN.radius, affects: 'enemies' },
					{ type: 'buff', buff: 'rc.thrown', duration: 1, radius: COLUMN.radius, affects: 'enemies' },
					// (what the wind does to arrows: the system below)
					{ type: 'zone', radius: COLUMN.radius, duration: COLUMN.seconds + 1, affects: 'allies', effects: [] }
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
		along({
			id: 'arrowfall',
			name: 'Arrowfall',
			description:
				'She shoots at the sun, and it answers: a rain of arrows walks along a line, from her end of it to the far one, in 3 seconds. Whoever is under it takes {damage} physical damage every quarter of a second and is slowed',
			hotkey: 'R',
			range: RAIN.length,
			castTime: 0.5,
			effects: [
				{
					type: 'zone',
					duration: RAIN.first + RAIN.length / RAIN.speed + 0.1,
					affects: 'enemies',
					effects: [
						{
							type: 'damage',
							amount: [45, 70, 95],
							scaling: { attackDamage: 0.25 },
							damageType: 'physical',
							shape: 'line',
							length: RAIN.length,
							width: RAIN.width,
							affects: 'enemies',
							// (the strip is where it will rain: where it does now is said by the system below)
							ifBuff: 'rc.underrain'
						}
					]
				}
			]
		})
	)
]

const buffs: BuffDef[] = [
	{ id: 'rc.stillair', name: 'Still Air', description: 'The next arrow flies farther and hits harder', stats: { attackRange: 1.6 } },
	{ id: 'rc.falcon', name: 'Falcon Step', duration: 3, percent: { attackSpeed: [0.2, 0.3, 0.4, 0.5] } },
	{
		id: 'rc.tailwind',
		name: 'Updraft',
		description: 'Shoots farther through the wind',
		duration: 0.3,
		stacking: 'refresh',
		stats: { attackRange: COLUMN.reach }
	},
	{
		id: 'rc.underrain',
		name: 'Arrowfall',
		description: 'Arrows come down here',
		harmful: true,
		duration: 0.2,
		stacking: 'refresh',
		percent: { moveSpeed: -0.3 }
	}
]

/** How near the way from one place to another comes to a third */
function passes(from: Vec2, to: Vec2, by: Vec2): number {
	const [dx, dz] = [to.x - from.x, to.z - from.z]
	const long = dx * dx + dz * dz
	const part = long > 0 ? Math.min(Math.max(((by.x - from.x) * dx + (by.z - from.z) * dz) / long, 0), 1) : 0
	const [x, z] = [from.x + dx * part - by.x, from.z + dz * part - by.z]
	return Math.sqrt(x * x + z * z)
}

/** An arrow of her Fanquill that the wind has: two fly on, and farther, in place of it */
function splits(world: World, ilka: Entity, missile: Missile): void {
	const { effect, x, z, dx, dz, left, level, hit } = missile
	const two: EffectOf<'missile'> = { ...effect, count: 2, spread: 0.16, distance: left + COLUMN.farther }
	const ability = world.registry.ability(missile.ability)
	// (the nine are still one shot: nobody is hit twice by any of them)
	for (const one of launchMissile({ world, caster: ilka, ability, level, origin: { x, z }, point: { x: x + dx, z: z + dz } }, two)) one.hit = hit
	removeMissile(world, missile)
}

/** What a plain arrow's other half does to the first it meets */
const HALF: EffectOf<'missile'> = {
	type: 'missile',
	speed: 24,
	distance: 9,
	radius: 0.45,
	pierce: false,
	effects: [{ type: 'damage', amount: 0, scaling: { attackDamage: 0.6 }, damageType: 'physical' }]
}

/** A plain arrow in the wind: the other half of it goes for somebody else near whom it is meant for, or on beside them */
function forks(world: World, ilka: Entity, at: Vec2, target: Entity): void {
	const [other] = world.spatial
		.query(target.pos.x, target.pos.z, 5, [])
		.filter(
			(one) =>
				one !== target &&
				one.alive &&
				one.isUnit &&
				!one.def.ignored &&
				world.areEnemies(ilka.owner, one.owner) &&
				world.isVisibleTo(one, world.player(ilka.owner).team)
		)
		.sort((a, b) => (a.pos.x - at.x) ** 2 + (a.pos.z - at.z) ** 2 - (b.pos.x - at.x) ** 2 - (b.pos.z - at.z) ** 2 || a.id - b.id)
	const [dx, dz] = [target.pos.x - at.x, target.pos.z - at.z]
	const point = other ? other.pos : { x: at.x + dx - dz * 0.25, z: at.z + dz + dx * 0.25 }
	for (const one of launchMissile({ world, caster: ilka, ability: world.registry.ability('fanquill'), level: 1, origin: at, point }, HALF))
		one.hit.add(target.id)
}

export const ilka: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	components: [standing],
	systems: [
		{
			name: 'rc.ilka.rain',
			update(world) {
				for (const zone of world.zones) {
					if (zone.ability.id !== 'arrowfall') continue
					const from = zone.from ?? zone.caster.pos
					const [dx, dz] = [exactMath.sin(zone.heading ?? 0), exactMath.cos(zone.heading ?? 0)]
					const front = (RAIN.length / RAIN.speed + 0.1 - zone.left) * RAIN.speed + RAIN.deep / 2
					if (front <= 0) continue
					const middle = front - RAIN.deep / 2
					for (const one of world.spatial.query(from.x + dx * middle, from.z + dz * middle, RAIN.deep, [])) {
						if (!one.alive || one.hidden || !one.isUnit || !world.areEnemies(zone.caster.owner, one.owner)) continue
						const [x, z] = [one.pos.x - from.x, one.pos.z - from.z]
						const [along, aside] = [x * dx + z * dz, Math.abs(x * dz - z * dx)]
						if (along <= front && along >= front - RAIN.deep && aside <= RAIN.width + one.def.radius)
							applyBuff(world, one, 'rc.underrain', undefined, zone.caster)
					}
				}
			}
		},
		{
			name: 'rc.ilka.wind',
			update(world) {
				for (const zone of world.zones) {
					if (zone.ability.id !== 'updraft') continue
					const ilka = zone.caster
					for (const missile of [...world.missiles])
						if (missile.source === ilka.id && missile.ability === 'fanquill' && missile.effect.count === ARROWS && !(missile.delay > 0))
							if (passes({ x: missile.prevX, z: missile.prevZ }, missile, zone) < COLUMN.radius) splits(world, ilka, missile)
					for (const arrow of world.projectiles) {
						if (arrow.source !== ilka.id || arrow.look === SPLIT || passes({ x: arrow.prevX, z: arrow.prevZ }, arrow, zone) > COLUMN.radius) continue
						arrow.look = SPLIT
						const target = world.get(arrow.target ?? 0)
						if (target) forks(world, ilka, { x: arrow.x, z: arrow.z }, target)
					}
					// (whom she shoots at, and the wind between them)
					const target = world.get(ilka.orders[0]?.init.target ?? ilka.get(fighting)?.engaged ?? 0)
					if (!ilka.alive || !target?.alive || !world.areEnemies(ilka.owner, target.owner) || passes(ilka.pos, target.pos, zone) > COLUMN.radius)
						continue
					applyBuff(world, ilka, 'rc.tailwind', undefined, ilka)
				}
			}
		},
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
