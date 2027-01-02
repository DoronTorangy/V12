/** Liss, the Veildancer: one against one. She is never where the blow goes, and best against whoever she has not cut yet */
import {
	applyBuff,
	type BuffDef,
	dashing,
	defineComponent,
	defineHook,
	type EffectDef,
	effectHeading,
	type Entity,
	type EntityId,
	exactMath,
	hasBuff,
	isGrounded,
	isRooted,
	isStunned,
	landEffects,
	launchMissile,
	removeBuff,
	removeMissile,
	startDash,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, foe, great, innate, pile, self } from '../kit'
import { atNearest, withNear } from './aldrec'
import { energyPool } from '../resources'
import type { HeroPart } from './part'

/** How far she slips aside, round whoever she strikes */
const STEP = 1.1
/**
 * Moon Tails: how far aside of where she looks the two set off, how far they fly straight, and how fast they turn from then on, always inward, until they
 * have her before them. By `back` of a turn they are on their way home, and cut everybody anew
 */
const TAILS = { aside: 1.4, straight: 2, turns: 6, back: 1.9, most: 5.6, speed: 12 }
const slice = { amount: [28, 44, 60, 76], scaling: { attackDamage: 0.28 } }
const TAIL: EffectDef & { type: 'missile' } = {
	type: 'missile',
	speed: TAILS.speed,
	distance: 40,
	radius: 0.85,
	returns: true,
	hitsOnReturn: true,
	effects: [{ type: 'damage', ...slice, damageType: 'physical' }]
}
/** Her two crescents in the air: which way each turns, and how far it has */
const tails = defineComponent<{ id: number; side: 1 | -1; turned: number }[]>({ id: 'rc.tails', index: true })
/** The Only Dance: what the two do to each other, and what everybody else does to them */
const DANCE = { each: 1.2, others: 0.35 }
const back = { amount: [60, 100, 140, 180], scaling: { attackDamage: 0.5 } }
const MENDS: EffectDef = { type: 'heal', ...back, on: 'caster' }

/** The ability her veil has taken: what is left of that one does nothing either */
const veil = defineComponent<{ caster: EntityId; ability: string }>({ id: 'rc.veil' })

const unit: UnitTypeDef = {
	id: 'veildancer',
	name: 'Liss',
	description: 'She fights as the wind moves a curtain.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'duelist'],
	stats: {
		health: 590,
		healthRegen: 1.4,
		attackDamage: 60,
		attackSpeed: 0.7,
		attackRange: 1.3,
		armor: 30,
		magicResist: 31,
		moveSpeed: 4.5
	},
	sight: 13,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 6 }],
	pools: energyPool,
	hero: {
		growth: {
			stats: { health: 94, attackDamage: 3.4, armor: 4, magicResist: 1.4, healthRegen: 0.13 },
			percent: { attackSpeed: 0.03 }
		},
		learns: ['through', 'drawnveil', 'moontails', 'onlydance'],
		innate: 'curtain'
	}
}

const abilities = [
	innate({
		id: 'curtain',
		name: 'Curtain',
		description: 'Every third attack goes through armor, and she slips a step to the side',
		effects: []
	}),
	foe({
		id: 'through',
		name: 'Through',
		description: 'Dashes through an enemy for {damage} physical damage. Ready again at once if that one was not cut so in the last 6 seconds',
		hotkey: 'Q',
		range: 4.5,
		cost: { energy: 30 },
		cooldown: [10, 9, 8, 7],
		castTime: 0,
		ai: atNearest(5.5),
		effects: [
			{ type: 'dash', to: 'target', through: 1.5, speed: 22 },
			{ type: 'if', target: { noBuff: 'rc.cut' }, effects: [{ type: 'refresh' }] },
			{ type: 'buff', buff: 'rc.cut' },
			{ type: 'damage', amount: [60, 90, 120, 150], scaling: { attackDamage: 0.6 }, damageType: 'physical' }
		]
	}),
	self({
		id: 'drawnveil',
		name: 'Drawn Veil',
		description: 'For 1.2 seconds no attack touches her. The first ability that would is gone, and gives her {back} health',
		values: { back },
		hotkey: 'W',
		cost: { energy: 50 },
		cooldown: [20, 18, 16, 14],
		castTime: 0,
		ai: withNear(3),
		effects: [{ type: 'buff', buff: 'rc.drawnveil' }]
	}),
	along({
		id: 'moontails',
		name: 'Moon Tails',
		description:
			'Two crescents fly out to her sides and curve back to where she is by then, so where she walks decides what they cut. Each does {slice} physical damage to whoever it meets, once on its way out and once on its way back',
		values: { slice },
		hotkey: 'E',
		range: 4.8,
		cost: { energy: 60 },
		cooldown: [8, 7.5, 7, 6.5],
		castTime: 0.25,
		aim: { shape: 'cone', length: 4.8, angle: 2.4 },
		ai: atNearest(4.5, 'all'),
		// (they are sent, and turned on their way, in code)
		effects: []
	}),
	great(
		foe({
			id: 'onlydance',
			name: 'The Only Dance',
			description:
				'{damage} physical damage to an enemy hero, and for 6 seconds there is nobody but the two of them: they hurt each other a fifth more, and everybody else hurts them 65% less',
			hotkey: 'R',
			manaCost: 0,
			range: 4.5,
			targets: { enemies: true, heroes: true, kinds: ['unit'] },
			castTime: 0.2,
			ai: atNearest(5),
			effects: [
				{ type: 'buff', buff: 'rc.danced' },
				{ type: 'damage', amount: [100, 175, 250], scaling: { attackDamage: 0.6 }, damageType: 'physical' }
			]
		})
	)
]

const buffs: BuffDef[] = [
	{ id: 'rc.curtain', name: 'Curtain', description: 'At two, the next attack goes through armor', maxStacks: 2, dispellable: false },
	{ id: 'rc.cut', name: 'Cut', description: 'Going through this one again does not make her ready', harmful: true, duration: 6, stacking: 'refresh' },
	{
		id: 'rc.drawnveil',
		name: 'Drawn Veil',
		description: 'No attack touches her',
		duration: 1.2,
		stacking: 'refresh',
		onApply: (_world, carrier) => carrier.remove(veil)
	},
	{
		id: 'rc.danced',
		name: 'The Only Dance',
		harmful: true,
		duration: 6,
		stacking: 'refresh',
		dispellable: false,
		// each carries the other's name
		onApply(world, carrier, buff) {
			const liss = world.get(buff.source)
			if (liss?.alive) applyBuff(world, liss, 'rc.dancing', undefined, carrier)
		}
	},
	{ id: 'rc.dancing', name: 'The Only Dance', duration: 6, stacking: 'refresh', dispellable: false }
]
const PARTNER: Record<string, string> = { 'rc.danced': 'rc.dancing', 'rc.dancing': 'rc.danced' }

/** One of the two is out of it, and so is the other */
function endDance(world: World, entity: Entity, buff: { id: string; source: EntityId }): void {
	const other = PARTNER[buff.id] && world.get(buff.source)
	if (other && other.alive) removeBuff(world, other, PARTNER[buff.id], entity)
}

/** A step round whoever she struck, to whichever side there is ground */
function slip(world: World, liss: Entity, target: Entity): void {
	if (liss.get(dashing) || isRooted(world, liss) || isStunned(world, liss) || isGrounded(world, liss)) return
	const [dx, dz] = [liss.pos.x - target.pos.x, liss.pos.z - target.pos.z]
	const far = Math.sqrt(dx * dx + dz * dz)
	if (far < 0.1) return
	const first = world.rng.next() < 0.5 ? -1 : 1
	for (const side of [first, -first]) {
		const turn = (side * STEP) / far
		const [sin, cos] = [exactMath.sin(turn), exactMath.cos(turn)]
		const to = { x: target.pos.x + dx * cos + dz * sin, z: target.pos.z + dz * cos - dx * sin }
		const stand = world.nav.closestPoint(to, 1)
		if (!stand || (stand.x - to.x) ** 2 + (stand.z - to.z) ** 2 > 0.09) continue
		if (Math.abs(world.terrain.heightAt(to.x, to.z) - world.terrain.heightAt(liss.pos.x, liss.pos.z)) > 0.6) continue
		startDash(world, liss, { x: to.x, z: to.z, speed: 9, ability: 'curtain', level: 1, effects: [] })
		return
	}
}

/** Turns her crescents on their way: inward, until each has her before it, and from then on the engine brings it home */
function curve(world: World, liss: Entity, dt: number): void {
	const still = liss.get(tails)!.filter((tail) => {
		const missile = world.missiles.find(({ id }) => id === tail.id)
		if (!missile || missile.returning) return false
		if (missile.travelled < TAILS.straight) return true
		const step = TAILS.turns * dt
		const [sin, cos] = [exactMath.sin(step * tail.side), exactMath.cos(step * tail.side)]
		const { dx, dz } = missile
		missile.dx = dx * cos + dz * sin
		missile.dz = dz * cos - dx * sin
		const was = tail.turned
		tail.turned += step
		if (was < TAILS.back && tail.turned >= TAILS.back) missile.hit = new Set()
		// (how far it still has to turn, its own way round, until she is right before it)
		const home = exactMath.atan2(liss.pos.x - missile.x, liss.pos.z - missile.z) - exactMath.atan2(missile.dx, missile.dz)
		const rest = (((home * tail.side) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
		if (tail.turned < TAILS.back || (rest > step && rest < Math.PI * 2 - step && tail.turned < TAILS.most)) return true
		missile.returning = true
		missile.left = Infinity
		return false
	})
	if (still.length) liss.set(tails, still)
	else liss.remove(tails)
}

export const liss: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	components: [veil, tails],
	systems: [
		{
			name: 'rc.liss.tails',
			update(world, dt) {
				for (const liss of [...world.index.with(tails)]) curve(world, liss, dt)
			}
		}
	],
	hooks: [
		defineHook({
			hook: 'afterCast',
			id: 'rc.liss.sends',
			run(world, { caster, ability, level, point }) {
				if (ability.id !== 'moontails') return
				const way = effectHeading({ world, caster, ability, level, point })
				const sent = ([1, -1] as const).flatMap((side) =>
					// (each of its own, or what one has cut the other would leave be)
					launchMissile({ world, caster, ability, level, point }, TAIL).map((tail) => {
						tail.dx = exactMath.sin(way - side * TAILS.aside)
						tail.dz = exactMath.cos(way - side * TAILS.aside)
						return { id: tail.id, side, turned: 0 }
					})
				)
				caster.set(tails, [...(caster.get(tails) ?? []), ...sent])
			}
		}),
		defineHook({
			hook: 'beforeAttack',
			id: 'rc.liss.third',
			run(world, event) {
				const { attacker } = event
				if (attacker.def.id !== unit.id || event.cancelled || event.miss || !event.target) return
				const struck = attacker.buffs.find(({ id }) => id === 'rc.curtain')?.stacks ?? 0
				if (struck < 2) return pile(world, attacker, 'rc.curtain', struck + 1)
				removeBuff(world, attacker, 'rc.curtain')
				event.type = 'true'
				event.tags = [...(event.tags ?? []), 'rc.curtain']
			}
		}),
		defineHook({
			hook: 'afterDamage',
			id: 'rc.liss.slips',
			run(world, { target, source, attack, tags }) {
				if (attack && source?.alive && tags?.includes('rc.curtain')) slip(world, source, target)
			}
		}),
		defineHook({
			hook: 'beforeDamage',
			id: 'rc.liss.untouched',
			run(_world, event) {
				const { target, source } = event
				if (event.cancelled || !target.buffs.length) return
				if ((event.attack || event.tags?.includes('cleave')) && hasBuff(target, 'rc.drawnveil')) return event.cancel()
				const dances = target.buffs.filter(({ id }) => PARTNER[id])
				if (source && source !== target && dances.length)
					event.amount *= dances.some((dance) => dance.source === source.id) ? DANCE.each : DANCE.others
			}
		}),
		defineHook({
			hook: 'beforeEffect',
			id: 'rc.liss.veil',
			run(world, event) {
				const { target, caster, ability, missile } = event
				if (!target.buffs.length || event.cancelled || ability.target === 'passive' || !hasBuff(target, 'rc.drawnveil')) return
				if (!world.areEnemies(caster.owner, target.owner)) return
				// what was on her before goes on
				if (target.buffs.some((buff) => buff.ability === ability.id && buff.source === caster.id)) return
				const taken = target.get(veil)
				if (taken && (taken.caster !== caster.id || taken.ability !== ability.id)) return
				event.cancel()
				// one that would have ended with her does; a wave goes on to the others
				if (missile && (missile.effect.homing || missile.effect.pierce === false)) removeMissile(world, missile)
				if (taken) return
				target.set(veil, { caster: caster.id, ability: ability.id })
				const level = target.buffs.find(({ id }) => id === 'rc.drawnveil')!.level
				const point = { x: target.pos.x, z: target.pos.z }
				landEffects({ world, caster: target, ability: world.registry.ability('drawnveil'), level, point }, [MENDS])
			}
		}),
		defineHook({
			hook: 'buffEnd',
			id: 'rc.liss.dance',
			run: (world, { entity, buff }) => endDance(world, entity, buff)
		}),
		defineHook({
			hook: 'death',
			id: 'rc.liss.alone',
			run(world, { entity }) {
				for (const buff of [...entity.buffs]) endDance(world, entity, buff)
			}
		})
	]
}
