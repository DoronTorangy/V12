/**
 * Scenarios: a situation set up in the editor for a test to start from, a map made for it or a world saved at the
 * moment that matters, loaded by name with what was named in the editor found by name
 */
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as engine from '@v12-engine/engine'
import { createMap, readScenario, SCENARIO_FORMAT, scenarioOfMap, scenarioOfWorld, scenarioWorld } from '@v12-engine/engine'
import { answer } from '../../../packages/editor/plugin/editorFiles'
import * as looksFile from '../../../packages/client/src/client/looksFile'
import { melee } from '#example/games/melee/index'
import { loadScenario } from './scenarios'
import { run } from './helpers'

describe('a scenario', () => {
	it('of melee, loaded by name, starts where it was saved, and goes on from there', async () => {
		const world = await loadScenario('melee/bla')
		expect(world.registry.game).toBe('melee')
		expect(world.entities.size).toBeGreaterThan(0)
		const tick = world.tick
		run(world, 2)
		expect(world.tick).toBeGreaterThan(tick)
	})

	it('of a map made for a test makes the world a game would, the same every time', async () => {
		const map = createMap({ width: 32, depth: 32, game: 'melee' })
		map.objects.push({ id: 1, type: 'goldmine', owner: 0, x: 16, z: 16, facing: 0, scale: 1 })
		const scenario = readScenario(JSON.parse(JSON.stringify(scenarioOfMap(map, 'test', 'melee'))))
		const a = await scenarioWorld(scenario, melee)
		const b = await scenarioWorld(scenario, melee)
		expect(a.entities.size).toBe(b.entities.size)
		expect(a.entities.size).toBeGreaterThan(0)
		// a world saved, and back
		const saved = readScenario(JSON.parse(JSON.stringify(scenarioOfWorld(a, 'again'))))
		expect(saved.kind).toBe('save')
		expect((await scenarioWorld(saved, melee)).tick).toBe(a.tick)
	})

	it('says what is wrong with it when it no longer loads', async () => {
		const good = scenarioOfMap(createMap({ width: 16, depth: 16 }), 'small', 'melee')
		expect(() => readScenario({ ...good, format: SCENARIO_FORMAT + 1 })).toThrow(/format/)
		expect(() => readScenario({ ...good, name: '' })).toThrow(/name/)
		expect(() => readScenario({ ...good, game: undefined })).toThrow(/game/)
		expect(() => readScenario({ ...good, map: { format: 2, width: 'wide' } })).toThrow()
		expect(() => readScenario({ ...good, kind: 'dream' })).toThrow(/neither/)
		await expect(scenarioWorld(good, { ...melee, id: 'other' })).rejects.toThrow(/melee/)
		await expect(loadScenario('melee/nothing-like-it')).rejects.toThrow(/no scenario/)
	})

	it('is written into the tests by the dev server, from the editor', async () => {
		const root = await mkdtemp(join(tmpdir(), 'vg-scenario-'))
		try {
			await mkdir(join(root, 'src/games/melee'), { recursive: true })
			const files = { ...engine, ...looksFile }
			const scenario = scenarioOfMap(createMap({ width: 16, depth: 16, game: 'melee' }), 'small', 'melee')
			const put = await answer(files, root, 'PUT', 'scenario?game=melee&name=small', JSON.stringify(scenario))
			expect(put.body).toEqual({ file: 'tests/scenarios/melee/small.scenario.json' })
			expect(readScenario(JSON.parse(await readFile(join(root, 'tests/scenarios/melee/small.scenario.json'), 'utf8'))).name).toBe('small')
			expect((await answer(files, root, 'PUT', 'scenario?game=melee&name=../x', JSON.stringify(scenario))).status).toBe(400)
			expect((await answer(files, root, 'PUT', 'scenario?game=melee&name=small', '{"format":1}')).status).toBe(400)
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})
})
