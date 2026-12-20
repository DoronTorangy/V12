/**
 * Testing and simulating with brains (AI plan E3): `thinkOnce`, `expectDecision`, `watchComputer` and its invariants
 * (each with a brain made to break it, and the failure it catches), `fairPlay`, `recordDecisions`, `checkComputerSave`,
 * and `simulate` with a brain at each seat and the win rate by brain
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createMap, createWorld, createWorldFromMap, type GameMap, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { type AiModule, consider, defineBrain, defineGoal, goals, meleeBrain } from '@v12-engine/engine/ai'
import {
	brainOf,
	checkComputerSave,
	expectDecision,
	fairPlay,
	recordDecisions,
	simulate,
	thinkOnce,
	watchComputer,
	winRates
} from '@v12-engine/engine/testing'
import { melee } from '#example/games/melee/index'
import { ENEMY, flatTerrain, NEUTRAL, PLAYER, run } from './helpers'

const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number], resources: { gold: 1000, lumber: 1000 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number], resources: { gold: 1000, lumber: 1000 } }
]

const flat = (size = 96) => createWorld({ terrain: flatTerrain(size), rules: melee, seed: 3, players: players.map((player) => ({ ...player })) })

/** A brain of one module, as a test writes one: what it does each think */
const brainOf1 = (id: string, think: AiModule['think'], more: Partial<AiModule> = {}) =>
	defineBrain({ id: `test.${id}`, modules: [{ id: `test.${id}`, think, ...more }], knowledge: false })

/** A map of melee for two, a start each, which the game puts a town on */
function duel(size = 64): GameMap {
	const map = createMap({ width: size, depth: size, game: melee.id })
	map.name = 'Duel'
	map.players = [
		{ id: PLAYER, name: 'West', team: 1, color: [0, 0, 1], start: { x: 12, z: size / 2 } },
		{ id: ENEMY, name: 'East', team: 2, color: [1, 0, 0], start: { x: size - 12, z: size / 2 } }
	]
	return map
}

/** Two melee computers on the duel map, each told where the other starts */
async function duelOfComputers(seed = 1): Promise<World> {
	const map = duel()
	const world = await createWorldFromMap({ map, rules: melee, seed })
	// a mine behind each town
	for (const player of map.players) world.spawn('goldmine', NEUTRAL, { x: player.start!.x < 32 ? 3 : 61, z: 32 })
	for (const player of map.players) {
		const other = map.players.find((each) => each.id !== player.id)!
		world.computers.seat(player.id, { enemyBases: [other.start!], brain: meleeBrain })
	}
	return world
}

// the brains made to break a rule would trip the engine's own check of every brain (`debugChecks.ai`) first: those
// tests turn the checks off, and they are on again after (`setup.ts` turns them on for every test)
afterEach(() => setDebugChecks(true))

describe('a brain under test', () => {
	it('thinks once when asked, and says which goal runs, or why not in words', async () => {
		const world = await flat()
		world.spawn('townhall', ENEMY, { x: 70, z: 70 })
		for (let i = 0; i < 4; i++) world.spawn('footman', ENEMY, { x: 60 + i * 1.3, z: 84 })
		world.computers.seat(ENEMY, { enemyBases: [], settings: { army: { firstAttack: 10_000 } }, brain: meleeBrain })
		expect(brainOf(world, ENEMY)?.def.id).toBe('core.melee')
		expect(brainOf(world, PLAYER)).toBeUndefined()
		// a raider in sight of the hall
		world.spawn('footman', PLAYER, { x: 74, z: 62 })
		run(world, 1)
		const report = thinkOnce(world, ENEMY)
		expect(report.tick).toBe(world.tick)
		const row = expectDecision(report, 'defend')
		expect(row.held?.units).toBeGreaterThan(0)
		expectDecision(report, 'attack', { picked: false })
		expect(() => expectDecision(report, 'attack')).toThrow(/Expected attack to run at .* and it does not\. attack scores 0\.00: its time has come is/)
		expect(() => expectDecision(report, 'nothing')).toThrow(/has no goal "nothing": its goals are .*defend/)
	})

	it('watches a game of two melee computers: no rule broken, every command fair, what each decided kept', async () => {
		const world = await duelOfComputers()
		const watches = [PLAYER, ENEMY].map((player) => watchComputer(world, player))
		const fair = [PLAYER, ENEMY].map((player) => fairPlay(world, player))
		const recorder = recordDecisions(world)
		const frames: number[] = []
		const looked = watchComputer(world, ENEMY, { invariants: [], observe: (snapshot) => void frames.push(snapshot.entities.length) })
		run(world, 360)
		for (const watch of watches) {
			watch.assert()
			expect(watch.thinks).toBeGreaterThan(300)
			expect(watch.commands).toBeGreaterThan(50)
		}
		for (const each of fair) {
			each.assert()
			expect(each.unfair).toEqual([])
		}
		// the observer sees both towns, not only what the east sees
		expect(frames.length).toBe(looked.thinks)
		expect(Math.max(...frames)).toBeGreaterThan(brainOf(world, ENEMY)!.snapshot.entities.length)
		// every decision of both, beyond the fifty a brain's log keeps, with whose
		expect(new Set(recorder.decisions.map((each) => each.player))).toEqual(new Set([PLAYER, ENEMY]))
		expect(recorder.decisions.length).toBeGreaterThan(brainOf(world, ENEMY)!.decisions.list().length)
		expect(recorder.decisions.filter((each) => each.player === ENEMY)).toEqual(
			watches[1].decisions.map((each) => ({ ...each, player: ENEMY, brain: 'core.melee' }))
		)
		expect(JSON.parse(JSON.stringify(recorder.decisions))).toEqual(recorder.decisions)
		recorder.stop()
		for (const watch of [...watches, looked]) watch.stop()
	}, 120_000)

	it('decides the same from a save on as the game saved, two melee computers', async () => {
		expect(await checkComputerSave(() => duelOfComputers(2), { from: 1500, ticks: 6000, rules: melee })).toBeNull()
	}, 120_000)

	it('says where a game loaded decides otherwise: a module that keeps a count it does not save', async () => {
		// its count lives in the module, out of what the brain saves: a game loaded counts from 0 again
		const forgetful = defineBrain({
			id: 'test.forgetful',
			knowledge: false,
			modules: [
				(ai) => {
					let count = 0
					return { id: 'test.forgetful', think: () => (ai.thinks % 3 === 0 ? ai.decide(`think ${count++}`) : undefined) }
				}
			]
		})
		const make = async () => {
			const world = await createWorld({ terrain: flatTerrain(48), rules: { ...melee, brains: [forgetful] }, seed: 1, players })
			world.spawn('townhall', ENEMY, { x: 30, z: 30 })
			world.computers.seat(ENEMY, { brain: forgetful })
			return world
		}
		const apart = await checkComputerSave(make, { from: 300, ticks: 900, rules: { ...melee, brains: [forgetful] } })
		expect(apart).toMatchObject({ index: 0, saved: { player: ENEMY, line: expect.stringMatching(/^think [1-9]/) }, loaded: { line: 'think 0' } })
	})
})

describe('the invariants, each with the failure it catches', () => {
	it('squads: a unit in two squads at once is said', async () => {
		setDebugChecks(false)
		const world = await flat()
		const footmen = [0, 1].map((i) => world.spawn('footman', ENEMY, { x: 40 + i * 2, z: 40 }))
		const twice = brainOf1('twice', (ai) => {
			if (ai.squads.named('a')) return
			ai.squads.make('a', [footmen[0].id, footmen[1].id])
			ai.squads.make('b', [footmen[1].id])
			// past what `make` allows: the unit put back in the first squad by hand
			ai.squads.named('a')!.data.units.push(footmen[1].id)
		})
		world.computers.seat(ENEMY, { brain: twice })
		const watch = watchComputer(world, ENEMY)
		run(world, 2)
		expect(watch.violations[0]).toMatchObject({ invariant: 'squads', player: ENEMY, message: `unit ${footmen[1].id} is in the squads a and b` })
		expect(() => watch.assert()).toThrow(/broke \d+ rules?:\n {2}squads at tick/)
	})

	it('purse: a builder on its way forgotten, the same gold spent twice', async () => {
		setDebugChecks(false)
		const world = await flat()
		const workers = [0, 1].map((i) => world.spawn('peasant', ENEMY, { x: 10 + i * 2, z: 10 }))
		const farm = world.registry.unit('farm').cost!
		Object.assign(world.player(ENEMY).resources, farm)
		const spendthrift = brainOf1('spendthrift', (ai) => {
			const worker = workers[ai.thinks - 1]
			if (!worker) return
			// what builders on their way will pay, forgotten: the ledger made afresh from the resources alone
			ai.purse.free = { ...ai.view.me.resources }
			if (ai.purse.spend(farm))
				ai.send({ type: 'order', entities: [worker.id], order: { type: 'build', unitType: 'farm', point: { x: 80 - ai.thinks * 6, z: 80 } } })
		})
		world.computers.seat(ENEMY, { brain: spendthrift })
		const watch = watchComputer(world, ENEMY, { invariants: ['purse'] })
		run(world, 3)
		// from the second think on, for as long as both builders walk: the gold is promised twice
		expect(watch.violations.length).toBeGreaterThan(0)
		expect(watch.violations[0]).toMatchObject({ invariant: 'purse', tick: 46 })
		expect(watch.violations[0].message).toBe(`it spent ${farm.gold} gold and its builders will pay ${farm.gold}, of ${farm.gold}`)
	})

	it('finite: a NaN from a game never reaches a score, a strength or the odds', async () => {
		const world = await flat()
		world.spawn('footman', ENEMY, { x: 40, z: 40 })
		world.spawn('footman', PLAYER, { x: 44, z: 40 })
		const nan = defineGoal({
			id: 'test.nan',
			considerations: [
				consider(
					'nothing',
					() => NaN,
					(x) => x * NaN
				)
			],
			weight: NaN,
			run: () => {}
		})
		const brain = defineBrain({ id: 'test.nan', modules: [goals()], goals: [nan], strength: () => NaN })
		world.computers.seat(ENEMY, { brain })
		const watch = watchComputer(world, ENEMY, { invariants: ['finite'] })
		run(world, 2)
		watch.assert()
		expect(thinkOnce(world, ENEMY).goals[0]).toMatchObject({ score: 0, considerations: [{ value: 0, curved: 0 }] })
	})

	it('commands: an order about a unit it cannot see, a place off the map', async () => {
		setDebugChecks(false)
		const world = await flat()
		const footman = world.spawn('footman', ENEMY, { x: 10, z: 10 })
		const hidden = world.spawn('footman', PLAYER, { x: 85, z: 85 })
		const cheat = brainOf1('cheat', (ai) => {
			if (ai.thinks !== 1) return
			ai.send({ type: 'attack', entities: [footman.id], point: { x: 85, z: 85 }, target: hidden.id })
			ai.send({ type: 'order', entities: [footman.id], order: { type: 'move', point: { x: -5, z: 20 } } })
		})
		world.computers.seat(ENEMY, { brain: cheat })
		const fair = fairPlay(world, ENEMY)
		run(world, 2)
		expect(fair.unfair.map((each) => each.message)).toEqual([
			`its attack command names a target ${hidden.id} it does not see`,
			'its order command sends its move to (-5, 20), off the map'
		])
		expect(() => fair.assert()).toThrow(/commands at tick/)
		// the seat dropped the attack on what it does not see: the footman went nowhere near it
		expect(footman.pos.x).toBeLessThan(30)
	})

	it('churn: the same order every think to a unit still carrying it out', async () => {
		setDebugChecks(false)
		const world = await flat()
		const footman = world.spawn('footman', ENEMY, { x: 10, z: 10 })
		const nag = brainOf1('nag', (ai) => void ai.send({ type: 'order', entities: [footman.id], order: { type: 'move', point: { x: 90, z: 90 } } }))
		world.computers.seat(ENEMY, { brain: nag })
		const watch = watchComputer(world, ENEMY, { invariants: ['churn'] })
		run(world, 3)
		expect(watch.violations[0]).toMatchObject({
			invariant: 'churn',
			message: `unit ${footman.id} was sent move::90,90 again 1.0 s after, still at it`
		})
		expect(brainOf(world, ENEMY)!.stats.churn).toBeGreaterThan(0)
	})

	it('ends: a squad gathering past its time, said once', async () => {
		setDebugChecks(false)
		const world = await flat()
		const footmen = [0, 1, 2].map((i) => world.spawn('footman', ENEMY, { x: 5 + i * 2, z: 5 }))
		const waiting = brainOf1('waiting', (ai) => {
			if (!ai.squads.named('rally'))
				ai.squads
					.make(
						'rally',
						footmen.map((unit) => unit.id)
					)
					.gather({ x: 90, z: 90 }, { minForces: 1 })
		})
		world.computers.seat(ENEMY, { brain: waiting })
		const watch = watchComputer(world, ENEMY, { invariants: ['ends'], limits: { task: 3 } })
		run(world, 8)
		expect(watch.violations).toHaveLength(1)
		expect(watch.violations[0]).toMatchObject({
			invariant: 'ends',
			message: expect.stringMatching(/^the squad rally gathering on its gather for [45] s, past 3$/)
		})
	})
})

describe('simulate with brains', () => {
	it('plays a brain at each seat, by the brain or its id, and gives the win rate by brain', async () => {
		const idle = defineBrain({ id: 'test.idle', modules: [], knowledge: false })
		const games = await simulate({
				rules: { ...melee, brains: [meleeBrain, idle] },
				map: duel(48),
				seconds: 60,
				brains: { [PLAYER]: 'core.melee', [ENEMY]: idle },
				difficulties: { [PLAYER]: 'hard' }
			}, { seeds: [1, 2] })
		for (const game of games) {
			expect(game.computers[PLAYER]).toMatchObject({ brain: 'core.melee', team: 1, won: false })
			expect(game.computers[ENEMY]).toMatchObject({ brain: 'test.idle', team: 2, won: false, commandsAMinute: 0 })
		}
		expect(winRates(games)).toEqual({
			'core.melee': { games: 2, wins: 0, losses: 0, draws: 2, rate: 0, decided: 0 },
			'test.idle': { games: 2, wins: 0, losses: 0, draws: 2, rate: 0, decided: 0 }
		})
		const won = { ...games[0], winner: 1, computers: { 1: { ...games[0].computers[PLAYER], won: true }, 2: games[0].computers[ENEMY] } }
		expect(winRates([won, games[1]])['core.melee']).toMatchObject({ wins: 1, draws: 1, rate: 0.5, decided: 1 })
		expect(winRates([won])['test.idle']).toMatchObject({ losses: 1, rate: 0 })
		await expect(simulate({ rules: melee, map: duel(48), seconds: 1, brains: { [PLAYER]: 'nobody' } }, { seeds: [1] })).rejects.toThrow(
			/No brain is called "nobody"/
		)
	}, 60_000)
})
