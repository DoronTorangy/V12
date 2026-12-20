/**
 * Lumber: chopped next to a tree and carried home, a blow of the axe at a time, a tree a worker, felled and gone, to
 * the closest place that takes it; what things cost next to gold; and upkeep, which takes from gold alone
 */
import { messageSent, resourcesDeposited } from '@v12-engine/engine'
import { dist, type Rules, gathering, harvesterOf, LocalSession, snapshotOf, productionOf, deposit } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** The fixture, with a mill that takes lumber alone, and upkeep on gold once the army is big */
const fixture = fixtureGame()
const game: Rules = {
	...fixture,
	units: [
		...fixture.units,
		{ id: 'mill', name: 'Mill', kind: 'building', radius: 1.5, footprint: { w: 3, d: 3 }, stats: { health: 1000 }, sight: 9, dropOff: ['lumber'] }
	],
	resources: fixture.resources!.map((resource) => (resource.id === 'gold' ? { ...resource, upkeep: true } : resource)),
	upkeep: [
		{ above: 50, name: 'Low upkeep', income: 0.7 },
		{ above: 80, name: 'High upkeep', income: 0.4 }
	]
}

const forest = (world: Awaited<ReturnType<typeof testWorld>>, x: number, z: number, columns: number, rows: number) => {
	const trees = []
	for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) trees.push(world.spawn('tree', NEUTRAL, { x: x + i + 0.5, z: z + j + 0.5 }))
	return trees
}

describe('lumber', () => {
	it('is chopped from next to the tree and carried home', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const [tree] = forest(world, 22, 24, 1, 1)
		const worker = world.spawn('worker', PLAYER, { x: 16, z: 24 })
		world.step()
		order(world, [worker], { type: 'harvest', target: tree.id })
		// a few steps there, and five seconds of chopping a load
		run(world, 4)
		// at work, in plain sight
		expect(worker.hidden).toBe(false)
		expect(dist(worker.pos, tree.pos)).toBeLessThan(1.8)
		expect(harvesterOf(worker)!.carrying).toBe(0)

		run(world, 6)
		expect(world.player(PLAYER).resources.lumber).toBe(1010)
		expect(world.player(PLAYER).resources.gold).toBe(1000)
		expect(tree.get(deposit)!.amount).toBeLessThanOrEqual(40)
	})

	it('every blow of the axe is an event, for whoever is watching', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const [tree] = forest(world, 20, 24, 1, 1)
		const [far] = forest(world, 44, 44, 1, 1)
		const worker = world.spawn('worker', PLAYER, { x: 18, z: 24 })
		const theirs = world.spawn('worker', ENEMY, { x: 42, z: 44 })
		const session = new LocalSession(world, PLAYER)
		world.step()
		order(world, [worker], { type: 'harvest', target: tree.id })
		order(world, [theirs], { type: 'harvest', target: far.id })
		const events = []
		for (let i = 0; i < 8; i++) events.push(...session.update(1).flatMap((snapshot) => snapshot.events))
		const chops = events.filter((event) => event.type === 'chop')
		// about one a second while at it (five to a load), and none of what the enemy does out of sight
		expect(chops.length).toBeGreaterThanOrEqual(5)
		expect(chops.length).toBeLessThanOrEqual(8)
		expect(chops.every((event) => event.id === worker.id && event.target === tree.id)).toBe(true)
	})

	it('workers sent to the same tree take a tree each, and do not stand in one another', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const trees = forest(world, 24, 20, 3, 8)
		const workers = [0, 1, 2, 3, 4].map((i) => world.spawn('worker', PLAYER, { x: 17, z: 21 + i * 1.3 }))
		world.step()
		const clicked = trees.find((tree) => tree.pos.x === 24.5 && tree.pos.z === 24.5)!
		order(world, workers, { type: 'harvest', target: clicked.id })
		run(world, 7)
		const working = workers.map((worker) => worker.orders[0].init.target)
		expect(new Set(working).size).toBe(5)
		expect(working).toContain(clicked.id)
		for (const a of workers) for (const b of workers) if (a !== b) expect(dist(a.pos, b.pos)).toBeGreaterThan(0.7)
		expect(trees.filter((tree) => tree.get(deposit)!.occupants === 1)).toHaveLength(5)

		// called away, they give their trees up
		order(world, workers, { type: 'move', point: { x: 14, z: 34 } })
		run(world, 1)
		expect(trees.every((tree) => tree.get(deposit)!.occupants === 0)).toBe(true)
	})

	it('share a tree when it is the only one', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const [tree] = forest(world, 24, 24, 1, 1)
		const workers = [0, 1, 2].map((i) => world.spawn('worker', PLAYER, { x: 18, z: 23 + i * 1.3 }))
		world.step()
		order(world, workers, { type: 'harvest', target: tree.id })
		run(world, 25)
		// all three got their loads, so nobody was left waiting
		expect(world.player(PLAYER).resources.lumber).toBeGreaterThanOrEqual(1030)
		expect(tree.get(deposit)!.occupants).toBe(3)
	})

	it('a felled tree is gone, opens the way, and the worker moves on to the next', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		// a wall of trees across the map
		const wall = forest(world, 22, 1, 1, 46)
		const worker = world.spawn('worker', PLAYER, { x: 18, z: 24 })
		const walker = world.spawn('soldier', PLAYER, { x: 18, z: 20 })
		world.step()
		expect(world.nav.findPath(walker.pos, { x: 30, z: 20 })?.at(-1)?.x ?? 0).toBeLessThan(22)

		for (const tree of wall) tree.get(deposit)!.amount = 10
		const first = wall.find((tree) => Math.abs(tree.pos.z - 24.5) < 0.1)!
		order(world, [worker], { type: 'harvest', target: first.id })
		run(world, 14)
		expect(first.alive).toBe(false)
		expect(world.grid.isFree(22, 24)).toBe(true)
		run(world, 30)
		expect(wall.filter((tree) => !tree.alive).length).toBeGreaterThanOrEqual(3)
		expect(worker.orders[0]?.type).toBe('harvest')

		order(world, [walker], { type: 'move', point: { x: 30, z: 24 } })
		run(world, 12, () => world.tick > 5 && walker.orders.length === 0)
		expect(dist(walker.pos, { x: 30, z: 24 })).toBeLessThan(0.5)
	})

	it('a tree whose free side nobody can walk to is given up for the nearest it can get to, and not gone for again', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		// a wood nine deep with a glade in its middle, three across: the trees round the glade have their only free side
		// in it, shut in. The one at the glade's west edge is nearest the worker
		const wood = []
		for (let x = 20; x < 29; x++)
			for (let z = 20; z < 29; z++) if (x < 23 || x > 25 || z < 23 || z > 25) wood.push(world.spawn('tree', NEUTRAL, { x: x + 0.5, z: z + 0.5 }))
		const beside = wood.find((tree) => tree.pos.x === 22.5 && tree.pos.z === 24.5)!
		const worker = world.spawn('worker', PLAYER, { x: 16, z: 24 })
		world.step()
		order(world, [worker], { type: 'harvest', target: beside.id })
		run(world, 40)
		// it chopped another, and has let go of the one shut in
		expect(world.player(PLAYER).resources.lumber).toBeGreaterThanOrEqual(1010)
		expect(beside.get(deposit)!.occupants).toBe(0)
		expect((worker.orders[0]?.state as { outOfReach?: number[] }).outOfReach).toContain(beside.id)
	})

	it('goes to the lumber mill when that is closer, and gold does not', async () => {
		const world = await testWorld(game)
		const hall = world.spawn('hall', PLAYER, { x: 8, z: 24 })
		const mill = world.spawn('mill', PLAYER, { x: 30, z: 24 })
		const [tree] = forest(world, 36, 24, 1, 1)
		const mine = world.spawn('mine', NEUTRAL, { x: 38, z: 34 })
		const chopper = world.spawn('worker', PLAYER, { x: 34, z: 24 })
		const digger = world.spawn('worker', PLAYER, { x: 34, z: 32 })
		world.step()
		order(world, [chopper], { type: 'harvest', target: tree.id })
		order(world, [digger], { type: 'harvest', target: mine.id })
		let closest = Infinity
		run(world, 30, () => {
			closest = Math.min(closest, dist(chopper.pos, hall.pos))
			return false
		})
		expect(world.player(PLAYER).resources.lumber).toBeGreaterThanOrEqual(1020)
		expect(closest).toBeGreaterThan(15)
		expect(dist(chopper.pos, mill.pos)).toBeLessThan(10)
		// the mill has no use for gold
		expect(world.player(PLAYER).resources.gold).toBeGreaterThanOrEqual(1010)
		expect(world.player(PLAYER).resources.gold % 10).toBe(0)
	})

	it('is what things cost, next to gold', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const barracks = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
		const worker = world.spawn('worker', PLAYER, { x: 18, z: 30 })
		const messages: string[] = []
		world.events.on(messageSent, (m) => messages.push(m.message.key))
		const player = world.player(PLAYER)
		// an archer costs 100 gold and 20 lumber
		player.resources.lumber = 30
		run(world, 0.1)

		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'archer' })
		run(world, 0.1)
		expect(player.resources.lumber).toBe(10)
		expect(player.resources.gold).toBe(1000 - 100)
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'archer' })
		run(world, 0.1)
		expect(messages).toEqual(['notEnough'])
		expect(productionOf(barracks)!.queue).toHaveLength(1)

		// a barracks, 50 lumber
		order(world, [worker], { type: 'build', unitType: 'barracks', point: { x: 20.5, z: 36.5 } })
		run(world, 8, () => world.tick > 5 && worker.orders.length === 0)
		expect(messages).toEqual(['notEnough', 'notEnough'])

		// and what comes back when something is called off
		world.issue({ type: 'cancelTrain', player: PLAYER, building: barracks.id, index: 0 })
		run(world, 0.1)
		expect(player.resources.lumber).toBe(30)
		expect(player.resources.gold).toBe(1000)
	})

	it('shows in the snapshot', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const [tree] = forest(world, 20, 24, 1, 1)
		const worker = world.spawn('worker', PLAYER, { x: 16, z: 24 })
		world.step()
		order(world, [worker], { type: 'harvest', target: tree.id })
		// a load in hand, on the way home
		run(world, 15, () => harvesterOf(worker)!.carrying === 10)
		run(world, 0.5)
		const snapshot = new LocalSession(world, PLAYER).snapshot()
		expect(snapshot.players.find((p) => p.id === PLAYER)!.own).toMatchObject({ resources: { gold: 1000, lumber: 1000 } })
		expect(
			snapshotOf(
				snapshot.entities.find((e) => e.id === worker.id)!,
				gathering
			)
		).toEqual({ carrying: 10, kind: 'lumber' })
		expect(snapshot.entities.find((e) => e.id === tree.id)).toMatchObject({ type: 'tree', resource: 40 })
	})

	it('a forest does not slow the game down', async () => {
		const world = await testWorld(game, { size: 96 })
		const before = performance.now()
		forest(world, 10, 10, 30, 20)
		const planted = performance.now() - before
		const unit = world.spawn('soldier', PLAYER, { x: 5, z: 5 })
		order(world, [unit], { type: 'move', point: { x: 60, z: 40 } })
		const start = performance.now()
		run(world, 10)
		const perTick = (performance.now() - start) / 300
		expect(world.entities.size).toBe(601)
		expect(planted).toBeLessThan(4000)
		expect(perTick).toBeLessThan(4)
		console.log(`600 trees planted in ${planted.toFixed(0)} ms, ${perTick.toFixed(2)} ms per tick`)
	})
})

describe('upkeep', () => {
	it('takes a part of the gold once the army is big, and leaves lumber alone', async () => {
		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const mine = world.spawn('mine', NEUTRAL, { x: 22, z: 24 })
		const [tree] = forest(world, 12, 30, 1, 1)
		const digger = world.spawn('worker', PLAYER, { x: 17, z: 24 })
		const chopper = world.spawn('worker', PLAYER, { x: 14, z: 29 })
		const session = new LocalSession(world, PLAYER)
		const player = world.player(PLAYER)
		const deposits: string[] = []
		world.events.on(resourcesDeposited, ({ kind, amount }) => deposits.push(`${kind}:${amount}`))
		// a standing army, far away
		const army = (count: number) =>
			Array.from({ length: count }, (_, i) => world.spawn('soldier', PLAYER, { x: 30 + (i % 8) * 1.2, z: 34 + Math.floor(i / 8) * 1.2 }))
		world.step()
		order(world, [digger], { type: 'harvest', target: mine.id })
		order(world, [chopper], { type: 'harvest', target: tree.id })

		run(world, 12)
		expect(session.snapshot().players.find((p) => p.id === PLAYER)!.own!.upkeep).toEqual({ tier: 0, name: 'No upkeep', income: 1 })
		expect(deposits).toContain('gold:10')
		expect(deposits).toContain('lumber:10')

		deposits.length = 0
		army(25)
		run(world, 12)
		expect(player.supplyUsed).toBe(52)
		expect(session.snapshot().players.find((p) => p.id === PLAYER)!.own!.upkeep).toMatchObject({ tier: 1, income: 0.7 })
		expect(deposits).toContain('gold:7')
		expect(deposits).toContain('lumber:10')
		expect(deposits).not.toContain('gold:10')

		deposits.length = 0
		army(15)
		run(world, 12)
		expect(session.snapshot().players.find((p) => p.id === PLAYER)!.own!.upkeep).toMatchObject({ tier: 2, name: 'High upkeep' })
		expect(deposits).toContain('gold:4')
		expect(deposits).not.toContain('gold:7')
	})
})
