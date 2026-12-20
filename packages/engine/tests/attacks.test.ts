/**
 * Attacks a game programs (item 67): who may attack whom (`canAttack`), what an attack does as it goes off
 * (`beforeAttack`), going wide, splash and how far units look for enemies as rules, and the `idle` hook for every
 * unit with nothing to do
 */
import { damaged as damagedEvent, missed as missedEvent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	canAttack,
	createWorld,
	defineHook,
	type Rules,
	type RuleSettingsInit,
	type UnitTypeDef,
	type World,
	type WorldEvents,
	fighting
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** A flyer, and a catapult that throws at the ground: the fixture has neither */
const extra: UnitTypeDef[] = [
	{
		id: 'flyer',
		name: 'Flyer',
		kind: 'unit',
		radius: 0.6,
		flying: true,
		stats: { health: 200, attackDamage: 10, attackSpeed: 1, attackRange: 4, moveSpeed: 5 },
		sight: 12,
		attacks: [{ damagePoint: 0.3, acquisitionRange: 8, projectileSpeed: 20, targets: ['ground', 'air'] }]
	},
	{
		id: 'catapult',
		name: 'Catapult',
		kind: 'unit',
		radius: 0.7,
		stats: { health: 300, attackDamage: 30, attackSpeed: 0.5, attackRange: 10, moveSpeed: 3 },
		sight: 10,
		attacks: [{ damagePoint: 0.3, acquisitionRange: 10, projectileSpeed: 10, splash: 2, ground: true }]
	}
]
const game: Rules = { ...fixtureGame(), units: [...fixtureGame().units, ...extra] }

/** A world of the fixture game with some rules of a game's own */
const worldWith = (rules: RuleSettingsInit) =>
	createWorld({
		terrain: flatTerrain(),
		rules: { ...game, settings: rules },
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})

/** Every `damaged` event of the world from now on */
function damageOf(world: World) {
	const dealt: WorldEvents['damaged'][] = []
	world.events.on(damagedEvent, (event) => dealt.push(event))
	return dealt
}

describe('who may attack whom', () => {
	it('is what the attack reaches and who is an enemy, which the canAttack hook changes', async () => {
		const world = await testWorld(game)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const flyer = world.spawn('flyer', ENEMY, { x: 12, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 12, z: 12 })
		const friend = world.spawn('soldier', PLAYER, { x: 9, z: 9 })
		expect(canAttack(world, soldier, flyer)).toBe(false)
		expect(canAttack(world, soldier, enemy)).toBe(true)

		// a spear thrown up at what flies, and a truce with that one soldier
		world.hooks.add(
			defineHook({
				hook: 'canAttack',
				id: 'test.spears',
				run(_world, event) {
					if (event.target.flying) event.cancelled = false
					if (event.target === enemy) event.cancelled = true
				}
			})
		)
		expect(canAttack(world, soldier, flyer)).toBe(true)
		expect(canAttack(world, soldier, enemy)).toBe(false)
		// nothing it can do makes a friend no longer a friend, unless it says so
		expect(canAttack(world, soldier, friend)).toBe(false)
	})
})

describe('an attack going off', () => {
	it('can hit harder, carry words of its own, or be called off', async () => {
		const world = await testWorld(game)
		const dealt = damageOf(world)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 11.5, z: 10 })
		let blows = 0
		world.hooks.add(
			defineHook({
				hook: 'beforeAttack',
				id: 'test.fire',
				run(_world, event) {
					if (event.attacker !== soldier) return
					// every other blow called off, the rest twice as hard and burning
					if (blows++ % 2) event.cancelled = true
					else {
						event.damage *= 2
						event.tags = ['fire']
					}
				}
			})
		)
		run(world, 0.1)
		order(world, [soldier], { type: 'attack', target: enemy.id })
		run(world, 6)
		const fromSoldier = dealt.filter((event) => event.source === soldier)
		expect(blows).toBeGreaterThanOrEqual(2)
		expect(fromSoldier.length).toBe(Math.ceil(blows / 2))
		expect(fromSoldier.every((event) => event.tags?.includes('fire'))).toBe(true)
	})

	it('can turn a blow into a shot, with a look for the screen', async () => {
		const world = await testWorld(game)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 11.5, z: 10 })
		world.hooks.add(
			defineHook({
				hook: 'beforeAttack',
				id: 'test.throw',
				run(_world, event) {
					event.projectileSpeed = 8
					event.look = 'axe'
				}
			})
		)
		run(world, 0.1)
		order(world, [soldier], { type: 'attack', target: enemy.id })
		run(world, 3, () => world.projectiles.length > 0)
		expect(world.projectiles[0]).toMatchObject({ kind: 'soldier', look: 'axe', speed: 8 })
	})

	it('do not strike one that went out of the world while they flew (into a mine, a transport)', async () => {
		const world = await testWorld(game)
		const flyer = world.spawn('flyer', PLAYER, { x: 10, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 13.5, z: 10 })
		const dealt = damageOf(world)
		run(world, 0.1)
		order(world, [flyer], { type: 'attack', target: enemy.id })
		run(world, 3, () => world.projectiles.length > 0)
		world.setHidden(enemy, true)
		run(world, 1, () => world.projectiles.length === 0)
		expect(world.projectiles).toHaveLength(0)
		expect(dealt.filter((event) => event.target === enemy)).toHaveLength(0)
	})
})

describe('the rules of attacking', () => {
	it('say when an attack goes wide', async () => {
		const world = await worldWith({ combat: { missChance: () => 1 } })
		const dealt = damageOf(world)
		const missed: unknown[] = []
		world.events.on(missedEvent, (event) => missed.push(event))
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 11.5, z: 10 })
		run(world, 0.1)
		order(world, [soldier], { type: 'attack', target: enemy.id })
		run(world, 4)
		expect(missed.length).toBeGreaterThan(0)
		expect(dealt.filter((event) => event.source === soldier)).toHaveLength(0)
	})

	it('share out what hits an area: here, sparing the allies of whoever fired it', async () => {
		const spare = await worldWith({ combat: { splash: (world, source, other) => (source && world.areAllies(source.owner, other.owner) ? 0 : 1) } })
		const plain = await worldWith({})
		const hurt = async (world: World) => {
			const catapult = world.spawn('catapult', PLAYER, { x: 10, z: 10 })
			const enemy = world.spawn('soldier', ENEMY, { x: 20, z: 10 })
			const friend = world.spawn('soldier', PLAYER, { x: 20, z: 11 })
			// they stand there: only the catapult hurts anyone
			enemy.get(fighting)!.passive = friend.get(fighting)!.passive = true
			run(world, 0.1)
			order(world, [catapult], { type: 'attack', target: enemy.id })
			run(world, 12, () => enemy.health < enemy.maxHealth)
			run(world, 0.2)
			return { enemy: enemy.maxHealth - enemy.health, friend: friend.maxHealth - friend.health }
		}
		const spared = await hurt(spare)
		const caught = await hurt(plain)
		expect(spared.enemy).toBeGreaterThan(0)
		expect(spared.friend).toBe(0)
		expect(caught.friend).toBeGreaterThan(0)
	})

	it('say how far units look for enemies by themselves', async () => {
		const near = await worldWith({ combat: { acquisitionRange: () => 1 } })
		const plain = await worldWith({})
		const goes = (world: World) => {
			const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
			world.spawn('soldier', ENEMY, { x: 15, z: 10 })
			run(world, 1)
			return soldier.get(fighting)!.autoTarget !== 0
		}
		expect(goes(plain)).toBe(true)
		expect(goes(near)).toBe(false)
	})
})

describe('a unit with nothing to do', () => {
	it('is the idle hook’s, whether it fights or not', async () => {
		const world = await testWorld(game)
		const seen: { id: number; fights: boolean }[] = []
		const healer = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		healer.get(fighting)!.passive = true
		world.hooks.add(
			defineHook({
				hook: 'idle',
				id: 'test.wander',
				run(_world, event) {
					if (event.entity !== healer) return
					seen.push({ id: event.entity.id, fights: event.fights })
					event.handled = true
				}
			})
		)
		run(world, 0.2)
		expect(seen.length).toBeGreaterThan(0)
		expect(seen[0]).toEqual({ id: healer.id, fights: false })
	})
})
