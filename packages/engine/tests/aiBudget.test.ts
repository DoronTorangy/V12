/**
 * The budget of a think and the lean picture (AI plan F2): a think sliced over ticks by modules and by the units its
 * modules say they looked at, counted in work and never in milliseconds; a module that goes on at the next tick from
 * where it was; a save taken in the middle of a sliced think, the game loaded going on as the saved one did; a
 * computer's seat hearing and carrying only what a brain reads, the game the same as with the full picture; a module
 * over its time said in the log, once, and never cut. On the fixture game
 */
import { describe, expect, it } from 'vitest'
import {
	type ComputerSystem,
	createMap,
	createWorld,
	createWorldFromMap,
	type GameMap,
	LocalSession,
	type LogEntry,
	type PlayerInit,
	saveWorld,
	type World
} from '@v12-engine/engine'
import { COMPUTER_EVENTS } from '#engine/session/local'
import { type AiModule, type Brain, defineBrain, meleeBrain, type ThinkBudgetOptions } from '@v12-engine/engine/ai'
import { fixtureGame, flatTerrain, run, testWorld, thinkOnce, worldHash } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
/** The fixture game, the melee brain its computer */
const game = { ...fixtureGame(), brains: [meleeBrain] }

/** A town for the computer, so that a brain has something to think about */
async function base(world: World): Promise<void> {
	world.spawn('hall', ENEMY, { x: 30, z: 30 })
	world.spawn('mine', NEUTRAL, { x: 20, z: 30 })
	for (let i = 0; i < 10; i++) world.spawn('soldier', ENEMY, { x: 24 + i, z: 36 })
	run(world, 0.2)
}

/**
 * A module that walks the brain's fighters a few at a time (`ai.budget`): looks at each in turn, says so, and stops
 * for the tick where the budget has no room, going on from where it was at the next
 */
function walking(id: string, log: { tick: number; saw: number; units: number[] }[], world: World): AiModule & { cursor: number } {
	let fighters: number[] = []
	const module: AiModule & { cursor: number } = {
		id,
		cursor: 0,
		think(ai) {
			if (module.cursor === 0) fighters = ai.view.mine.fighters().map((unit) => unit.id)
			const pass = { tick: world.tick, saw: ai.tick, units: [] as number[] }
			log.push(pass)
			for (; module.cursor < fighters.length; module.cursor++) {
				pass.units.push(fighters[module.cursor])
				if (!ai.budget.spent(1) && module.cursor + 1 < fighters.length) {
					module.cursor++
					return ai.budget.later()
				}
			}
			module.cursor = 0
		}
	}
	return module
}

const seat = (world: World, brain: ReturnType<typeof defineBrain>, budget: number | ThinkBudgetOptions) =>
	world.computers.seat(ENEMY, { every: 1, budget, brain }) as ComputerSystem<Brain>

describe('the budget of a think', () => {
	it('counts units a tick as the modules say, a module going on at the next tick from where it was, over the same picture', async () => {
		const world = await testWorld(game, { size: 48 })
		await base(world)
		const passes: { tick: number; saw: number; units: number[] }[] = []
		const after: number[] = []
		const brain = defineBrain({
			id: 'test.units',
			modules: [walking('walk', passes, world), { id: 'after', think: () => void after.push(world.tick) }]
		})
		const system = seat(world, brain, { unitsPerTick: 4 })
		expect(system.computer.budget.unitsPerTick).toBe(4)
		expect(system.computer.budget.modulesPerTick).toBe(Infinity)
		run(world, 1)
		// ten fighters, four a tick: three ticks of walking, the module after on the third, one picture for all
		expect(passes).toHaveLength(3)
		expect(passes.map((pass) => pass.units.length)).toEqual([4, 4, 2])
		expect(new Set(passes.flatMap((pass) => pass.units)).size).toBe(10)
		expect(passes.map((pass) => pass.tick)).toEqual([passes[0].tick, passes[0].tick + 1, passes[0].tick + 2])
		expect(new Set(passes.map((pass) => pass.saw)).size).toBe(1)
		expect(after).toEqual([passes[0].tick + 2])
		expect(system.computer.busy).toBe(false)
		expect(system.timing().ticks).toBe(3)
		expect(system.computer.report().budget).toEqual({ unitsPerTick: 4, ticks: 3 })
	})

	it('counts modules a tick too, skips a module not due this think for nothing, and a number is the modules a tick', async () => {
		const world = await testWorld(game, { size: 48 })
		await base(world)
		const ran: { id: string; tick: number }[] = []
		const module = (id: string, extra: Partial<AiModule> = {}): AiModule => ({ id, think: () => void ran.push({ id, tick: world.tick }), ...extra })
		const brain = defineBrain({
			id: 'test.modules',
			modules: [module('a'), module('rare', { everyThinks: 1000, offset: 999 }), module('b'), module('c')]
		})
		const system = seat(world, brain, 2)
		expect(system.computer.budget.modulesPerTick).toBe(2)
		run(world, 1)
		// a and b in the first tick (the rare one is not due, and costs nothing), c in the second
		expect(ran.map((each) => each.id)).toEqual(['a', 'b', 'c'])
		expect(ran[1].tick).toBe(ran[0].tick)
		expect(ran[2].tick).toBe(ran[0].tick + 1)
		expect(system.timing().ticks).toBe(2)
	})

	it('takes a module that asks to go on having looked at nothing to be done, and says so once', async () => {
		const world = await testWorld(game, { size: 48 })
		await base(world)
		const entries: LogEntry[] = []
		world.log.to((entry) => void entries.push(entry))
		let thinks = 0
		const brain = defineBrain({
			id: 'test.lazy',
			modules: [
				{
					id: 'lazy',
					think: (ai) => {
						thinks++
						ai.budget.later()
					}
				}
			]
		})
		const system = seat(world, brain, { unitsPerTick: 4 })
		run(world, 2)
		expect(thinks).toBe(2)
		expect(system.computer.busy).toBe(false)
		expect(entries.filter((entry) => entry.message.includes('having looked at nothing'))).toHaveLength(1)
	})

	it('has no budget unless given one, and the report says nothing of it', async () => {
		const world = await testWorld(game, { size: 48 })
		await base(world)
		const system = world.computers.seat(ENEMY, { enemyBases: [], brain: meleeBrain }) as ComputerSystem<Brain>
		run(world, 1)
		expect(system.computer.budget.slices).toBe(false)
		expect(system.computer.report().budget).toBeUndefined()
		expect(system.timing().ticks).toBe(1)
		// the profile's warning stands all the same: four milliseconds
		expect(system.computer.budget.warnAfterMs).toBe(4)
	})

	it('is the profile’s with the seat’s own over it, merged', async () => {
		const world = await testWorld({ ...game, ai: { defaults: { budget: { modulesPerTick: 3, unitsPerTick: 50 } } } }, { size: 48 })
		await base(world)
		const system = world.computers.seat(ENEMY, {
			enemyBases: [],
			budget: { unitsPerTick: 20, warnAfterMs: false },
			brain: meleeBrain
		}) as ComputerSystem<Brain>
		expect(system.computer.budget.modulesPerTick).toBe(3)
		expect(system.computer.budget.unitsPerTick).toBe(20)
		expect(system.computer.budget.warnAfterMs).toBeUndefined()
	})

	it('says once in the log when a module takes over its milliseconds, and never cuts it', async () => {
		const world = await testWorld(game, { size: 48 })
		await base(world)
		const entries: LogEntry[] = []
		world.log.to((entry) => void entries.push(entry))
		let ran = 0
		const brain = defineBrain({
			id: 'test.slow',
			modules: [
				{
					id: 'slow',
					think: () => {
						ran++
						const until = performance.now() + 3
						while (performance.now() < until) {
							// busy: a module that takes its time
						}
					}
				}
			]
		})
		const system = seat(world, brain, { warnAfterMs: 1 })
		run(world, 3)
		expect(ran).toBe(3)
		expect(entries.filter((entry) => entry.message.includes('took') && entry.message.includes('over 1'))).toHaveLength(1)
		expect(system.timing().longestByModule?.slow).toBeGreaterThanOrEqual(3)
	})

	it('runs a think its budget slices to its end for thinkOnce', async () => {
		const world = await testWorld(game, { size: 48 })
		await base(world)
		const passes: { tick: number; saw: number; units: number[] }[] = []
		const brain = defineBrain({ id: 'test.once', modules: [walking('walk', passes, world)] })
		const system = seat(world, brain, { unitsPerTick: 3 })
		thinkOnce(world, ENEMY)
		expect(passes).toHaveLength(4)
		expect(system.computer.busy).toBe(false)
	})
})

/**
 * The duel of two melee computers, as `aiTesting.test.ts` plays it, with a budget on each seat. A think sliced over
 * ticks played out in a whole game stays in the example's `aiBudget.test.ts`, on melee; on the fixture, sliced, it is
 * played clean below (bug 15: a worker was sent to put up a tower again a second later, the "churn" check)
 */
function duel(size = 64): GameMap {
	const map = createMap({ width: size, depth: size, game: game.id })
	map.name = 'Duel'
	map.players = [
		{ id: PLAYER, name: 'West', team: 1, color: [0, 0, 1], start: { x: 12, z: size / 2 } },
		{ id: ENEMY, name: 'East', team: 2, color: [1, 0, 0], start: { x: size - 12, z: size / 2 } }
	]
	return map
}

async function duelOfComputers(budget: ThinkBudgetOptions | undefined, snapshot?: 'lean' | 'full', seed = 1): Promise<World> {
	const map = duel()
	// the same id for either picture: the id is in the world's state (`core.computers`), and the two games are compared by
	// hash. The game is the same where the melee brain plays as it is: a load (`checkDeterminism`) needs the same one
	const brain = snapshot ? meleeBrain.with({ id: 'test.melee', snapshot }) : meleeBrain
	const world = await createWorldFromMap({ map, rules: snapshot ? { ...game, brains: [brain] } : game, seed })
	for (const player of map.players) world.spawn('mine', NEUTRAL, { x: player.start!.x < 32 ? 3 : 61, z: 32 })
	for (const player of map.players) {
		const other = map.players.find((each) => each.id !== player.id)!
		world.computers.seat(player.id, { enemyBases: [other.start!], ...(budget && { budget }), settings: { army: { firstAttack: 60 } }, brain })
	}
	return world
}

describe('the lean picture of a computer’s seat', () => {
	const players: PlayerInit[] = [
		{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
		{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
		{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
	]

	it('carries what a brain reads and none of what a screen needs, and hears only those events', async () => {
		const world = await createWorld({ terrain: flatTerrain(48), rules: game, seed: 1, players })
		// a fight in sight: shots in the air, deaths, swings
		for (let i = 0; i < 4; i++) world.spawn('archer', ENEMY, { x: 20 + i, z: 24 })
		for (let i = 0; i < 4; i++) world.spawn('soldier', PLAYER, { x: 20 + i, z: 30 })
		const lean = new LocalSession(world, ENEMY, { forComputer: true })
		const full = new LocalSession(world, ENEMY)
		let shots = 0
		let attacks = 0
		let leanOther = 0
		for (let i = 0; i < 120; i++) {
			world.step()
			const a = lean.snapshot()
			const b = full.snapshot()
			shots += b.projectiles.length
			attacks += b.events.filter((event) => event.type === 'attack').length
			expect(a.projectiles).toEqual([])
			expect(a.missiles).toEqual([])
			expect(a.reveals).toEqual([])
			expect(a.corpses).toBeUndefined()
			leanOther += a.events.filter((event) => !COMPUTER_EVENTS.has(event.type)).length
			// the same entities and players as the full picture
			expect(a.entities.map((entity) => entity.id)).toEqual(b.entities.map((entity) => entity.id))
			expect(a.players).toEqual(b.players)
			// the same deaths and damage
			expect(a.events.filter((event) => event.type === 'death')).toEqual(b.events.filter((event) => event.type === 'death'))
			expect(a.events.filter((event) => event.type === 'damage')).toEqual(b.events.filter((event) => event.type === 'damage'))
		}
		expect(shots).toBeGreaterThan(0)
		expect(attacks).toBeGreaterThan(0)
		expect(leanOther).toBe(0)
		lean.dispose()
		full.dispose()
		world.dispose()
	})

	it('is what a brain’s seat gets, unless its definition asks for the full one', async () => {
		const world = await createWorld({ terrain: flatTerrain(48), rules: game, seed: 1, players })
		const lean = world.computers.seat(ENEMY, { enemyBases: [], brain: meleeBrain }) as ComputerSystem<Brain>
		expect(lean.session.forComputer).toBe(true)
		const reading = meleeBrain.with({ id: 'test.reads', snapshot: 'full' })
		const full = world.computers.seat(PLAYER, { enemyBases: [], brain: reading }) as ComputerSystem<Brain>
		expect(full.session.forComputer).toBe(false)
		world.dispose()
	})

	it('changes nothing the melee brain decides: the game with lean seats is the game with full ones', async () => {
		const a = await duelOfComputers(undefined, 'lean')
		const b = await duelOfComputers(undefined, 'full')
		for (let i = 0; i < 3600; i++) {
			a.step()
			b.step()
		}
		expect(a.tick).toBe(b.tick)
		expect(worldHash(a)).toBe(worldHash(b))
		// and the brains decided alike
		const decided = (world: World) => (world.computers.get(ENEMY) as ComputerSystem<Brain>).computer.decisions.list().map((each) => each.line)
		expect(decided(a)).toEqual(decided(b))
		expect(saveWorld(a).state['core.computers']).toBeDefined()
		a.dispose()
		b.dispose()
	}, 120_000)
})

describe('a think sliced by its budget', () => {
	it('plays the duel clean: no worker sent again to the site it was just sent to put up (bug 15)', async () => {
		// the checks of the testing entry throw on churn: at tick 1816 it did, a second after the first construct
		const world = await duelOfComputers({ modulesPerTick: 3, unitsPerTick: 6 })
		for (let i = 0; i < 4000; i++) world.step()
		for (const id of [PLAYER, ENEMY]) expect((world.computers.get(id) as ComputerSystem<Brain>).computer.stats.churn).toBe(0)
		world.dispose()
	}, 120_000)
})
