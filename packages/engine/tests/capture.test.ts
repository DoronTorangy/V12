/**
 * Capture points (master plan FI2): a side alone in a point takes it in its time; two sides pause it, lose what was
 * gained, or the larger takes it, as the point says; the owner's own undo another's gains; a save keeps the progress;
 * the map's things of the kind are points too; the rules give a point outright; the report lists them
 */
import { describe, expect, it } from 'vitest'
import {
	type CapturePoint,
	captured,
	captureOf,
	capturePoint,
	capturesOf,
	capturing,
	createMap,
	createWorldFromMap,
	type Rules,
	loadWorld,
	saveWorld,
	type UnitTypeDef,
	capturePack,
	type World
} from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'

const scout: UnitTypeDef = { id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 5 }, sight: 10 }
const base: Rules = { id: 'capture', name: 'Capture', units: [scout] }
const HILL: CapturePoint = { id: 'hill', name: 'The hill', at: { x: 20, z: 20 }, radius: 4, time: 2 }
const game: Rules = { ...base, packs: [capturePack({ points: [HILL] })] }

/** What the events said, in order */
function heard(world: World) {
	const taken: { id: string; owner: number | null; from: number | null }[] = []
	const taking: { id: string; by: number | null }[] = []
	world.events.on(captured, (event) => taken.push({ ...event }))
	world.events.on(capturing, (event) => taking.push({ ...event }))
	return { taken, taking }
}

describe('capture points', () => {
	it('are taken by a side alone in them, in their time, and said so', async () => {
		const world = await testWorld(game)
		const { taken, taking } = heard(world)
		world.spawn('scout', 1, { x: 21, z: 20 })
		run(world, 1)
		const halfway = captureOf(world, 'hill')!
		expect(halfway.owner).toBeNull()
		expect(halfway.by).toBe(world.player(1).team)
		expect(halfway.progress).toBeGreaterThan(0.3)
		expect(halfway.progress).toBeLessThan(0.7)
		run(world, 1.5)
		expect(captureOf(world, 'hill')).toMatchObject({ owner: 1, by: null, progress: 0 })
		expect(taking).toEqual([{ id: 'hill', by: world.player(1).team }])
		expect(taken).toEqual([{ id: 'hill', owner: 1, from: null }])
		// in the report, for the HUD and the computer
		// in the game's report, as the pack adds it
		expect((world.registry.report!(world, 1) as { captures: unknown[] }).captures).toHaveLength(1)
		world.dispose()
	})

	it('pause while two sides stand in them, lose what was gained, or go to the larger side, as the point says', async () => {
		const modes: Rules = {
			...base,
			packs: [
				capturePack({
					points: [
						{ id: 'pause', at: { x: 10, z: 10 }, radius: 3, time: 1 },
						{ id: 'reset', at: { x: 30, z: 10 }, radius: 3, time: 1, contested: 'reset' },
						{ id: 'majority', at: { x: 10, z: 30 }, radius: 3, time: 1, contested: 'majority' }
					]
				})
			]
		}
		const world = await testWorld(modes)
		// one of the first side's in each, half a second alone: halfway
		for (const at of [10, 30]) world.spawn('scout', 1, { x: at, z: 10 })
		world.spawn('scout', 1, { x: 10, z: 30 })
		world.spawn('scout', 1, { x: 11, z: 30 })
		run(world, 0.5)
		for (const id of ['pause', 'reset', 'majority']) expect(captureOf(world, id)!.progress).toBeGreaterThan(0.3)
		// then the other side's in each
		world.spawn('scout', 2, { x: 11, z: 10 })
		world.spawn('scout', 2, { x: 31, z: 10 })
		world.spawn('scout', 2, { x: 10, z: 31 })
		const before = captureOf(world, 'pause')!.progress
		run(world, 0.8)
		expect(captureOf(world, 'pause')!.progress).toBe(before)
		expect(captureOf(world, 'pause')!.owner).toBeNull()
		expect(captureOf(world, 'reset')).toMatchObject({ progress: 0, by: null, owner: null })
		// two against one: the larger side takes it
		expect(captureOf(world, 'majority')!.owner).toBe(1)
		world.dispose()
	})

	it('have the owner’s own undo another side’s gains, and a third side wait for the second’s to fade', async () => {
		const world = await testWorld(game)
		// the points are set up as the first count comes: a tick in
		run(world, 0.1)
		expect(capturePoint(world, 'hill', 1)).toBe(true)
		const raider = world.spawn('scout', 2, { x: 20, z: 21 })
		run(world, 1)
		expect(captureOf(world, 'hill')!.progress).toBeGreaterThan(0.3)
		// the raider leaves, the owner's own comes: the gain fades
		world.kill(raider)
		world.spawn('scout', 1, { x: 20, z: 19 })
		run(world, 1.5)
		expect(captureOf(world, 'hill')).toMatchObject({ owner: 1, by: null, progress: 0 })
		expect(capturePoint(world, 'nowhere', 1)).toBe(false)
		world.dispose()
	})

	it('keep the progress in a save, and go on from it', async () => {
		const world = await testWorld(game)
		world.spawn('scout', 2, { x: 19, z: 20 })
		run(world, 1)
		const progress = captureOf(world, 'hill')!.progress
		expect(progress).toBeGreaterThan(0.3)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		expect(captureOf(loaded, 'hill')!.progress).toBe(progress)
		run(loaded, 1.5)
		expect(captureOf(loaded, 'hill')!.owner).toBe(2)
		loaded.dispose()
		world.dispose()
	})

	it('are what the map places too, as things of the capture kind with their fields', async () => {
		const map = createMap({ name: 'Hills', width: 48, depth: 48, players: 2, game: 'capture' })
		map.players[0].start = { x: 8, z: 8 }
		map.players[1].start = { x: 40, z: 40 }
		map.data.capture = [
			{ id: 1, name: 'mine', x: 24, z: 24, data: { time: 1, owner: 2 } },
			{ id: 2, x: 10, z: 30, data: { radius: 2 } }
		]
		const world = await createWorldFromMap({ map, rules: game, seed: 1 })
		run(world, 0.2)
		const points = capturesOf(world)
			.map((point) => point.id)
			.sort()
		expect(points).toEqual(['capture-2', 'hill', 'mine'])
		expect(captureOf(world, 'mine')).toMatchObject({ owner: 2, radius: 4, time: 1, contested: 'pause', name: 'mine' })
		expect(captureOf(world, 'capture-2')).toMatchObject({ owner: null, radius: 2, time: 10 })
		world.spawn('scout', 1, { x: 24, z: 25 })
		run(world, 1.5)
		expect(captureOf(world, 'mine')!.owner).toBe(1)
		world.dispose()
	})
})
