/**
 * Goals that score themselves (AI plan B1): the response curves, a goal's score as the product of its considerations
 * with the report keeping each; the picker giving the best goals what they claim and the rest what is left; a goal that
 * claims nothing not picked; commitment, the margin, urgent goals and cooldowns; units taken by a rule; what is held
 * through a save; the melee player's goals on it (a raid at home met by the fighters at home while the wave goes on, a
 * lone scout at home not calling the wave back); a game's goal with claims on the melee brain (`with`); and two
 * computers playing the same game twice
 */
import { describe, expect, it } from 'vitest'
import { type ComputerSystem, createWorld, dist, type World } from '@v12-engine/engine'
import {
	type Brain,
	type Claimed,
	consider,
	curve,
	defineBrain,
	defineGoal,
	type GoalDef,
	goals,
	meleeBrain,
	type StopReason,
	type UnitSet,
	meleeArmyOf
} from '@v12-engine/engine/ai'
import { checkDeterminism, fixtureGame, flatTerrain, run, testWorld } from '@v12-engine/engine/testing'
import type { MeleeArmyOptions } from '@v12-engine/engine/ai'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** So many footmen for a player in a row from a point */
function row(world: World, owner: number, count: number, from: { x: number; z: number }, type = 'soldier'): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn(type, owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

/** A goal scripted by the test: its score from a variable, its claim what it says, what happened to it kept */
function scripted(id: string, score: () => number, extra: Partial<GoalDef> = {}) {
	const runs: Claimed[] = []
	const stops: StopReason[] = []
	const def = defineGoal({
		id,
		considerations: [consider('scripted', score, (x) => x)],
		run: (_ai, claimed) => void runs.push(claimed),
		stop: (_ai, why) => void stops.push(why),
		...extra
	})
	return { def, runs, stops }
}

const seat = (world: World, defs: GoalDef[], options: Parameters<typeof defineBrain>[0]['picking'] = {}): Brain =>
	(
		world.computers.seat(ENEMY, {
			every: 1,
			brain: defineBrain({ id: 'test.goals', modules: [goals(defs)], picking: options })
		}) as ComputerSystem<Brain>
	).computer

const allFighters = (_ai: Brain, available: UnitSet) => available.fighters()

describe('response curves', () => {
	it('turn a number into how much it matters, 0..1', () => {
		expect(curve.linear(10)(5)).toBe(0.5)
		expect(curve.linear(10)(20)).toBe(1)
		expect(curve.linear(10)(-1)).toBe(0)
		expect(curve.linear()(0.3)).toBe(0.3)
		expect(curve.saturate(6)(0)).toBe(0)
		expect(curve.saturate(6)(6)).toBeCloseTo(0.632, 3)
		expect(curve.saturate(6)(12)).toBeCloseTo(0.865, 3)
		expect(curve.saturate(6)(600)).toBeCloseTo(1, 6)
		expect(curve.inverse(300)(0)).toBe(1)
		expect(curve.inverse(300)(300)).toBe(0.5)
		expect(curve.inverse(300)(2700)).toBe(0.1)
		expect(curve.step(4)(3)).toBe(0)
		expect(curve.step(4)(4)).toBe(1)
		expect(curve.band(4, 12)(8)).toBe(1)
		expect(curve.band(4, 12)(13)).toBe(0)
		expect(curve.custom((x) => x * 2)(0.7)).toBe(1)
		expect(curve.custom((x) => x - 1)(0.5)).toBe(0)
	})
})

describe('goals that score themselves', () => {
	it('score as the product of their considerations, each kept in the report; one at 0 vetoes', async () => {
		const world = await testWorld(fixtureGame(), { size: 48 })
		row(world, ENEMY, 2, { x: 20, z: 20 })
		let seen = 6
		const picked: string[] = []
		const raid = defineGoal({
			id: 'test.raid',
			weight: 0.5,
			considerations: [consider('idle army', () => 0.5), consider('workers seen', () => seen, curve.saturate(6))],
			run: () => void picked.push('raid')
		})
		const vetoed = defineGoal({
			id: 'test.vetoed',
			considerations: [consider('always', () => 1), consider('never', () => 0, curve.step(1))],
			run: () => void picked.push('vetoed')
		})
		const nonsense = defineGoal({ id: 'test.nonsense', considerations: [consider('nan', () => NaN)], run: () => void picked.push('nonsense') })
		const brain = seat(world, [raid, vetoed, nonsense])
		run(world, 1)
		const [report] = brain.goals.report()
		expect(report).toMatchObject({ id: 'test.raid', scope: 'army', picked: true, urgent: false })
		expect(report.considerations).toEqual([
			{ name: 'idle army', value: 0.5, curved: 0.5 },
			{ name: 'workers seen', value: 6, curved: expect.closeTo(0.632, 3) }
		])
		expect(report.score).toBeCloseTo(0.5 * 0.632 * 0.5, 3)
		expect(brain.goals.scores).toMatchObject({ 'test.vetoed': 0, 'test.nonsense': 0 })
		// after a veto the rest is not asked
		expect(brain.goals.report().find((goal) => goal.id === 'test.vetoed')?.considerations).toEqual([
			{ name: 'always', value: 1, curved: 1 },
			{ name: 'never', value: 0, curved: 0 }
		])
		expect(brain.goals.best).toBe('test.raid')
		expect(picked).toEqual(['raid'])
		// the raid vetoed too: nothing picked, no best
		seen = 0
		run(world, 1)
		expect(brain.goals.scores['test.raid']).toBe(0)
		expect(brain.goals.best).toBeUndefined()
		expect(picked).toEqual(['raid'])
		const order = defineGoal({
			id: 'test.order',
			considerations: [consider('never', () => 0), consider('costly', () => 1)],
			run: () => undefined
		})
		brain.goals.add(order)
		run(world, 1)
		expect(brain.goals.report().find((goal) => goal.id === 'test.order')?.considerations[1]).toEqual({
			name: 'costly',
			value: 0,
			curved: 0,
			asked: false
		})
	})

	it('are picked best first, each taking what it claims, the next seeing what is left; one that claims nothing is not picked', async () => {
		const world = await testWorld(fixtureGame(), { size: 48 })
		const ids = row(world, ENEMY, 6, { x: 20, z: 20 })
		const big = scripted('test.big', () => 0.9, {
			claims: { units: (_ai, available) => [...available.fighters()].sort((a, b) => dist(a, { x: 0, z: 0 }) - dist(b, { x: 0, z: 0 })).slice(0, 4) }
		})
		const small = scripted('test.small', () => 0.6, { claims: { units: allFighters } })
		const none = scripted('test.none', () => 0.5, { claims: { units: allFighters } })
		const free = scripted('test.free', () => 0.4)
		const brain = seat(
			world,
			[small, free, none, big].map((each) => each.def)
		)
		run(world, 1)
		expect(brain.goals.held('test.big')?.units).toHaveLength(4)
		expect(brain.goals.held('test.small')?.units).toHaveLength(2)
		expect(brain.goals.held('test.none')).toBeUndefined()
		expect(brain.goals.report().find((goal) => goal.id === 'test.none')).toMatchObject({ picked: false, why: 'nothing to claim' })
		expect(brain.goals.pool().length).toBe(0)
		for (const id of ids) expect(['test.big', 'test.small']).toContain(brain.goals.holder(id))
		// a goal with no claims runs on its score alone, holding no units
		expect(free.runs).toHaveLength(1)
		expect(free.runs[0].units.length).toBe(0)
		expect(brain.goals.held('test.free')?.units).toEqual([])
		expect(brain.goals.report().find((goal) => goal.id === 'test.free')).toMatchObject({ picked: true, held: { units: 0, strength: 0 } })
		// what it was handed: its units as of the picture, the first think marked
		const began = brain.tick
		expect(big.runs[0]).toMatchObject({ first: true, began })
		expect(big.runs[0].units.map((unit) => unit.id)).toEqual(brain.goals.held('test.big')!.units)
		run(world, 1)
		expect(big.runs[1]).toMatchObject({ first: false, began })
		// the report says what each holds
		expect(brain.goals.report().find((goal) => goal.id === 'test.big')?.held).toMatchObject({
			units: 4,
			since: began,
			until: began + 5 * world.tickRate
		})
		expect(brain.goals.report().find((goal) => goal.id === 'test.big')?.held?.strength).toBeGreaterThan(0)
	})

	it('keep their claim through their commitment unless beaten by the margin, by an urgent goal, or done; then a cooldown', async () => {
		const world = await testWorld(fixtureGame(), { size: 48 })
		row(world, ENEMY, 4, { x: 20, z: 20 })
		const scores = { held: 0.6, rival: 0, fire: 0 }
		const held = scripted('test.held', () => scores.held, { claims: { units: allFighters }, commitment: 10, cooldown: 5 })
		const rival = scripted('test.rival', () => scores.rival, { claims: { units: allFighters }, commitment: 10 })
		const fire = scripted('test.fire', () => scores.fire, { claims: { units: allFighters }, urgent: true })
		const brain = seat(world, [held.def, rival.def, fire.def])
		run(world, 1)
		expect(brain.goals.held('test.held')?.units).toHaveLength(4)
		// a rival a little ahead, within the margin: the held goal keeps its claim, the rival has nothing to claim
		scores.rival = 0.7
		run(world, 1)
		expect(brain.goals.held('test.held')?.units).toHaveLength(4)
		expect(brain.goals.held('test.rival')).toBeUndefined()
		expect(brain.goals.report().find((goal) => goal.id === 'test.rival')).toMatchObject({ picked: false, why: 'nothing to claim' })
		expect(held.stops).toEqual([])
		// once the commitment is over, any lead takes: the held goal is beaten, told so, and on cooldown
		run(world, 10)
		expect(brain.goals.held('test.rival')?.units).toHaveLength(4)
		expect(brain.goals.held('test.held')).toBeUndefined()
		expect(held.stops).toEqual(['beaten'])
		expect(brain.goals.report().find((goal) => goal.id === 'test.held')).toMatchObject({ picked: false, why: 'cooldown' })
		// an urgent goal breaks the rival's fresh commitment the moment it scores more
		scores.fire = 0.75
		run(world, 1)
		expect(brain.goals.held('test.fire')?.units).toHaveLength(4)
		expect(rival.stops).toEqual(['urgent'])
		expect(brain.goals.report().find((goal) => goal.id === 'test.rival')).toMatchObject({ why: 'taken by an urgent goal' })
		// done: its score gone, the units are back in the pool, and the rival takes them again
		scores.fire = 0
		run(world, 1)
		expect(fire.stops).toEqual(['done'])
		expect(brain.goals.held('test.rival')?.units).toHaveLength(4)
		// the cooldown over, the held goal is in the running again (and beaten by the rival's lead within its commitment: 0.7 vs 0.6)
		run(world, 5)
		expect(brain.goals.report().find((goal) => goal.id === 'test.held')?.why).toBe('nothing to claim')
		// the picker's minimum
		world.computers.unseat(ENEMY)
		const brainB = seat(world, [], { min: 0.65 })
		brainB.goals.add(scripted('test.under', () => 0.6).def)
		run(world, 1)
		expect(brainB.goals.best).toBeUndefined()
		expect(brainB.goals.scores['test.under']).toBe(0.6)
	})

	it('can have their units taken by a rule, and are told; the dead are dropped; what is held goes through a save', async () => {
		const world = await testWorld(fixtureGame(), { size: 48 })
		const ids = row(world, ENEMY, 4, { x: 20, z: 20 })
		const held = scripted('test.held', () => 0.6, { claims: { units: allFighters }, commitment: 100 })
		const brain = seat(world, [held.def])
		run(world, 1)
		// some taken: it goes on with the rest; all taken: told
		expect(brain.goals.take([ids[0], 99999])).toEqual([ids[0]])
		expect(brain.goals.held('test.held')?.units).toEqual(ids.slice(1))
		expect(brain.goals.holder(ids[0])).toBeUndefined()
		run(world, 1)
		expect(held.runs.at(-1)?.units.length).toBe(3)
		expect(brain.goals.take(ids.slice(1), 'told')).toEqual(ids.slice(1))
		expect(held.stops).toEqual(['told'])
		expect(brain.goals.release('test.held')).toBe(false)
		// picked again with the pool; one that dies is dropped from the hold
		run(world, 1)
		expect(brain.goals.held('test.held')?.units).toEqual(ids)
		world.kill(world.get(ids[1])!)
		run(world, 1)
		expect(brain.goals.held('test.held')?.units).toEqual([ids[0], ids[2], ids[3]])
		// through a save: the same hold, the same commitment
		const memory = brain.save()
		expect(memory.areas!.goals).toMatchObject({
			v: 1,
			holds: { 'test.held': { units: [ids[0], ids[2], ids[3]], since: brain.tick - world.tickRate } },
			cooldowns: {}
		})
		const again = (
			world.computers.seat(PLAYER, {
				brain: defineBrain({ id: 'test.again', modules: [goals([scripted('test.held', () => 0.6).def])] })
			}) as ComputerSystem<Brain>
		).computer
		again.restore(memory)
		expect(again.goals.held('test.held')).toEqual(memory.areas!.goals!.holds['test.held'])
		// all dead: done
		for (const id of [ids[0], ids[2], ids[3]]) world.kill(world.get(id)!)
		run(world, 1)
		expect(held.stops).toEqual(['told', 'done'])
	})

	it('hold money against the purse, and are added or removed while the game runs', async () => {
		const world = await testWorld(fixtureGame(), { size: 48 })
		row(world, ENEMY, 2, { x: 20, z: 20 })
		const saver = scripted('test.saver', () => 0.5, { claims: { money: 150 } })
		const brain = seat(world, [saver.def])
		run(world, 1)
		expect(brain.goals.reserved()).toEqual({ gold: 150 })
		expect(saver.runs[0].money).toEqual({ gold: 150 })
		const other = scripted('test.other', () => 0.4, { claims: { money: () => ({ lumber: 20 }) } })
		brain.goals.add(other.def)
		run(world, 1)
		expect(brain.goals.reserved()).toEqual({ gold: 150, lumber: 20 })
		expect(brain.goals.remove('test.saver')).toBe(true)
		expect(saver.stops).toEqual(['removed'])
		expect(brain.goals.reserved()).toEqual({ lumber: 20 })
		expect(brain.goals.remove('test.saver')).toBe(false)
		expect(() => brain.goals.add(other.def)).toThrow(/two goals called "test.other"/)
		// a cache is good for one think
		let computed = 0
		const once = () => brain.cache('test.once', () => ++computed)
		expect([once(), once()]).toEqual([1, 1])
		run(world, 1)
		expect(once()).toBe(2)
	})
})

describe('the melee player’s goals', () => {
	/** A base of the computer's at home, a wave of six, and the player's hall far away, attacked soon */
	async function wave() {
		const world = await testWorld(fixtureGame(), { size: 96 })
		world.spawn('hall', ENEMY, { x: 70, z: 70 })
		world.spawn('mine', NEUTRAL, { x: 82, z: 70 })
		world.player(ENEMY).resources.gold = 0
		const attackers = row(world, ENEMY, 6, { x: 60, z: 80 })
		const hall = world.spawn('hall', PLAYER, { x: 20, z: 20 })
		const system = world.computers.seat(ENEMY, {
			enemyBases: [{ x: 20, z: 20 }],
			settings: { army: { firstAttack: 5, waveSize: 6, attackEvery: 1000 } },
			brain: meleeBrain
		})
		run(world, 8)
		expect(meleeArmyOf(system.computer).save().attacks).toBe(1)
		expect(system.computer.goals.held('attack')?.units).toEqual(attackers)
		return { world, system, attackers, hall }
	}

	const raiders = (world: World, count: number) => {
		const ids = row(world, PLAYER, count, { x: 74, z: 62 })
		world.issue({ type: 'order', player: PLAYER, entities: ids, order: { type: 'hold' } })
		return ids
	}

	it('meet a raid at home with the fighters at home while the wave keeps attacking', async () => {
		const { world, system, attackers, hall } = await wave()
		const guards = row(world, ENEMY, 3, { x: 72, z: 76 })
		const raid = raiders(world, 2)
		run(world, 1.5)
		const { goals } = system.computer
		// the defence claims the guards, as many as answer the raid, and the wave holds on to its six
		expect(goals.held('defend')?.units).toEqual(guards)
		expect(goals.held('attack')?.units).toEqual(attackers)
		expect(goals.report().find((goal) => goal.id === 'defend')).toMatchObject({ picked: true, urgent: false })
		run(world, 40, () => raid.every((id) => !world.get(id)?.alive) && hall.health < hall.def.stats.health)
		expect(raid.every((id) => !world.get(id)?.alive)).toBe(true)
		expect(hall.health).toBeLessThan(hall.def.stats.health)
		expect(goals.held('attack')?.units).toEqual(attackers)
		// the raid dead, the defence is done at the next think and the guards are free again: a guard that fled the fight
		// about to die (the micro's, C2) once it has stood safe a while
		run(world, 1.5)
		expect(goals.held('defend')).toBeUndefined()
		run(world, 12, () => goals.pool().fighters().length >= 3)
		expect(goals.pool().fighters().length).toBeGreaterThanOrEqual(3)
	})

	it('do not call the wave back for a lone scout at home: the attack is committed', async () => {
		const { world, system, attackers, hall } = await wave()
		const [scout] = raiders(world, 1)
		run(world, 1.5)
		const { goals } = system.computer
		expect(goals.held('attack')?.units).toEqual(attackers)
		expect(goals.held('defend')).toBeUndefined()
		expect(goals.report().find((goal) => goal.id === 'defend')).toMatchObject({ picked: false, why: 'nothing to claim' })
		run(world, 40, () => hall.health < hall.def.stats.health)
		expect(hall.health).toBeLessThan(hall.def.stats.health)
		expect(world.get(scout)?.alive).toBe(true)
		expect(goals.held('attack')?.units).toEqual(attackers)
	})

	it('call the wave back for a raid stronger than it: the defence is urgent', async () => {
		const { world, system, attackers } = await wave()
		const raid = raiders(world, 8)
		run(world, 1.5)
		const { goals } = system.computer
		expect(goals.report().find((goal) => goal.id === 'defend')).toMatchObject({ picked: true, urgent: true })
		expect(goals.held('defend')?.units).toEqual(attackers)
		expect(goals.held('attack')).toBeUndefined()
		expect(goals.report().find((goal) => goal.id === 'attack')?.why).toBe('taken by an urgent goal')
		run(world, 3)
		// on their way home to the raid
		const middle = attackers.map((id) => world.get(id)!.pos)
		expect(middle.every((at) => dist(at, { x: 74, z: 62 }) < dist({ x: 60, z: 80 }, { x: 74, z: 62 }) + 1)).toBe(true)
		expect(raid.some((id) => world.get(id)?.alive)).toBe(true)
	})

	/** A base of the computer's far from the player's hall, its wave of six at home, the clock far off; their army seen by a lookout, far from their hall */
	async function awayWorld(army?: MeleeArmyOptions) {
		const world = await testWorld(fixtureGame(), { size: 160 })
		world.spawn('hall', ENEMY, { x: 130, z: 130 })
		world.spawn('mine', NEUTRAL, { x: 142, z: 130 })
		world.player(ENEMY).resources.gold = 0
		const attackers = row(world, ENEMY, 6, { x: 120, z: 140 })
		const hall = world.spawn('hall', PLAYER, { x: 20, z: 20 })
		const lookout = row(world, ENEMY, 1, { x: 80, z: 80 })
		const theirs = row(world, PLAYER, 4, { x: 72, z: 80 })
		world.issue({ type: 'order', player: PLAYER, entities: theirs, order: { type: 'hold' } })
		world.issue({ type: 'order', player: ENEMY, entities: lookout, order: { type: 'hold' } })
		const system = world.computers.seat(ENEMY, {
			enemyBases: [{ x: 20, z: 20 }],
			settings: { army: { firstAttack: 1000, waveSize: 6, attackEvery: 1000, ...army } },
			brain: meleeBrain
		})
		return { world, system, attackers, hall }
	}

	it('strike while their army is away: the wave goes before its time when their army was seen far from what it goes for (FJ1)', async () => {
		const { world, system, attackers } = await awayWorld()
		run(world, 12, () => meleeArmyOf(system.computer).save().attacks >= 1)
		expect(meleeArmyOf(system.computer).save().attacks).toBe(1)
		const held = system.computer.goals.held('attack')?.units ?? []
		for (const id of attackers) expect(held).toContain(id)
		expect(system.computer.decisions.list().some((decision) => decision.line.includes('their army away'))).toBe(true)
		world.dispose()
	})

	it('wait for the clock without strikes, or while their army was seen near what the wave goes for', async () => {
		const off = await awayWorld({ strike: false })
		run(off.world, 12)
		expect(meleeArmyOf(off.system.computer).save().attacks).toBe(0)
		off.world.dispose()
		// their army seen by the lookout and at their hall: no strike
		const near = await awayWorld()
		row(near.world, PLAYER, 3, { x: 24, z: 20 })
		near.world.spawn('soldier', ENEMY, { x: 30, z: 20 })
		run(near.world, 12)
		expect(meleeArmyOf(near.system.computer).save().attacks).toBe(0)
		near.world.dispose()
	})

	it('take a game’s goal with claims beside the engine’s, on the melee brain (`with`)', async () => {
		const world = await testWorld(fixtureGame(), { size: 96 })
		world.spawn('hall', ENEMY, { x: 70, z: 70 })
		world.player(ENEMY).resources.gold = 0
		const fighters = row(world, ENEMY, 6, { x: 60, z: 80 })
		world.spawn('hall', PLAYER, { x: 20, z: 20 })
		const sent: number[][] = []
		const raid = defineGoal({
			id: 'test.raid',
			weight: 0.9,
			considerations: [consider('fighters', (ai) => ai.view.mine.fighters().length, curve.step(2))],
			claims: { units: (_ai, available) => available.fighters().items.slice(0, 2) },
			commitment: 60,
			run: (ai, claimed) => {
				if (!claimed.first) return
				sent.push(claimed.units.map((unit) => unit.id))
				ai.send({ type: 'attack', entities: claimed.units.map((unit) => unit.id), point: { x: 20, z: 20 } })
			}
		})
		const brain = meleeBrain.with({ goals: [raid], modules: [{ id: 'extra', think: () => undefined }] })
		expect(brain.id).toBe('core.melee')
		expect(brain.goals).toEqual([raid])
		const system = world.computers.seat(ENEMY, {
			enemyBases: [{ x: 20, z: 20 }],
			settings: { army: { firstAttack: 5, waveSize: 4, attackEvery: 1000 } },
			brain
		}) as ComputerSystem<Brain>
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
			'micro',
			'extra'
		])
		run(world, 8)
		const { goals } = system.computer
		expect(sent).toEqual([fighters.slice(0, 2)])
		expect(goals.held('test.raid')?.units).toEqual(fighters.slice(0, 2))
		expect(goals.held('attack')?.units).toEqual(fighters.slice(2))
		expect(goals.scores).toMatchObject({ 'test.raid': 0.9, attack: 0.8 })
		expect(goals.report().map((goal) => goal.id)).toEqual([
			'test.raid',
			'defend',
			'help',
			'pinged',
			'attack',
			'creep',
			'raid',
			'harass',
			'expand',
			'scout'
		])
		// a save keeps what is held with the brain's memory
		expect(system.computer.save().areas!.goals?.holds).toMatchObject({
			'test.raid': { units: fighters.slice(0, 2) },
			attack: { units: fighters.slice(2) }
		})
	})

	it('play the same game twice, and on from a save, two computers at it with a goal of the game’s', async () => {
		const raid = defineGoal({
			id: 'test.raid',
			weight: 0.7,
			considerations: [consider('idle fighters', (ai) => ai.goals.pool().fighters().idle().length, curve.step(2))],
			claims: { units: (_ai, available) => available.fighters().idle().items.slice(0, 2) },
			commitment: 20,
			run: (ai, claimed) => {
				if (!claimed.first) return
				const target = ai.options.enemyBases![0]
				ai.send({ type: 'attack', entities: claimed.units.map((unit) => unit.id), point: target })
			}
		})
		const brain = meleeBrain.with({ id: 'test.raiding', goals: [raid] })
		// the game lists the brain, so that the save finds it again: the same game makes both worlds (the rules' hash is in a save)
		const game = { ...fixtureGame(), brains: [brain] }
		const make = async () => {
			const world = await createWorld({
				terrain: flatTerrain(64),
				rules: game,
				seed: 7,
				players: [
					{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
					{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
					{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
				]
			})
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
			world.computers.seat(PLAYER, { enemyBases: [{ x: 50, z: 50 }], settings: { army: { firstAttack: 5, waveSize: 2 } }, brain })
			world.computers.seat(ENEMY, { enemyBases: [{ x: 14, z: 14 }], settings: { army: { firstAttack: 5, waveSize: 2 } }, brain })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 600, from: 150, rules: game })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
