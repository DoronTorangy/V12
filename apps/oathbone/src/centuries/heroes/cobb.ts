/** Cobb, the Slagbarrel: two barrels from up close. Two shots and he has to load, and everything he can do is about when */
import {
	applyBuff,
	type BuffDef,
	dashing,
	defineComponent,
	defineHook,
	type EffectOf,
	engineMessage,
	type Entity,
	exactMath,
	fighting,
	hasBuff,
	isGrounded,
	launchMissile,
	removeBuff,
	startDash,
	statsOf,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, great, innate, pile, self, spot } from '../kit'
import type { HeroPart } from './part'

/** When he last shot: with one barrel full and nobody to shoot at he loads the other */
const shot = defineComponent<{ at: number }>({ id: 'rc.cobb.shot' })
const BARRELS = 2
/** On the run he loads a shell every so many seconds, as long as he keeps going, and more of them than the barrels were made for */
export const RUN = { seconds: 3, every: 0.6, most: 4 } as const
/** Where he was when he last got a shell in on the run, and when the next is due */
const running = defineComponent<{ x: number; z: number; next: number }>({ id: 'rc.cobb.running' })
/** Seconds to load both with an attack a second: who attacks faster loads faster */
const LOAD = 1.3
const IDLE = 3
/** The part of a shot that goes straight, that of each of the rest, and how far off the middle those fly, in radians */
const STRAIGHT = 0.6
const PIECE = 0.24
const SPRAY = [-0.44, -0.19, 0.19, 0.44]
const FLIES = 6.8
const RECOIL = 2

const unit: UnitTypeDef = {
	id: 'slagbarrel',
	name: 'Cobb',
	description: 'Two barrels of fired clay, and not much left to put in them.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'marksman'],
	stats: {
		health: 630,
		healthRegen: 1.2,
		attackDamage: 64,
		attackSpeed: 0.95,
		attackRange: 5,
		armor: 32,
		magicResist: 32,
		moveSpeed: 4.35
	},
	sight: 13,
	attacks: [{ damagePoint: 0.22, acquisitionRange: 7, projectileSpeed: 26 }],
	hero: {
		growth: {
			stats: { health: 100, attackDamage: 3.6, armor: 4.3, magicResist: 1.4, healthRegen: 0.12 },
			percent: { attackSpeed: 0.02 }
		},
		learns: ['bothatonce', 'slagladle', 'loadontherun', 'wholekeg'],
		innate: 'twobarrels',
		meter: 'rc.barrels'
	}
}

const abilities = [
	innate({
		id: 'twobarrels',
		name: 'Two Barrels',
		description:
			'Two shots, then he has to load. Every shot is a spray of five: three fifths of his attack go straight and a quarter flies with each of the others, to whoever they meet. The closer, the more of it hits',
		effects: []
	}),
	along({
		id: 'bothatonce',
		name: 'Both At Once',
		description:
			'Fires both ahead: {damage} physical damage, half as much again up close. Enemies are pushed back, and so is he. It takes two shells, or the one he has left, and cannot be done while he loads',
		hotkey: 'Q',
		range: 4.5,
		cooldown: [11, 10, 9, 8],
		castTime: 0.2,
		aim: { shape: 'cone', length: 4.5, angle: 1 },
		ai: ({ enemies }, caster) => {
			const near = enemies.find((one) => (one.x - caster.x) ** 2 + (one.z - caster.z) ** 2 < 4 ** 2)
			return near ? { point: { x: near.x, z: near.z } } : null
		},
		effects: [
			{
				type: 'damage',
				shape: 'cone',
				length: 4.5,
				angle: 1,
				affects: 'enemies',
				amount: [70, 110, 150, 190],
				scaling: { attackDamage: 0.7 },
				damageType: 'physical'
			},
			{
				type: 'damage',
				shape: 'cone',
				length: 2.2,
				angle: 1,
				affects: 'enemies',
				amount: [35, 55, 75, 95],
				scaling: { attackDamage: 0.35 },
				damageType: 'physical'
			},
			{ type: 'knockback', shape: 'cone', length: 4.5, angle: 1, affects: 'enemies', distance: 2, speed: 14 }
		]
	}),
	spot({
		id: 'slagladle',
		name: 'Slag Ladle',
		description: 'Pours burning slag on the ground for 4 seconds: {damage} every quarter of a second to who stands in it, and it slows',
		hotkey: 'W',
		range: 6,
		cooldown: [15, 14, 13, 12],
		effects: [
			{
				type: 'zone',
				radius: 2.1,
				duration: 4,
				affects: 'enemies',
				effects: [
					{ type: 'damage', amount: [7, 11, 15, 19], scaling: { attackDamage: 0.04, abilityPower: 0.05 }, radius: 2.1, affects: 'enemies' },
					{ type: 'buff', buff: 'rc.slowed', duration: 0.5, radius: 2.1, affects: 'enemies' }
				]
			}
		]
	}),
	self({
		id: 'loadontherun',
		name: 'Load on the Run',
		description:
			'For 3 seconds he runs a quarter, 30%, 35% or 40% faster. One shell goes in at once, and another every 0.6 seconds as long as he keeps moving, up to four',
		hotkey: 'E',
		cooldown: [14, 12, 10, 8],
		castTime: 0,
		// when there is something to load
		ai: ({ enemies }, caster) => (enemies.length && caster.buffs?.includes('rc.loading') ? { point: { x: caster.x, z: caster.z } } : null),
		effects: [{ type: 'buff', buff: 'rc.loadrun', on: 'caster' }]
	}),
	great(
		self({
			id: 'wholekeg',
			name: 'The Whole Keg',
			description:
				'Ties the keg to his barrels. For 7 seconds he never loads, every shot goes through everybody, and he has 15, 30 or 45 attack more',
			hotkey: 'R',
			manaCost: 0,
			castTime: 0.3,
			effects: [{ type: 'buff', buff: 'rc.keg', on: 'caster' }, { type: 'removeBuff', buff: 'rc.loading', on: 'caster' }, { type: 'resetAttack' }]
		})
	)
]

const buffs: BuffDef[] = [
	{ id: 'rc.barrels', name: 'Two Barrels', description: 'Shots before he has to load', maxStacks: RUN.most, dispellable: false },
	{
		id: 'rc.loading',
		name: 'Loading',
		description: 'Does not shoot until both barrels are full',
		dispellable: false,
		// at the end of its time, or sooner when something loads for him
		onRemove: (world, carrier) => carrier.alive && pile(world, carrier, 'rc.barrels', BARRELS)
	},
	{
		id: 'rc.keg',
		name: 'The Whole Keg',
		description: 'Never loads, and shoots through everybody',
		duration: 7,
		stats: { attackDamage: [15, 30, 45] }
	},
	{
		id: 'rc.loadrun',
		name: 'Load on the Run',
		description: 'Faster, and a shell goes in every 0.6 seconds while he moves',
		duration: RUN.seconds,
		stacking: 'refresh',
		percent: { moveSpeed: [0.25, 0.3, 0.35, 0.4] },
		onApply: (world, cobb) => void cobb.set(running, { x: cobb.pos.x, z: cobb.pos.z, next: world.time + RUN.every })
	},
	// (for the eye: one goes in)
	{ id: 'rc.shellin', name: 'Load on the Run', duration: 0.25, stacking: 'refresh' }
]

export const barrelsOf = (cobb: Entity): number => cobb.buffs.find(({ id }) => id === 'rc.barrels')?.stacks ?? 0

/** So many shots gone. After the last he loads, and does not attack until he has */
function spend(world: World, cobb: Entity, count: number): void {
	cobb.set(shot, { at: world.time })
	if (hasBuff(cobb, 'rc.keg') || hasBuff(cobb, 'rc.loading')) return
	// (who has just come into the world has both, and the system has yet to say so)
	const left = (hasBuff(cobb, 'rc.barrels') ? barrelsOf(cobb) : BARRELS) - count
	if (left > 0) pile(world, cobb, 'rc.barrels', left)
	else {
		removeBuff(world, cobb, 'rc.barrels')
		const seconds = LOAD / Math.max(statsOf(world, cobb).attackSpeed, 0.2)
		applyBuff(world, cobb, 'rc.loading', seconds, cobb)
		const combat = cobb.get(fighting)
		if (combat) combat.cooldown = Math.max(combat.cooldown, seconds)
	}
}

/** One shell in, on the run. With that he can shoot, whatever he was loading */
function shellIn(world: World, cobb: Entity): void {
	const had = hasBuff(cobb, 'rc.loading') ? 0 : barrelsOf(cobb)
	if (had >= RUN.most) return
	if (hasBuff(cobb, 'rc.loading')) {
		removeBuff(world, cobb, 'rc.loading')
		const combat = cobb.get(fighting)
		if (combat) combat.cooldown = 0
	}
	pile(world, cobb, 'rc.barrels', had + 1)
	applyBuff(world, cobb, 'rc.shellin', undefined, cobb)
}

export const cobb: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	components: [shot, running],
	hooks: [
		defineHook({
			hook: 'canCast',
			id: 'rc.cobb.empty',
			// (he has no mana: what he shoots with is all he pays with)
			run(world, event) {
				if (event.ability.id !== 'bothatonce' || world.cheats.noManaCosts || !hasBuff(event.caster, 'rc.loading')) return
				event.cancel(engineMessage('notEnough', { resource: 'shells' }))
			}
		}),
		defineHook({
			hook: 'beforeAttack',
			id: 'rc.cobb.spray',
			run(world, event) {
				const { attacker, target } = event
				if (attacker.def.id !== unit.id || event.cancelled) return
				const at = target?.pos ?? event.point
				const pierce = hasBuff(attacker, 'rc.keg')
				const heading = exactMath.atan2(at.x - attacker.pos.x, at.z - attacker.pos.z)
				const piece = (part: number): EffectOf<'missile'> => ({
					type: 'missile',
					speed: 26,
					distance: FLIES,
					radius: 0.2,
					pierce,
					effects: [{ type: 'damage', amount: event.damage * part, damageType: 'physical' }]
				})
				const send = (off: number, part: number) =>
					// each by itself: pieces sent together would not hit the same one twice
					launchMissile(
						{
							world,
							caster: attacker,
							// (the keg's are its own, to look at and in who was killed by what)
							ability: world.registry.ability(pierce ? 'wholekeg' : 'twobarrels'),
							level: 1,
							point: { x: attacker.pos.x + exactMath.sin(heading + off), z: attacker.pos.z + exactMath.cos(heading + off) }
						},
						piece(part)
					)
				for (const off of SPRAY) send(off, PIECE)
				// the straight one is the attack itself, which stops in its target: with the keg the same flies on behind them
				if (pierce && target) for (const missile of send(0, STRAIGHT)) missile.hit.add(target.id)
				event.damage *= STRAIGHT
				spend(world, attacker, 1)
			}
		}),
		defineHook({
			hook: 'afterCast',
			id: 'rc.cobb.recoil',
			run(world, { caster, ability, level, point }) {
				if (ability.id === 'wholekeg' && barrelsOf(caster) < BARRELS) pile(world, caster, 'rc.barrels', BARRELS)
				if (ability.id === 'loadontherun') shellIn(world, caster)
				if (ability.id !== 'bothatonce') return
				spend(world, caster, BARRELS)
				if (!caster.alive || caster.get(dashing) || isGrounded(world, caster)) return
				const [dx, dz] = [caster.pos.x - point.x, caster.pos.z - point.z]
				const far = exactMath.hypot(dx, dz)
				const way = far > 0.01 ? { x: dx / far, z: dz / far } : { x: -exactMath.sin(caster.facing), z: -exactMath.cos(caster.facing) }
				const to = world.nav.closestPoint({ x: caster.pos.x + way.x * RECOIL, z: caster.pos.z + way.z * RECOIL }, 2)
				if (to) startDash(world, caster, { x: to.x, z: to.z, speed: 14, ability: ability.id, level, effects: [] })
			}
		})
	],
	systems: [
		{
			name: 'rc.cobb.run',
			every: 3,
			update(world) {
				for (const one of world.units.values()) {
					if (one.def.id !== unit.id || !one.alive || !hasBuff(one, 'rc.loadrun')) continue
					const run = one.get(running)
					if (!run || world.time < run.next || (run.x - one.pos.x) ** 2 + (run.z - one.pos.z) ** 2 < 0.6) continue
					one.set(running, { x: one.pos.x, z: one.pos.z, next: world.time + RUN.every })
					shellIn(world, one)
				}
			}
		},
		{
			name: 'rc.cobb.loads',
			every: 5,
			update(world) {
				for (const one of world.units.values()) {
					if (one.def.id !== unit.id || !one.alive || hasBuff(one, 'rc.loading') || barrelsOf(one) >= BARRELS) continue
					if (!hasBuff(one, 'rc.barrels') || world.time - (one.get(shot)?.at ?? -IDLE) >= IDLE) pile(world, one, 'rc.barrels', BARRELS)
				}
			}
		}
	]
}
