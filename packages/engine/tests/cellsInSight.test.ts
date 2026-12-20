/**
 * A layer of cells changed out of a player's sight is told to them as it comes into sight, not when it changes (RV7):
 * blight spreading in the dark, a swamp spell cast where the player has nobody, is not given away cell by cell. The
 * team keeps what it last saw of them (`TeamMemory.cells`), in a save too; an observer is told of all at once, and a
 * player who joins is sent the ground as their team knows it
 */
import { describe, expect, it } from 'vitest'
import {
	connect,
	createMap,
	createWorldFromMap,
	defineCellLayer,
	type Rules,
	loadWorld,
	LocalSession,
	loopback,
	saveWorld,
	SessionHost,
	type SessionEvent,
	rememberedCells,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'

const scout: UnitTypeDef = { id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 5 }, sight: 6 }
const game: Rules = { id: 'blight', name: 'Blight', units: [scout], cellLayers: [defineCellLayer({ id: 'blight', name: 'Blight' })] }
const WIDTH = 48
const cell = (x: number, z: number) => z * WIDTH + x
/** Where player 2 stands, far from player 1 (at 6, 6) */
const FAR = { x: 38, z: 38 }

/** Two players on teams of their own, each a scout at their corner */
async function worldOf(): Promise<World> {
	const map = createMap({ name: 'Blight', width: WIDTH, depth: WIDTH, players: 2, game: 'blight' })
	map.players[0].team = 1
	map.players[1].team = 2
	const world = await createWorldFromMap({ map, rules: game, seed: 1 })
	world.spawn('scout', 1, { x: 6, z: 6 })
	world.spawn('scout', 2, FAR)
	run(world, 0.2)
	return world
}

/** The `cells` events of the snapshot a seat takes now, as cell → value */
function toldTo(session: LocalSession): Map<number, number> {
	const told = new Map<number, number>()
	for (const event of session.snapshot().events) if (event.type === 'cells') for (const at of event.at) told.set(at, event.value)
	return told
}

const blighted = [cell(38, 38), cell(39, 38), cell(38, 39)]

describe('cells changed out of sight', () => {
	it('are told to the team that sees them at once, to the other as they come into sight, and to an observer at once', async () => {
		const world = await worldOf()
		const near = new LocalSession(world, 2)
		const far = new LocalSession(world, 1)
		const watcher = new LocalSession(world, 1, { observer: true })
		for (const session of [near, far, watcher]) session.snapshot()

		expect(world.setCells('blight', blighted, 1)).toEqual(blighted)
		world.step()
		expect([...toldTo(near).keys()].sort()).toEqual([...blighted].sort())
		expect([...toldTo(watcher).keys()].sort()).toEqual([...blighted].sort())
		// nothing of where it was painted, before (every cell of it was told, whoever saw it)
		expect(toldTo(far).size).toBe(0)
		expect(rememberedCells(world, 1)).toEqual({ blight: Object.fromEntries(blighted.map((at) => [at, 0])) })
		expect(rememberedCells(world, 2)).toBeUndefined()

		// player 1's scout comes to look: told as it is now, once
		const scout1 = [...world.entities.values()].find((entity) => entity.owner === 1)!
		world.place(scout1, { x: 36, z: 36 })
		run(world, 0.2)
		const seen = toldTo(far)
		expect([...seen.keys()].sort()).toEqual([...blighted].sort())
		expect([...seen.values()]).toEqual([1, 1, 1])
		expect(rememberedCells(world, 1)).toBeUndefined()
		run(world, 0.2)
		expect(toldTo(far).size).toBe(0)
		// the observer is not told again
		expect(toldTo(watcher).size).toBe(0)
		world.dispose()
	})

	it('set back to what the team last saw is nothing to tell; set again is told as it is when seen', async () => {
		const world = await worldOf()
		const far = new LocalSession(world, 1)
		far.snapshot()
		world.setCells('blight', [cell(38, 38)], 1)
		world.setCells('blight', [cell(38, 38)], 0)
		world.setCells('blight', [cell(39, 38)], 1)
		world.setCells('blight', [cell(39, 38)], 2)
		expect(rememberedCells(world, 1)).toEqual({ blight: { [cell(39, 38)]: 0 } })
		const scout1 = [...world.entities.values()].find((entity) => entity.owner === 1)!
		world.place(scout1, { x: 36, z: 36 })
		run(world, 0.2)
		expect([...toldTo(far)]).toEqual([[cell(39, 38), 2]])
		world.dispose()
	})

	it('are kept by a save: the loaded world tells them as they come into sight', async () => {
		const world = await worldOf()
		world.setCells('blight', blighted, 1)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		world.dispose()
		const far = new LocalSession(loaded, 1)
		far.snapshot()
		const scout1 = [...loaded.entities.values()].find((entity) => entity.owner === 1)!
		loaded.place(scout1, { x: 36, z: 36 })
		run(loaded, 0.2)
		expect([...toldTo(far).keys()].sort()).toEqual([...blighted].sort())
		loaded.dispose()
	})

	it('are sent to a player who joins as their team last saw them, and told as they come into sight', async () => {
		const world = await worldOf()
		world.setCells('blight', blighted, 1)
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(1, server)
		const session = await connect(client, { rules: game })
		expect(blighted.map((at) => session.terrain.cells.blight?.[at] ?? 0)).toEqual([0, 0, 0])
		// the world's own ground is as it was
		expect(blighted.map((at) => world.terrain.cells.blight[at])).toEqual([1, 1, 1])

		const scout1 = [...world.entities.values()].find((entity) => entity.owner === 1)!
		world.place(scout1, { x: 36, z: 36 })
		const events: SessionEvent[] = []
		for (let i = 0; i < 10 && !events.some((event) => event.type === 'cells'); i++) {
			await new Promise((resolve) => setTimeout(resolve, 5))
			host.update(0.1)
			await new Promise((resolve) => setTimeout(resolve, 5))
			for (const snapshot of session.update(0.1)) events.push(...snapshot.events)
		}
		expect(blighted.map((at) => session.terrain.cells.blight[at])).toEqual([1, 1, 1])
		session.dispose()
		host.dispose()
		world.dispose()
	})

	// what is in sight is read from the fog's bits, 32 cells at a time, on a map whose rows are no whole number of words
	// (45 wide, 37 deep): every cell remembered is out of sight, every one forgotten was told, as the scout walks across.
	// Again in a world loaded from before the walk
	it('are those in sight to the cell, on a map of rows that are no whole number of words, loaded too', async () => {
		const map = createMap({ name: 'Blight', width: 45, depth: 37, players: 2, game: 'blight' })
		map.players[0].team = 1
		map.players[1].team = 2
		const made = await createWorldFromMap({ map, rules: game, seed: 1 })
		made.spawn('scout', 1, { x: 4, z: 4 })
		made.spawn('scout', 2, { x: 40, z: 33 })
		run(made, 0.2)
		const all = Array.from({ length: 45 * 37 }, (_, at) => at)
		made.setCells('blight', all, 1)
		const first = new Set(Object.keys(rememberedCells(made, 1)!.blight).map(Number))
		expect(first.size).toBeGreaterThan(1000)
		for (const world of [made, await loadWorld(saveWorld(made), { rules: game })]) {
			const far = new LocalSession(world, 1)
			far.snapshot()
			const told = new Set<number>()
			const scout1 = [...world.entities.values()].find((entity) => entity.owner === 1)!
			for (const [x, z] of [
				[4, 4],
				[13, 9],
				[22, 17],
				[31, 21],
				[40, 30],
				[44, 36]
			]) {
				world.place(scout1, { x, z })
				run(world, 0.2)
				for (const at of toldTo(far).keys()) told.add(at)
				const remembered = new Set(Object.keys(rememberedCells(world, 1)?.blight ?? {}).map(Number))
				const visible = world.fog.cells(1)!.visible
				for (const at of remembered) expect(visible[at]).toBe(0)
				for (const at of first) expect(remembered.has(at) !== told.has(at)).toBe(true)
			}
			expect(told.size).toBeGreaterThan(200)
			world.dispose()
		}
	})
})
