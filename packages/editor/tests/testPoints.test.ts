import { describe, expect, it } from 'vitest'
import { createRegistry, isGroundChanges, loadWorld, LocalSession, saveWorld, type WorldSave } from '@v12-engine/engine'
import { fixtureGame, testWorld, worldHash } from '@v12-engine/engine/testing'
import type { MapPack } from '@v12-engine/client'
import { mapArchive, readMapArchive } from '#editor/editor/archive'
import { EditorPlaying, type PlayingHost } from '#editor/editor/parts/playing'
import {
	isMapFilePath,
	isTestPointPath,
	playToHolds,
	playToWords,
	readTestPoint,
	testPointBytes,
	testPointName,
	testPointOf,
	testPointPath,
	testPointProblem,
	testPointsIn
} from '#editor/editor/testPoints'
import { createMap } from '@v12-engine/engine'

const PLAYER = 1
const game = fixtureGame()
const registry = createRegistry(game)

describe('test points in the map’s files (EQ2)', () => {
	it('are saves in tests/, beside what the map brings, and travel in a .vgmap', async () => {
		expect(testPointPath('2m05s')).toBe('tests/2m05s.save.json')
		expect(isTestPointPath('tests/2m05s.save.json')).toBe(true)
		for (const path of ['tests/deep/a.save.json', 'tests/a.json', 'tests/../a.save.json', 'a.save.json']) expect(isTestPointPath(path)).toBe(false)
		expect(isMapFilePath('textures/grass.png')).toBe(true)
		expect(isMapFilePath('tests/before-the-boss.save.json')).toBe(true)
		expect(testPointName('  Before the Boss! ')).toBe('before-the-boss')
		const pack: MapPack = {
			'tests/b.save.json': new Uint8Array([1]),
			'textures/grass.png': new Uint8Array([2]),
			'tests/a.save.json': new Uint8Array([3])
		}
		expect(testPointsIn(pack)).toEqual(['a', 'b'])
		const back = await readMapArchive(mapArchive(createMap({ width: 16, depth: 16 }), pack))
		expect(Object.keys(back.pack).sort()).toEqual(['tests/a.save.json', 'tests/b.save.json', 'textures/grass.png'])
	})

	it('keep the whole ground, and load as the world saved', async () => {
		const world = await testWorld(game)
		world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		for (let i = 0; i < 20; i++) world.step()
		const pretend = { ...saveWorld(world), terrain: { map: 'gone', hash: 'x', width: 1, depth: 1, changes: {} } } as WorldSave
		const point = testPointOf(pretend, world)
		expect(isGroundChanges(point.terrain)).toBe(false)
		const read = readTestPoint(testPointBytes(point))
		expect(testPointProblem(read, registry)).toBeUndefined()
		const loaded = await loadWorld(read, { rules: game })
		expect(loaded.tick).toBe(20)
		expect(loaded.entities.size).toBe(world.entities.size)
	})

	it('are refused for another game, or what is not a save', () => {
		const save = { format: 5, game: 'another', version: 1, hash: 'abc' }
		expect(testPointProblem(save, registry)).toMatch(/another/)
		expect(testPointProblem({ nothing: 1 }, registry)).toBe('It is not a save')
	})
})

describe('the moment Play to runs to (EQ2)', () => {
	it('is a time, or an objective given, done or failed', async () => {
		const world = await testWorld(game)
		expect(playToHolds({ time: 1 }, world, PLAYER)).toBe(false)
		for (let i = 0; i < Math.round(1 / world.dt); i++) world.step()
		expect(playToHolds({ time: 1 }, world, PLAYER)).toBe(true)
		const goal = { objective: 'fixture.hold' }
		expect(playToHolds(goal, world, PLAYER)).toBe(false)
		world.objectives.add(PLAYER, { id: 'fixture.hold', text: 'Hold' })
		expect(playToHolds(goal, world, PLAYER)).toBe(true)
		expect(playToHolds({ ...goal, status: 'done' }, world, PLAYER)).toBe(false)
		world.objectives.complete(PLAYER, 'fixture.hold')
		expect(playToHolds({ ...goal, status: 'done' }, world, PLAYER)).toBe(true)
		expect(playToHolds({ ...goal, status: 'failed' }, world, PLAYER)).toBe(false)
		// no computer seated: no wave
		expect(playToHolds({ wave: 1 }, world, PLAYER)).toBe(false)
		expect(playToWords({ time: 125 })).toBe('2:05')
		expect(playToWords({ objective: 'fixture.hold', status: 'done' })).toBe('the objective fixture.hold done')
	})
})

/** As much of an editor as playing asks: the game played here in the page, the map's files, what it says */
function host(session?: LocalSession) {
	const said: string[] = []
	const started: (WorldSave | undefined)[] = []
	const made = {
		played: session && { session },
		pack: {} as MapPack,
		registry,
		say: (text: string) => void said.push(text),
		changes: { mark: () => {} },
		shell: { playHere: (from?: WorldSave) => void started.push(from) },
		mapFiles: {
			addToPack: (path: string, data: Uint8Array) => void (made.pack = { ...made.pack, [path]: data }),
			removeFromPack: (path: string) => {
				const { [path]: _, ...rest } = made.pack
				made.pack = rest
			},
			save: async () => true
		}
	}
	return { made, said, started, plays: new EditorPlaying(made as unknown as PlayingHost) }
}

describe('Play here’s test points and Play to (EQ2)', () => {
	it('saves the game played here into the map’s files, named by its moment, and plays from it', async () => {
		const world = await testWorld(game)
		world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		const session = new LocalSession(world, PLAYER, { debug: true })
		for (let i = 0; i < Math.round(65 / world.dt); i++) world.step()
		const { made, said, started, plays } = host(session)
		expect(await plays.saveTestPoint()).toBe('1m05s')
		expect(await plays.saveTestPoint()).toBe('1m05s-2')
		expect(await plays.saveTestPoint('Before the Boss')).toBe('before-the-boss')
		expect(plays.testPoints()).toEqual(['1m05s', '1m05s-2', 'before-the-boss'])
		expect(said[0]).toBe('Saved the test point 1m05s, at 1:05')
		expect(plays.playFrom('1m05s')).toBe(true)
		expect(started[0]?.tick).toBe(world.tick)
		plays.removeTestPoint('1m05s-2')
		expect(Object.keys(made.pack)).not.toContain('tests/1m05s-2.save.json')
		expect(plays.playFrom('nothing')).toBe(false)
		expect(said.at(-1)).toBe('The map has no test point nothing')
		// nothing played: nothing to save
		expect(await host().plays.saveTestPoint()).toBeUndefined()
	})

	it('runs the game on to a time, the same ticks as at its pace, and pauses there', async () => {
		const fast = await testWorld(game)
		const paced = await testWorld(game)
		for (const world of [fast, paced]) {
			const walker = world.spawn('soldier', PLAYER, { x: 8, z: 8 })
			world.issue({ type: 'order', player: PLAYER, entities: [walker.id], order: { type: 'move', point: { x: 40, z: 30 } } })
		}
		const session = new LocalSession(fast, PLAYER)
		const { said, plays } = host(session)
		expect(await plays.playTo({ time: 20 })).toBe(true)
		expect(fast.tick).toBe(Math.ceil(20 / fast.dt))
		expect(session.speed).toBe(0)
		expect(plays.playingTo).toBeUndefined()
		expect(said.at(-1)).toBe('Played to 0:20, at 0:20: paused there')
		while (paced.tick < fast.tick) paced.step()
		expect(worldHash(fast)).toBe(worldHash(paced))
		// what holds already is said, and nothing runs
		expect(await plays.playTo({ time: 5 })).toBe(true)
		expect(fast.tick).toBe(paced.tick)
	})

	it('stops where it was asked to, and where the game ends first', async () => {
		const world = await testWorld(game)
		const session = new LocalSession(world, PLAYER)
		const { said, plays } = host(session)
		const going = plays.playTo({ objective: 'fixture.never' })
		plays.stopPlayingTo()
		expect(await going).toBe(false)
		world.winner = PLAYER
		expect(await plays.playTo({ time: 600 })).toBe(false)
		expect(said.at(-1)).toBe('The game ended before 10:00')
	})
})
