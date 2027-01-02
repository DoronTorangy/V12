/** Corm, the Glazewarden: a tank, and easy. Everything about him is a jar: what falls off it, its lid, its belly, and that it rolls */
import {
	applyBuff,
	type BuffDef,
	dashing,
	defineComponent,
	defineHook,
	distanceToEdge,
	type EffectDef,
	type Entity,
	type EntityId,
	exactMath,
	effectHeading,
	heroState,
	hasBuff,
	isGrounded,
	landEffects,
	mayReach,
	removeBuff,
	startDash,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { along, foe, great, innate, self } from '../kit'
import { atNearest, withNear } from './aldrec'
import type { HeroPart } from './part'

/** Stapled: the part of his health a hit has to take, how often a shard comes off, how long it lies there, and the part of his health in it */
const STAPLED = { hard: 0.04, rest: 2, lies: 8, heals: 0.05, step: 0.7 }
/** How far before him the lid comes down */
export const LID = 2.3
/** Roll: how far, how fast at first and at the most, and how much faster each second */
const ROLL = { far: 9.5, from: 4, most: 16, gains: 13 }
const hit = { amount: [60, 95, 130, 165], scaling: { abilityPower: 0.5, armor: 0.4 } }
const HITS: EffectDef = { type: 'damage', ...hit }
const crash = { amount: [40, 65, 90, 115], scaling: { abilityPower: 0.3 } }
const CRASHES: EffectDef[] = [
	{ type: 'damage', ...crash },
	{ type: 'buff', buff: 'rc.stunned', duration: 1 }
]
export const SHARD = 'rc.shard'

/** When the next shard may come off him */
const stapled = defineComponent<{ next: number }>({ id: 'rc.stapled' })
/** On a shard: who it came off */
const shard = defineComponent<{ of: EntityId }>({ id: 'rc.shardof', index: true })

interface Rolling {
	dx: number
	dz: number
	level: number
	/** Whom he has met, and the hero he has taken along */
	met: EntityId[]
	taken?: EntityId
}
const rolling = defineComponent<Rolling>({ id: 'rc.rolling', index: true })

const unit: UnitTypeDef = {
	id: 'glazewarden',
	name: 'Corm',
	description: 'A jar taller than a door. Somebody taught it to walk, so the last of the embers could be carried in it.',
	kind: 'unit',
	radius: 0.65,
	tags: ['hero', 'tank'],
	stats: {
		health: 660,
		healthRegen: 1.6,
		mana: 310,
		manaRegen: 1.6,
		attackDamage: 58,
		attackSpeed: 0.62,
		attackRange: 1.1,
		armor: 38,
		magicResist: 32,
		moveSpeed: 4.2
	},
	sight: 13,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 6 }],
	hero: {
		growth: { stats: { health: 106, mana: 42, attackDamage: 3.2, armor: 4.6, magicResist: 1.6, healthRegen: 0.15, manaRegen: 0.1 } },
		learns: ['lid', 'glazeguard', 'roll', 'takenin'],
		innate: 'stapled'
	}
}

const abilities = [
	innate({
		id: 'stapled',
		name: 'Stapled',
		description:
			'A hit for 4% of his health or more knocks a shard off him, one every 2 seconds. Walking over it gives him back 5% of his health; enemy heroes can kick it away',
		effects: []
	}),
	along({
		id: 'lid',
		name: 'Lid',
		description: 'Slams the lid down ahead: {damage} magic damage, and the ground there slows by a third for 2.5 seconds',
		hotkey: 'Q',
		range: LID + 1.9,
		manaCost: [50, 55, 60, 65],
		cooldown: [9, 8, 7, 6],
		castTime: 0.35,
		ai: atNearest(4, 'all'),
		effects: [
			{ type: 'damage', amount: [75, 120, 165, 210], scaling: { abilityPower: 0.6, armor: 0.4 }, radius: 1.9, affects: 'enemies' },
			{
				type: 'zone',
				radius: 1.9,
				duration: 2.5,
				affects: 'enemies',
				effects: [{ type: 'buff', buff: 'rc.slowed', duration: 0.5, radius: 1.9, affects: 'enemies' }]
			}
		]
	}),
	self({
		id: 'glazeguard',
		name: 'Glazeguard',
		description: 'Glazes himself over: a shield that takes {shield} damage, for 5 seconds',
		values: { shield: { amount: [110, 180, 250, 320], scaling: { health: 0.07 } } },
		hotkey: 'W',
		manaCost: [60, 65, 70, 75],
		cooldown: [16, 15, 14, 13],
		castTime: 0.1,
		ai: withNear(5),
		effects: [{ type: 'buff', buff: 'rc.glazed' }]
	}),
	along({
		id: 'roll',
		name: 'Roll',
		description:
			'Tips over and rolls straight on, faster and faster: {damage} magic damage to whoever is in the way. The first hero is taken along, and against a wall takes {crash} more and is stunned for a second',
		values: { damage: hit, crash },
		hotkey: 'E',
		range: ROLL.far,
		manaCost: 70,
		cooldown: [18, 16.5, 15, 13.5],
		castTime: 0.3,
		aim: { shape: 'line', length: ROLL.far, width: unit.radius },
		ai: atNearest(6),
		// (it is done in code: nothing of the engine's gets faster on its way, or takes somebody along)
		effects: []
	}),
	great(
		foe({
			id: 'takenin',
			name: 'Taken In',
			description:
				'Closes over one hero for 2.5 seconds. An ally is safe in there; an enemy is carried where he walks. Nobody can touch them, and they can do nothing',
			hotkey: 'R',
			range: 2,
			targets: { allies: true, enemies: true, heroes: true, kinds: ['unit'] },
			castTime: 0.2,
			ai: atNearest(3),
			effects: [
				{
					type: 'if',
					target: { is: 'ally' },
					effects: [{ type: 'buff', buff: 'rc.sheltered' }],
					otherwise: [{ type: 'buff', buff: 'rc.takenin' }]
				}
			]
		})
	)
]

/** In the jar: wherever he goes, out of everybody's reach, until it is time or he falls */
const inside: Omit<BuffDef, 'id' | 'description'> = {
	name: 'Taken In',
	duration: 2.5,
	stacking: 'refresh',
	stun: true,
	invulnerable: true,
	untargetable: true,
	phasing: true,
	dispellable: false,
	onTick: {
		every: 0.03,
		run(world, carrier, buff) {
			const jar = world.get(buff.source)
			if (jar?.alive && !jar.hidden) world.place(carrier, { x: jar.pos.x, z: jar.pos.z })
			else buff.remaining = 0
		}
	}
}

const buffs: BuffDef[] = [
	{
		id: 'rc.chipped',
		name: 'Stapled',
		description: 'Until the next shard may come off him',
		duration: STAPLED.rest,
		stacking: 'refresh',
		dispellable: false
	},
	{ id: 'rc.glazed', name: 'Glazeguard', duration: 5, stacking: 'refresh', shield: [110, 180, 250, 320], shieldScaling: { health: 0.07 } },
	{
		// (nothing in it that counts as a hold, or the stun at the wall would be a second one, and half as long)
		id: 'rc.takenalong',
		name: 'Taken along',
		harmful: true,
		duration: 2,
		stacking: 'refresh',
		dispellable: false,
		disarm: true,
		silence: true,
		grounded: true,
		phasing: true
	},
	{ ...inside, id: 'rc.sheltered', description: 'Safe in the jar' },
	{ ...inside, id: 'rc.takenin', description: 'In the jar, and carried where it goes', harmful: true, suppress: true }
]

/** Whether somebody as large as he is cannot go on to a place: no ground to walk on there, or a step too high */
function wallAt(world: World, from: Vec2, at: Vec2): boolean {
	const stand = world.nav.closestPoint(at, 1)
	if (!stand || (stand.x - at.x) ** 2 + (stand.z - at.z) ** 2 > 0.3 ** 2) return true
	return Math.abs(world.terrain.heightAt(at.x, at.z) - world.terrain.heightAt(from.x, from.z)) > 0.6
}

function stop(world: World, corm: Entity, roll: Rolling): void {
	corm.remove(rolling)
	const taken = world.get(roll.taken)
	if (taken?.alive) removeBuff(world, taken, 'rc.takenalong', corm)
}

function rollOn(world: World, corm: Entity, roll: Rolling, dt: number): void {
	const rush = corm.get(dashing)
	if (!corm.alive || rush?.ability !== 'roll') return stop(world, corm, roll)
	const ability = world.registry.ability('roll')
	const on = (target: Entity) => ({ world, caster: corm, ability, level: roll.level, target, point: { x: target.pos.x, z: target.pos.z } })
	rush.speed = Math.min(rush.speed + ROLL.gains * dt, ROLL.most)
	for (const one of world.spatial.query(corm.pos.x, corm.pos.z, unit.radius + 1.5, [])) {
		if (!one.alive || one.hidden || !one.isUnit || one.def.invulnerable || roll.met.includes(one.id)) continue
		if (!world.areEnemies(corm.owner, one.owner) || distanceToEdge(corm.pos, one) > unit.radius + 0.25) continue
		roll.met.push(one.id)
		if (!mayReach(on(one), HITS, one)) continue
		landEffects(on(one), [HITS])
		if (!one.alive || roll.taken || !one.has(heroState) || one.get(dashing)) continue
		if (applyBuff(world, one, 'rc.takenalong', undefined, corm, roll.level, ability.id)) roll.taken = one.id
	}
	const taken = world.get(roll.taken)
	const carries = taken?.alive && hasBuff(taken, 'rc.takenalong') ? taken : undefined
	// whoever is before him is against the wall first
	const ahead = (carries ? unit.radius + carries.def.radius : 0.2) + rush.speed * dt
	const next = { x: corm.pos.x + roll.dx * ahead, z: corm.pos.z + roll.dz * ahead }
	if (!wallAt(world, corm.pos, next)) {
		if (carries) world.place(carries, next)
		return
	}
	Object.assign(rush, { x: corm.pos.x, z: corm.pos.z })
	stop(world, corm, roll)
	if (carries) landEffects(on(carries), CRASHES)
}

/** Shards on the ground: he takes them up, and whoever of the others comes first kicks them away */
function lie(world: World, piece: Entity): void {
	const corm = world.get(piece.get(shard)!.of)
	for (const one of world.spatial.query(piece.pos.x, piece.pos.z, 2, [])) {
		if (!one.alive || one.hidden || !one.has(heroState) || distanceToEdge(piece.pos, one) > STAPLED.step) continue
		if (one !== corm && !world.areEnemies(piece.owner, one.owner)) continue
		if (one === corm) world.heal(one, one.maxHealth * STAPLED.heals, one)
		world.kill(piece, undefined, false, 'depleted')
		return
	}
}

export const corm: HeroPart = {
	unit,
	build: 'sturdy',
	abilities,
	buffs,
	components: [stapled, shard, rolling],
	units: [
		{
			id: SHARD,
			name: 'Shard',
			kind: 'unit',
			radius: 0.25,
			tags: ['thing'],
			stats: { health: 1 },
			sight: 1,
			invulnerable: true,
			ignored: true,
			supply: 0,
			corpse: false
		}
	],
	hooks: [
		defineHook({
			hook: 'canCast',
			id: 'rc.corm.grounded',
			// as the engine has it for its own rushes
			run(world, event) {
				if (event.ability.id === 'roll' && isGrounded(world, event.caster)) event.cancel()
			}
		}),
		defineHook({
			hook: 'beforeCast',
			id: 'rc.corm.lid',
			run(world, event) {
				// so far ahead, wherever it was pointed
				if (event.ability.id !== 'lid') return
				const { caster, point } = event
				const way = effectHeading({ world, caster, ability: event.ability, level: event.level, point })
				point.x = caster.pos.x + exactMath.sin(way) * LID
				point.z = caster.pos.z + exactMath.cos(way) * LID
			}
		}),
		defineHook({
			hook: 'afterCast',
			id: 'rc.corm.rolls',
			run(world, { caster, ability, level, point }) {
				if (ability.id !== 'roll') return
				const way = effectHeading({ world, caster, ability, level, point })
				const [dx, dz] = [exactMath.sin(way), exactMath.cos(way)]
				caster.set(rolling, { dx, dz, level, met: [] })
				const to = { x: caster.pos.x + dx * ROLL.far, z: caster.pos.z + dz * ROLL.far }
				startDash(world, caster, { ...to, speed: ROLL.from, ability: ability.id, level, effects: [] })
			}
		}),
		defineHook({
			hook: 'afterDamage',
			id: 'rc.corm.chips',
			run(world, { target, dealt }) {
				if (target.def.id !== unit.id || !target.alive || dealt < target.maxHealth * STAPLED.hard) return
				if (world.time < (target.get(stapled)?.next ?? 0)) return
				target.set(stapled, { next: world.time + STAPLED.rest })
				applyBuff(world, target, 'rc.chipped', undefined, target)
				const way = world.rng.next() * Math.PI * 2
				const at = { x: target.pos.x + exactMath.sin(way) * 2.4, z: target.pos.z + exactMath.cos(way) * 2.4 }
				world.spawn(SHARD, target.owner, at, { lifetime: STAPLED.lies }).set(shard, { of: target.id })
			}
		})
	],
	systems: [
		{
			name: 'rc.corm.roll',
			update(world, dt) {
				for (const one of [...world.index.with(rolling)]) rollOn(world, one, one.get(rolling)!, dt)
			}
		},
		{
			name: 'rc.corm.shards',
			every: 3,
			update(world) {
				for (const piece of [...world.index.with(shard)]) if (piece.alive) lie(world, piece)
			}
		}
	]
}
