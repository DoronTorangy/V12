import { commandRejected } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createWorld, defineCommand, earn, LocalSession, number, Rng, stopCommand, type World } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** A command of a game's own: the player is paid an amount of gold */
const payday = defineCommand('payday', { amount: number }, (world, player, command) => {
	earn(world.player(player).resources, 'gold', command.amount)
})

const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number] }
]

/** Every command that was turned away, and why */
function rejections(world: World): string[] {
	const reasons: string[] = []
	world.events.on(commandRejected, ({ reason }) => reasons.push(reason))
	return reasons
}

describe('commands', () => {
	it('refuses a field named as what every command carries, which would be written over', () => {
		expect(() => defineCommand('summon', { player: number }, () => {})).toThrow(/player/)
		expect(() => defineCommand('summon', { owner: number }, () => {})).not.toThrow()
	})

	it("a game can have its own, sent like the engine's", async () => {
		const world = await createWorld({ terrain: flatTerrain(), rules: { ...fixtureGame(), commands: [payday] }, players, seed: 7 })
		const session = new LocalSession(world, PLAYER)
		const before = world.player(PLAYER).resources.gold
		session.send(payday.make({ amount: 25 }))
		run(world, 0.1)
		expect(world.player(PLAYER).resources.gold).toBe(before + 25)
	})

	it("a game can put its own in the place of one of the engine's", async () => {
		const stopped: number[] = []
		const loud = defineCommand(stopCommand.type, stopCommand.fields, (world, player, command) => {
			stopped.push(...command.entities)
			stopCommand.execute(world, player, command)
		})
		const world = await createWorld({ terrain: flatTerrain(), rules: { ...fixtureGame(), commands: [loud] }, players, seed: 7 })
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		new LocalSession(world, PLAYER).send({ type: 'stop', entities: [soldier.id] })
		run(world, 0.1)
		expect(stopped).toEqual([soldier.id])
	})

	it('who sends it is up to the session, whatever the command says', async () => {
		const world = await testWorld(fixtureGame())
		const enemy = world.spawn('soldier', ENEMY, { x: 10, z: 10 })
		const session = new LocalSession(world, PLAYER)
		// claims to come from the enemy, to stop their unit
		session.send({ type: 'order', entities: [enemy.id], order: { type: 'move', point: { x: 30, z: 10 } }, player: ENEMY } as never)
		run(world, 1)
		expect(enemy.pos.x).toBeCloseTo(10, 0)
	})

	it('turns away what is not what it says it is, and says why', async () => {
		const world = await testWorld(fixtureGame())
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const reasons = rejections(world)
		const send = (command: unknown) => world.issue(command as never)
		send({ type: 'teleport', player: PLAYER })
		send({ type: 'stop', player: 99, entities: [soldier.id] })
		send({ type: 'stop', player: PLAYER })
		send({ type: 'stop', player: PLAYER, entities: 'all' })
		send({ type: 'order', player: PLAYER, entities: [soldier.id], order: { type: 'move', point: { x: Number.NaN, z: 3 } } })
		send({ type: 'train', player: PLAYER, building: -1, unitType: 'soldier' })
		send({ type: 'learn', player: PLAYER, entity: soldier.id, ability: 'x'.repeat(5000) })
		send({ type: 'stop', player: PLAYER, entities: Array.from({ length: 5000 }, (_, i) => i) })
		send(null)
		send('stop')
		run(world, 0.1)
		expect(reasons).toEqual([
			'there is no command "teleport"',
			'there is no player 99',
			'entities is a list of at most 1000 ids',
			'entities is a list of at most 1000 ids',
			'order.point.x is a number',
			'building is an id',
			'ability is text of at most 200 characters',
			'entities is a list of at most 1000 ids',
			'command is an object',
			'command is an object'
		])
		// and nothing came of any of it
		expect(soldier.orders).toEqual([])
	})

	it('nothing anyone sends brings the world down', async () => {
		const world = await testWorld(fixtureGame())
		for (let i = 0; i < 6; i++) world.spawn(i % 2 ? 'soldier' : 'worker', i % 3 ? PLAYER : ENEMY, { x: 10 + i * 3, z: 10 })
		world.spawn('barracks', PLAYER, { x: 30, z: 30 })
		world.spawn('mine', NEUTRAL, { x: 40, z: 10 })
		const rng = new Rng(1234)
		const pick = <T>(values: readonly T[]): T => values[rng.int(0, values.length - 1)]
		const types = [
			'order',
			'smart',
			'attack',
			'cast',
			'autocast',
			'buy',
			'sell',
			'moveItem',
			'learn',
			'revive',
			'stop',
			'train',
			'research',
			'upgradeBuilding',
			'cancelTrain',
			'rally',
			'cancelConstruction',
			'nope'
		]
		const anything = (depth = 0): unknown =>
			pick([
				() => rng.int(-5, 40),
				() => rng.next() * 100 - 20,
				() => pick(['', 'move', 'attack', 'soldier', 'supply', 'guard', 'heal', 'armour', '__proto__', 'constructor']),
				() => pick([true, false, null, undefined, Number.NaN, Infinity]),
				() => (depth > 2 ? [] : Array.from({ length: rng.int(0, 4) }, () => anything(depth + 1))),
				() => (depth > 2 ? {} : { x: anything(depth + 1), z: anything(depth + 1), type: anything(depth + 1), target: anything(depth + 1) })
			])()
		const ids = () => Array.from({ length: rng.int(0, 4) }, () => rng.int(0, 12))
		for (let i = 0; i < 3000; i++) {
			// half of it well formed, about real things; half of it anything at all
			const wellFormed = i % 2 === 0
			world.issue({
				type: pick(types),
				player: wellFormed ? pick([PLAYER, ENEMY]) : anything(),
				entities: wellFormed ? ids() : anything(),
				buildings: wellFormed ? ids() : anything(),
				building: wellFormed ? rng.int(0, 12) : anything(),
				entity: wellFormed ? rng.int(0, 12) : anything(),
				hero: wellFormed ? rng.int(0, 12) : anything(),
				shop: wellFormed ? rng.int(0, 12) : anything(),
				target: wellFormed ? rng.int(0, 12) : anything(),
				point: wellFormed ? { x: rng.next() * 48, z: rng.next() * 48 } : anything(),
				order: wellFormed
					? {
							type: pick(['move', 'attack', 'harvest', 'build', 'cast', 'hold', 'patrol']),
							target: rng.int(0, 12),
							unitType: 'supply',
							point: { x: 20, z: 20 }
						}
					: anything(),
				ability: wellFormed ? pick(['guard', 'heal', 'nope']) : anything(),
				unitType: wellFormed ? pick(['soldier', 'worker', 'supply', 'nope']) : anything(),
				upgrade: wellFormed ? pick(['armour', 'nope']) : anything(),
				item: wellFormed ? rng.int(0, 5) : anything(),
				index: wellFormed ? rng.int(0, 3) : anything(),
				enabled: wellFormed ? rng.next() < 0.5 : anything(),
				queue: wellFormed ? rng.next() < 0.5 : anything()
			} as never)
			if (i % 50 === 0) world.step()
		}
		expect(() => run(world, 2)).not.toThrow()
	})

	it("turns away a unit of another's, or one there never was, and not one that has just died (S7)", async () => {
		const world = await testWorld(fixtureGame())
		const reasons = rejections(world)
		const mine = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const theirs = world.spawn('soldier', ENEMY, { x: 20, z: 20 })
		const dead = world.spawn('soldier', PLAYER, { x: 12, z: 10 })
		world.kill(dead)
		run(world, 0.1)
		const session = new LocalSession(world, PLAYER)
		session.send({ type: 'stop', entities: [mine.id, dead.id] })
		run(world, 0.1)
		expect(reasons).toEqual([])
		session.send({ type: 'stop', entities: [mine.id, theirs.id, 99_999] })
		run(world, 0.1)
		expect(reasons).toEqual([`unit ${theirs.id} is not theirs`, 'there is no unit 99999'])
		expect(world.made(dead.id)).toBe(true)
		expect(world.made(99_999)).toBe(false)
	})
})
