/**
 * The report and the decision log (AI plan E1): what a brain is thinking as plain data (its goals with each
 * consideration's raw and curved value, what each holds, what it knows, its economy, its modules' sections), the goal
 * picked and stopped written down with the reason, `explain` as a sentence, each line in the world's log at `debug`,
 * the report in the player's inspection with the seat's timing, the log kept through a save, and the melee player's
 * "why did it attack" read from it
 */
import { describe, expect, it } from 'vitest'
import { type ComputerSystem, loadWorld, Logger, plainData, saveWorld, type World } from '@v12-engine/engine'
import { inspect } from '@v12-engine/engine/debug'
import { defineComputer } from '@v12-engine/engine/ai'
import { type AiModule, type Brain, consider, curve, defineBrain, defineGoal, goals, meleeBrain } from '@v12-engine/engine/ai'
import type { Logger as Log, Terrain } from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, flatTerrain, run, testWorld as worldOf } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
/** The fixture game, its computer players the engine's melee brain */
const fixture = { ...fixtureGame(), brains: [meleeBrain] }
const testWorld = (terrain?: Terrain, options: { log?: Log } = {}) => worldOf(fixture, { terrain, ...options })

/** So many soldiers for a player in a row from a point */
function row(world: World, owner: number, count: number, from: { x: number; z: number }): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn('soldier', owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

/** Two goals the test scores by hand: `hold` on the fighters, `push` on them too, and a module with a section of its own */
function scripted() {
	const scores = { hold: 0.5, push: 0 }
	const brain = defineBrain({
		id: 'test.report',
		modules: [
			goals([
				defineGoal({
					id: 'hold',
					considerations: [consider('enemies near', () => scores.hold * 10, curve.linear(10)), consider('always', () => 1)],
					claims: { units: (_ai, available) => available.fighters() },
					commitment: 0,
					run: () => {}
				}),
				defineGoal({
					id: 'push',
					considerations: [consider('the wave is ready', () => scores.push, curve.step(0.5)), consider('never asked once vetoed', () => 1)],
					weight: 0.9,
					claims: { units: (_ai, available) => available.fighters() },
					commitment: 0,
					run: () => {}
				})
			]),
			{ id: 'mine', think: () => {}, inspect: () => ({ counted: 3 }) } satisfies AiModule
		]
	})
	return { brain, scores }
}

const seat = (world: World, brain: ReturnType<typeof scripted>['brain']) =>
	(world.computers.seat(ENEMY, { every: 1, difficulty: 'hard', brain }) as ComputerSystem<Brain>).computer

describe('the report', () => {
	it('says every goal’s score with each consideration, what the picked one holds, the profile’s data and each module’s section', async () => {
		const world = await testWorld(flatTerrain(64))
		const fighters = row(world, ENEMY, 3, { x: 40, z: 40 })
		const { brain, scores } = scripted()
		const ai = seat(world, brain)
		run(world, 1.2)
		const report = ai.report()
		expect(report).toMatchObject({ v: 1, brain: 'test.report', player: ENEMY, thinks: 1, goal: 'hold', sections: { mine: { counted: 3 } } })
		// the data of what it was seated with; the `weigh` function is code, not in it
		expect(report.profile).toEqual({ every: 1, difficulty: 'hard' })
		const hold = report.goals.find((goal) => goal.id === 'hold')!
		expect(hold).toMatchObject({ picked: true, score: 0.5, held: { units: 3, ids: fighters } })
		expect(hold.considerations).toEqual([
			{ name: 'enemies near', value: 5, curved: 0.5 },
			{ name: 'always', value: 1, curved: 1 }
		])
		const push = report.goals.find((goal) => goal.id === 'push')!
		expect(push.considerations[1]).toMatchObject({ name: 'never asked once vetoed', asked: false })
		expect(report.economy).toMatchObject({ resources: { gold: 1000, lumber: 1000 }, supply: [expect.any(Number), expect.any(Number)] })
		// plain data all the way: it crosses a worker and a wire
		expect(() => plainData(report, 'report', 'Report')).not.toThrow()
		expect(JSON.parse(JSON.stringify(report))).toEqual(report)
		scores.push = 1
		run(world, 1)
		expect(ai.report().goal).toBe('push')
	})

	it('writes down each goal picked and stopped, with its reasons and who beat it, in the world’s log too', async () => {
		const said: string[] = []
		const log = new Logger({ level: 'debug' })
		// the decisions: what says what it is about (the seat says other things too)
		log.to((entry) => entry.category === 'ai' && entry.fields?.kind !== undefined && said.push(entry.message))
		const world = await testWorld(flatTerrain(64), { log })
		row(world, ENEMY, 2, { x: 40, z: 40 })
		const { brain, scores } = scripted()
		const ai = seat(world, brain)
		run(world, 1.2)
		expect(ai.decisions.list().map((decision) => decision.line)).toEqual(['hold picked at 0.50 (2 units): enemies near 0.50 · always 1.00'])
		scores.push = 1
		run(world, 1)
		const lines = ai.decisions.list().map((decision) => decision.line)
		// the better goal takes the units first; the one it took them from finds itself with none, and stops
		expect(lines.slice(1)).toEqual([
			'push picked at 0.90 (2 units): the wave is ready 1.00 · never asked once vetoed 1.00',
			'hold stopped: beaten by push'
		])
		expect(ai.decisions.last({ goal: 'hold' })).toMatchObject({ kind: 'goal', line: 'hold stopped: beaten by push', tick: ai.tick })
		expect(said).toEqual(lines)
	})

	it('keeps the last fifty decisions, oldest first', async () => {
		const world = await testWorld(flatTerrain(48))
		const ai = seat(world, scripted().brain)
		for (let i = 0; i < 60; i++) ai.decide(`line ${i}`, { kind: 'test' })
		const lines = ai.report().decisions
		expect(lines).toHaveLength(50)
		expect(lines[0].line).toBe('line 10')
		expect(lines.at(-1)).toMatchObject({ line: 'line 59', kind: 'test' })
	})

	it('explains a goal as a sentence: what it scored and why, what it runs with, or what kept it from running', async () => {
		const world = await testWorld(flatTerrain(64))
		row(world, ENEMY, 3, { x: 40, z: 40 })
		const { brain } = scripted()
		const ai = seat(world, brain)
		run(world, 1.2)
		expect(ai.explain('hold')).toMatch(
			/^hold scores 0\.50: enemies near is 5 \(0\.50\), always is 1 \(1\.00\)\. It runs with 3 units \(strength \d+\), for 0 s now\.$/
		)
		expect(ai.explain('push')).toBe(
			'push scores 0.00: the wave is ready is 0 (0.00); 1 more not asked, the goal vetoed already. It does not run: the wave is ready vetoes it.'
		)
		expect(ai.explain('nothing')).toBeUndefined()
	})

	it('is in the player’s inspection with the seat’s timing; a computer player of another kind is a section still', async () => {
		const world = await testWorld(flatTerrain(64))
		row(world, ENEMY, 2, { x: 40, z: 40 })
		seat(world, scripted().brain)
		world.computers.seat(PLAYER, { brain: defineComputer('test.calm', () => ({ think: () => {}, inspect: () => ({ mood: 'calm' }) })) })
		run(world, 1.2)
		const enemy = inspect(world, { player: ENEMY })!
		expect(enemy.ai).toMatchObject({ brain: 'test.report', goal: 'hold', timing: { last: expect.any(Number), average: expect.any(Number) } })
		expect(enemy.sections.map((section) => section.title)).not.toContain('Computer player')
		const player = inspect(world, { player: PLAYER })!
		expect(player.ai).toBeUndefined()
		expect(player.sections.find((section) => section.title === 'Computer player')?.value).toEqual({ mood: 'calm' })
	})

	it('keeps what it decided through a save: the loaded game’s inspection says it', async () => {
		const { brain } = scripted()
		const game = { ...fixture, brains: [brain] }
		const world = await worldOf(game, { terrain: flatTerrain(64) })
		row(world, ENEMY, 2, { x: 40, z: 40 })
		const ai = seat(world, brain)
		run(world, 1.2)
		ai.decide('a line of its own', { kind: 'test' })
		const save = saveWorld(world)
		const loaded = await loadWorld(save, { rules: game })
		const report = inspect(loaded, { player: ENEMY })!.ai!
		expect(report.decisions.map((decision) => decision.line)).toEqual([...ai.decisions.list().map((decision) => decision.line)])
		expect(report.decisions.at(-1)).toMatchObject({ line: 'a line of its own', kind: 'test' })
	})
})

describe('the melee player’s report', () => {
	it('says why it attacked: the goal picked with its considerations, then the wave sent where', async () => {
		const world = await testWorld(flatTerrain(96))
		world.spawn('hall', ENEMY, { x: 70, z: 70 })
		world.spawn('mine', NEUTRAL, { x: 82, z: 70 })
		world.player(ENEMY).resources.gold = 0
		row(world, ENEMY, 6, { x: 60, z: 80 })
		world.spawn('hall', PLAYER, { x: 20, z: 20 })
		const system = world.computers.seat(ENEMY, {
			enemyBases: [{ x: 20, z: 20 }],
			settings: { army: { firstAttack: 5, waveSize: 6, attackEvery: 1000 } },
			brain: meleeBrain
		})
		run(world, 8)
		const report = inspect(world, { player: ENEMY })!.ai!
		expect(report.brain).toBe(meleeBrain.id)
		expect(report.goal).toBe('attack')
		const lines = report.decisions.map((decision) => decision.line)
		const picked = lines.findIndex((line) =>
			line.startsWith('attack picked at 0.80 (6 units): its time has come 1.00 · the wave is ready 1.00 · worth going 1.00')
		)
		expect(picked).toBeGreaterThanOrEqual(0)
		expect(lines[picked + 1]).toMatch(/^sends wave 1 of 6 at \(20, 20\), a base it was told of; the next is 8 strong at \d+ s$/)
		expect(system.computer.explain('attack')).toMatch(
			/^attack scores 0\.80: its time has come is \d+(\.\d+)? \(1\.00\), the wave is ready is 1 \(1\.00\), worth going is 1 \(1\.00\)\. It runs with 6 units/
		)
		// what the report has no part for is the module's own section; its commands are counted
		expect(report.sections['melee.army']).toMatchObject({ difficulty: 'normal', attacks: 1 })
		expect(report.goals.find((goal) => goal.id === 'defend')?.considerations[0]).toMatchObject({ name: 'intruders at my buildings', value: 0 })
	})

	it('plays the same game twice, its decisions kept in a save among the rest', async () => {
		const make = async (): Promise<World> => {
			const world = await testWorld(flatTerrain(64))
			for (const [player, at] of [
				[PLAYER, { x: 14, z: 14 }],
				[ENEMY, { x: 50, z: 50 }]
			] as const) {
				world.spawn('hall', player, at)
				world.spawn('mine', NEUTRAL, { x: at.x + 12, z: at.z })
				for (let i = 0; i < 4; i++) world.spawn('worker', player, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
				row(world, player, 3, { x: at.x - 6, z: at.z + 8 })
				world.player(player).resources.gold = 500
			}
			world.computers.seat(PLAYER, { enemyBases: [{ x: 50, z: 50 }], settings: { army: { firstAttack: 5, waveSize: 2 } } })
			world.computers.seat(ENEMY, { enemyBases: [{ x: 14, z: 14 }], settings: { army: { firstAttack: 5, waveSize: 2 } } })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 600, from: 150, rules: fixture })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
