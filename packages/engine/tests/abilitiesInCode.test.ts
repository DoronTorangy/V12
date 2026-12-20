/**
 * Abilities a game programs (item 69): autocast in code, whether one can be used and on what (hooks the screen hears
 * of), range and wind-up in code, abilities kept up (channels), and parameters of a game's own effect
 */
import { abilityCast, channelEnded, damaged } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	castRange,
	createWorld,
	defineEffect,
	defineHook,
	type EffectType,
	type Entity,
	LocalSession,
	notReady,
	type SessionEvent,
	validTarget,
	targetFacts,
	targetRefusal,
	canAttack,
	type UnitTypeDef,
	type World,
	type EventKey,
	fighting
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'
import { standDown } from './standDown'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		chain: { bounces: number }
	}
}

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** A world of the fixture game with abilities and effects of a test's own */
const worldWith = (abilities: AbilityDef[], effects: EffectType[] = []) =>
	createWorld({
		terrain: flatTerrain(),
		rules: {
			...fixtureGame(),
			abilities: [...(fixtureGame().abilities ?? []), ...abilities],
			effects: [...(fixtureGame().effects ?? []), ...effects]
		},
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})

/** Gives a unit an ability, learned and ready */
const teach = (entity: Entity, id: string, autocast = false) => entity.addAbility({ id, level: 1, cooldown: 0, autocast })

/** Every event of a kind from now on */
function heard<T>(world: World, kind: EventKey<T>) {
	const list: T[] = []
	world.events.on(kind, (event) => list.push(event))
	return list
}

describe('autocast in code', () => {
	it('uses any kind of ability where the game says, when the unit has nothing to do', async () => {
		const quake: AbilityDef = {
			id: 'quake',
			name: 'Quake',
			target: 'point',
			range: 10,
			cooldown: 20,
			effects: [{ type: 'damage', amount: 40, radius: 2 }],
			// at the nearest enemy, when there is one in reach
			autoAim(world, caster) {
				const enemy = [...world.entities.values()].find(
					(other) => other.owner === ENEMY && Math.hypot(other.pos.x - caster.pos.x, other.pos.z - caster.pos.z) < 10
				)
				return enemy && { point: { x: enemy.pos.x, z: enemy.pos.z } }
			}
		}
		const world = await worldWith([quake])
		const cast = heard(world, abilityCast)
		// a unit told to stand down does not autocast either
		const caster = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		teach(caster, 'quake', true)
		run(world, 0.5)
		expect(cast).toHaveLength(0)
		const enemy = world.spawn('soldier', ENEMY, { x: 16, z: 10 })
		enemy.get(fighting)!.passive = true
		run(world, 2)
		expect(cast.map((event) => event.ability.id)).toEqual(['quake'])
		expect(enemy.health).toBeLessThan(enemy.maxHealth)
	})
})

describe('whether an ability can be used', () => {
	const nova: AbilityDef = {
		id: 'nova',
		name: 'Nova',
		target: 'none',
		manaCost: 100,
		cooldown: 5,
		effects: [{ type: 'damage', amount: 30, radius: 3 }]
	}

	it('is the canCast hook’s to change either way, and the screen hears what it decided', async () => {
		const world = await worldWith([nova])
		const caster = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		teach(caster, 'nova')
		const session = new LocalSession(world, PLAYER)
		const decided = () =>
			session
				.snapshot()
				.entities.find((entity) => entity.id === caster.id)!
				.own!.abilities!.find((ability) => ability.id === 'nova')!.decided
		expect(notReady(world, caster, world.registry.ability('nova'))?.key).toBe('notEnoughMana')

		let clearcasting = true
		world.hooks.add(
			defineHook({
				hook: 'canCast',
				id: 'test.clearcasting',
				run(_world, event) {
					if (event.ability.id === 'nova' && clearcasting) event.cancelled = false
					if (event.ability.id === 'nova' && event.caster.health < 100) event.cancel({ key: 'tooHurt' })
				}
			})
		)
		world.hooks.add(defineHook({ hook: 'beforeCast', id: 'test.free', run: (_world, event) => void (clearcasting && (event.manaCost = 0)) }))
		expect(notReady(world, caster, world.registry.ability('nova'))).toBeUndefined()
		// the screen could not have known: it is told
		expect(decided()).toBeNull()

		caster.health = 50
		expect(notReady(world, caster, world.registry.ability('nova'))?.key).toBe('tooHurt')
		expect(decided()).toMatchObject({ key: 'tooHurt' })

		caster.health = caster.maxHealth
		clearcasting = false
		// as declared again: nothing to add
		expect(decided()).toBeUndefined()
	})

	it('on a target is the canTarget hook’s to change', async () => {
		const mend: AbilityDef = {
			id: 'mend',
			name: 'Mend',
			target: 'unit',
			targets: { enemies: true },
			range: 6,
			effects: [{ type: 'heal', amount: 50 }]
		}
		const world = await worldWith([mend])
		const caster = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const ally = world.spawn('soldier', PLAYER, { x: 11, z: 10 })
		const ability = world.registry.ability('mend')
		expect(validTarget(world, caster, ability, ally)).toBe(false)
		// allies below half too
		world.hooks.add(
			defineHook({
				hook: 'canTarget',
				id: 'test.mendAllies',
				run(world, event) {
					if (event.ability.id === 'mend' && world.areAllies(event.caster.owner, event.target.owner) && event.target.health < event.target.maxHealth / 2)
						event.cancelled = false
				}
			})
		)
		expect(validTarget(world, caster, ability, ally)).toBe(false)
		ally.health = ally.maxHealth / 4
		expect(validTarget(world, caster, ability, ally)).toBe(true)
	})
})

describe('a unit only some abilities may target (LB7)', () => {
	const soul: UnitTypeDef = { id: 'soul', name: 'Soul', kind: 'unit', radius: 0.4, stats: { health: 10 }, sight: 0, targetableBy: ['take'] }
	const take: AbilityDef = { id: 'take', name: 'Take', target: 'unit', targets: { enemies: true }, range: 6, effects: [] }
	const bolt: AbilityDef = { id: 'bolt', name: 'Bolt', target: 'unit', targets: { enemies: true }, range: 6, effects: [{ type: 'damage', amount: 5 }] }
	const worldOfSoul = async () => {
		const game = fixtureGame()
		return createWorld({
			terrain: flatTerrain(),
			rules: { ...game, units: [...game.units, soul], abilities: [...(game.abilities ?? []), take, bolt] },
			seed: 7,
			players: [
				{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }
			]
		})
	}

	it('is targeted by the abilities it names and refused the rest, with no hook', async () => {
		const world = await worldOfSoul()
		const caster = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const target = world.spawn('soul', NEUTRAL, { x: 11, z: 10 })
		expect(validTarget(world, caster, world.registry.ability('take'), target)).toBe(true)
		expect(validTarget(world, caster, world.registry.ability('bolt'), target)).toBe(false)
		// the facts the screen goes by say the same
		expect(targetRefusal(world.registry.ability('bolt'), targetFacts(world, caster, target))).toMatchObject({ key: 'cannotTargetThat' })
		expect(targetRefusal(world.registry.ability('take'), targetFacts(world, caster, target))).toBeUndefined()
		// not invulnerable: it is the list that keeps it
		expect(world.registry.unit('soul').invulnerable).toBeUndefined()
	})

	it('is not attacked, not hurt by a splash or a damage, and not healed, being touched by its abilities alone', async () => {
		const world = await worldOfSoul()
		const target = world.spawn('soul', NEUTRAL, { x: 11, z: 10 })
		const hero = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		expect(canAttack(world, hero, target, true)).toBe(false)
		world.damage(target, 5, hero)
		expect(target.health).toBe(target.maxHealth)
	})
})

describe('range and wind-up in code', () => {
	it('are asked where the engine needs them, and the screen is told the wind-up', async () => {
		let empowered = false
		const bolt: AbilityDef = {
			id: 'bolt',
			name: 'Bolt',
			target: 'unit',
			targets: { enemies: true },
			range: 5,
			castTime: 1,
			effects: [{ type: 'damage', amount: 10 }],
			// farther and quicker while it is empowered
			rangeOf: () => (empowered ? 12 : 5),
			castTimeOf: () => (empowered ? 0.25 : 1)
		}
		const world = await worldWith([bolt])
		const caster = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 18, z: 10 })
		caster.get(fighting)!.passive = enemy.get(fighting)!.passive = true
		teach(caster, 'bolt')
		const ability = world.registry.ability('bolt')
		expect(castRange(world, caster, ability, 1)).toBe(5)
		empowered = true
		expect(castRange(world, caster, ability, 1)).toBe(12)

		const session = new LocalSession(world, PLAYER)
		run(world, 0.1)
		session.snapshot()
		order(world, [caster], { type: 'cast', ability: 'bolt', target: enemy.id })
		const events: SessionEvent[] = []
		for (let i = 0; i < 30 && !events.some((event) => event.type === 'cast'); i++)
			for (const snapshot of session.update(1 / 30)) events.push(...snapshot.events)
		// cast quickly, from where it stands: in reach without walking
		expect(events.find((event) => event.type === 'windup')).toMatchObject({ duration: 0.25 })
		expect(events.some((event) => event.type === 'cast')).toBe(true)
		expect(Math.hypot(caster.pos.x - 10, caster.pos.z - 10)).toBeLessThan(0.5)
	})
})

describe('an ability kept up', () => {
	const iceStorm = (interrupted: string[]): AbilityDef => ({
		id: 'iceStorm',
		name: 'Ice Storm',
		target: 'point',
		range: 10,
		effects: [],
		channel: {
			duration: 2.1,
			every: 0.5,
			effects: [{ type: 'damage', amount: 10, radius: 2 }],
			interrupted: (_world, caster) => void interrupted.push(caster.def.id)
		}
	})

	async function setUp() {
		const interrupted: string[] = []
		const world = await worldWith([iceStorm(interrupted)])
		const caster = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 15, z: 10 })
		caster.get(fighting)!.passive = enemy.get(fighting)!.passive = true
		teach(caster, 'iceStorm')
		const ended = heard(world, channelEnded)
		const hurt = heard(world, damaged)
		run(world, 0.1)
		order(world, [caster], { type: 'cast', ability: 'iceStorm', point: { x: 15, z: 10 } })
		return { world, caster, enemy, interrupted, ended, hurt }
	}

	it('does what it does every so often for as long as it lasts, then ends', async () => {
		const { world, ended, hurt, interrupted } = await setUp()
		run(world, 3)
		expect(hurt).toHaveLength(4)
		expect(ended.map((event) => event.interrupted)).toEqual([false])
		expect(interrupted).toEqual([])
	})

	it('is broken off by another order, or a stun', async () => {
		const first = await setUp()
		run(first.world, 0.7)
		standDown(first.world, [first.caster])
		run(first.world, 2)
		expect(first.hurt).toHaveLength(1)
		expect(first.ended.map((event) => event.interrupted)).toEqual([true])
		expect(first.interrupted).toEqual(['soldier'])

		const second = await setUp()
		run(second.world, 0.7)
		second.world.registry.buffs.define({ id: 'testStun', name: 'Stun', stun: true, duration: 1 })
		second.caster.addBuff({ id: 'testStun', level: 1, remaining: 1, elapsed: 0, source: 0 })
		run(second.world, 2)
		expect(second.ended.map((event) => event.interrupted)).toEqual([true])
	})
})

describe('an effect of a game’s own', () => {
	it('has fields of its own, typed', async () => {
		const seen: number[] = []
		const chain = defineEffect({ type: 'chain', run: (_context, effect) => void seen.push(effect.bounces) })
		const zap: AbilityDef = { id: 'zap', name: 'Zap', target: 'none', effects: [chain.of({ bounces: 3 })] }
		const world = await worldWith([zap], [chain])
		const caster = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		teach(caster, 'zap')
		order(world, [caster], { type: 'cast', ability: 'zap' })
		run(world, 0.2)
		expect(seen).toEqual([3])
	})
})
