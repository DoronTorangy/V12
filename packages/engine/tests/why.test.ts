/**
 * The screen told why (item 66): what killed what, with what, how much too much and what the rules made of it; what an
 * attack is at; damage, heals and buffs; what shot a shot; and the rest of what happens to an entity
 */
import { describe, expect, it } from 'vitest'
import { applyBuff, defineHook, LocalSession, morph, removeBuff, type SessionEvent, type World } from '@v12-engine/engine'
import type { Terrain } from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld as worldOf } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const testWorld = (terrain?: Terrain) => worldOf(fixtureGame(), { terrain })

/** What the player's screen was told since the last time it asked */
const told = (session: LocalSession) => session.snapshot().events

/** The events of a type */
const of = <T extends SessionEvent['type']>(events: SessionEvent[], type: T) =>
	events.filter((event): event is Extract<SessionEvent, { type: T }> => event.type === type)

async function setUp() {
	const world = await testWorld()
	const session = new LocalSession(world, PLAYER)
	const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
	const enemy = world.spawn('soldier', ENEMY, { x: 12, z: 10 })
	// in sight of each other, and the session caught up
	run(world, 0.1)
	told(session)
	return { world, session, soldier, enemy }
}

describe('a death', () => {
	it('says who killed it, with what, how hard, and how much too much', async () => {
		const { world, session, soldier, enemy } = await setUp()
		world.damage(enemy, enemy.health + 25, soldier, { damageType: 'magic', ability: 'testFireball', tags: ['fire'] })
		const [death] = of(told(session), 'death')
		expect(death).toMatchObject({
			id: enemy.id,
			killer: soldier.id,
			killerType: 'soldier',
			from: { x: soldier.pos.x, z: soldier.pos.z },
			attack: false,
			damageType: 'magic',
			ability: 'testFireball',
			crit: false
		})
		expect(death.overkill).toBeGreaterThan(0)
	})

	it('carries what the rules made of it in the death hook, for the screen to show its way', async () => {
		const { world, session, soldier, enemy } = await setUp()
		world.hooks.add(
			defineHook({
				hook: 'death',
				id: 'test.exploded',
				run(_world, death) {
					if (death.cause?.ability === 'testBomb' && death.killer?.def.id === 'soldier') death.how = 'exploded'
				}
			})
		)
		world.damage(enemy, 1e6, soldier, { ability: 'testBomb' })
		expect(of(told(session), 'death')[0]).toMatchObject({ id: enemy.id, how: 'exploded' })
	})

	it('keeps from the player who killed it, when they do not see that, but not how', async () => {
		const { world, session, enemy } = await setUp()
		const hidden = world.spawn('soldier', ENEMY, { x: 45, z: 45 })
		world.damage(enemy, 1e6, hidden, { damageType: 'true' })
		const [death] = of(told(session), 'death')
		expect(death).toMatchObject({ id: enemy.id, damageType: 'true' })
		expect(death.killer).toBeUndefined()
		expect(death.killerType).toBeUndefined()
		expect(death.from).toBeUndefined()
	})

	it('says it was the rules that removed it, with no blow', async () => {
		const { world, session, enemy } = await setUp()
		world.kill(enemy)
		const [death] = of(told(session), 'death')
		expect(death).toMatchObject({ id: enemy.id, attack: false })
		expect(death.damageType).toBeUndefined()
	})
})

describe('what happens to an entity', () => {
	it('says what an attack is at, and what it did', async () => {
		const { world, session, soldier, enemy } = await setUp()
		order(world, [soldier], { type: 'attack', target: enemy.id })
		// what the screen is told, frame by frame, until the first blow lands
		const events: SessionEvent[] = []
		for (let i = 0; i < 120 && !of(events, 'damage').length; i++) for (const snapshot of session.update(1 / 30)) events.push(...snapshot.events)
		expect(of(events, 'attack').find((event) => event.id === soldier.id)).toMatchObject({ target: enemy.id })
		expect(of(events, 'damage').find((event) => event.id === enemy.id)).toMatchObject({
			source: soldier.id,
			sourceType: 'soldier',
			attack: true,
			damageType: 'physical'
		})
	})

	it('says damage, heals and buffs, with by whom', async () => {
		const { world, session, soldier, enemy } = await setUp()
		world.damage(enemy, 30, soldier, { damageType: 'magic', ability: 'testBolt' })
		world.heal(enemy, 10, soldier)
		applyBuff(world, enemy, 'guarded', 5, soldier, 1)
		// put on again for longer: nothing the snapshot does not say, not told; at another level, told
		applyBuff(world, enemy, 'guarded', 8, soldier, 1)
		applyBuff(world, enemy, 'guarded', 8, soldier, 2)
		removeBuff(world, enemy, 'guarded')
		const events = told(session)
		expect(of(events, 'damage')[0]).toMatchObject({ id: enemy.id, damageType: 'magic', ability: 'testBolt', source: soldier.id, attack: false })
		expect(of(events, 'heal')[0]).toMatchObject({ id: enemy.id, amount: 10, source: soldier.id })
		expect(of(events, 'buff')).toEqual([
			expect.objectContaining({ id: enemy.id, buff: 'guarded', on: true, renewed: false, source: soldier.id }),
			expect.objectContaining({ id: enemy.id, buff: 'guarded', on: true, renewed: true, level: 2 }),
			expect.objectContaining({ id: enemy.id, buff: 'guarded', on: false })
		])
	})

	it('says what a building became', async () => {
		const { world, session } = await setUp()
		const hall = world.spawn('hall', PLAYER, { x: 20, z: 20 })
		run(world, 0.1)
		told(session)
		morph(world, hall, 'keep')
		expect(of(told(session), 'morphed')[0]).toEqual({ type: 'morphed', id: hall.id, from: 'hall' })
	})
})

describe('a shot', () => {
	it('is drawn by what shot it, even once the shooter is gone, and says how it ended', async () => {
		const world: World = await testWorld()
		const session = new LocalSession(world, PLAYER)
		const archer = world.spawn('archer', PLAYER, { x: 10, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 16, z: 10 })
		// someone of the player's left to see the target with
		world.spawn('soldier', PLAYER, { x: 14, z: 12 })
		run(world, 0.1)
		order(world, [archer], { type: 'attack', target: enemy.id })
		run(world, 5, () => world.projectiles.length > 0)
		expect(world.projectiles.length).toBeGreaterThan(0)
		world.kill(archer)
		const [shot] = session.snapshot().projectiles
		expect(shot).toMatchObject({ kind: 'archer', owner: PLAYER, crit: false })
		run(world, 2, () => world.projectiles.length === 0)
		const ended = of(told(session), 'shot')
		expect(ended[0]).toMatchObject({ id: shot.id, target: enemy.id, miss: false })
	})
})
