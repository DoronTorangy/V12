/**
 * When systems run: in phases, in the order they ask for, as often as they ask. And what a game module does with
 * the engine's own: put its own in place of one, or do without it.
 */
import { describe, expect, it } from 'vitest'
import {
	createWorld,
	defineCellLayer,
	type Rules,
	presetScore,
	Scheduler,
	type System,
	type World,
	capturePack,
	concealmentPack
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

/**
 * The fixture game with what puts systems of their own among the engine's: bushes (`concealmentPack`), capture points
 * (`capturePack`), routes planned with what a side has seen, a score, and a system of the game's
 */
const fixture = fixtureGame()
const full: Rules = {
	...fixture,
	paths: 'seen',
	cellLayers: [defineCellLayer({ id: 'bush', name: 'Bushes', color: [0.2, 0.75, 0.25] })],
	systems: [{ name: 'game.spread', every: 10, update: () => {} }],
	settings: { score: presetScore() },
	packs: [...fixture.packs!, concealmentPack({ layer: 'bush' }), capturePack()]
}

const world = (game: Partial<Rules> = {}) =>
	createWorld({
		terrain: flatTerrain(),
		rules: { ...full, ...game },
		players: [{ id: 1, name: 'Player', team: 1, color: [0, 0, 1] }]
	})

const names = (world: World) => world.systems.map((system) => system.name)

/** A system that notes down when it runs */
const noting = (name: string, log: string[], more: Partial<System> = {}): System => ({ name, ...more, update: () => log.push(name) })

describe('systems', () => {
	it('run in phases: decisions, movement, what follows from it, bookkeeping, and who won last', async () => {
		const w = await world()
		expect(names(w)).toEqual([
			'timers',
			// the bushes': who stands in which bush, before anything moves (`concealmentPack`)
			'concealment:bush',
			'abilities',
			'orders',
			'movement',
			'combat',
			'construction',
			'production',
			'supply',
			'areas',
			// a hero's form whose time is up turns back (`takeForm`)
			'forms',
			'life',
			'fog',
			// a game that plans with what a side has seen (`paths: 'seen'`): what each side learns, right after the fog
			'sideKnowledge',
			'sequences',
			'transports',
			'campRespawn',
			'corpses',
			// the capture points the game turns on (`capturePack`, a pack): who stands in each, among the bookkeeping
			'core.capture',
			// the game's own, after its packs' and the rest of the bookkeeping
			'game.spread',
			// the game's score (`RuleSettings.score`): its gauges and the timeline's points, once the rest is settled
			'score',
			'victory'
		])
	})

	it('of a game go where their phase, before and after say, and after everything when they say nothing', async () => {
		const log: string[] = []
		const w = await world({
			systems: [
				noting('last', log),
				noting('early', log, { phase: 'commands' }),
				noting('beforeCombat', log, { phase: 'resolve', before: ['combat'] }),
				noting('afterMovement', log, { phase: 'move', after: ['movement'] })
			]
		})
		const order = names(w)
		// a game's own systems in place of its list keep its packs' (the bushes')
		expect(order.slice(0, 3)).toEqual(['timers', 'concealment:bush', 'early'])
		expect(order.indexOf('beforeCombat')).toBe(order.indexOf('combat') - 1)
		expect(order.indexOf('afterMovement')).toBe(order.indexOf('movement') + 1)
		// the score's, of a game that counts one, after the game's own
		expect(order.slice(-3)).toEqual(['last', 'score', 'victory'])
		w.step()
		expect(log).toEqual(['early', 'afterMovement', 'beforeCombat', 'last'])
	})

	it('cannot be put in an order that cannot be', () => {
		const update = () => {}
		expect(
			() =>
				new Scheduler([
					{ name: 'a', after: ['b'], update },
					{ name: 'b', after: ['a'], update }
				])
		).toThrow(/circle/)
		// asking to run before something of an earlier phase
		expect(
			() =>
				new Scheduler([
					{ name: 'a', phase: 'move', update },
					{ name: 'b', phase: 'cleanup', before: ['a'], update }
				])
		).toThrow(/later phase/)
		expect(
			() =>
				new Scheduler([
					{ name: 'a', update },
					{ name: 'a', update }
				])
		).toThrow(/already/)
		expect(() => new Scheduler([{ name: 'a', every: 0.5, update }])).toThrow(/whole number/)
	})

	it('run every so many ticks, at their offset, and are told the time since they last ran', async () => {
		const ran: { tick: number; dt: number }[] = []
		const w = await world({ systems: [{ name: 'slow', every: 5, offset: 2, update: (world, dt) => ran.push({ tick: world.tick, dt }) }] })
		for (let i = 0; i < 20; i++) w.step()
		expect(ran.map((r) => r.tick)).toEqual([2, 7, 12, 17])
		expect(ran[0].dt).toBeCloseTo(w.dt * 5)
	})

	it('of the engine can be left out, or replaced by a game’s own in the same place', async () => {
		const log: string[] = []
		const w = await world({ withoutSystems: ['supply'], systems: [noting('fog', log)] })
		const order = names(w)
		expect(order).not.toContain('supply')
		// in the place of the engine's, not at the end where systems that say nothing go
		expect(order.indexOf('fog')).toBe(order.indexOf('life') + 1)
		expect(w.systems.find((system) => system.name === 'fog')!.phase).toBe('cleanup')
		w.step()
		expect(log).toEqual(['fog'])
	})

	it('made by a function are made for each world, so what they keep belongs to one game', async () => {
		const counted: number[] = []
		const counter = (): System => {
			let count = 0
			return { name: 'counter', update: () => counted.push(++count) }
		}
		const game = { systems: [counter] }
		const [a, b] = [await world(game), await world(game)]
		a.step()
		a.step()
		b.step()
		expect(counted).toEqual([1, 2, 1])
	})

	it('can come and go while the game runs', async () => {
		const log: string[] = []
		const w = await world()
		w.addSystem(noting('ai', log))
		w.step()
		expect(w.removeSystem('ai')).toBe(true)
		expect(w.removeSystem('ai')).toBe(false)
		w.step()
		expect(log).toEqual(['ai'])
	})

	it('are timed while someone looks', async () => {
		const w = await world()
		run(w, 0.5)
		expect(w.scheduler.timing()).toEqual([])
		w.scheduler.profiling = true
		run(w, 0.5)
		const timing = w.scheduler.timing()
		expect(timing.map((t) => t.name)).toEqual(names(w))
		expect(timing.every((t) => t.ms >= 0)).toBe(true)
	})
})
