/** Vesh, the Silkreaver: an assassin. She knows who is bleeding, and is worst for whoever stands alone */
import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineHook,
	defineTargeting,
	type EffectDef,
	engineMessage,
	type Entity,
	edgeDistance,
	hasBuff,
	heroState,
	isUntargetable,
	removeBuff,
	revealUnit,
	statsOf,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { along, foe, great, heroesNear, innate, spot } from '../kit'
import { energyPool } from '../resources'
import type { HeroPart } from './part'

/** How far off she knows of the hurt, and how hurt they have to be */
const SMELLS = 16
const HURT = 0.4
/** Nobody of their own within so many cells: alone */
const ALONE = 4.5
/** The Red Thread: how far off she may pick, how often and for how long she may, and how long it holds after the last cut */
export const THREAD = { reach: 6.5, cuts: 3, seconds: 4, holds: 1.2 }
/** What it does as it is pulled tight, and how much more for each cell between two on it, up to so many */
const TIGHT = { amount: [60, 85, 110], scaling: { attackDamage: 0.35 } }
const APART = { each: 0.18, most: 9 }
/** Webline: how near the spot she points at somebody has to stand, or a wall */
const STICKS = { body: 1.9, wall: 1.1 }

declare module '@v12-engine/engine' {
	interface AbilityTargetings {
		'rc.webline': true
	}
}

/** Her thread while it is out: whom it goes through, in the order they were cut */
const thread = defineComponent<{ on: number[]; cuts: number; ends: number; level: number }>({ id: 'rc.redthread', index: true })

const unit: UnitTypeDef = {
	id: 'silkreaver',
	name: 'Vesh',
	description: 'Malcor’s knife. White to the hips, black from there, and eight legs like drawn blades.',
	kind: 'unit',
	radius: 0.6,
	tags: ['hero', 'assassin'],
	stats: {
		health: 590,
		healthRegen: 1.5,
		attackDamage: 62,
		attackSpeed: 0.7,
		attackRange: 1.3,
		armor: 29,
		magicResist: 31,
		moveSpeed: 4.5
	},
	sight: 13,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 6 }],
	pools: energyPool,
	hero: {
		growth: {
			stats: { health: 92, attackDamage: 3.5, armor: 4, magicResist: 1.3, healthRegen: 0.12 },
			percent: { attackSpeed: 0.025 }
		},
		learns: ['drawnblades', 'cocoon', 'webline', 'redthread'],
		innate: 'sixeyes'
	}
}

/** Whether nobody of its own side is near it */
function alone(world: World, one: Entity): boolean {
	return !world.spatial
		.query(one.pos.x, one.pos.z, ALONE + 1, [])
		.some(
			(other) =>
				other !== one &&
				other.alive &&
				other.isUnit &&
				!other.def.ignored &&
				world.areAllies(one.owner, other.owner) &&
				edgeDistance(one, other) <= ALONE
		)
}

/** Before her, as far as her front legs reach */
const before = { shape: 'cone', length: 3.2, angle: 1.5, affects: 'enemies' } as const

const LANDS = { amount: [60, 95, 130, 165], scaling: { attackDamage: 0.5 } }
const CUT = { amount: [75, 105, 135], scaling: { attackDamage: 0.6 } }
/** One cut of the Red Thread: through them, and it is in them */
const cuts: EffectDef[] = [
	{ type: 'buff', buff: 'rc.threading', on: 'caster' },
	{
		type: 'dash',
		to: 'target',
		through: 1.6,
		speed: 34,
		effects: []
	},
	{ type: 'damage', ...CUT, damageType: 'physical' },
	{ type: 'buff', buff: 'rc.onthread' }
]

const abilities = [
	innate({
		id: 'sixeyes',
		name: 'Six Eyes',
		description: 'She sees enemy heroes near her who are below 40% health, through grass and darkness',
		effects: []
	}),
	along({
		id: 'drawnblades',
		name: 'Drawn Blades',
		description:
			'Two quick cuts ahead: {damage} physical damage, then as much again. On somebody with nobody of their own near, the second does {alone} more. Beasts are cut deeper by both',
		hotkey: 'Q',
		range: 3.2,
		cost: { energy: 50 },
		cooldown: [7, 6.5, 6, 5.5],
		castTime: 0.15,
		values: { alone: { amount: [50, 80, 110, 140], scaling: { attackDamage: 0.5 } } },
		effects: [
			{ type: 'damage', amount: [35, 55, 75, 95], scaling: { attackDamage: 0.4 }, damageType: 'physical', ...before },
			{ type: 'damage', amount: [20, 30, 40, 50], damageType: 'physical', ...before, tags: ['beast'] },
			{
				type: 'after',
				delay: 0.25,
				effects: [
					{
						type: 'if',
						...before,
						target: ({ effect }, one) => !!effect && alone(effect.world, one),
						effects: [{ type: 'damage', amount: [50, 80, 110, 140], scaling: { attackDamage: 0.5 }, damageType: 'physical' }]
					},
					{ type: 'damage', amount: [35, 55, 75, 95], scaling: { attackDamage: 0.4 }, damageType: 'physical', ...before },
					{ type: 'damage', amount: [20, 30, 40, 50], damageType: 'physical', ...before, tags: ['beast'] }
				]
			}
		]
	}),
	foe({
		id: 'cocoon',
		name: 'Cocoon',
		description: 'Spins one enemy up from head to foot: out of the fight for 1.25 seconds, and hurt as it tears',
		hotkey: 'W',
		range: 5.5,
		cost: { energy: 60 },
		cooldown: [15, 14, 13, 12],
		effects: [{ type: 'missile', homing: true, speed: 20, effects: [{ type: 'buff', buff: 'rc.cocooned' }] }]
	}),
	spot({
		id: 'webline',
		target: 'rc.webline',
		name: 'Webline',
		description:
			'On a thread to an enemy, past everybody else: {damage} physical damage as she lands on them. It sticks to walls and cliffs too, and swings her there: to the far side, if she points beyond the middle',
		hotkey: 'E',
		range: 6.5,
		cost: { energy: 50 },
		cooldown: [14, 12.5, 11, 9.5],
		castTime: 0.1,
		values: { damage: LANDS },
		effects: [
			{
				type: 'if',
				target: (_context, one) => !!one,
				effects: [{ type: 'dash', to: 'target', speed: 22, effects: [{ type: 'damage', ...LANDS, damageType: 'physical' }] }],
				otherwise: [{ type: 'dash', speed: 19, leap: 1.4 }]
			}
		]
	}),
	great(
		foe({
			id: 'redthread',
			name: 'Red Thread',
			description:
				'Cuts a hero she picks for {cut} physical damage and leaves a red thread in them. Press again within 4 seconds, twice at most, to cut another, or the same one: nobody can touch her during a cut. Then the thread is pulled tight: {tight} to all on it, and more the farther apart they are',
			hotkey: 'R',
			manaCost: 0,
			targets: { enemies: true, heroes: true, kinds: ['unit'] },
			range: THREAD.reach,
			cooldown: [100, 85, 70],
			castTime: 0.25,
			values: { cut: CUT, tight: TIGHT },
			effects: cuts,
			recast: { window: THREAD.seconds, count: THREAD.cuts - 1, target: 'unit', range: THREAD.reach, cooldown: 'first', effects: cuts }
		})
	)
]

/** Whether there is a wall, or the edge of a cliff, for a thread to stick to at a place */
export function sticks(world: World, { x, z }: Vec2): boolean {
	const { terrain } = world
	let [low, high] = [Infinity, -Infinity]
	for (const [dx, dz] of AROUND) {
		const [cx, cz] = [Math.floor(x + dx * STICKS.wall), Math.floor(z + dz * STICKS.wall)]
		if (cx < 0 || cz < 0 || cx >= terrain.width || cz >= terrain.depth || !terrain.inPlay(cx, cz)) return true
		const cell = cz * terrain.width + cx
		if (terrain.blocked[cell] === 2) return true
		low = Math.min(low, terrain.levels[cell])
		high = Math.max(high, terrain.levels[cell])
	}
	return high > low
}
const AROUND = [
	[0, 0],
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
	[0.7, 0.7],
	[-0.7, 0.7],
	[0.7, -0.7],
	[-0.7, -0.7]
]
/** Whom her line goes to: the enemy nearest to where she points */
function caughtBy(world: World, vesh: Entity, at: Vec2): Entity | undefined {
	const { team } = world.player(vesh.owner)
	const off = (one: Entity) => Math.sqrt((one.pos.x - at.x) ** 2 + (one.pos.z - at.z) ** 2) - one.def.radius
	return world.spatial
		.query(at.x, at.z, STICKS.body + 2, [])
		.filter(
			(one) =>
				one.alive &&
				one.isUnit &&
				!one.hidden &&
				!one.def.ignored &&
				!one.def.invulnerable &&
				world.areEnemies(vesh.owner, one.owner) &&
				off(one) <= STICKS.body &&
				!isUntargetable(world, one) &&
				world.isVisibleTo(one, team)
		)
		.sort((a, b) => off(a) - off(b) || a.id - b.id)[0]
}

/** Whoever is on her thread still */
const threaded = (world: World, { on }: { on: number[] }): Entity[] =>
	on.map((id) => world.get(id)).filter((one): one is Entity => !!one?.alive && hasBuff(one, 'rc.onthread'))

/** Somebody more is on it: it goes on to them from the last, and from them back to the first */
function ties(world: World, on: Entity[]): void {
	for (const one of on) removeBuff(world, one, 'rc.threadline')
	on.forEach((one, i) => {
		const from = on[(i || on.length) - 1]
		if (from !== one && !(on.length === 2 && i === 0)) applyBuff(world, one, 'rc.threadline', undefined, from)
	})
}

/** How much more the thread hurts somebody, by how far the farthest other on it is */
function strain(one: Entity, on: Entity[]): number {
	const gap = Math.max(0, ...on.map(({ pos }) => Math.sqrt((pos.x - one.pos.x) ** 2 + (pos.z - one.pos.z) ** 2)))
	return 1 + Math.min(gap, APART.most) * APART.each
}

function lets(world: World, vesh: Entity, tight: boolean): void {
	const state = vesh.get(thread)!
	const on = threaded(world, state)
	vesh.remove(thread)
	const amount = TIGHT.amount[Math.min(state.level, TIGHT.amount.length) - 1] + statsOf(world, vesh).attackDamage * TIGHT.scaling.attackDamage
	const hurts = on.map((one) => amount * strain(one, on))
	// (straight as a wire between each two of them, and gone)
	if (tight)
		on.forEach((one, i) => {
			for (const other of on.slice(i + 1)) world.fx('thread-line', { on: one, toward: other })
		})
	on.forEach((one, i) => {
		for (const buff of ['rc.threadline', 'rc.onthread']) removeBuff(world, one, buff)
		if (!tight) return
		world.fx('thread-tight', { at: { ...one.pos } })
		world.damage(one, hurts[i], vesh, { damageType: 'physical', ability: 'redthread' })
	})
}

const buffs: BuffDef[] = [
	{
		id: 'rc.cocooned',
		name: 'Cocoon',
		harmful: true,
		duration: 1.25,
		stacking: 'refresh',
		stun: true,
		onEnd: [{ type: 'damage', amount: [70, 115, 160, 205], scaling: { attackDamage: 0.4 }, damageType: 'physical' }]
	},
	{
		id: 'rc.threading',
		name: 'Red Thread',
		description: 'Nobody can touch her',
		duration: 0.4,
		stacking: 'refresh',
		untargetable: true,
		unstoppable: true,
		phasing: true,
		dispellable: false
	},
	{
		id: 'rc.onthread',
		name: 'On the red thread',
		description: 'It is pulled tight in a moment: the nearer you are to the others on it, the less it hurts',
		harmful: true,
		duration: THREAD.seconds + 2,
		stacking: 'refresh',
		dispellable: false
	},
	// (from one on it to the next, for all to see)
	{ id: 'rc.threadline', name: 'Red thread', duration: THREAD.seconds + 2, stacking: 'refresh', dispellable: false }
]

export const vesh: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	components: [thread],
	targetings: [
		defineTargeting({
			id: 'rc.webline',
			like: 'point',
			check: (world, caster, _ability, { point }) =>
				point && (caughtBy(world, caster, point) || sticks(world, point)) ? undefined : engineMessage('cannotTargetThat'),
			aim: (world, caster, _ability, { point }) => {
				const target = point && caughtBy(world, caster, point)
				return target ? { target, point: { ...target.pos } } : { point }
			}
		})
	],
	hooks: [
		defineHook({
			hook: 'afterCast',
			id: 'rc.vesh.threads',
			run(world, { caster, ability, level }) {
				if (ability.id !== 'redthread' || caster.def.id !== unit.id) return
				const had = caster.get(thread)
				const cuts = (had?.cuts ?? 0) + 1
				const ends = had?.ends ?? world.time + THREAD.seconds + 0.3
				caster.set(thread, { on: had?.on ?? [], level, cuts, ends: cuts < THREAD.cuts ? ends : Math.min(ends, world.time + THREAD.holds) })
			}
		})
	],
	systems: [
		{
			name: 'rc.vesh.thread',
			update(world) {
				for (const one of [...world.index.with(thread)]) {
					const state = one.get(thread)!
					// (it is hers: if she falls, it does too)
					if (!one.alive || world.time >= state.ends) {
						lets(world, one, one.alive)
						continue
					}
					const more = heroesNear(world, one, THREAD.reach * 2, 'enemies').filter(
						({ id, buffs }) => !state.on.includes(id) && buffs.some((buff) => buff.id === 'rc.onthread' && buff.source === one.id)
					)
					if (!more.length) continue
					one.set(thread, { ...state, on: [...state.on, ...more.map(({ id }) => id)] })
					ties(world, threaded(world, one.get(thread)!))
				}
			}
		},
		{
			name: 'rc.vesh.sees',
			every: 6,
			update(world) {
				for (const one of world.index.with(heroState)) {
					if (one.def.id !== unit.id || !one.alive || one.hidden) continue
					const { team } = world.player(one.owner)
					// (through grass and darkness, but what has made itself invisible stays so)
					for (const enemy of heroesNear(world, one, SMELLS, 'enemies'))
						if (enemy.health < enemy.maxHealth * HURT && !world.sight.isInvisible(enemy)) revealUnit(world, enemy, team, 0.4)
				}
			}
		}
	]
}
