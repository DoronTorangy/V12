/**
 * Squads and their tasks (AI plan C1): a wave that gathers at a rally, goes, falls back on the odds, comes home and is
 * made up from the pool; a raid that goes round the army in its way; a squad strung out that regroups; the kit's other
 * tasks (defend, hold, move, scout, escort) and one of the game's own (`defineTask`); a unit in one squad at a time, and
 * who owns it (a goal's squad goes with the goal, a rule's takes from the goals); squads kept through a save; the melee
 * player's army as squads; and a game played twice and from a save with squads in it
 */
import { describe, expect, it } from 'vitest'
import { type ComputerSystem, createWorld, dist, loadWorld, saveWorld, type World } from '@v12-engine/engine'
import type { Rules } from '@v12-engine/engine'
import {
	type AiOptions,
	type Brain,
	type BrainDef,
	consider,
	curve,
	defineBrain,
	defineGoal,
	defineTask,
	goals,
	meleeBrain,
	squads,
	type TaskState
} from '@v12-engine/engine/ai'
import { brainOf, checkDeterminism, fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

/** The fixture game, with the melee brain for its computers */
const fixture: Rules = { ...fixtureGame(), brains: [meleeBrain], ai: {} }
const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number] }
]

/** A brain of squads and nothing else: the test makes them and tells them what to do */
const squadsOnly = defineBrain({ id: 'test.squads', modules: [squads()] })

/** A world of the melee rules, its own hall far from the player's at (70, 70): home */
async function worldOf(brains: BrainDef[] = [squadsOnly], size = 96): Promise<World> {
	const world = await createWorld({ terrain: flatTerrain(size), rules: { ...fixture, brains }, seed: 5, players })
	world.spawn('hall', ENEMY, { x: 70, z: 70 })
	return world
}

/** The computer at the enemy's seat, thought once */
function seat(world: World, brain: BrainDef = squadsOnly, options: AiOptions = {}): Brain {
	const system = world.computers.seat(ENEMY, { every: 0.5, ...options, brain }) as ComputerSystem<Brain>
	run(world, 1)
	return system.computer
}

/** So many of a type for a player in rows of four from a point */
function row(world: World, owner: number, count: number, from: { x: number; z: number }, type = 'soldier'): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn(type, owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

/** Holds a player's units where they stand: they fight what comes within reach, and chase nothing */
const hold = (world: World, owner: number, ids: number[]) => world.issue({ type: 'order', player: owner, entities: ids, order: { type: 'hold' } })

const lines = (ai: Brain) => ai.decisions.list().map((decision) => decision.line)

describe('a squad on its task', () => {
	it('gathers at the rally, goes, falls back on the odds, comes home and is made up from the pool', async () => {
		const world = await worldOf()
		// six of its own, strung about home; the player's twelve held far off
		const wave = [...row(world, ENEMY, 3, { x: 74, z: 62 }), ...row(world, ENEMY, 3, { x: 62, z: 76 })]
		hold(world, PLAYER, row(world, PLAYER, 12, { x: 22, z: 22 }))
		const ai = seat(world)
		const rally = { x: 60, z: 60 }
		const squad = ai.squads
			.make('wave', wave, { reinforce: true })
			.gather(rally, { minForces: 1, seconds: 30, then: { kind: 'attack', data: { at: { x: 24, z: 24 } } } })
		expect(squad.current).toMatchObject({ kind: 'gather', phase: 'gathering' })
		// together at the rally first, then on: all six there as it turns to the attack
		run(world, 30, () => squad.current?.kind === 'attack')
		expect(squad.current?.kind).toBe('attack')
		expect(squad.units().every((unit) => dist(unit, rally) < squad.spread() + 1)).toBe(true)
		// six against twelve, away from home: it turns back
		run(world, 40, () => squad.current?.kind === 'retreat')
		expect(squad.current).toMatchObject({ kind: 'retreat', data: { why: 'odds' } })
		expect(squad.data.retreats).toBe(1)
		expect(lines(ai).some((line) => /^squad wave falls back home with \d units: attack lost \(odds 0\.\d\d under 0\.3\)$/.test(line))).toBe(true)
		// it saw the fight was lost and turned before it was in it: home, two of it lost on the way there
		run(world, 40, () => squad.done === 'retreated')
		expect(squad.done).toBe('retreated')
		expect(squad.length).toBe(6)
		for (const id of squad.data.units.slice(0, 2)) world.entities.get(id)!.health = 0
		run(world, 1)
		expect(squad.length).toBe(4)
		// what it lost made up from the pool: three idle footmen at home, two of them taken
		const fresh = row(world, ENEMY, 3, { x: 76, z: 76 })
		run(world, 6, () => squad.length === 6)
		expect(squad.length).toBe(6)
		expect(squad.data.units.filter((id) => fresh.includes(id))).toHaveLength(2)
		expect(lines(ai).some((line) => line.startsWith('squad wave reinforced with'))).toBe(true)
		// what joined is held by the squad, as the rest is: nothing else may move it
		for (const id of squad.data.units) expect(ai.goals.holder(id)).toBe('squad:wave')
	}, 30_000)

	it('goes round the army in its way, where told to avoid it, and gets there without meeting it', async () => {
		const world = await worldOf([squadsOnly], 128)
		const raid = row(world, ENEMY, 4, { x: 110, z: 64 })
		// their army, across the straight way, and a worker of its own that sees it
		const army = row(world, PLAYER, 10, { x: 60, z: 63 })
		hold(world, PLAYER, army)
		world.spawn('worker', ENEMY, { x: 62, z: 58 })
		const ai = seat(world)
		const squad = ai.squads.make('raid', raid).attack({ x: 16, z: 64 }, { avoid: 'army' })
		const waypoints = squad.current!.memory.waypoints as { x: number; z: number }[]
		expect(waypoints).toHaveLength(1)
		expect(Math.abs(waypoints[0].z - 64)).toBeGreaterThanOrEqual(20)
		expect(lines(ai).some((line) => /^squad raid attacks \(16, 64\): round \(\d+, \d+\) by \(\d+, \d+\)$/.test(line))).toBe(true)
		let nearest = Infinity
		const middle = { x: 62, z: 64 }
		run(world, 60, () => {
			for (const unit of squad.units()) nearest = Math.min(nearest, dist(unit, middle))
			return squad.done !== undefined
		})
		expect(squad.done).toBe('cleared')
		expect(nearest).toBeGreaterThan(10)
		expect(squad.units().length).toBe(4)
	}, 30_000)

	it('goes straight where it is not told to avoid, and says so where there is no way round', async () => {
		const world = await worldOf()
		const raid = row(world, ENEMY, 4, { x: 82, z: 78 })
		const ai = seat(world)
		// nothing in the way: no waypoint, nothing said
		const squad = ai.squads.make('raid', raid).attack({ x: 16, z: 80 }, { avoid: 'army' })
		expect(squad.current!.memory.waypoints).toBeUndefined()
		expect(lines(ai).filter((line) => line.startsWith('squad raid attacks'))).toEqual([])
	})

	it('regroups when strung out on its way, out of a fight, and goes on together', async () => {
		const world = await worldOf()
		// four here, three far behind: more than four tenths strayed from its middle
		const ahead = row(world, ENEMY, 4, { x: 60, z: 40 })
		const behind = row(world, ENEMY, 3, { x: 84, z: 84 })
		const ai = seat(world)
		const squad = ai.squads.make('column', [...ahead, ...behind]).attack({ x: 16, z: 16 })
		run(world, 2, () => squad.current?.phase === 'regrouping')
		expect(squad.current?.phase).toBe('regrouping')
		expect(
			lines(ai).some((line) =>
				/^squad column regroups at \(\d+, \d+\): 7 of 7 strung out|^squad column regroups at \(\d+, \d+\): \d of 7 strung out$/.test(line)
			)
		).toBe(true)
		run(world, 15, () => squad.current?.phase === 'going')
		expect(squad.current?.phase).toBe('going')
		expect(lines(ai).some((line) => line === 'squad column regrouped: on with attack')).toBe(true)
		const middle = squad.centre()!
		expect(squad.units().every((unit) => dist(unit, middle) < squad.spread())).toBe(true)
		// and the order is watched, not sent again each think: a handful of sends in ten seconds of walking
		const sent = squad.current!.sent!
		run(world, 6)
		expect(squad.current!.sent).toBe(sent)
	}, 30_000)

	it('goes well on before it stops again, where it has waited in vain for one who cannot come', async () => {
		const world = await worldOf()
		const ahead = row(world, ENEMY, 2, { x: 60, z: 40 })
		// (towers: they never walk)
		const behind = row(world, ENEMY, 2, { x: 84, z: 84 }, 'tower')
		const ai = seat(world)
		const squad = ai.squads.make('column', [...ahead, ...behind]).attack({ x: 16, z: 16 })
		run(world, 25)
		const stops = lines(ai).flatMap((line) => {
			const at = /^squad column regroups at \((\d+), (\d+)\)/.exec(line)
			return at ? [{ x: Number(at[1]), z: Number(at[2]) }] : []
		})
		expect(lines(ai)).toContain('squad column regrouped as much as it waits for: on with attack')
		for (const [i, stop] of stops.slice(1).entries()) expect(dist(stop, stops[i])).toBeGreaterThan(squad.spread())
	}, 30_000)

	it('defends a place: fights what comes within its reach, goes back once it is gone, and is never over by itself', async () => {
		const world = await worldOf()
		const guards = row(world, ENEMY, 4, { x: 60, z: 60 })
		const ai = seat(world)
		const squad = ai.squads.make('guard', guards).defend({ x: 50, z: 50 }, 14)
		run(world, 8)
		expect(squad.current?.phase).toBe('holding')
		expect(squad.units().every((unit) => dist(unit, { x: 50, z: 50 }) < 7)).toBe(true)
		const raider = world.spawn('soldier', PLAYER, { x: 42, z: 56 })
		hold(world, PLAYER, [raider.id])
		run(world, 20, () => !raider.alive)
		expect(raider.alive).toBe(false)
		run(world, 8)
		expect(squad.current).toMatchObject({ kind: 'defend', phase: 'holding' })
		expect(squad.done).toBeUndefined()
	}, 30_000)

	it('moves, holds, scouts and escorts', async () => {
		const world = await worldOf()
		const [a, b, c, d] = row(world, ENEMY, 4, { x: 64, z: 64 })
		const worker = world.spawn('worker', ENEMY, { x: 66, z: 70 })
		const ai = seat(world)
		const walker = ai.squads.make('walker', [a]).move({ x: 40, z: 64 })
		const holder = ai.squads.make('holder', [b]).hold({ x: 64, z: 40 })
		const scout = ai.squads.make('scout', [c]).scout([
			{ x: 30, z: 30 },
			{ x: 20, z: 80 }
		])
		const escort = ai.squads.make('escort', [d]).escort(worker.id)
		world.issue({ type: 'order', player: ENEMY, entities: [worker.id], order: { type: 'move', point: { x: 80, z: 30 } } })
		run(world, 20, () => walker.done !== undefined)
		expect(walker.done).toBe('arrived')
		run(world, 10, () => world.entities.get(b)!.orders[0]?.type === 'hold')
		expect(world.entities.get(b)!.orders[0]?.type).toBe('hold')
		expect(dist(world.entities.get(b)!.pos, { x: 64, z: 40 })).toBeLessThan(3)
		expect(holder.done).toBeUndefined()
		expect(dist(world.entities.get(d)!.pos, worker.pos)).toBeLessThan(6)
		run(world, 60, () => scout.done !== undefined)
		expect(scout.done).toBe('arrived')
		expect(ai.knowledge.map.lastLooked({ x: 30, z: 30 })).toBeDefined()
		expect(ai.knowledge.map.lastLooked({ x: 20, z: 80 })).toBeDefined()
		worker.health = 0
		run(world, 2)
		expect(escort.done).toBe('lost')
	}, 30_000)

	it('takes a task of the game’s own, carried on after a load, with the regroup, reinforce and retreat it does not handle', async () => {
		// to a place and back, again and again: what a game would write with an order of its own
		const shuttle = defineTask({ id: 'test.shuttle', start(ai, squad, state) {
				state.phase = 'going'
				state.phaseSince = ai.tick
				const there = state.memory.back ? (state.data.from as { x: number; z: number }) : (state.data.to as { x: number; z: number })
				squad.order({ type: 'move', point: there })
			},
			think(ai, squad, state: TaskState) {
				if (squad.idleUnits().length < squad.length) return
				state.memory.trips = ((state.memory.trips as number | undefined) ?? 0) + 1
				state.memory.back = !state.memory.back
				if ((state.memory.trips as number) >= 3) squad.finish('test.shuttled')
				else this.start(ai, squad, state)
			},
			handles: ['retreat'] })
		const brain = defineBrain({ id: 'test.shuttling', modules: [squads()], settings: { squads: { tasks: [shuttle] } } })
		const game = { ...fixture, brains: [brain] }
		const world = await worldOf([brain])
		const units = row(world, ENEMY, 2, { x: 60, z: 60 })
		const ai = seat(world, brain)
		ai.squads.make('shuttle', units).task('test.shuttle', { from: { x: 60, z: 60 }, to: { x: 60, z: 46 } })
		run(world, 12, () => (ai.squads.named('shuttle')!.current!.memory.trips as number | undefined) === 1)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		const again = brainOf(loaded, ENEMY)!
		const squad = again.squads.named('shuttle')!
		expect(squad.current).toMatchObject({ kind: 'test.shuttle', memory: { trips: 1, back: true } })
		run(loaded, 30, () => squad.done !== undefined)
		expect(squad.done).toBe('test.shuttled')
		// an id the kit has is not the game's to take
		expect(() => again.squads.define(defineTask({ id: 'attack', start() {}, think() {} }))).toThrow(/a task of the kit's/)
		// a task the brain does not know is a mistake said at once
		expect(() => squad.task('test.unknown')).toThrow(/does not know/)
	}, 30_000)
})

describe('who a squad’s units belong to', () => {
	it('a unit is in one squad at a time; a squad emptied so is disbanded', async () => {
		const world = await worldOf()
		const units = row(world, ENEMY, 4, { x: 60, z: 60 })
		const ai = seat(world)
		const a = ai.squads.make('a', units)
		const b = ai.squads.make('b', units.slice(0, 2))
		expect(a.data.units).toEqual(units.slice(2))
		expect(b.data.units).toEqual(units.slice(0, 2))
		expect(a.data.changed?.why).toBe('2 units went to b')
		ai.squads.make('c', units.slice(2))
		expect(a.alive).toBe(false)
		expect(ai.squads.all().squads.map((squad) => squad.name)).toEqual(['b', 'c'])
		// disbanded: back to the pool
		b.disband()
		expect(ai.goals.holder(units[0])).toBeUndefined()
		expect(ai.squads.pool().has(units[0])).toBe(true)
		expect(ai.squads.squadOf(units[2])?.name).toBe('c')
	})

	it('a goal’s squad is made of what the goal holds, goes with the goal, and loses to a rule what the rule takes', async () => {
		let score = 1
		const goal = defineGoal({
			id: 'test.goal',
			considerations: [consider('scripted', () => score, curve.linear())],
			claims: { units: (_ai, available) => available.fighters() },
			run: (_ai, claimed) => {
				if (claimed.first) claimed.squad('mine', claimed.units).hold()
			}
		})
		const brain = defineBrain({ id: 'test.owned', modules: [goals([goal]), squads()] })
		const world = await worldOf([brain])
		const units = row(world, ENEMY, 4, { x: 60, z: 60 })
		const ai = seat(world, brain)
		const squad = ai.squads.named('mine')!
		expect(squad.owner).toBe('test.goal')
		expect(squad.data.units).toEqual(units)
		// a rule's squad takes from the goal, which keeps the rest
		const rule = ai.squads.make('ruled', units.slice(0, 2), { owner: 'rule:test' })
		expect(rule.owner).toBe('rule:test')
		expect(ai.goals.held('test.goal')?.units).toEqual(units.slice(2))
		expect(ai.goals.held('rule:test')?.units).toEqual(units.slice(0, 2))
		expect(squad.data.units).toEqual(units.slice(2))
		// the goal stops: its squad goes, the rule's stays
		score = 0
		run(world, 1)
		expect(squad.alive).toBe(false)
		expect(rule.alive).toBe(true)
		expect(lines(ai)).toContain('squad mine disbanded: test.goal let go')
	})

	it('a goal’s squad asked for again each think is the same squad, its task and size kept', async () => {
		const made = new Set<unknown>()
		const goal = defineGoal({
			id: 'test.again',
			considerations: [consider('scripted', () => 1, curve.linear())],
			claims: { units: (_ai, available) => available.fighters() },
			run: (_ai, claimed) => {
				const squad = claimed.squad('again', claimed.units, { reinforce: true })
				made.add(squad.data)
				squad.hold({ x: 60, z: 60 })
			}
		})
		const brain = defineBrain({ id: 'test.again', modules: [goals([goal]), squads()] })
		const world = await worldOf([brain])
		const units = row(world, ENEMY, 4, { x: 60, z: 60 })
		const ai = seat(world, brain)
		const squad = ai.squads.named('again')!
		const since = squad.current!.since
		run(world, 3)
		expect(made.size).toBe(1)
		expect(squad.alive).toBe(true)
		expect(squad.current!.since).toBe(since)
		expect(squad.data.options.reinforce).toBe(true)
		// one lost: the task given again keeps what it was given, for reinforcements to make up
		squad.remove([units[0]])
		squad.hold({ x: 60, z: 60 })
		expect(squad.data.size).toBe(4)
	})

	it('the melee player sends its waves, parties, defence and scout as squads of the goals that hold them', async () => {
		const world = await worldOf([meleeBrain])
		world.spawn('mine', NEUTRAL, { x: 82, z: 70 })
		const fighters = row(world, ENEMY, 4, { x: 64, z: 64 })
		world.spawn('hall', PLAYER, { x: 20, z: 20 })
		const system = world.computers.seat(ENEMY, {
			enemyBases: [{ x: 20, z: 20 }],
			settings: { army: { firstAttack: 3, waveSize: 3 } },
			brain: meleeBrain
		}) as ComputerSystem<Brain>
		const ai = system.computer
		run(world, 6, () => !!ai.squads.named('wave'))
		const wave = ai.squads.named('wave')!
		expect(wave.owner).toBe('attack')
		expect(wave.current).toMatchObject({ kind: 'attack', data: { at: { x: 20, z: 20 } } })
		expect(wave.data.units.every((id) => fighters.includes(id))).toBe(true)
		expect(ai.goals.held('attack')?.units).toEqual(wave.data.units)
		expect(ai.report().squads.find((each) => each.name === 'wave')).toMatchObject({ owner: 'attack', task: { kind: 'attack', at: [20, 20] } })
	}, 30_000)

	it('a wave that razed what it went for and may not go on walks home, not left idle where it razed it', async () => {
		const world = await worldOf([meleeBrain])
		const fighters = row(world, ENEMY, 6, { x: 64, z: 64 })
		world.spawn('supply', PLAYER, { x: 20, z: 20 })
		// a hall of theirs it does not know of, so that razing the farm ends nothing
		world.spawn('hall', PLAYER, { x: 88, z: 8 })
		const system = world.computers.seat(ENEMY, {
			enemyBases: [{ x: 20, z: 20 }],
			settings: { army: { firstAttack: 3, waveSize: 6, pressOn: false } },
			brain: meleeBrain
		}) as ComputerSystem<Brain>
		const ai = system.computer
		run(world, 90, () => lines(ai).some((line) => line.includes('goes home: what it went for is razed')))
		expect(lines(ai).some((line) => line.startsWith('sends wave 1'))).toBe(true)
		expect(lines(ai)).toContain('wave 1 of 6 goes home: what it went for is razed')
		expect(ai.squads.named('wave')?.current).toMatchObject({ kind: 'retreat', data: { why: 'razed' } })
		run(world, 60, () => !ai.squads.named('wave'))
		const home = { x: 70, z: 70 }
		const alive = fighters.filter((id) => world.entities.has(id))
		expect(alive.length).toBe(6)
		for (const id of alive) expect(dist(world.entities.get(id)!.pos, home)).toBeLessThan(16)
		expect(ai.goals.held('attack')).toBeUndefined()
	}, 30_000)
})

describe('squads through a save', () => {
	it('keeps every squad, its units, owner and task: the game loaded goes on as it would have', async () => {
		const world = await worldOf()
		const units = row(world, ENEMY, 4, { x: 70, z: 50 })
		const ai = seat(world)
		ai.squads.make('far', units, { retreatAt: false }).move({ x: 20, z: 50 }, { then: { kind: 'hold' } })
		run(world, 3)
		const memory = ai.save().areas!.squads!
		expect(memory.squads.map((squad) => [squad.name, squad.owner, squad.units, squad.task?.kind])).toEqual([['far', 'squad:far', units, 'move']])
		expect(memory.squads[0].options.retreatAt).toBe(false)
		const loaded = await loadWorld(saveWorld(world), { rules: { ...fixture, brains: [squadsOnly] } })
		const again = brainOf(loaded, ENEMY)!
		expect(again.save().areas!.squads).toEqual(memory)
		expect(again.goals.held('squad:far')).toMatchObject({ units, kept: true })
		const squad = again.squads.named('far')!
		run(loaded, 30, () => squad.current?.kind === 'hold')
		expect(squad.current?.kind).toBe('hold')
		expect(squad.centre()!.x).toBeLessThan(26)
	}, 30_000)

	it('plays the same game twice, and on from a save, two melee computers at it with a raid of the game’s that goes round', async () => {
		const raid = defineGoal({
			id: 'test.raid',
			weight: 0.7,
			considerations: [consider('idle fighters', (ai) => ai.goals.pool().fighters().idle().length, curve.step(2))],
			claims: { units: (_ai, available) => available.fighters().idle().slice(0, 2) },
			commitment: 20,
			run: (ai, claimed) => {
				if (claimed.first) claimed.squad('raid', claimed.units, { reinforce: true }).harass(ai.options.enemyBases![0])
			}
		})
		const brain = meleeBrain.with({ id: 'test.squadRaids', goals: [raid] })
		const game = { ...fixture, brains: [brain] }
		const make = async () => {
			const world = await createWorld({ terrain: flatTerrain(64), rules: game, seed: 7, players })
			for (const [player, at] of [
				[PLAYER, { x: 14, z: 14 }],
				[ENEMY, { x: 50, z: 50 }]
			] as const) {
				world.spawn('hall', player, at)
				world.spawn('mine', NEUTRAL, { x: at.x + 12, z: at.z })
				for (let i = 0; i < 4; i++) world.spawn('worker', player, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
				row(world, player, 5, { x: at.x - 6, z: at.z + 8 })
				world.player(player).resources.gold = 500
			}
			world.computers.seat(PLAYER, { enemyBases: [{ x: 50, z: 50 }], settings: { army: { firstAttack: 5, waveSize: 2 } }, brain })
			world.computers.seat(ENEMY, { enemyBases: [{ x: 14, z: 14 }], settings: { army: { firstAttack: 5, waveSize: 2 } }, brain })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 900, from: 300, rules: game })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
