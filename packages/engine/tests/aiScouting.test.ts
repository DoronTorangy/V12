/**
 * Scouting (AI plan C3): their starts looked at first, one after the other; then, round after round, their bases, the
 * mines they would expand to and where their army was, each once out of sight a while; an expansion of theirs noticed
 * within a round of it going up; the tech of a flyer that flew by; a flyer sent before a soldier; a game's own places,
 * or none; what it remembers through a save; and a game played twice and from a save by two melee computers
 */
import { type AiOptions, Scouting } from '@v12-engine/engine/ai'
import { describe, expect, it } from 'vitest'
import { type ComputerSystem, createWorld, dist, loadWorld, saveWorld, type World } from '@v12-engine/engine'
import type { Rules } from '@v12-engine/engine'
import { type Brain, defineBrain, goals, meleeBrain, scouting, squads } from '@v12-engine/engine/ai'
import { brainOf, checkDeterminism, fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

/** The fixture game, with the melee brain for its computers */
const fixture: Rules = { ...fixtureGame(), brains: [meleeBrain], ai: {} }
const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number], resources: { gold: 1000, lumber: 1000 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number], resources: { gold: 1000, lumber: 1000 } }
]

/** The fixture with a flyer, trained at a roost: what scouting knows of the air */
const fixtureWithFlyers: Rules = (() => {
	const soldier = fixture.units.find((def) => def.id === 'soldier')!
	const barracks = fixture.units.find((def) => def.id === 'barracks')!
	return {
		...fixture,
		units: [
			...fixture.units,
			{ ...structuredClone(soldier), id: 'flyer', name: 'Flyer', flying: true, abilities: undefined, stats: { ...soldier.stats, moveSpeed: 5 } },
			{ ...structuredClone(barracks), id: 'roost', name: 'Roost', trains: ['flyer'], researches: undefined }
		]
	}
})()

/** A brain that scouts and does nothing else */
const lookers = defineBrain({ id: 'test.scouting', modules: [scouting(), goals(), squads()] })

/** The computer's hall at (100, 100), the player's at (24, 24), each with a mine; a free mine near the player's at (24, 70) */
async function worldOf(size = 128): Promise<World> {
	const world = await createWorld({ terrain: flatTerrain(size), rules: { ...fixtureWithFlyers, brains: [lookers] }, seed: 5, players })
	world.spawn('hall', ENEMY, { x: 100, z: 100 })
	world.spawn('mine', NEUTRAL, { x: 112, z: 100 })
	world.spawn('hall', PLAYER, { x: 24, z: 24 })
	world.spawn('mine', NEUTRAL, { x: 36, z: 24 })
	world.spawn('mine', NEUTRAL, { x: 24, z: 70 })
	return world
}

function seat(world: World, options: AiOptions = {}, brain = lookers): Brain {
	const system = world.computers.seat(ENEMY, { every: 0.5, enemyBases: [{ x: 24, z: 24 }], ...options, brain }) as ComputerSystem<Brain>
	return system.computer
}

const lines = (ai: Brain) => ai.decisions.list().map((decision) => decision.line)

describe('scouting', () => {
	it('looks at their start first, then goes round their base, the mine they would take, and where their army was', async () => {
		const world = await worldOf()
		const soldier = world.spawn('soldier', ENEMY, { x: 96, z: 108 })
		const ai = seat(world, { settings: { scouting: { lookEvery: 40 } } })
		run(world, 16)
		expect(ai.area(Scouting).scout).toBe(soldier.id)
		// their start first, alone in the round; the mines near it that may be theirs wait
		expect(ai.area(Scouting).looks()[0]).toEqual(expect.objectContaining({ at: { x: 24, z: 24 }, kind: 'start', due: true }))
		expect(
			ai
				.area(Scouting)
				.looks()
				.slice(1)
				.every((each) => each.kind === 'expansion')
		).toBe(true)
		expect(lines(ai)).toContain(`sends soldier ${soldier.id} to look at (24, 24)`)
		// their base seen: a base of theirs now, and the mine near it that is nobody's, a likely expansion
		run(world, 120, () => ai.knowledge.enemy.bases().length > 0)
		run(world, 2)
		const looks = ai.area(Scouting).looks()
		expect(looks.map((each) => each.kind)).toEqual(['base', 'expansion'])
		expect(looks[1].at).toEqual({ x: 24, z: 70 })
		expect(ai.report().scouting).toMatchObject({ scout: soldier.id, looks: [{ kind: 'base' }, { kind: 'expansion' }] })
		// round again once a place is out of sight forty seconds
		const rounds = ai.area(Scouting).save().rounds
		run(world, 120, () => ai.area(Scouting).save().rounds > rounds)
		// the places come due one by one, as each was last in sight: the mine they would take among them
		expect(lines(ai).some((line) => line.startsWith(`sends soldier ${soldier.id} to look at`) && line.includes('(24, 70)'))).toBe(true)
	}, 60_000)

	it('notices an expansion within a round of it going up', async () => {
		const world = await worldOf()
		world.spawn('soldier', ENEMY, { x: 96, z: 108 })
		const ai = seat(world, { settings: { scouting: { lookEvery: 40 } } })
		run(world, 120, () => ai.knowledge.enemy.bases().length > 0)
		expect(ai.knowledge.enemy.bases()).toHaveLength(1)
		expect(ai.knowledge.enemy.expansionsSeen()).toEqual([])
		// they put a hall by the free mine
		const up = world.tick
		world.spawn('hall', PLAYER, { x: 24, z: 60 })
		run(world, 90, () => ai.knowledge.enemy.expansionsSeen().length > 0)
		const seen = ai.knowledge.enemy.expansionsSeen()
		expect(seen).toHaveLength(1)
		expect(dist(seen[0].at, { x: 24, z: 60 })).toBeLessThan(2)
		// within its lookEvery and the walk there
		expect((world.tick - up) / world.tickRate).toBeLessThan(40 + 40)
	}, 60_000)

	it('looks again where their army was last seen', async () => {
		const world = await worldOf()
		const ai = seat(world, { settings: { scouting: { from: 1000 } } })
		// a guard of its own sees their army out in the field, then is gone: the place is out of sight, the army remembered there
		const guard = world.spawn('soldier', ENEMY, { x: 60, z: 60 })
		world.issue({ type: 'order', player: ENEMY, entities: [guard.id], order: { type: 'hold' } })
		const army = [0, 1, 2, 3].map((i) => world.spawn('soldier', PLAYER, { x: 56 + i * 1.5, z: 68 }).id)
		world.issue({ type: 'order', player: PLAYER, entities: army, order: { type: 'hold' } })
		run(world, 2)
		guard.health = 0
		run(world, 6)
		const look = ai
			.area(Scouting)
			.looks()
			.find((each) => each.kind === 'army')
		expect(look).toBeDefined()
		expect(dist(look!.at, { x: 58, z: 68 })).toBeLessThan(6)
		expect(look!.due).toBe(false)
	})

	it('knows their flyers and what they need once one flew by', async () => {
		const world = await worldOf()
		const ai = seat(world, { settings: { scouting: { from: 1000 } } })
		run(world, 2)
		expect(ai.knowledge.enemy.techSeen()).toEqual([])
		const flyer = world.spawn('flyer', PLAYER, { x: 60, z: 100 })
		world.issue({ type: 'order', player: PLAYER, entities: [flyer.id], order: { type: 'move', point: { x: 120, z: 100 } } })
		run(world, 10)
		expect(ai.knowledge.enemy.techSeen()).toEqual(expect.arrayContaining(['flyer', 'roost']))
	})

	it('sends a flyer with nothing to do before the fastest on foot; a worker where there is no fighter', async () => {
		const world = await worldOf()
		world.spawn('soldier', ENEMY, { x: 96, z: 108 })
		const flyer = world.spawn('flyer', ENEMY, { x: 104, z: 108 })
		const ai = seat(world)
		run(world, 16)
		expect(ai.area(Scouting).scout).toBe(flyer.id)
		const other = await worldOf()
		const worker = other.spawn('worker', ENEMY, { x: 96, z: 108 })
		const second = seat(other, { settings: { scouting: { flyers: false } } })
		run(other, 16)
		expect(second.area(Scouting).scout).toBe(worker.id)
	})

	it('looks where the game says, or nowhere', async () => {
		const world = await worldOf()
		world.spawn('soldier', ENEMY, { x: 96, z: 108 })
		const places = defineBrain({ id: 'test.places', modules: [scouting({ scout: () => [{ x: 60, z: 60 }] }), goals(), squads()] })
		const ai = seat(world, {}, places)
		run(world, 16)
		expect(ai.area(Scouting).looks()).toEqual([expect.objectContaining({ at: { x: 60, z: 60 }, kind: 'game', due: true })])
		expect(ai.squads.named('scout')?.current?.data.points).toEqual([{ x: 60, z: 60 }])
		const other = await worldOf()
		other.spawn('soldier', ENEMY, { x: 96, z: 108 })
		const none = seat(other, { settings: { scouting: { scout: false } } })
		run(other, 30)
		expect(none.goals.get('scout')).toBeUndefined()
		expect(none.squads.named('scout')).toBeUndefined()
	})

	it('keeps its scout and rounds through a save', async () => {
		const world = await worldOf()
		const soldier = world.spawn('soldier', ENEMY, { x: 96, z: 108 })
		const ai = seat(world)
		run(world, 20)
		const kept = ai.save().areas!.scouting
		// the round it is on too: what it was lost on the way to, should it die (AI1)
		expect(kept).toEqual({ v: 1, scout: soldier.id, rounds: 1, round: expect.any(Array) })
		const loaded = await loadWorld(saveWorld(world), { rules: { ...fixtureWithFlyers, brains: [lookers] } })
		const again = brainOf(loaded, ENEMY)!
		expect(again.save().areas!.scouting).toEqual(kept)
		expect(again.squads.named('scout')?.data.units).toEqual([soldier.id])
	})

	it('plays the same game twice, and on from a save, two melee computers looking at each other', async () => {
		const game = { ...fixture, brains: [meleeBrain] }
		const make = async () => {
			const world = await createWorld({ terrain: flatTerrain(96), rules: game, seed: 9, players })
			for (const [player, at] of [
				[PLAYER, { x: 24, z: 24 }],
				[ENEMY, { x: 70, z: 70 }]
			] as const) {
				world.spawn('hall', player, at)
				world.spawn('mine', NEUTRAL, { x: at.x + 12, z: at.z })
				for (let i = 0; i < 5; i++) world.spawn('worker', player, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
				world.spawn('soldier', player, { x: at.x - 4, z: at.z + 6 })
			}
			world.spawn('mine', NEUTRAL, { x: 24, z: 70 })
			world.computers.seat(ENEMY, {
				enemyBases: [{ x: 24, z: 24 }],
				settings: { army: { firstAttack: 400 }, scouting: { lookEvery: 30 } },
				brain: meleeBrain
			})
			world.computers.seat(PLAYER, {
				enemyBases: [{ x: 70, z: 70 }],
				settings: { army: { firstAttack: 400 }, scouting: { lookEvery: 30 } },
				brain: meleeBrain
			})
			return world
		}
		expect(await checkDeterminism(make, { ticks: 2400, from: 900, rules: game })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
