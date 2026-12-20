/**
 * The score (a classic RTS score screen): what the rules count of each player from the world's events and the game's
 * code, as each stat adds up; the gauges and the timeline; kept in a save and loaded back, the same in a world made
 * twice, from a save and in a replay; and told to each player as the game says (their side while it goes on, everyone
 * once it is decided)
 */
import { damaged } from '@v12-engine/engine'
import { gameOver } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	defineEvent,
	defineStat,
	type Rules,
	loadWorld,
	LocalSession,
	presetScore,
	recordCommands,
	runReplay,
	saveWorld,
	scoreData,
	scoreOn,
	type ScoreSettings,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, order, run, TEST_PLAYERS, testWorld } from '@v12-engine/engine/testing'

const knight: UnitTypeDef = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	supply: 2,
	stats: { health: 200, attackDamage: 25, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }]
}

/** A banner of the game's own, raised by its code: what a stat of its own counts */
const bannerRaised = defineEvent<{ player: number; height: number }>({ id: 'scoretest.bannerRaised' })

const own = [
	defineStat({ id: 'banners', label: 'Banners raised', category: 'glory', from: scoreOn(bannerRaised, ({ player }) => player) }),
	defineStat({ id: 'tallest', label: 'Tallest banner',
		category: 'glory',
		kind: 'max',
		from: scoreOn(bannerRaised, ({ player, height }) => ({ player, amount: height })) }),
	defineStat({ id: 'shortest', kind: 'min', from: scoreOn(bannerRaised, ({ player, height }) => ({ player, amount: height })) }),
	defineStat({ id: 'shouts', label: 'Shouts', category: 'glory' }),
	defineStat({ id: 'knightsNow', kind: 'last', timeline: true, sample: (world, player) => world.find({ owner: player, type: 'knight' }).length })
]

const scored = (score: Omit<ScoreSettings, 'stats'> = {}): Rules => ({
	id: 'scoretest',
	name: 'Score test',
	units: [knight],
	events: [bannerRaised],
	victory: null,
	settings: { score: presetScore({ stats: own, every: 2, ...score }) }
})

/** Six knights a side sent at each other, a third player on the first one's side */
async function battle(game: Rules = scored()) {
	const world = await testWorld(game, { players: [...TEST_PLAYERS, { id: 3, name: 'Ally', team: 1, color: [0, 1, 0] }] })
	const red = Array.from({ length: 6 }, (_, i) => world.spawn('knight', 1, { x: 10, z: 12 + i * 2 }))
	const blue = Array.from({ length: 6 }, (_, i) => world.spawn('knight', 2, { x: 30, z: 12 + i * 2 }))
	order(world, red, { type: 'attackMove', point: { x: 30, z: 18 } })
	order(world, blue, { type: 'attackMove', point: { x: 10, z: 18 } })
	return world
}

const numbers = (world: World) => structuredClone(world.state(scoreData))

describe('the score counts', () => {
	it('kills, losses, damage dealt and taken, by player and by unit type, as the fight goes', async () => {
		const world = await battle()
		run(world, 30)
		const { score } = world
		const killed = score.get(1, 'unitsKilled') + score.get(2, 'unitsKilled')
		expect(killed).toBeGreaterThan(0)
		expect(score.get(1, 'unitsKilled')).toBe(score.get(2, 'unitsLost'))
		expect(score.get(2, 'unitsKilled')).toBe(score.get(1, 'unitsLost'))
		expect(score.byType(1, 'unitsKilled')).toEqual(score.get(1, 'unitsKilled') ? { knight: score.get(1, 'unitsKilled') } : {})
		// what one side dealt the other took
		expect(score.get(1, 'damageDealt')).toBeCloseTo(score.get(2, 'damageTaken'), 6)
		expect(score.get(1, 'damageDealt')).toBeGreaterThan(0)
		// the neutral player is not counted, the ally who did nothing has nothing
		expect(score.players()).toEqual([1, 2, 3])
		expect(score.get(3, 'unitsKilled')).toBe(0)
		// a team's number is its players' added up
		expect(score.team(1, 'damageTaken')).toBe(score.get(1, 'damageTaken') + score.get(3, 'damageTaken'))
		world.dispose()
	})

	it('a stat of the game’s own from its event, as its kind adds up, and one counted in code', async () => {
		const world = await battle()
		world.events.emit(bannerRaised, { player: 1, height: 4 })
		world.events.emit(bannerRaised, { player: 1, height: 9 })
		world.events.emit(bannerRaised, { player: 1, height: 2 })
		world.score.add(2, 'shouts')
		world.score.add(2, 'shouts', 3)
		expect(world.score.get(1, 'banners')).toBe(3)
		expect(world.score.get(1, 'tallest')).toBe(9)
		expect(world.score.get(1, 'shortest')).toBe(2)
		expect(world.score.get(2, 'shouts')).toBe(4)
		world.score.set(2, 'shouts', 1)
		expect(world.score.get(2, 'shouts')).toBe(1)
		expect(() => world.score.add(1, 'nothing')).toThrow(/no stat "nothing"/)
		// nobody's numbers for a player not counted
		world.score.add(0, 'shouts')
		expect(world.score.get(0, 'shouts')).toBe(0)
		world.dispose()
	})

	it('the gauges once a second, and a point of the timeline every `every` seconds, thinned past its most', async () => {
		const world = await battle(scored({ every: 1, maxPoints: 8 }))
		world.step()
		expect(world.score.get(1, 'knightsNow')).toBe(6)
		expect(world.score.get(1, 'army')).toBe(12)
		expect(world.score.get(1, 'largestArmy')).toBe(12)
		run(world, 12)
		const data = world.state(scoreData)
		expect(data.ticks.length).toBeLessThanOrEqual(9)
		expect(data.every).toBeGreaterThan(30)
		expect(data.line.knightsNow[1]).toHaveLength(data.ticks.length)
		expect(data.line.knightsNow[1][0]).toBe(6)
		expect(data.line.knightsNow[1].at(-1)).toBe(world.find({ owner: 1, type: 'knight' }).length)
		world.dispose()
	})

	it('nothing in a game that does not ask, and only what is picked of the engine’s', async () => {
		const plain = await battle({ ...scored(), settings: {} })
		run(plain, 5)
		expect(plain.score.on).toBe(false)
		expect(plain.states.has(scoreData)).toBe(false)
		expect(new LocalSession(plain, 1).snapshot().score).toBeUndefined()
		expect(() => plain.score.add(1, 'shouts')).toThrow(/counts no score/)
		plain.dispose()
		const picked = await battle({ ...scored(), settings: { score: presetScore({ only: ['unitsKilled', 'gathered'] }) } })
		expect(picked.score.stats().map((stat) => stat.id)).toEqual(['unitsKilled'])
		picked.dispose()
	})

	it('a stat that throws is the game’s error, as a listener’s', async () => {
		const world = await battle({
			...scored(),
			onError: 'disable',
			settings: {
				score: {
					stats: [
						defineStat({ id: 'broken', from: scoreOn(damaged, () => {
								throw new Error('no')
							}) })
					]
				}
			}
		})
		run(world, 10)
		expect(world.disabled.has('listener:score:broken')).toBe(true)
		world.dispose()
	})
})

describe('the score kept', () => {
	it('in a save, and loaded back the same', async () => {
		const world = await battle()
		run(world, 20)
		world.score.add(2, 'shouts', 5)
		const save = saveWorld(world)
		const loaded = await loadWorld(JSON.parse(JSON.stringify(save)), { rules: scored() })
		expect(numbers(loaded)).toEqual(numbers(world))
		// counted on from there
		loaded.score.add(2, 'shouts')
		expect(loaded.score.get(2, 'shouts')).toBe(6)
		world.dispose()
		loaded.dispose()
	})

	it('the same in a world made twice and in one run on from a save', async () => {
		const report = await checkDeterminism(() => battle(), { ticks: 600, every: 30, from: 120, rules: scored() })
		expect(report.twice).toBeNull()
		expect(!report.fromSave || report.fromSave.tick > 120).toBe(true)
	})

	it('the same in a replay of the commands', async () => {
		const world = await battle()
		world.step()
		const recorder = recordCommands(world, { player: 1, every: 30 })
		order(world, world.find({ owner: 1 }), { type: 'attackMove', point: { x: 30, z: 18 } })
		run(world, 25)
		const replay = recorder.stop()
		const played = await runReplay(replay, { rules: scored() })
		expect(played.apart).toBeNull()
		expect(numbers(played.world)).toEqual(numbers(world))
		world.dispose()
		played.world.dispose()
	})
})

describe('the score told', () => {
	it('to a player of their side while the game goes on, to everyone once it is decided', async () => {
		const world = await battle()
		run(world, 5)
		const red = new LocalSession(world, 1)
		const blue = new LocalSession(world, 2)
		const watcher = new LocalSession(world, 1, { observer: true })
		expect(red.snapshot().score!.players).toEqual([1, 3])
		expect(blue.snapshot().score!.players).toEqual([2])
		expect(watcher.snapshot().score!.players).toEqual([1, 2, 3])
		expect(red.snapshot().scoreLine!.values.knightsNow).toHaveProperty('1')
		expect(red.snapshot().scoreLine!.values.knightsNow).not.toHaveProperty('2')
		world.winner = 1
		world.events.emit(gameOver, { winner: 1 })
		const end = blue.snapshot().score!
		expect(end).toMatchObject({ final: true, players: [1, 2, 3] })
		expect(end.values.damageDealt[2]).toBeGreaterThan(0)
		world.dispose()
	})

	it('again only once `refresh` seconds passed: the same object between', async () => {
		const world = await battle(scored({ refresh: 2 }))
		const session = new LocalSession(world, 1)
		run(world, 3)
		const first = session.snapshot().score
		world.score.add(1, 'shouts')
		world.step()
		expect(session.snapshot().score).toBe(first)
		run(world, 2)
		const next = session.snapshot().score!
		expect(next).not.toBe(first)
		expect(next.values.shouts[1]).toBe(1)
		world.dispose()
	})

	it('as a function of the game’s says, or to no one', async () => {
		const world = await battle(scored({ live: (_world, viewer, player) => viewer === 2 && player === 1 }))
		world.step()
		expect(new LocalSession(world, 2).snapshot().score!.players).toEqual([1])
		expect(new LocalSession(world, 1).snapshot().score).toBeUndefined()
		world.dispose()
		const none = await battle(scored({ live: 'none' }))
		none.step()
		expect(new LocalSession(none, 1).snapshot().score).toBeUndefined()
		none.dispose()
	})
})
