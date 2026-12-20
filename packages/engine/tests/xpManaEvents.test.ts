/**
 * Experience, mana and a game's own pools as events (indicators-plan F0): what a floating number needs to say "+30 xp"
 * or "-35" and a state's difference cannot (a cost and a tick of regeneration look the same). Told to the unit's
 * owner, its allies and who watches; an enemy sees the bar move, not why
 */
import { resourceChanged } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createWorld, defineHook, grantXp, learn, LocalSession, type SessionEvent, type World } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const ALLY = 3

function world(): Promise<World> {
	return createWorld({
		terrain: flatTerrain(),
		rules: fixtureGame(),
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
}

/** A seat of each: the player, an ally, an enemy, an enemy who watches */
const seats = (game: World) => [
	new LocalSession(game, PLAYER),
	new LocalSession(game, ALLY),
	new LocalSession(game, ENEMY),
	new LocalSession(game, ENEMY, { observer: true })
]

/** What a seat was told of a kind, since it last asked */
const told = (session: LocalSession, type: SessionEvent['type']) =>
	session.update(1 / 30).flatMap((snapshot) => snapshot.events.filter((event) => event.type === type))

describe('experience', () => {
	it('is told as it is earned, with the level after it, to the side and to who watches', async () => {
		const game = await world()
		const hero = game.spawn('hero', PLAYER, { x: 20, z: 20 })
		const [me, ally, enemy, watcher] = seats(game)
		grantXp(game, hero, 30)
		const expected = { type: 'xp', id: hero.id, amount: 30, level: 1 }
		expect(told(me, 'xp')).toEqual([expected])
		expect(told(ally, 'xp')).toEqual([expected])
		expect(told(enemy, 'xp')).toEqual([])
		expect(told(watcher, 'xp')).toEqual([expected])
	})

	it('says the level it reached, once for a grant that crosses levels', async () => {
		const game = await world()
		const hero = game.spawn('hero', PLAYER, { x: 20, z: 20 })
		const [me] = seats(game)
		grantXp(game, hero, game.settings.heroes.xpForLevel(3))
		expect(told(me, 'xp')).toEqual([{ type: 'xp', id: hero.id, amount: game.settings.heroes.xpForLevel(3), level: 3 }])
	})

	it('is not told for what `beforeXp` takes away, nor at the highest level', async () => {
		const game = await world()
		const hero = game.spawn('hero', PLAYER, { x: 20, z: 20 })
		const [me] = seats(game)
		game.hooks.add(defineHook({ hook: 'beforeXp', id: 'test.none', run: (_world, event) => void (event.amount = 0) }))
		grantXp(game, hero, 30)
		expect(told(me, 'xp')).toEqual([])
		game.hooks.remove('beforeXp', 'test.none')
		grantXp(game, hero, game.settings.heroes.xpForLevel(99))
		expect(told(me, 'xp')).toHaveLength(1)
		grantXp(game, hero, 30)
		expect(told(me, 'xp')).toEqual([])
	})
})

describe('mana', () => {
	it('spent on a cast is told with the ability, to the side alone', async () => {
		const game = await world()
		const soldier = game.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const caster = game.spawn('hero', PLAYER, { x: 22, z: 20 })
		learn(game, caster, 'heal')
		game.step()
		const [me, ally, enemy] = seats(game)
		game.issue({ type: 'cast', player: PLAYER, entities: [caster.id], ability: 'heal', target: soldier.id })
		run(game, 2)
		const expected = [{ type: 'mana', id: caster.id, amount: -10, ability: 'heal' }]
		expect(told(me, 'mana')).toEqual(expected)
		expect(told(ally, 'mana')).toEqual(expected)
		expect(told(enemy, 'mana')).toEqual([])
	})

	it('given by an effect is told as it was given, no more than the room there was', async () => {
		const game = await world()
		const caster = game.spawn('hero', PLAYER, { x: 22, z: 20 })
		const [me] = seats(game)
		caster.mana = caster.maxMana - 20
		const ability = game.registry.ability('heal')
		game.registry.effect('mana')({ world: game, caster, ability, level: 1, point: caster.pos }, { type: 'mana', amount: 150, on: 'caster' })
		expect(caster.mana).toBe(caster.maxMana)
		expect(told(me, 'mana')).toEqual([{ type: 'mana', id: caster.id, amount: 20, ability: 'heal' }])
	})

	it('coming back by itself is not told', async () => {
		const game = await world()
		const caster = game.spawn('hero', PLAYER, { x: 22, z: 20 })
		caster.mana = 10
		const [me] = seats(game)
		run(game, 5)
		expect(caster.mana).toBeGreaterThan(10)
		expect(told(me, 'mana')).toEqual([])
	})
})

describe("a game's own pools", () => {
	it('are told as the rules say they changed, to the side', async () => {
		const game = await world()
		const soldier = game.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const [me, , enemy] = seats(game)
		game.events.emit(resourceChanged, { entity: soldier, kind: 'rage', amount: 12, reason: 'hit' })
		expect(told(me, 'resource')).toEqual([{ type: 'resource', id: soldier.id, kind: 'rage', amount: 12, reason: 'hit' }])
		expect(told(enemy, 'resource')).toEqual([])
	})
})
