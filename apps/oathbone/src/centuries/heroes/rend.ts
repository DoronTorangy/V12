/** Mother Rend: she calls her young. Whatever she kills may be one of them, and they go where she goes */
import {
	applyBuff,
	type BuffDef,
	dashing,
	defineHook,
	defineListener,
	type EffectDef,
	type Entity,
	entityDied,
	exactMath,
	heroBehind,
	heroOf,
	heroState,
	movedBy,
	refreshVitals,
	runEffects,
	startDash,
	statsOf,
	summoned,
	summonsOf,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, foe, great, innate, self } from '../kit'
import { LAST_LEVEL } from '../numbers'
import type { HeroPart } from './part'

/** Her own young: the dead of the march are `rendling` */
export const YOUNG = 'rc.rendling'
/** How often one she kills leaves one, how many she has at most by that, and how long they live */
const LEAVES = 0.4
const MOST = 3
const LIVES = 40
/** How near her young have to be to come along on her ribs */
const WITH_HER = 9

/** Her rush: how far, and how much farther once she has run somebody down; how far out her ribs open then, and how much of it they do */
const STRIDE = { far: 4.5, on: 2.2, speed: 15, aside: 3, deep: 1.5, part: 0.7 }
const RUSH = { amount: [65, 95, 125, 155], scaling: { abilityPower: 0.58, attackDamage: 0.1 } }
/** How far off she may send all of them at somebody */
const SENDS = 9

const unit: UnitTypeDef = {
	id: 'motherrend',
	name: 'Mother Rend',
	description: 'Everybody is her child, sooner or later.',
	kind: 'unit',
	radius: 0.65,
	tags: ['hero', 'summoner'],
	stats: {
		health: 610,
		healthRegen: 1.6,
		mana: 360,
		manaRegen: 2,
		attackDamage: 56,
		attackSpeed: 0.67,
		attackRange: 1.4,
		armor: 30,
		magicResist: 31,
		moveSpeed: 4.3
	},
	sight: 13,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }],
	hero: {
		growth: {
			stats: { health: 97, mana: 44, attackDamage: 3.1, armor: 4.1, magicResist: 1.4, healthRegen: 0.14, manaRegen: 0.12 },
			percent: { attackSpeed: 0.02 }
		},
		learns: ['ribstride', 'withchild', 'heartscream', 'thelitter'],
		innate: 'everyoneschild'
	}
}

/** Each of her young as it lands on whoever she sent them at */
const LEAP = { amount: [13, 19, 25] }
const leap: EffectDef[] = [
	{
		type: 'dash',
		to: 'target',
		speed: 15,
		leap: 1.5,
		effects: [
			{ type: 'damage', ...LEAP },
			{ type: 'buff', buff: 'rc.slowed', duration: 1 }
		]
	}
]

const abilities = [
	innate({
		id: 'everyoneschild',
		name: 'Everyone’s Child',
		description: 'A monster or a minion she or her young kill may leave a Rendling that follows her for 40 seconds, while she has fewer than three',
		effects: []
	}),
	along({
		id: 'ribstride',
		name: 'Ribstride',
		description:
			'Rushes ahead on her ribs, {damage} to everybody in the way, her Rendlings near beside her. Through the first she meets she runs on, farther, and her ribs fly open: {ribs} to whoever stands to the left and right of them',
		values: {
			damage: RUSH,
			ribs: {
				amount: RUSH.amount.map((one) => Math.round(one * STRIDE.part)),
				scaling: { abilityPower: RUSH.scaling.abilityPower * STRIDE.part, attackDamage: RUSH.scaling.attackDamage * STRIDE.part }
			}
		},
		hotkey: 'Q',
		range: 5,
		manaCost: [50, 55, 60, 65],
		cooldown: [12, 11, 10, 9],
		castTime: 0.1,
		effects: [
			{
				type: 'dash',
				distance: STRIDE.far,
				speed: STRIDE.speed,
				collide: [
					{ type: 'damage', ...RUSH },
					{ type: 'if', caster: { noBuff: 'rc.ribsopen' }, effects: [{ type: 'buff', buff: 'rc.ribsopen', on: 'caster' }] }
				]
			}
		]
	}),
	foe({
		id: 'withchild',
		name: 'With Child',
		description: 'One enemy carries for her: heavy damage over 4 seconds, heavier in beasts, and then a Rendling finds its way out',
		hotkey: 'W',
		range: 6,
		manaCost: [60, 65, 70, 75],
		cooldown: [12, 11, 10, 9],
		effects: [{ type: 'buff', buff: 'rc.carrying' }]
	}),
	along({
		id: 'heartscream',
		name: 'Heartscream',
		description: 'Screams ahead: {damage}, and for 4 seconds everything hurts them more',
		hotkey: 'E',
		range: 5.5,
		manaCost: 60,
		cooldown: [13, 12, 11, 10],
		castTime: 0.35,
		effects: [
			{
				type: 'damage',
				amount: [70, 100, 130, 155],
				scaling: { abilityPower: 0.63 },
				shape: 'cone',
				length: 5.5,
				angle: 1.4,
				affects: 'enemies'
			},
			{ type: 'buff', buff: 'rc.rent', shape: 'cone', length: 5.5, angle: 1.4, affects: 'enemies' }
		]
	}),
	great(
		self({
			id: 'thelitter',
			name: 'The Litter',
			description:
				'All of them, now: six Rendlings for 15 seconds, and all her Rendlings near strike faster. Press again on an enemy, once: every one of them leaps at that one, {leap} each',
			values: { leap: LEAP },
			hotkey: 'R',
			castTime: 0.5,
			// (where they come up, and not how far off they hear her)
			aim: { shape: 'circle', radius: 1.8 },
			effects: [
				{ type: 'summon', unit: YOUNG, count: 6, spread: 1.8, lifetime: 15 },
				// (a moment later: who was only now born is not found around her yet)
				{
					type: 'after',
					delay: 0.1,
					effects: [{ type: 'buff', buff: 'rc.mothered', radius: 9, affects: 'allies', tags: ['rendling'] }]
				}
			],
			targets: { enemies: true, kinds: ['unit'] },
			// (they leap in code: `sends`)
			recast: {
				window: 15,
				target: 'unit',
				range: SENDS,
				cooldown: 'first',
				effects: [{ type: 'after', delay: 0.05, impact: 'rc.atthatone', effects: [] }]
			}
		})
	)
]

/** Each level of hers makes her young stronger */
const byLevel = (each: number): number[] => Array.from({ length: LAST_LEVEL }, (_, i) => each * i)

const oneMore = [{ type: 'summon' as const, unit: YOUNG, lifetime: 20 }]
const buffs: BuffDef[] = [
	{
		id: 'rc.young',
		name: 'Hers',
		description: 'As strong as she is',
		dispellable: false,
		stats: { health: byLevel(24), attackDamage: byLevel(1.35) }
	},
	{
		id: 'rc.carrying',
		name: 'With Child',
		harmful: true,
		duration: 4,
		stacking: 'refresh',
		onTick: {
			every: 0.5,
			effects: [
				{ type: 'damage', amount: [11, 16, 21, 25], scaling: { abilityPower: 0.11 } },
				// (beasts carry hard: she lives on them)
				{ type: 'damage', amount: [7, 10, 13, 16], tags: ['beast'] }
			]
		},
		onEnd: oneMore,
		onCarrierDeath: oneMore
	},
	{
		id: 'rc.rent',
		name: 'Rent',
		description: 'Hurt more by everything',
		harmful: true,
		duration: 4,
		stacking: 'refresh',
		stats: { incomingDamage: [0.1, 0.12, 0.14, 0.16] }
	},
	{ id: 'rc.mothered', name: 'Mothered', duration: 15, stacking: 'refresh', percent: { attackSpeed: [0.2, 0.3, 0.4] } },
	{
		id: 'rc.ribsopen',
		name: 'Ribstride',
		duration: 0.9,
		dispellable: false,
		onApply: (world, carrier, { level }) => opens(world, carrier, level)
	}
]

const youngOf = (world: World, mother: Entity): Entity[] => summonsOf(world, mother).filter((one) => one.def.id === YOUNG)

/** She has run through the first: on she goes, and her ribs strike out to both sides of where it stood */
function opens(world: World, mother: Entity, level: number): void {
	const rush = mother.get(dashing)
	if (!rush) return
	const { x, z } = mother.pos
	const way = Math.sqrt((rush.x - x) ** 2 + (rush.z - z) ** 2)
	const [dx, dz] = way > 0.05 ? [(rush.x - x) / way, (rush.z - z) / way] : [exactMath.sin(mother.facing), exactMath.cos(mother.facing)]
	const on = world.nav.closestPoint({ x: rush.x + dx * STRIDE.on, z: rush.z + dz * STRIDE.on }, 1)
	if (on) [rush.x, rush.z] = [on.x, on.z]
	for (const side of [1, -1]) world.fx('rend-rib', { at: { x, z }, toward: { x: x + dz * side * STRIDE.aside, z: z - dx * side * STRIDE.aside } })
	const { attackDamage, abilityPower = 0 } = statsOf(world, mother)
	const { amount, scaling } = RUSH
	const hurts = (amount[Math.min(level, amount.length) - 1] + attackDamage * scaling.attackDamage + abilityPower * scaling.abilityPower) * STRIDE.part
	const met = mother.get(movedBy)?.met ?? []
	for (const one of world.spatial.query(x, z, STRIDE.aside + 1.5, [])) {
		if (!one.alive || one.hidden || !one.isUnit || one.def.ignored || met.includes(one.id) || !world.areEnemies(mother.owner, one.owner)) continue
		const [ox, oz] = [one.pos.x - x, one.pos.z - z]
		const [along, aside] = [Math.abs(ox * dx + oz * dz), Math.abs(ox * dz - oz * dx)]
		// (who stands in her way is run down in any case)
		if (aside < mother.def.radius + one.def.radius || aside > STRIDE.aside + one.def.radius || along > STRIDE.deep + one.def.radius) continue
		world.damage(one, hurts, mother, { damageType: 'magic', ability: 'ribstride' })
	}
}

/** All her young near, at one enemy */
function sends(world: World, mother: Entity, target: Entity, level: number): void {
	const ability = world.registry.ability('thelitter')
	const young = youngOf(world, mother).filter(
		(one) => !one.has(dashing) && (one.pos.x - mother.pos.x) ** 2 + (one.pos.z - mother.pos.z) ** 2 <= 13 ** 2
	)
	if (!young.length) return
	for (const one of young) runEffects({ world, caster: one, ability, level, target, point: { ...target.pos } }, leap)
	world.issue({ type: 'order', player: mother.owner, entities: young.map(({ id }) => id), order: { type: 'attack', target: target.id } })
}

export const rend: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	units: [
		{
			id: YOUNG,
			name: 'Rendling',
			kind: 'unit',
			radius: 0.35,
			tags: ['summon', 'rendling'],
			corpse: false,
			supply: 0,
			sight: 6,
			bounty: [5, 5],
			xp: 10,
			stats: { health: 170, attackDamage: 13, attackSpeed: 0.95, attackRange: 0.6, armor: 5, moveSpeed: 4.9 },
			attacks: [{ damagePoint: 0.35, acquisitionRange: 5 }]
		}
	],
	looksAs: { [YOUNG]: 'rendling' },
	listeners: [
		defineListener({
			id: 'rc.rend.child',
			event: entityDied,
			run(world, { entity, killer }) {
				const { tags } = entity.def
				if (!killer || !(tags?.includes('minion') || tags?.includes('beast')) || !world.areEnemies(killer.owner, entity.owner)) return
				const mother = heroBehind(world, killer)
				if (mother?.def.id !== unit.id || !mother.alive || youngOf(world, mother).length >= MOST || world.rng.next() >= LEAVES) return
				const young = world.spawn(YOUNG, mother.owner, entity.pos, { facing: entity.facing, lifetime: LIVES })
				young.set(summoned, { by: mother.id, follow: true, aggro: 'mastersAttacker', diesWithMaster: true, at: world.time })
			}
		})
	],
	hooks: [
		defineHook({
			hook: 'spawn',
			id: 'rc.rend.young',
			run(world, one) {
				if (one.def.id !== YOUNG) return
				for (const mother of world.index.with(heroState, one.owner)) {
					if (mother.def.id !== unit.id) continue
					applyBuff(world, one, 'rc.young', undefined, mother, heroOf(mother)?.level ?? 1)
					refreshVitals(world, one)
					one.health = one.maxHealth
					return
				}
			}
		}),
		defineHook({
			hook: 'afterCast',
			id: 'rc.rend.together',
			run(world, { caster, ability, level, target }) {
				if (ability.id === 'thelitter' && ability.target === 'unit' && target) sends(world, caster, target, level)
				const rush = ability.id === 'ribstride' ? caster.get(dashing) : undefined
				if (!rush) return
				const young = youngOf(world, caster).filter(
					(one) => !one.has(dashing) && (one.pos.x - caster.pos.x) ** 2 + (one.pos.z - caster.pos.z) ** 2 <= WITH_HER ** 2
				)
				const way = Math.sqrt((rush.x - caster.pos.x) ** 2 + (rush.z - caster.pos.z) ** 2) || 1
				const [dx, dz] = [(rush.x - caster.pos.x) / way, (rush.z - caster.pos.z) / way]
				for (const [i, one] of young.entries()) {
					// (by turns to her right and her left, each pair a step farther back)
					const [aside, back] = [(i % 2 ? -1 : 1) * 1.1, Math.floor(i / 2) * 0.9]
					const aim = { x: rush.x + dz * aside - dx * back, z: rush.z - dx * aside - dz * back }
					const to = world.nav.closestPoint(aim, 3) ?? rush
					startDash(world, one, { x: to.x, z: to.z, speed: 17, ability: ability.id, level, effects: [] })
				}
			}
		})
	]
}
