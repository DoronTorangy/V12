/**
 * The economy and the defence (AI plan C4): workers base by base, no more on a mine than it serves, the spare moved to
 * a base that is short and away from a mine run dry, workers fleeing a raid and back, another hall when the condition
 * holds; a raid at an expansion met by a squad sized to it while the wave goes on, the army called home for a raid
 * more than home can meet, a tower at a base raided twice; what both remember through a save. On the fixture game, the
 * melee brain at the seat (two melee computers played twice and from a save stay in the example's `aiEconomy.test.ts`)
 */
import { type AiOptions, Economy } from '@v12-engine/engine/ai'
import { describe, expect, it } from 'vitest'
import { type ComputerSystem, createWorld, dist, type Entity, loadWorld, saveWorld, type World, deposit } from '@v12-engine/engine'
import { type Brain, defineBrain, economy, meleeBrain } from '@v12-engine/engine/ai'
import { brainOf, fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
const game = { ...fixtureGame(), brains: [meleeBrain] }

const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number], resources: { gold: 1000, lumber: 1000 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number], resources: { gold: 1000, lumber: 1000 } }
]

/** Home at (100, 100) with its mine, an expansion at (100, 40) with its own; the player's hall far off at (20, 20) */
const HOME = { x: 100, z: 100 }
const EXPANSION = { x: 100, z: 40 }

async function worldOf(
	options: { expansion?: boolean } = {}
): Promise<{ world: World; homeMine: Entity; expansionMine?: Entity; expansionHall?: Entity }> {
	const world = await createWorld({ terrain: flatTerrain(128), rules: game, seed: 5, players })
	world.spawn('hall', ENEMY, HOME)
	const homeMine = world.spawn('mine', NEUTRAL, { x: HOME.x + 12, z: HOME.z })
	world.spawn('hall', PLAYER, { x: 20, z: 20 })
	if (!options.expansion) return { world, homeMine }
	const expansionHall = world.spawn('hall', ENEMY, EXPANSION)
	const expansionMine = world.spawn('mine', NEUTRAL, { x: EXPANSION.x + 12, z: EXPANSION.z })
	return { world, homeMine, expansionMine, expansionHall }
}

/** So many of a type for a player in rows of four from a point */
function row(world: World, owner: number, count: number, from: { x: number; z: number }, type = 'soldier'): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn(type, owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

/** Holds a player's units where they stand */
const hold = (world: World, owner: number, ids: number[]) => world.issue({ type: 'order', player: owner, entities: ids, order: { type: 'hold' } })

/** The melee computer at the enemy's seat */
function seat(world: World, options: AiOptions = {}): Brain {
	const system = world.computers.seat(ENEMY, {
		enemyBases: [{ x: 20, z: 20 }],
		...options,
		settings: { ...options.settings, army: { firstAttack: 10000, ...options.settings?.army } }
	}) as ComputerSystem<Brain>
	return system.computer
}

const lines = (ai: Brain) => ai.decisions.list().map((decision) => decision.line)
const alive = (world: World, ids: number[]) => ids.filter((id) => world.get(id)?.alive)

describe('the economy', () => {
	it('puts no more workers on a mine than it serves, and trains no more than the bases want', async () => {
		const { world } = await worldOf()
		const workers = row(world, ENEMY, 8, { x: HOME.x + 2, z: HOME.z + 5 }, 'worker')
		const ai = seat(world)
		run(world, 20)
		const base = ai.area(Economy).bases()[0]
		// twelve steps from the hall, a mine one worker enters for a second at a time, a round trip of some six seconds,
		// serves seven: one in it, six on their way
		expect(base.serves.gold).toBe(7)
		expect(base.wants.gold).toBe(7)
		const report = ai.report().economy
		expect(report.bases?.[0]).toMatchObject({ at: [100, 100], workers: { gold: [expect.any(Number), 7, 7] } })
		// eight there already: none trained; those past the seven sent to the mine all the same rather than stand about
		run(world, 40)
		expect(world.entities.size && [...world.entities.values()].filter((each) => each.owner === ENEMY && each.def.id === 'worker').length).toBe(8)
		expect(alive(world, workers)).toHaveLength(8)
		expect(workers.every((id) => world.get(id)!.currentOrder !== undefined)).toBe(true)
	})

	it('staffs a new base from the spare of one that has more than it serves, and moves what worked a mine run dry', async () => {
		const { world, homeMine } = await worldOf()
		world.player(ENEMY).resources.gold = 0
		// fourteen at the home mine, which serves seven, and the supply for them (or it takes one to build some)
		world.spawn('supply', ENEMY, { x: HOME.x - 8, z: HOME.z - 8 })
		const workers = row(world, ENEMY, 14, { x: HOME.x + 2, z: HOME.z + 5 }, 'worker')
		run(world, 1)
		world.issue({ type: 'order', player: ENEMY, entities: workers, order: { type: 'harvest', target: homeMine.id } })
		const ai = seat(world, { settings: { economy: { workers: 7 } } })
		run(world, 10)
		expect(ai.area(Economy).bases()[0].working.gold).toHaveLength(14)
		// a hall goes up by another mine: the spare seven walk over, a few at a time
		world.spawn('hall', ENEMY, EXPANSION)
		const expansionMine = world.spawn('mine', NEUTRAL, { x: EXPANSION.x + 12, z: EXPANSION.z })
		run(world, 40)
		const [home, expansion] = ai.area(Economy).bases()
		expect(expansion.base.at).toEqual(EXPANSION)
		// seven over there; at home the rest of the seven, but for those it took to build and to scout
		expect(expansion.working.gold).toHaveLength(7)
		expect(home.working.gold!.length).toBeLessThanOrEqual(7)
		expect(
			lines(ai).filter((line) => /^moves \d workers? from the base at \(100, 100\) to the one at \(100, 40\): it has more than it serves$/.test(line))
				.length
		).toBeGreaterThanOrEqual(2)
		// the home mine runs dry: its workers go where there is gold
		homeMine.get(deposit)!.amount = 30
		run(world, 40)
		expect(homeMine.alive).toBe(false)
		const working = [...world.entities.values()].filter(
			(each) => each.owner === ENEMY && each.def.id === 'worker' && each.currentOrder?.type === 'harvest'
		)
		expect(working.length).toBeGreaterThanOrEqual(12)
		expect(working.every((each) => dist(each.pos, expansionMine.pos) < 24)).toBe(true)
	}, 30_000)

	it('counts two halls twenty apart as two bases, and nobody as working at a tower that stands alone', async () => {
		const { world } = await worldOf()
		const near = { x: HOME.x - 20, z: HOME.z }
		world.spawn('hall', ENEMY, near)
		const mine = world.spawn('mine', NEUTRAL, { x: near.x - 12, z: near.z })
		// nearer the mine than its hall is
		world.spawn('tower', ENEMY, { x: mine.pos.x - 6, z: near.z - 25 })
		const workers = row(world, ENEMY, 4, { x: near.x - 4, z: near.z + 5 }, 'worker')
		run(world, 1)
		world.issue({ type: 'order', player: ENEMY, entities: workers, order: { type: 'harvest', target: mine.id } })
		const ai = seat(world, { settings: { economy: { trainWorkers: false, builders: 0 } } })
		run(world, 3)
		const [home, second, ...rest] = ai.area(Economy).bases()
		expect([home.base.at, second.base.at]).toEqual([HOME, near])
		expect([home.serves.gold! > 0, second.serves.gold! > 0]).toEqual([true, true])
		expect(rest.flatMap((each) => Object.values(each.working).flat())).toEqual([])
	})

	it('flees a raid on workers its fighters do not hold, to a base no enemy is at, and goes back once it is over', async () => {
		const { world, expansionMine } = await worldOf({ expansion: true })
		world.player(ENEMY).resources.gold = 0
		const workers = row(world, ENEMY, 4, { x: EXPANSION.x + 4, z: EXPANSION.z + 4 }, 'worker')
		run(world, 1)
		world.issue({ type: 'order', player: ENEMY, entities: workers, order: { type: 'harvest', target: expansionMine!.id } })
		const ai = seat(world, { settings: { economy: { workers: 4 } } })
		run(world, 6)
		// three of theirs at the expansion's mine, held there
		const raid = row(world, PLAYER, 3, { x: EXPANSION.x + 8, z: EXPANSION.z - 3 })
		hold(world, PLAYER, raid)
		run(world, 3, () => (ai.report().economy.fled?.length ?? 0) > 0)
		const fled = ai.report().economy.fled!
		expect(fled.length).toBeGreaterThanOrEqual(1)
		expect(fled[0].from).toEqual([100, 40])
		expect(lines(ai).some((line) => /^\d workers? flees? a raid to the base at \(100, 100\)$/.test(line))).toBe(true)
		run(world, 40, () => fled.every(({ unit }) => dist(world.get(unit)!.pos, HOME) < 16))
		for (const { unit } of fled) expect(dist(world.get(unit)!.pos, HOME)).toBeLessThan(16)
		// the raid gone: back to the expansion's mine once it stood clear a while
		for (const id of raid) world.get(id)!.health = 0
		run(world, 12, () => (ai.report().economy.fled?.length ?? 0) === 0)
		expect(ai.report().economy.fled).toEqual([])
		expect(lines(ai).some((line) => /workers? goe?s? back to work: the raid is over$/.test(line))).toBe(true)
		run(world, 10)
		// at the mine again, but for one the scout took, as it takes any worker in the pool
		const back = fled.filter(({ unit }) => !ai.squads.squadOf(unit))
		expect(back.length).toBeGreaterThanOrEqual(1)
		for (const { unit } of back) expect(world.get(unit)!.currentOrder?.type).toBe('harvest')
	}, 30_000)

	it('builds another hall by a free mine when its condition holds, as data, and as many as it is told', async () => {
		const { world } = await worldOf()
		world.spawn('mine', NEUTRAL, { x: 100, z: 60 })
		row(world, ENEMY, 5, { x: HOME.x + 2, z: HOME.z + 5 }, 'worker')
		world.player(ENEMY).resources.gold = 3000
		const ai = seat(world, { settings: { economy: { expansions: 1, expandWhen: { time: { after: 20 } } } } })
		run(world, 10)
		expect(ai.plans.build.status('economy.expand')).toBe('waits for its condition')
		run(world, 90, () => [...world.entities.values()].filter((each) => each.owner === ENEMY && each.def.id === 'hall').length === 2)
		const halls = [...world.entities.values()].filter((each) => each.owner === ENEMY && each.def.id === 'hall')
		expect(halls).toHaveLength(2)
		expect(dist(halls[1].pos, { x: 100, z: 60 })).toBeLessThan(16)
		expect(ai.report().economy.expansion).toBeDefined()
	}, 30_000)

	it('passes over a mine no worker can walk to from home (shut in by a wood) for one further off it can', async () => {
		const { world } = await worldOf()
		// the nearer mine, a ring of trees three deep all round it; the further one in the open
		const shut = world.spawn('mine', NEUTRAL, { x: 100, z: 70 })
		for (let x = 92; x < 109; x++)
			for (let z = 62; z < 79; z++) if (x < 95 || x > 105 || z < 65 || z > 75) world.spawn('tree', NEUTRAL, { x: x + 0.5, z: z + 0.5 })
		const open = world.spawn('mine', NEUTRAL, { x: 60, z: 100 })
		world.step()
		expect(world.nav.findPath({ x: 100, z: 96 }, { x: 100, z: 74 })?.at(-1)?.z ?? 100).toBeGreaterThan(78)
		const ai = seat(world, { settings: { economy: { expansions: 1, expandWhen: { time: { after: 0 } } } } })
		run(world, 2)
		expect(ai.area(Economy).freeMine()).toEqual({ x: open.pos.x, z: open.pos.z })
		expect(dist(shut.pos, HOME)).toBeLessThan(dist(open.pos, HOME))
	})

	it('takes how many workers a base wants from a function, and leaves out what the brain is told to', async () => {
		const { world } = await worldOf({ expansion: true })
		row(world, ENEMY, 3, { x: HOME.x + 2, z: HOME.z + 5 }, 'worker')
		const brain = defineBrain({
			id: 'test.economy',
			modules: [economy({ workersPer: (_ai, _base, index) => ({ gold: index === 0 ? 4 : 2 }), saturate: false, workersFlee: false, builders: 0 })]
		})
		const system = world.computers.seat(ENEMY, { every: 1, brain }) as ComputerSystem<Brain>
		run(world, 2)
		const ai = system.computer
		expect(
			ai
				.area(Economy)
				.bases()
				.map((each) => each.wants.gold)
		).toEqual([4, 2])
		expect(ai.area(Economy).wanted()).toBe(6)
		// trained up to six at the two halls, and no more: no builder past them (`builders: 0`)
		run(world, 90)
		expect([...world.entities.values()].filter((each) => each.owner === ENEMY && each.def.id === 'worker').length).toBe(6)
	}, 30_000)
})

describe('the economy, with no trees by home', () => {
	it('wants lumber at home from the woods nearest it, however far, rather than none for ever', async () => {
		const { world } = await worldOf()
		// known, out of sight: the map explored from the start
		world.fog.exploreFromStart(true)
		// seven for the mine, three for the trees
		const workers = row(world, ENEMY, 10, { x: HOME.x + 2, z: HOME.z + 5 }, 'worker')
		// the woods forty steps from the hall, past what is by home
		const trees = new Set<number>()
		for (let i = 0; i < 12; i++) trees.add(world.spawn('tree', NEUTRAL, { x: HOME.x - 40 + (i % 6) * 1.5, z: HOME.z + Math.floor(i / 6) * 1.5 }).id)
		const ai = seat(world)
		run(world, 2)
		const home = ai.area(Economy).bases()[0]
		expect(home.deposits.lumber?.length).toBe(12)
		expect(home.wants.lumber).toBe(3)
		const chopping = () =>
			workers.filter((id) => world.get(id)?.currentOrder?.type === 'harvest' && trees.has(world.get(id)!.currentOrder!.init.target as number)).length
		run(world, 20, () => chopping() >= 3)
		expect(chopping()).toBe(3)
	}, 60_000)
})

describe('the economy, when lumber holds it up', () => {
	it('puts more on lumber at home while lumber runs short and gold piles up, a worker at a time from gold (AI2)', async () => {
		const { world } = await worldOf()
		const workers = row(world, ENEMY, 6, { x: HOME.x + 2, z: HOME.z + 5 }, 'worker')
		for (let i = 0; i < 12; i++) world.spawn('tree', NEUTRAL, { x: HOME.x - 10 + (i % 6) * 1.5, z: HOME.z - 12 + Math.floor(i / 6) * 1.5 })
		// gold enough for anything, no lumber, and nobody on the trees
		world.player(ENEMY).resources.lumber = 0
		const ai = seat(world, { settings: { economy: { lumberjacks: 0 } } })
		const chopping = () =>
			workers.filter(
				(id) => world.get(id)?.currentOrder?.type === 'harvest' && world.get(world.get(id)!.currentOrder!.init.target as number)?.def.id === 'tree'
			).length
		run(world, 5)
		expect(chopping()).toBe(0)
		run(world, 40, () => chopping() > 0)
		expect(lines(ai).some((line) => /^puts 1 more on lumber at home: gold piles up while lumber runs short$/.test(line))).toBe(true)
		expect(chopping()).toBeGreaterThan(0)
		// and back on gold, a while after lumber stops holding it up
		world.player(ENEMY).resources.lumber = 5000
		run(world, 120)
		expect(ai.area(Economy).save().material).toBeUndefined()
		expect(chopping()).toBe(0)
		expect(lines(ai).some((line) => /^moves a worker from lumber to gold at home$/.test(line))).toBe(true)
	}, 60_000)
})

describe('the defence', () => {
	/** A wave of six out at the player's base, four of its own idle at home */
	async function waveOut(withExpansion = true) {
		const made = await worldOf({ expansion: withExpansion })
		const { world } = made
		world.player(ENEMY).resources.gold = 0
		const wave = row(world, ENEMY, 6, { x: 80, z: 110 })
		const ai = seat(world, { settings: { army: { firstAttack: 5, waveSize: 6, attackEvery: 1000 } } })
		run(world, 8)
		expect(ai.goals.held('attack')?.units).toEqual(wave)
		const guards = row(world, ENEMY, 4, { x: HOME.x - 6, z: HOME.z + 6 })
		return { ...made, ai, wave, guards }
	}

	it('meets a raid of two at an expansion with three, sized to it, while the wave goes on', async () => {
		const { world, ai, wave, guards } = await waveOut()
		const raid = row(world, PLAYER, 2, { x: EXPANSION.x - 4, z: EXPANSION.z - 6 })
		hold(world, PLAYER, raid)
		run(world, 1.5)
		// the odds of two in three take three footmen against two; the nearest of the four at home
		const defenders = ai.goals.held('defend')?.units ?? []
		expect(defenders).toHaveLength(3)
		expect(defenders.every((id) => guards.includes(id))).toBe(true)
		expect(ai.goals.held('attack')?.units).toEqual(wave)
		expect(ai.squads.named('defence')?.current).toMatchObject({ kind: 'defend' })
		const report = ai.report().defence!
		expect(report.raids).toMatchObject([{ at: [100, 40], intruders: raid, squad: 'defence', defenders: 3, count: 1 }])
		expect(lines(ai).some((line) => /^answers a raid of 2 at \(100, 40\) with 3 \(strength \d+ to \d+\)$/.test(line))).toBe(true)
		// sixty steps away: a walk, then the fight
		run(world, 80, () => alive(world, raid).length === 0)
		expect(alive(world, raid)).toEqual([])
		expect(ai.goals.held('attack')?.units).toEqual(wave)
	}, 30_000)

	it('calls the army home for a raid of twenty, more than home can meet', async () => {
		const { world, ai, wave, guards } = await waveOut(false)
		const raid = row(world, PLAYER, 20, { x: HOME.x - 14, z: HOME.z - 10 })
		hold(world, PLAYER, raid)
		run(world, 1.5)
		const goal = ai.goals.report().find((each) => each.id === 'defend')
		expect(goal).toMatchObject({ picked: true, urgent: true })
		// the four at home and the wave, whole
		const defenders = ai.goals.held('defend')?.units ?? []
		expect([...guards, ...wave].every((id) => defenders.includes(id))).toBe(true)
		expect(ai.goals.held('attack')).toBeUndefined()
		expect(ai.goals.report().find((each) => each.id === 'attack')?.why).toBe('taken by an urgent goal')
		run(world, 3)
		// on their way home
		expect(wave.every((id) => dist(world.get(id)!.pos, HOME) < dist({ x: 80, z: 110 }, HOME) + 20)).toBe(true)
	}, 30_000)

	it('wants a tower at a base raided twice, and builds it there', async () => {
		const { world } = await worldOf()
		row(world, ENEMY, 5, { x: HOME.x + 2, z: HOME.z + 5 }, 'worker')
		const guards = row(world, ENEMY, 4, { x: HOME.x - 6, z: HOME.z + 6 })
		world.player(ENEMY).resources.gold = 2000
		world.player(ENEMY).resources.lumber = 1000
		const ai = seat(world, { settings: { defence: { quiet: 4 } } })
		run(world, 2)
		// two raids of one, each beaten off, a while apart
		for (let i = 0; i < 2; i++) {
			// in sight of the hall
			const raid = row(world, PLAYER, 1, { x: HOME.x - 6, z: HOME.z - 6 })
			hold(world, PLAYER, raid)
			run(world, 30, () => alive(world, raid).length === 0)
			expect(alive(world, raid)).toEqual([])
			run(world, 6)
		}
		expect(ai.report().defence!.bases).toMatchObject([{ at: [100, 100], raids: 2 }])
		expect(lines(ai).some((line) => line === 'wants a tower at the base at (100, 100): raided 2 times')).toBe(true)
		run(world, 120, () => [...world.entities.values()].some((each) => each.owner === ENEMY && each.def.id === 'tower'))
		const tower = [...world.entities.values()].find((each) => each.owner === ENEMY && each.def.id === 'tower')
		expect(tower).toBeDefined()
		expect(dist(tower!.pos, HOME)).toBeLessThan(16)
		expect(guards.length).toBe(4)
	}, 60_000)

	it('keeps the raids and the workers away through a save', async () => {
		const { world, expansionMine } = await worldOf({ expansion: true })
		world.player(ENEMY).resources.gold = 0
		const workers = row(world, ENEMY, 4, { x: EXPANSION.x + 4, z: EXPANSION.z + 4 }, 'worker')
		run(world, 1)
		world.issue({ type: 'order', player: ENEMY, entities: workers, order: { type: 'harvest', target: expansionMine!.id } })
		const ai = seat(world, { settings: { economy: { workers: 4 } } })
		run(world, 6)
		hold(world, PLAYER, row(world, PLAYER, 3, { x: EXPANSION.x + 8, z: EXPANSION.z - 3 }))
		run(world, 3, () => (ai.report().economy.fled?.length ?? 0) > 0)
		const memory = ai.save()
		expect(Object.keys(memory.areas!.economy!.fled).length).toBeGreaterThanOrEqual(1)
		expect(Object.values(memory.areas!.defence!.raids)).toMatchObject([{ count: 1, since: expect.any(Number) }])
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		const again = brainOf(loaded, ENEMY)!
		expect(again.save().areas!.economy).toEqual(memory.areas!.economy)
		expect(again.save().areas!.defence).toEqual(memory.areas!.defence)
	}, 30_000)
})
