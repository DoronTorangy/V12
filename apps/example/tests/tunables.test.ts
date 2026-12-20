/**
 * Numbers of a game's rules tuned while it plays (`defineTunable`): read with `world.tunable`, set by a debug command
 * from the editor's play mode, kept with the world and in its save, and their defaults from the game's `tuning.json`
 */
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as engine from '@v12-engine/engine'
import {
	createWorld,
	decodeSave,
	defineTunable,
	encodeSave,
	loadWorld,
	LocalSession,
	saveWorld,
	tunableChanged,
	tuneCommand,
	layTuning
} from '@v12-engine/engine'
import { answer } from '../../../packages/editor/plugin/editorFiles'
import * as looksFile from '../../../packages/client/src/client/looksFile'
import { melee } from '#example/games/melee/index'
import { flatTerrain, PLAYER } from './helpers'

/** A game with numbers to tune: melee, with two of its own */
const waveGapTuning = defineTunable({ id: 'test.betweenWaves', name: 'Seconds between waves', default: 15, min: 2, max: 60, step: 1 })
const firstWaveTuning = defineTunable({ id: 'test.firstWait', name: 'Seconds before the first wave', default: 30, min: 1, max: 120 })
const tuned = { ...melee, tunables: [waveGapTuning, firstWaveTuning] }
const tunedWorld = () =>
	createWorld({
		terrain: flatTerrain(),
		rules: tuned,
		seed: 1,
		players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }]
	})

describe('tunables', () => {
	it('take their defaults from a file, within their bounds', () => {
		const wait = defineTunable({ id: 'test.wait', default: 10, min: 1, max: 20 })
		expect(layTuning([wait], { 'test.wait': 5 })[0].default).toBe(5)
		expect(layTuning([wait], { 'test.wait': 500 })[0].default).toBe(20)
		expect(layTuning([wait], { 'test.wait': 'soon' })[0].default).toBe(10)
	})

	it('are read in the rules, set while the game runs by who may, said, and kept in a save', async () => {
		const world = await tunedWorld()
		expect(world.tunable(waveGapTuning.id)).toBe(waveGapTuning.default)
		const heard: unknown[] = []
		world.events.on(tunableChanged, (event) => heard.push(event))
		const session = new LocalSession(world, PLAYER, { debug: true })
		session.send(tuneCommand.make({ id: waveGapTuning.id, value: 4 }))
		world.step()
		expect(world.tunable(waveGapTuning.id)).toBe(4)
		expect(heard).toEqual([{ id: waveGapTuning.id, value: 4 }])
		// within its bounds
		world.setTunable(waveGapTuning.id, 1000)
		expect(world.tunable(waveGapTuning.id)).toBe(waveGapTuning.max)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: tuned })
		expect(loaded.tunable(waveGapTuning.id)).toBe(waveGapTuning.max)
		expect(loaded.tunable(firstWaveTuning.id)).toBe(firstWaveTuning.default)
		// without the debug tools, nothing changes
		const player = new LocalSession(loaded, PLAYER)
		player.send(tuneCommand.make({ id: waveGapTuning.id, value: 4 }))
		loaded.step()
		expect(loaded.tunable(waveGapTuning.id)).toBe(waveGapTuning.max)
		expect(() => world.tunable('test.nothing')).toThrow()
	})

	it('are kept from the tuning panel in the game folder, numbers only', async () => {
		const root = await mkdtemp(join(tmpdir(), 'vg-tuning-'))
		try {
			await mkdir(join(root, 'src/games/test'), { recursive: true })
			const files = { ...engine, ...looksFile }
			expect((await answer(files, root, 'PUT', 'tuning?game=test', JSON.stringify({ 'test.wait': 12 }))).status).toBe(200)
			await answer(files, root, 'PUT', 'tuning?game=test', JSON.stringify({ 'test.gap': 3 }))
			expect(JSON.parse(await readFile(join(root, 'src/games/test/tuning.json'), 'utf8'))).toEqual({ 'test.gap': 3, 'test.wait': 12 })
			expect((await answer(files, root, 'PUT', 'tuning?game=test', JSON.stringify({ 'test.wait': 'soon' }))).status).toBe(400)
			expect((await answer(files, root, 'PUT', 'tuning?game=test', JSON.stringify([1, 2]))).status).toBe(400)
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})
})
