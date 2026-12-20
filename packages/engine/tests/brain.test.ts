/**
 * A computer player made of modules (AI plan A1): a brain defined once and seated, its modules run in order over one
 * picture of the game, their memory versioned through a save, the seats kept by the world and back after a load, the
 * words a game tells it, the budget that slices a think over ticks, and two computers playing the same game twice
 */
import { describe, expect, it } from 'vitest'
import {
	type ComputerPlayer,
	type ComputerSystem,
	type Rules,
	createWorld,
	defineHook,
	loadWorld,
	type LogEntry,
	type PlayerInit,
	saveWorld,
	type World
} from '@v12-engine/engine'
import { inspect } from '@v12-engine/engine/debug'
import { defineComputer, meleeArmyOf, type AiModule } from '@v12-engine/engine/ai'
import { Brain, defineBrain, defineGoal, meleeBrain } from '@v12-engine/engine/ai'
import { checkDeterminism, fixtureGame, flatTerrain, run, testWorld } from '@v12-engine/engine/testing'

/** The fixture game, with the melee brain for its computers */
const fixture: Rules = { ...fixtureGame(), brains: [meleeBrain], ai: {} }
const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** A module that counts its thinks and remembers the count: `thoughts` is what it saw */
function counting(id: string, extra: Partial<AiModule> = {}): AiModule & { thoughts: number; ticks: number[] } {
	const module: AiModule & { thoughts: number; ticks: number[] } = {
		id,
		thoughts: 0,
		ticks: [],
		think(ai) {
			module.thoughts++
			module.ticks.push(ai.tick)
		},
		save: () => ({ thoughts: module.thoughts }),
		restore: (data) => void (module.thoughts = (data as { thoughts: number }).thoughts),
		inspect: () => ({ [id]: module.thoughts }),
		...extra
	}
	return module
}

async function base(world: World, player = ENEMY, at = { x: 70, z: 70 }) {
	world.spawn('hall', player, at)
	world.spawn('mine', NEUTRAL, { x: at.x + 12, z: at.z })
	for (let i = 0; i < 5; i++) world.spawn('worker', player, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
	world.player(player).resources.gold = 500
}

/** The lines the world's log says, kept */
const logged = (world: World) => {
	const lines: LogEntry[] = []
	world.log.to((entry) => lines.push(entry))
	return lines
}

describe('a brain', () => {
	it('runs its modules in their order, over one picture of the game, each as often as it says', async () => {
		const world = await testWorld(fixture, { size: 48 })
		await base(world)
		const ran: string[] = []
		const seen: number[] = []
		const module = (id: string, extra: Partial<AiModule> = {}): AiModule => ({
			id,
			think(ai) {
				ran.push(id)
				seen.push(ai.snapshot.tick)
			},
			...extra
		})
		const brain = defineBrain({
			id: 'test.ordered',
			// given as last, runs first; the slow one every other think
			modules: [
				module('army'),
				module('economy', { before: ['army'] }),
				module('scout', { everyThinks: 2, offset: 1 }),
				module('first', { before: ['economy'] })
			]
		})
		const system = world.computers.seat(ENEMY, { every: 1, brain }) as ComputerSystem<Brain>
		// as systems are ordered: what nothing waits for goes first, in the order given
		expect(system.computer.modules.map((each) => each.id)).toEqual(['scout', 'first', 'economy', 'army'])
		run(world, 2)
		// two thinks: the first without the scout (round 0), the second with it (round 1)
		expect(ran).toEqual(['first', 'economy', 'army', 'scout', 'first', 'economy', 'army'])
		// one picture a think: every module of a think saw the same tick
		expect(new Set(seen).size).toBe(2)
		expect(system.computer.thinks).toBe(2)
	})

	it('finds the types it can come to make again when the game lets it make another (a type a mission unlocks)', async () => {
		const world = await testWorld(fixture, { size: 48 })
		await base(world)
		// archers are not the computer's to make until the mission says
		let unlocked = false
		world.hooks.add(
			defineHook({
				hook: 'available',
				id: 'test.archers',
				run: (_world, event) => void (event.id === 'archer' && !unlocked && (event.available = false))
			})
		)
		const brain = defineBrain({ id: 'test.view', modules: [] })
		const system = world.computers.seat(ENEMY, { every: 1, brain }) as ComputerSystem<Brain>
		run(world, 2)
		const fighters = () => system.computer.view.typesOf('soldier').map((def) => def.id)
		expect(system.computer.view.reachable.has('archer')).toBe(false)
		expect(fighters()).not.toContain('archer')
		unlocked = true
		run(world, 2)
		expect(system.computer.view.reachable.has('archer')).toBe(true)
		expect(fighters()).toContain('archer')
	})

	it('is defined from what it is given, and leaves that as it was: a frozen literal is a brain (AI4)', async () => {
		const given = Object.freeze({ id: 'test.frozen', modules: [() => counting('count')] })
		const brain = defineBrain(given)
		expect(brain).not.toBe(given)
		expect(Object.keys(given).sort()).toEqual(['id', 'modules'])
		expect(typeof brain.seat).toBe('function')
		expect(brain.with({ id: 'test.frozen.more' }).modules).toHaveLength(1)
		const world = await testWorld(fixture, { size: 48 })
		await base(world, ENEMY)
		const seat = world.computers.seat(ENEMY, { brain }) as ComputerSystem<Brain>
		run(world, 2)
		expect(seat.computer.module('count')).toBeDefined()
	})

	it('is made for each seat: two brains of one definition share nothing', async () => {
		const world = await testWorld(fixture, { size: 48 })
		await base(world, PLAYER, { x: 20, z: 20 })
		await base(world, ENEMY)
		const brain = defineBrain({ id: 'test.twice', modules: [() => counting('count')] })
		const one = world.computers.seat(PLAYER, { brain }) as ComputerSystem<Brain>
		const two = world.computers.seat(ENEMY, { brain }) as ComputerSystem<Brain>
		run(world, 3)
		expect(one.computer.module('count')).not.toBe(two.computer.module('count'))
		expect(one.computer.rng.next()).not.toBe(two.computer.rng.next())
	})

	it('checks its thinks as its world says (`world.checks.ai`), not as the process does (E15)', async () => {
		const world = await testWorld(fixture, { size: 48 })
		await base(world, PLAYER, { x: 20, z: 20 })
		await base(world, ENEMY)
		const brain = defineBrain({ id: 'test.checked', modules: [() => counting('count')] })
		const watchers = (seat: unknown) => (seat as ComputerSystem<Brain>).computer['watchers' as never] as unknown[]
		world.checks = { ...world.checks, ai: true }
		const checked = world.computers.seat(PLAYER, { brain })
		world.checks = { ...world.checks, ai: false }
		const unchecked = world.computers.seat(ENEMY, { brain })
		expect([watchers(checked).length, watchers(unchecked).length]).toEqual([1, 0])
	})

	it('remembers each module under its id with its version, and its own numbers, through a save', async () => {
		const world = await testWorld(fixture, { size: 48 })
		await base(world)
		const brain = defineBrain({
			id: 'test.memory',
			modules: [() => counting('count', { version: 3 }), () => counting('idle', { save: undefined, restore: undefined })]
		})
		const system = world.computers.seat(ENEMY, { brain }) as ComputerSystem<Brain>
		run(world, 3)
		const drawn = [system.computer.rng.next(), system.computer.rng.next()]
		const memory = system.computer.save()
		expect(memory).toMatchObject({ v: 2, thinks: 3, modules: { count: { v: 3, data: { thoughts: 3 } } }, told: [] })
		// a module that remembers nothing has nothing in it
		expect(memory.modules).not.toHaveProperty('idle')
		// what it draws after the save are the numbers it would have drawn
		const next = [system.computer.rng.next(), system.computer.rng.next()]
		const again = world.computers.seat(PLAYER, { brain }) as ComputerSystem<Brain>
		again.computer.restore(memory)
		expect([again.computer.rng.next(), again.computer.rng.next()]).toEqual(next)
		expect(drawn).not.toEqual(next)
		expect((again.computer.module('count') as ReturnType<typeof counting>).thoughts).toBe(3)
	})

	it('brings memory of another version up through migrate, or starts the module afresh, and says so', async () => {
		const world = await testWorld(fixture, { size: 48 })
		const lines = logged(world)
		const saved = {
			v: 2 as const,
			rng: 5,
			thinks: 9,
			told: [],
			modules: { migrated: { v: 1, data: { count: 4 } }, dropped: { v: 1, data: { thoughts: 4 } }, gone: { v: 1, data: {} } }
		}
		const brain = defineBrain({
			id: 'test.versions',
			modules: [
				() =>
					counting('migrated', { version: 2, migrate: (data, from) => (from === 1 ? { thoughts: (data as { count: number }).count } : undefined) }),
				() => counting('dropped', { version: 2 })
			]
		})
		const system = world.computers.seat(ENEMY, { brain }) as ComputerSystem<Brain>
		system.computer.restore(saved)
		expect((system.computer.module('migrated') as ReturnType<typeof counting>).thoughts).toBe(4)
		expect((system.computer.module('dropped') as ReturnType<typeof counting>).thoughts).toBe(0)
		expect(system.computer.thinks).toBe(9)
		const said = lines.filter((line) => line.category === 'ai').map((line) => line.message)
		expect(said.some((line) => line.includes('"dropped"') && line.includes('afresh'))).toBe(true)
		expect(said.some((line) => line.includes('"gone"') && line.includes('dropped'))).toBe(true)
	})

	it('takes the words the game tells it, pauses and resumes, kept in a save', async () => {
		const world = await testWorld(fixture, { size: 48 })
		await base(world)
		const taken: unknown[] = []
		const brain = defineBrain({
			id: 'test.told',
			modules: [{ id: 'listener', think: (ai) => taken.push(...ai.takeTold('raid').map((told) => told.data)) }]
		})
		const system = world.computers.seat(ENEMY, { brain }) as ComputerSystem<Brain>
		expect(world.computers.tell(ENEMY, 'raid', { at: 1 })).toBe(true)
		expect(world.computers.tell(ENEMY, 'other')).toBe(true)
		expect(world.computers.tell(PLAYER, 'raid')).toBe(false)
		expect(system.computer.told().map((told) => told.word)).toEqual(['raid', 'other'])
		run(world, 1.5)
		expect(taken).toEqual([{ at: 1 }])
		// the other word waits for whoever takes it, through a save
		expect(system.computer.save().told).toEqual([{ word: 'other', tick: 0 }])

		expect(world.computers.pause(ENEMY)).toBe(true)
		const thinks = system.computer.thinks
		run(world, 2)
		expect(system.computer.thinks).toBe(thinks)
		expect(system.computer.save().paused).toBe(true)
		expect(world.computers.resume(ENEMY)).toBe(true)
		run(world, 2)
		expect(system.computer.thinks).toBeGreaterThan(thinks)
		expect(world.computers.pause(PLAYER)).toBe(false)
	})

	it('runs as many modules a tick as its budget says, the think going on over the same picture', async () => {
		const world = await testWorld(fixture, { size: 48 })
		await base(world)
		const ran: { id: string; tick: number; saw: number }[] = []
		const module = (id: string): AiModule => ({ id, think: (ai) => ran.push({ id, tick: world.tick, saw: ai.tick }) })
		const brain = defineBrain({ id: 'test.sliced', modules: [module('a'), module('b'), module('c')] })
		const system = world.computers.seat(ENEMY, { every: 1, budget: 2, brain }) as ComputerSystem<Brain>
		// the seat thinks at tick 14 (7 × the player), then 15 for the rest of the think
		run(world, 1)
		expect(ran.map((each) => each.id)).toEqual(['a', 'b', 'c'])
		expect(ran[0].tick).toBe(ran[1].tick)
		expect(ran[2].tick).toBe(ran[0].tick + 1)
		// all three over the picture the think began with
		expect(new Set(ran.map((each) => each.saw)).size).toBe(1)
		expect(system.computer.busy).toBe(false)
		expect(system.timing().last).toBeGreaterThan(0)
	})

	it('times its thinks, and each module while the world profiles', async () => {
		const world = await testWorld(fixture, { size: 48 })
		await base(world)
		const system = world.computers.seat(ENEMY, { every: 0.5 }) as ComputerSystem<Brain>
		run(world, 2)
		const timing = system.timing()
		expect(timing.last).toBeGreaterThan(0)
		expect(timing.average).toBeGreaterThan(0)
		expect(timing.longest).toBeGreaterThanOrEqual(timing.last)
		expect(timing.modules).toBeUndefined()
		world.scheduler.profiling = true
		run(world, 2)
		expect(system.timing().modules).toHaveProperty('melee.army')
	})
})

describe('the seats of the computer players (world.computers)', () => {
	const game = { ...fixture, afterLoad: undefined }
	const players: PlayerInit[] = [
		{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
		{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
	]

	it('are kept in the world, in a save, and seated again by the engine on a load, with their memory', async () => {
		const brain = defineBrain({ id: 'test.listed', modules: [() => counting('count')] })
		const world = await createWorld({ terrain: flatTerrain(48), rules: { ...game, brains: [brain] }, seed: 1, players })
		await base(world)
		world.computers.seat(ENEMY, { settings: { army: { firstAttack: 5 } }, brain })
		expect(world.computers.list()).toEqual([ENEMY])
		run(world, 3)
		const save = saveWorld(world)
		expect(save.state['core.computers']).toEqual({ [ENEMY]: { brain: 'test.listed', options: { settings: { army: { firstAttack: 5 } } } } })

		const loaded = await loadWorld(save, { rules: { ...game, brains: [brain] } })
		const seated = loaded.computers.get(ENEMY) as ComputerSystem<Brain>
		expect(seated).toBeDefined()
		expect(loaded.systems.filter((system) => system.name === `ai-${ENEMY}`)).toHaveLength(1)
		expect(seated.computer.def).toBe(brain)
		expect(seated.computer.options).toEqual({ settings: { army: { firstAttack: 5 } } })
		expect((seated.computer.module('count') as ReturnType<typeof counting>).thoughts).toBe(3)
		run(loaded, 1)
		expect((seated.computer.module('count') as ReturnType<typeof counting>).thoughts).toBe(4)

		// unseated: gone from the world and from its saves
		expect(loaded.computers.unseat(ENEMY)).toBe(true)
		expect(loaded.computers.get(ENEMY)).toBeUndefined()
		expect(loaded.computers.list()).toEqual([])
		expect(saveWorld(loaded).state['core.computers']).toEqual({})
		expect(loaded.computers.unseat(ENEMY)).toBe(false)
	})

	it('are seated by id too: one the game lists, and no other, the engine’s own included', async () => {
		const brain = defineBrain({ id: 'test.byId', modules: [() => counting('count')] })
		const world = await createWorld({ terrain: flatTerrain(48), rules: { ...game, brains: [brain] }, seed: 1, players })
		expect((world.computers.seat(ENEMY, { brain: 'test.byId' }) as ComputerSystem<Brain>).computer.def).toBe(brain)
		world.computers.unseat(ENEMY)
		// the melee brain is `@v12-engine/engine/ai`'s: a game that does not list it does not have it
		expect(() => world.computers.seat(ENEMY, { brain: 'core.melee' })).toThrow(/No brain is called "core.melee"/)
		expect(() => world.computers.seat(ENEMY, { brain: 'test.unknown' })).toThrow(/No brain is called "test.unknown"/)
	})

	it('are the seats taken, by player: a system named like one is not a seat, and a seat taken again is replaced', async () => {
		const world = await testWorld(fixture, { size: 48 })
		world.addSystem({ name: `ai-${PLAYER}`, update: () => undefined })
		expect(world.computers.list()).toEqual([])
		expect(world.computers.get(PLAYER)).toBeUndefined()
		const first = world.computers.seat(ENEMY, { brain: meleeBrain })
		const second = world.computers.seat(ENEMY, { brain: meleeBrain.id })
		expect(world.computers.list()).toEqual([ENEMY])
		expect(world.computers.get(ENEMY)).toBe(second)
		expect(world.systems.filter((system) => system === first)).toEqual([])
		expect(world.computers.unseat(ENEMY)).toBe(true)
		expect(world.computers.list()).toEqual([])
	})

	it('keep the data of the options, and drop the code, said in the log', async () => {
		const world = await testWorld(fixture, { size: 48 })
		world.log.level = 'debug'
		const lines = logged(world)
		world.computers.seat(ENEMY, {
			enemyBases: [{ x: 1, z: 2 }],
			settings: { army: { firstAttack: 400 }, plans: { order: ['supply', { type: 'soldier', count: 2 }] } },
			// code: a goal of the seat's
			goals: [defineGoal({ id: 'test.raid', considerations: [], run: () => undefined })]
		})
		const kept = saveWorld(world).state['core.computers'] as Record<string, { brain?: string; options: unknown }>
		expect(kept[ENEMY]).toEqual({
			options: { enemyBases: [{ x: 1, z: 2 }], settings: { army: { firstAttack: 400 }, plans: { order: ['supply', { type: 'soldier', count: 2 }] } } }
		})
		const said = lines.find((line) => line.category === 'ai' && line.message.includes('not kept in a save'))
		expect(said?.fields).toMatchObject({ dropped: ['goals'] })
	})

	it('a brain the game does not list is kept by id: a load without it warns and leaves the seat empty', async () => {
		const brain = defineBrain({ id: 'test.unlisted', modules: [() => counting('count')] })
		const world = await createWorld({ terrain: flatTerrain(48), rules: game, seed: 1, players })
		await base(world)
		world.computers.seat(ENEMY, { brain })
		run(world, 1)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		expect(loaded.computers.get(ENEMY)).toBeUndefined()
		// nothing lost: the seat is still remembered for a game that lists the brain
		expect(saveWorld(loaded).state['core.computers']).toMatchObject({ [ENEMY]: { brain: 'test.unlisted' } })
	})

	it('seat the game’s own computer player where it lists one (defineComputer), and the melee brain where it does not', async () => {
		class Counter implements ComputerPlayer {
			thoughts = 0
			think() {
				this.thoughts++
			}
			save = () => ({ thoughts: this.thoughts })
			restore = (memory: unknown) => void (this.thoughts = (memory as { thoughts: number }).thoughts)
		}
		const counting = { ...game, brains: [defineComputer('test.counting', () => new Counter())] }
		const world = await createWorld({ terrain: flatTerrain(48), rules: counting, seed: 1, players })
		const system = world.computers.seat<Counter>(ENEMY, { settings: { army: { firstAttack: 5 } } })
		expect(system.computer).toBeInstanceOf(Counter)
		run(world, 3)
		// back after a load, through the game's computer player, with what it remembered
		const loaded = await loadWorld(saveWorld(world), { rules: counting })
		expect((loaded.computers.get(ENEMY) as ComputerSystem<Counter>).computer.thoughts).toBe(3)
		// a player with no `paused` cannot be paused, and takes no words
		expect(loaded.computers.pause(ENEMY)).toBe(false)
		expect(loaded.computers.tell(ENEMY, 'raid')).toBe(false)

		const plain = await testWorld(fixture, { size: 48 })
		expect((plain.computers.seat(ENEMY) as ComputerSystem<Brain>).computer.def).toBe(meleeBrain)
	})
})

describe('the melee player as a brain', () => {
	it('is the kit’s modules and its own, inspected as before, its army’s memory in the brain’s', async () => {
		const world = await testWorld(fixture, { size: 96 })
		await base(world)
		const system = world.computers.seat(ENEMY, { enemyBases: [{ x: 20, z: 20 }], settings: { army: { firstAttack: 400 } }, brain: meleeBrain })
		expect(system.computer).toBeInstanceOf(Brain)
		expect(system.computer.def).toBe(meleeBrain)
		expect(system.computer.modules.map((module) => module.id)).toEqual([
			'rules',
			'words',
			'defence',
			'team',
			'economy',
			'melee.heroes',
			'melee.build',
			'melee.production',
			'melee.army',
			'melee.surrender',
			'goals',
			'scouting',
			'waves',
			'squads',
			'micro'
		])
		run(world, 2)
		const report = inspect(world, { player: ENEMY })?.ai
		expect(report).toMatchObject({ brain: 'core.melee', thinks: 2, sections: { 'melee.army': { nextAttack: expect.any(Number) } } })
		// the melee player's own memory, as its army has it, and in the brain's
		meleeArmyOf(system.computer).restore({ ...meleeArmyOf(system.computer).save(), attacks: 7, nextAttack: 333 })
		expect(meleeArmyOf(system.computer).save()).toMatchObject({ attacks: 7, nextAttack: 333 })
		expect(system.computer.save().modules['melee.army']).toMatchObject({ v: 1, data: { attacks: 7 } })
	})

	it('thinks as its difficulty says, or as the seat says', async () => {
		const world = await testWorld(fixture, { size: 64 })
		await base(world, PLAYER, { x: 14, z: 14 })
		await base(world, ENEMY, { x: 50, z: 50 })
		const hard = world.computers.seat(ENEMY, { difficulty: 'hard' }) as ComputerSystem<Brain>
		const slow = world.computers.seat(PLAYER, { difficulty: 'hard', every: 2 }) as ComputerSystem<Brain>
		run(world, 4)
		expect(hard.computer.thinks).toBe(8)
		expect(slow.computer.thinks).toBe(2)
	})

	it('plays the same game twice, and on from a save, two computers at it', async () => {
		const make = async () => {
			const world = await testWorld(fixture, { size: 64 })
			await base(world, PLAYER, { x: 14, z: 14 })
			await base(world, ENEMY, { x: 50, z: 50 })
			world.computers.seat(PLAYER, { enemyBases: [{ x: 50, z: 50 }], settings: { army: { firstAttack: 5, waveSize: 2 } } })
			world.computers.seat(ENEMY, { enemyBases: [{ x: 14, z: 14 }], settings: { army: { firstAttack: 5, waveSize: 2 } } })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 600, from: 150, rules: fixture })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
