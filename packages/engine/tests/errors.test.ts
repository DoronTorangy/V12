/**
 * What becomes of a part of a game that throws (ship-plan S2): a hook's handler, a listener, a system, a timer, an
 * order, a command. A world that is told nothing throws, as it always did; told to, it ends the game there, or
 * switches the part off and goes on
 */
import { commandHandled, worldFailed } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	composeGame,
	defineCommand,
	defineEvent,
	defineHook,
	defineHookType,
	defineListener,
	defineTimer,
	type ErrorPolicy,
	type ErrorSite,
	type Rules,
	loadWorld,
	type LogEntry,
	Logger,
	type ModDef,
	number,
	type OrderBehavior,
	saveWorld,
	type System,
	type World
} from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'

/** What is made to throw, by name: a test sets it, the game's parts look at it */
const broken = new Set<string>()
const boom = (what: string) => {
	if (broken.has(what)) throw new Error(`${what} broke`)
}

const pulse = defineHookType<{ count: number }>({ id: 'errors-test.pulse' })
const ticked = { hook: 0, listener: 0, system: 0, timer: 0, order: 0, command: 0, after: 0 }

const beat: System = {
	name: 'errors-test.beat',
	update(world) {
		// the hook is run from a system, every tick: a handler that throws does so in the middle of a tick
		world.hooks.run(pulse, { count: 0 })
		boom('system')
		ticked.system++
	}
}

/** What the game's listener hears: said every tick, so that a listener that throws does so in the tick's own time */
const tock = defineEvent<{ tick: number }>({ id: 'errors-test.tock' })

/** Runs after `beat`: whether the rest of a tick still happens */
const after: System = {
	name: 'errors-test.after',
	update(world) {
		ticked.after++
		world.events.emit(tock, { tick: world.tick })
	}
}

const stand: OrderBehavior = {
	type: 'errors-test.stand',
	accepts: () => true,
	update() {
		boom('order')
		ticked.order++
		return 'running'
	}
}

const poke = defineCommand('errors-test.poke', { times: number }, () => {
	boom('command')
	ticked.command++
})

const bell = defineTimer({ id: 'errors-test.bell', run: () => {
	boom('timer')
	ticked.timer++
} })

const game = (onError?: ErrorPolicy): Rules => ({
	id: 'errors-test',
	name: 'Errors test',
	units: [{ id: 'guard', name: 'Guard', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 3 }, sight: 6 }],
	systems: [beat, after],
	hooks: [
		defineHook({
			hook: pulse,
			id: 'errors-test.first',
			run() {
				boom('hook')
				ticked.hook++
			}
		}),
		// the handler after the one that throws: it still runs when that one is switched off
		defineHook({ hook: pulse, id: 'errors-test.second', run: (_world, event) => void event.count++ })
	],
	listeners: [
		defineListener({
			event: tock,
			id: 'errors-test.heard',
			run() {
				boom('listener')
				ticked.listener++
			}
		})
	],
	timers: [bell],
	events: [tock],
	orders: [stand],
	commands: [poke],
	victory: null,
	...(onError && { onError })
})

/** A world of the game with every part of it at work: a unit under the order, a timer every tick, and nothing broken */
async function world(onError?: ErrorPolicy, log?: Logger): Promise<World> {
	broken.clear()
	for (const key of Object.keys(ticked) as (keyof typeof ticked)[]) ticked[key] = 0
	const made = await testWorld(game(onError), { log })
	const guard = made.spawn('guard', 1, { x: 10, z: 10 })
	made.issue({ type: 'order', player: 1, entities: [guard.id], order: { type: 'errors-test.stand' } })
	made.timers.every(1 / made.tickRate, bell, {})
	run(made, 0.2)
	return made
}

/** One tick in which each part gets its turn: the command's handler too */
function turn(made: World): void {
	made.issue({ ...poke.make({ times: 1 }), player: 1 } as never)
	made.step()
}

const KINDS = ['hook', 'listener', 'system', 'timer', 'order', 'command'] as const

describe('a world that is told nothing', () => {
	it.each(KINDS)('throws what a %s throws, as it always did', async (kind) => {
		const made = await world()
		broken.add(kind)
		expect(() => turn(made)).toThrow(`${kind} broke`)
		expect(made.failure).toBeNull()
		made.dispose()
	})
})

describe('a world told to end the game', () => {
	it.each(KINDS)('ends it where a %s throws, says why, and is not stepped again', async (kind) => {
		const said: LogEntry[] = []
		const log = new Logger()
		log.to((entry) => said.push(entry))
		const made = await world('end', log)
		const failures: unknown[] = []
		made.events.on(worldFailed, (failure) => failures.push(failure))
		broken.add(kind)
		expect(() => turn(made)).not.toThrow()
		expect(made.failure).toMatchObject({ where: { kind }, error: { message: `${kind} broke` } })
		expect(made.failure!.message).toMatch(/^The game stopped: /)
		expect(failures).toEqual([made.failure])
		expect(said.filter((entry) => entry.level === 'error')).toHaveLength(1)
		expect(said.at(-1)).toMatchObject({ category: 'game', game: 'errors-test', fields: { kind, error: { message: `${kind} broke` } } })
		// nothing of it runs again, and it says so once
		const tick = made.tick
		const before = { ...ticked }
		broken.clear()
		run(made, 0.5)
		expect(made.tick).toBe(tick)
		expect(ticked).toEqual(before)
		expect(failures).toHaveLength(1)
		made.dispose()
	})

	it('leaves the error to whoever called, outside a tick: there is no tick to leave', async () => {
		const made = await world('end')
		broken.add('hook')
		expect(() => made.hooks.run(pulse, { count: 0 })).toThrow('hook broke')
		expect(made.failure).toBeNull()
		made.dispose()
	})
})

describe('a world told to switch off what throws', () => {
	it('goes on without the handler of a hook, the others still run', async () => {
		const made = await world('disable')
		broken.add('hook')
		turn(made)
		broken.clear()
		const before = ticked.hook
		run(made, 0.5)
		expect(ticked.hook).toBe(before)
		expect(made.hooks.handlers(pulse)).toEqual(['errors-test.second'])
		expect(made.hooks.run(pulse, { count: 0 }).count).toBe(1)
		expect([...made.disabled.keys()]).toEqual(['hook:errors-test.pulse:errors-test.first'])
		expect(made.failure).toBeNull()
		made.dispose()
	})

	it.each(['listener', 'system', 'timer'] as const)('goes on without a %s that threw', async (kind) => {
		const made = await world('disable')
		broken.add(kind)
		turn(made)
		broken.clear()
		const before = { ...ticked }
		turn(made)
		run(made, 0.5)
		// the part is off for good, the rest of the game runs
		expect(ticked[kind]).toBe(before[kind])
		expect(ticked.after).toBeGreaterThan(before.after)
		expect([...made.disabled.keys()]).toEqual([`${kind}:errors-test.${{ listener: 'heard', system: 'beat', timer: 'bell' }[kind]}`])
		made.dispose()
	})

	it('takes an order that throws off its unit, and refuses a command that does', async () => {
		const made = await world('disable')
		const guard = [...made.entities.values()].find((entity) => entity.orders[0]?.type === 'errors-test.stand')!
		const handled: unknown[] = []
		made.events.on(commandHandled, (answer) => handled.push(answer))
		broken.add('order')
		broken.add('command')
		made.issue({ ...poke.make({ times: 1 }), player: 1, seq: 5 } as never)
		made.step()
		expect(guard.orders).toHaveLength(0)
		expect(handled).toEqual([{ player: 1, seq: 5, refusal: { key: 'failed' } }])
		// neither is switched off for the game: the next unit's order, the next command, are tried as they are
		expect(made.disabled.size).toBe(0)
		broken.clear()
		made.issue({ type: 'order', player: 1, entities: [guard.id], order: { type: 'errors-test.stand' } })
		const before = ticked.order
		run(made, 0.2)
		expect(ticked.order).toBeGreaterThan(before)
		made.dispose()
	})

	it('keeps what was switched off in a save: the game loaded is the game that was played', async () => {
		const made = await world('disable')
		broken.add('hook')
		broken.add('system')
		turn(made)
		broken.clear()
		const save = JSON.parse(JSON.stringify(saveWorld(made)))
		expect(save.disabled).toEqual([
			{ kind: 'hook', id: 'errors-test.first', hook: 'errors-test.pulse' },
			{ kind: 'system', id: 'errors-test.beat' }
		])
		made.dispose()
		const loaded = await loadWorld(save, { rules: game('disable') })
		const before = { ...ticked }
		run(loaded, 0.5)
		expect(ticked.system).toBe(before.system)
		expect(ticked.hook).toBe(before.hook)
		expect(ticked.after).toBeGreaterThan(before.after)
		expect(loaded.hooks.handlers(pulse)).toEqual(['errors-test.second'])
		loaded.dispose()
	})
})

describe('a game with mods', () => {
	it('says which mod a part that throws is of', async () => {
		const thorns: ModDef = {
			id: 'thorns',
			version: '1.0.0',
			apply(build) {
				build.hooks.add(defineHook({ hook: pulse, id: 'thorns.sting', run: () => boom('mod') }))
			}
		}
		broken.clear()
		const asked: ErrorSite[] = []
		const modded = composeGame(
			game((_error, where) => {
				asked.push(where)
				return 'disable'
			}),
			[thorns]
		)
		const made = await testWorld(modded)
		broken.add('mod')
		made.step()
		expect(asked).toEqual([{ kind: 'hook', id: 'thorns.sting', hook: 'errors-test.pulse', mod: 'thorns' }])
		// a part of the game itself is nobody's
		broken.add('system')
		made.step()
		expect(asked.at(-1)).toEqual({ kind: 'system', id: 'errors-test.beat' })
		made.dispose()
	})
})

describe('a game that decides for each error', () => {
	it('is asked once, with what threw, and its answer stands', async () => {
		const asked: ErrorSite[] = []
		const made = await world((_error, where) => {
			asked.push(where)
			return where.kind === 'hook' ? 'disable' : where.kind === 'timer' ? 'throw' : 'end'
		})
		broken.add('hook')
		turn(made)
		expect(asked).toEqual([{ kind: 'hook', id: 'errors-test.first', hook: 'errors-test.pulse' }])
		expect(made.failure).toBeNull()
		// thrown on, it is not asked about again on its way out through the system that ran the timers
		broken.clear()
		broken.add('timer')
		asked.length = 0
		expect(() => made.step()).toThrow('timer broke')
		expect(asked).toEqual([{ kind: 'timer', id: 'errors-test.bell' }])
		broken.clear()
		broken.add('order')
		made.step()
		expect(made.failure).toMatchObject({ where: { kind: 'order', id: 'errors-test.stand' } })
		made.dispose()
	})
})
