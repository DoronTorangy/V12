/**
 * The production plan training towards a composition by type and by tag, on melee: the build plan's and the
 * production plan's other cases are the engine's (`packages/engine/tests/aiPlans.test.ts`, on its fixture game). This
 * one stays here: there a key that names a type and a role at once (the fixture's `soldier`) counts for both
 */
import { unitTrained } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import type { ComputerSystem, World } from '@v12-engine/engine'
import { type Brain, build, defineBrain, type PlansOptions, production } from '@v12-engine/engine/ai'
import { ENEMY, flatTerrain, NEUTRAL, run, testWorld } from './helpers'

async function base(world: World, at = { x: 70, z: 70 }, workers = 5) {
	world.spawn('townhall', ENEMY, at)
	world.spawn('goldmine', NEUTRAL, { x: at.x + 12, z: at.z })
	world.spawn('farm', ENEMY, { x: at.x - 8, z: at.z + 6 })
	world.spawn('farm', ENEMY, { x: at.x - 8, z: at.z + 9 })
	for (let i = 0; i < workers; i++) world.spawn('peasant', ENEMY, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
	world.player(ENEMY).resources.gold = 5000
	world.player(ENEMY).resources.lumber = 5000
}

/** A brain of both plans: what is built, and what is trained and researched */
const producing = (plans: PlansOptions, id = 'test.producing') => defineBrain({ id, modules: [build(), production()], settings: { plans } })

const trainedBy = (world: World, owner: number) => {
	const trained: string[] = []
	world.events.on(unitTrained, ({ unit }) => unit.owner === owner && trained.push(unit.def.id))
	return trained
}

describe('the production plan', () => {
	it('trains towards the composition, by type and by tag, the most urgent first, at every building with room', async () => {
		const world = await testWorld(flatTerrain(96))
		await base(world)
		world.spawn('barracks', ENEMY, { x: 60, z: 62 })
		world.spawn('barracks', ENEMY, { x: 60, z: 68 })
		world.spawn('blacksmith', ENEMY, { x: 76, z: 60 })
		for (let i = 0; i < 4; i++) world.spawn('farm', ENEMY, { x: 80 + i * 3, z: 84 })
		const trained = trainedBy(world, ENEMY)
		const ai = (
			world.computers.seat(ENEMY, {
				every: 1,
				brain: producing({ production: { composition: { footman: 3, ranged: 1 }, supplyAhead: false } })
			}) as ComputerSystem<Brain>
		).computer
		run(world, 120)
		const footmen = trained.filter((id) => id === 'footman').length
		const riflemen = trained.filter((id) => id === 'rifleman').length
		expect(footmen).toBeGreaterThanOrEqual(6)
		expect(riflemen).toBeGreaterThanOrEqual(2)
		// about three to one
		expect(footmen / riflemen).toBeGreaterThan(2)
		expect(footmen / riflemen).toBeLessThan(4.5)
		// the report weighs each type it can train
		const { production: report } = ai.report().plans
		const footman = report.composition.find((each) => each.type === 'footman')!
		const rifleman = report.composition.find((each) => each.type === 'rifleman')!
		expect(footman.target).toBeCloseTo(0.75, 2)
		expect(rifleman.target).toBeCloseTo(0.25, 2)
		expect(footman.counter).toBe(1)
		expect(ai.decisions.list().some((each) => /trains (a footman|\d+ footman): \d+% of the army for 75% wanted/.test(each.line))).toBe(true)
	})
})
