/**
 * The order a brain's modules run in (design review B5): by phase (`AiModule.phase`: hear, sense, plan, decide, act,
 * fight), then as listed, `before` and `after` for what one phase needs within itself. The kit's brains run as they did
 * when each module named its neighbours
 */
import { describe, expect, it } from 'vitest'
import { type ComputerSystem } from '@v12-engine/engine'
import {
	type AiModule,
	type Brain,
	type BrainDef,
	defineBrain,
	goals,
	holdPosition,
	lanesBrain,
	meleeBrain,
	missionBrain,
	squads
} from '@v12-engine/engine/ai'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const ENEMY = 2

async function orderOf(brain: BrainDef): Promise<string[]> {
	const world = await testWorld({ ...fixtureGame(), brains: [brain] }, { size: 48 })
	return (world.computers.seat(ENEMY, { brain, enemyBases: [] }) as ComputerSystem<Brain>).computer.modules.map((module) => module.id)
}

describe('the order of a brain’s modules', () => {
	it('is the kit’s brains’ as it was', async () => {
		expect(await orderOf(meleeBrain)).toEqual([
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
			'micro'
		])
		expect(await orderOf(lanesBrain)).toEqual(['rules', 'words', 'team', 'lanes', 'goals', 'squads', 'micro'])
		expect(await orderOf(missionBrain({ id: 'test.mission', modules: [holdPosition({ x: 10, z: 10 }, { id: 'camp' })] }))).toEqual([
			'rules',
			'words',
			'camp',
			'goals',
			'squads',
			'micro'
		])
	})

	it('puts a module of the game’s own where it is listed, or by its phase', async () => {
		const own = (id: string, phase?: AiModule['phase']): AiModule => ({ id, ...(phase && { phase }), think: () => undefined })
		// listed first, with no phase: as listed; with a phase: in it
		expect(await orderOf(defineBrain({ id: 'test.listed', modules: [own('first'), goals(), squads()] }))).toEqual(['first', 'goals', 'squads'])
		expect(await orderOf(defineBrain({ id: 'test.phased', modules: [own('late', 'fight'), goals(), squads()] }))).toEqual(['goals', 'squads', 'late'])
		// a module of the game's at the end of the melee brain, ahead of its picker by its phase
		const ids = await orderOf(meleeBrain.with({ id: 'test.more', modules: [own('mygame.diplomacy', 'decide')] }))
		expect(ids.indexOf('mygame.diplomacy')).toBeLessThan(ids.indexOf('goals'))
		expect(ids.indexOf('mygame.diplomacy')).toBeGreaterThan(ids.indexOf('melee.production'))
	})
})
