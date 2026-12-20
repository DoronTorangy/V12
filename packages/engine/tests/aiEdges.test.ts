/**
 * The melee brain at the edges (AI plan E3): no base, no workers, no money, no site, nothing in sight, the army all
 * dead, the hero dead and waiting, a build interrupted by its builder's death, a save in the middle of a sliced think.
 * Each one played under `watchComputer`: whatever it does, it breaks none of the invariants (`ai/checks.ts`), and it
 * does the sensible thing. On the fixture game
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type Entity, playerSurrendered, type World } from '@v12-engine/engine'
import { type AiOptions, type MeleeArmyOptions, meleeBrain } from '@v12-engine/engine/ai'
import { brainOf, checkComputerSave, fixtureGame, flatTerrain, run, thinkOnce, watchComputer } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
/** The fixture game, the melee brain its computer */
const game = { ...fixtureGame(), brains: [meleeBrain] }

const players = (gold = 1000, lumber = 1000) => [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number], resources: { gold: 1000, lumber: 1000 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number], resources: { gold, lumber } }
]

const worldOf = (options: { size?: number; gold?: number; lumber?: number; seed?: number } = {}) =>
	createWorld({ terrain: flatTerrain(options.size ?? 96), rules: game, seed: options.seed ?? 4, players: players(options.gold, options.lumber) })

/** A town of the enemy's: a hall, a mine by it, so many workers */
function town(world: World, workers = 5, at = { x: 70, z: 70 }): Entity {
	const hall = world.spawn('hall', ENEMY, at)
	world.spawn('mine', NEUTRAL, { x: at.x + 12, z: at.z })
	for (let i = 0; i < workers; i++) world.spawn('worker', ENEMY, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
	return hall
}

const count = (world: World, type: string, owner = ENEMY) =>
	[...world.entities.values()].filter((each) => each.alive && each.owner === owner && each.def.id === type).length

/** The melee brain at the enemy's seat, watched: what it broke is said at the end of the test */
function seat(world: World, options: AiOptions = {}) {
	world.computers.seat(ENEMY, {
		enemyBases: [{ x: 20, z: 20 }],
		...options,
		settings: { ...options.settings, army: { firstAttack: 10_000, ...options.settings?.army } },
		brain: meleeBrain
	})
	return watchComputer(world, ENEMY)
}

describe('the melee brain at the edges', () => {
	it('with no base: its soldiers alone, it builds nothing and breaks nothing', async () => {
		const world = await worldOf()
		for (let i = 0; i < 3; i++) world.spawn('soldier', ENEMY, { x: 70 + i * 1.3, z: 70 })
		const watch = seat(world)
		run(world, 90)
		watch.assert()
		expect(brainOf(world, ENEMY)!.stats.refused).toBe(0)
		expect(count(world, 'soldier')).toBe(3)
		expect(thinkOnce(world, ENEMY).economy.bases ?? []).toEqual([])
	})

	it('with nothing to come back with: no hall, no worker, its few outmatched; it gives up after half a minute, once (RV92)', async () => {
		const beaten = async (army?: MeleeArmyOptions) => {
			const world = await worldOf()
			world.spawn('supply', ENEMY, { x: 70, z: 70 })
			world.spawn('soldier', ENEMY, { x: 74, z: 64 })
			// their army, in sight of its soldier and out of its reach
			const theirs: number[] = []
			for (let i = 0; i < 8; i++) theirs.push(world.spawn('soldier', PLAYER, { x: 74 + (i % 4) * 1.5, z: 57 - Math.floor(i / 4) * 1.5 }).id)
			world.issue({ type: 'order', player: PLAYER, entities: theirs, order: { type: 'hold' } })
			let gaveUp = -1
			world.events.on(playerSurrendered, ({ player }) => player === ENEMY && (gaveUp = world.tick))
			const watch = seat(world, { settings: { army: { ...army } } })
			run(world, 75)
			watch.assert()
			return { world, gaveUp }
		}
		const { world, gaveUp } = await beaten()
		expect(gaveUp).toBeGreaterThanOrEqual(30 * world.tickRate)
		expect(world.player(ENEMY).defeated).toBe(true)
		expect(
			brainOf(world, ENEMY)!
				.decisions.list()
				.filter((decision) => decision.line.startsWith('gives up'))
		).toHaveLength(1)
		// told to play to the last, or by a condition of the game's that does not hold, or after longer: it plays on
		expect((await beaten({ surrender: false })).gaveUp).toBe(-1)
		expect((await beaten({ surrender: { when: { time: { after: 600 } } } })).gaveUp).toBe(-1)
		expect((await beaten({ surrender: { after: 90 } })).gaveUp).toBe(-1)
		// a hall standing is a game it can come back in
		const world2 = await worldOf()
		town(world2, 0)
		const theirs = Array.from({ length: 8 }, (_, i) => world2.spawn('soldier', PLAYER, { x: 74 + (i % 4) * 1.5, z: 57 }).id)
		world2.issue({ type: 'order', player: PLAYER, entities: theirs, order: { type: 'hold' } })
		const watch = seat(world2)
		run(world2, 45)
		watch.assert()
		expect(world2.player(ENEMY).defeated).toBe(false)
	}, 60_000)

	it('with no workers: a hall and gold, it trains one first', async () => {
		const world = await worldOf()
		town(world, 0)
		const watch = seat(world)
		run(world, 30)
		watch.assert()
		expect(count(world, 'worker')).toBeGreaterThan(0)
	})

	it('with no money: it waits, sends nothing the game refuses, and says what it saves for', async () => {
		const world = await worldOf({ gold: 0, lumber: 500 })
		town(world, 5)
		const watch = seat(world)
		run(world, 2)
		const report = thinkOnce(world, ENEMY)
		watch.assert()
		expect(report.stats.refused).toBe(0)
		expect(report.plans.build.wants.some((want) => /saving|waits|blocked/.test(want.status))).toBe(true)
		// the workers go to the mine: the money comes, and the plan goes on
		run(world, 120)
		watch.assert()
		expect(count(world, 'supply') + count(world, 'barracks')).toBeGreaterThan(0)
	})

	it('with no site: a hall in a corner of a small map, what does not fit waits, its builders are not left walking', async () => {
		const world = await worldOf({ size: 24, gold: 5000, lumber: 5000 })
		town(world, 5, { x: 6, z: 6 })
		// a wood over the rest of the map: room for the hall, its mine and the way between
		for (let x = 1; x < 24; x += 2) for (let z = 13; z < 24; z += 2) world.spawn('tree', NEUTRAL, { x, z })
		const watch = seat(world, { enemyBases: [{ x: 20, z: 20 }] })
		run(world, 240)
		watch.assert()
		const wants = thinkOnce(world, ENEMY).plans.build.wants
		// the standing wants of the ladder wait for room, said as such
		expect(wants.find((want) => want.id === 'melee.altar')).toMatchObject({ status: 'no spot for an altar', have: 0, keep: true })
		// nobody walking to build for ever: what had no spot was given up on. One may be on its way to a spot found just now
		// (a supply): it is there, or turned back, half a minute on
		const walking = () =>
			[...world.entities.values()]
				.filter((each) => each.owner === ENEMY && each.orders[0]?.type === 'build' && !each.orders[0].state.building)
				.map((each) => `${each.id}:${JSON.stringify(each.orders[0].init.target ?? '')}`)
		const before = walking()
		run(world, 30)
		expect(walking().filter((each) => before.includes(each))).toEqual([])
	})

	it('with nothing in sight: no rival known, it builds up and breaks nothing', async () => {
		const world = await worldOf()
		town(world, 5)
		world.computers.seat(ENEMY, { enemyBases: [], settings: { army: { firstAttack: 10_000 } }, brain: meleeBrain })
		const watch = watchComputer(world, ENEMY)
		run(world, 180)
		watch.assert()
		expect(count(world, 'barracks')).toBeGreaterThan(0)
		expect(thinkOnce(world, ENEMY).knowledge?.bases ?? []).toEqual([])
	})

	it('with its army all dead: the goals let go, the squads are gone, nothing is told to the dead', async () => {
		const world = await worldOf()
		town(world, 5)
		const army = [0, 1, 2, 3].map((i) => world.spawn('soldier', ENEMY, { x: 60 + i * 1.3, z: 84 }))
		world.spawn('soldier', PLAYER, { x: 74, z: 62 })
		const watch = seat(world)
		run(world, 3)
		expect(thinkOnce(world, ENEMY).squads.length).toBeGreaterThan(0)
		for (const unit of army) world.kill(unit)
		run(world, 5)
		watch.assert()
		const report = thinkOnce(world, ENEMY)
		expect(report.squads.filter((squad) => squad.units.some((id) => army.some((unit) => unit.id === id)))).toEqual([])
		for (const goal of report.goals) for (const id of goal.held?.ids ?? []) expect(army.some((unit) => unit.id === id)).toBe(false)
	})

	it('with its hero dead: it waits for the money, then brings it back at its altar', async () => {
		const world = await worldOf({ gold: 0, lumber: 0 })
		town(world, 0)
		world.spawn('altar', ENEMY, { x: 80, z: 82 })
		const hero = world.spawn('hero', ENEMY, { x: 74, z: 80 })
		const watch = seat(world, { settings: { heroes: { most: 1 } } })
		run(world, 2)
		world.kill(hero)
		run(world, 20)
		expect(brainOf(world, ENEMY)!.view.me.heroes).toMatchObject([{ id: hero.id, alive: false }])
		expect(hero.alive).toBe(false)
		Object.assign(world.player(ENEMY).resources, { gold: 2000, lumber: 2000 })
		run(world, 90, () => hero.alive)
		watch.assert()
		expect(hero.alive).toBe(true)
	})

	it('with its builder killed on the way: the building is put up all the same, by another', async () => {
		const world = await worldOf()
		town(world, 5)
		const watch = seat(world)
		let builder: Entity | undefined
		run(
			world,
			30,
			() => (builder = [...world.entities.values()].find((each) => each.owner === ENEMY && each.orders[0]?.type === 'build')) !== undefined
		)
		expect(builder).toBeDefined()
		const wanted = builder!.orders[0].init.unitType!
		const before = count(world, wanted)
		world.kill(builder!)
		run(world, 90, () => count(world, wanted) > before)
		watch.assert()
		expect(count(world, wanted)).toBeGreaterThan(before)
	})

	it('saved in the middle of a sliced think: the game loaded decides as the game saved', async () => {
		const make = async () => {
			const world = await worldOf({ seed: 9 })
			town(world, 5)
			world.spawn('hall', PLAYER, { x: 20, z: 20 })
			world.computers.seat(ENEMY, { enemyBases: [{ x: 20, z: 20 }], budget: 2, settings: { army: { firstAttack: 120 } }, brain: meleeBrain })
			return world
		}
		// a tick its think is under way at
		const probe = await make()
		while (!brainOf(probe, ENEMY)!.busy) probe.step()
		probe.step()
		const from = probe.tick
		expect(brainOf(probe, ENEMY)!.busy).toBe(true)
		probe.dispose()
		expect(await checkComputerSave(make, { from, ticks: from + 3600, rules: game })).toBeNull()
	}, 60_000)
})
