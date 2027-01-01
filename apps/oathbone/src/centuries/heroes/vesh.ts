/** Vesh, the Silkreaver: an assassin. She knows who is bleeding, and is worst for whoever stands alone */
import {
	applyBuff,
	type BuffDef,
	type Entity,
	edgeDistance,
	heroOfState,
	heroState,
	isInvulnerable,
	isUntargetable,
	revealUnit,
	statsOf,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, foe, great, heroesNear, innate, self } from '../kit'
import type { HeroPart } from './part'

/** How far off she knows of the hurt, and how hurt they have to be */
const SMELLS = 16
const HURT = 0.4
/** Nobody of their own within so many cells: alone */
const ALONE = 4.5
/** The Red Thread: how far it goes from cut to cut, and what a cut does */
const THREAD = 6.5
const CUT = [34, 48, 62]
const CUT_PART = 0.28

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
		mana: 300,
		manaRegen: 1.7,
		attackDamage: 62,
		attackSpeed: 0.7,
		attackRange: 1.3,
		armor: 29,
		magicResist: 31,
		moveSpeed: 4.5
	},
	sight: 13,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 6 }],
	hero: {
		growth: {
			stats: { health: 92, mana: 38, attackDamage: 3.5, armor: 4, magicResist: 1.3, healthRegen: 0.12, manaRegen: 0.1 },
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
		manaCost: [35, 40, 45, 50],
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
		manaCost: [60, 65, 70, 75],
		cooldown: [15, 14, 13, 12],
		effects: [{ type: 'missile', homing: true, speed: 20, effects: [{ type: 'buff', buff: 'rc.cocooned' }] }]
	}),
	foe({
		id: 'webline',
		name: 'Webline',
		description: 'On a thread to whoever she picks, past everybody else: {damage} physical damage as she lands on them',
		hotkey: 'E',
		range: 6.5,
		manaCost: 50,
		cooldown: [14, 12.5, 11, 9.5],
		castTime: 0.1,
		effects: [
			{
				type: 'dash',
				to: 'target',
				speed: 22,
				effects: [{ type: 'damage', amount: [60, 95, 130, 165], scaling: { attackDamage: 0.5 }, damageType: 'physical' }]
			}
		]
	}),
	great(
		self({
			id: 'redthread',
			name: 'Red Thread',
			description:
				'For 2 seconds nobody can touch her, and she is everywhere: eight cuts of {cut} physical damage, each at the hero near with the least health left, or at whoever else there is',
			hotkey: 'R',
			cooldown: [100, 85, 70],
			castTime: 0.3,
			values: { cut: { amount: CUT, scaling: { attackDamage: CUT_PART } } },
			ai: ({ enemies }, caster) => {
				const near = enemies.some((one) => heroOfState(one) && (one.x - caster.x) ** 2 + (one.z - caster.z) ** 2 <= THREAD ** 2)
				return near ? { point: { x: caster.x, z: caster.z } } : null
			},
			effects: [{ type: 'buff', buff: 'rc.threading', on: 'caster' }]
		})
	)
]

/** Now here, now there: a cut at whoever near her has the least left, heroes before all others, and she is by them */
function cut(world: World, vesh: Entity, level: number): void {
	const { team } = world.player(vesh.owner)
	let best: Entity | undefined
	for (const one of world.spatial.query(vesh.pos.x, vesh.pos.z, THREAD + 1, [])) {
		if (!one.alive || !one.isUnit || one.hidden || one.def.ignored || !world.areEnemies(vesh.owner, one.owner)) continue
		if (edgeDistance(vesh, one) > THREAD || isUntargetable(world, one) || isInvulnerable(world, one) || !world.isVisibleTo(one, team)) continue
		const hero = one.has(heroState)
		if (!best || (hero === best.has(heroState) ? one.health < best.health || (one.health === best.health && one.id < best.id) : hero)) best = one
	}
	if (!best) return
	const { x, z } = best.pos
	const [ex, ez] = [
		[1, 0],
		[-1, 0],
		[0, 1],
		[0, -1]
	][world.rng.int(0, 3)]
	const to = world.nav.closestPoint({ x: x + ex, z: z + ez }, 2)
	if (to) {
		const [dx, dz] = [to.x - vesh.pos.x, to.z - vesh.pos.z]
		// (the thread, from where she was to where she is)
		world.fx('thread-line', { at: { x: vesh.pos.x + dx / 2, z: vesh.pos.z + dz / 2 }, params: { dx, dz } })
		world.place(vesh, to)
	}
	world.fx('thread-cuts', { at: { x, z } })
	const amount = CUT[Math.min(level, CUT.length) - 1] + statsOf(world, vesh).attackDamage * CUT_PART
	world.damage(best, amount, vesh, { damageType: 'physical', ability: 'redthread' })
	applyBuff(world, best, 'rc.slowed', 0.5, vesh)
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
		duration: 2,
		untargetable: true,
		disarm: true,
		unstoppable: true,
		phasing: true,
		dispellable: false,
		onTick: { every: 0.24, run: (world, carrier, { level }) => cut(world, carrier, level) }
	}
]

export const vesh: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	systems: [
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
