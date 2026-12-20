/**
 * What each team remembers of cells changed out of its sight (`TeamMemory.cells`) is kept as bytes while the game runs
 * and as the value by cell in a save (`teamMemory`'s `save` and `load`): a save keeps it as saves always have, to the
 * byte; one written before loads, and is written again the same; a big fire's memory (over 5,500 cells a team) is
 * saved, told and sent to who joins exactly as before; a world loaded mid-fire goes on as the one saved; and after
 * thousands of changes each team is told the cells it remembers, as they are, as they come into its sight.
 *
 * The fixtures (`fixtures/rememberedCells.*`) were written by the engine of before, with `WRITE_FIXTURE=1`: a change
 * to what a save holds (a new field anywhere in it) changes their bytes, and they are written again then, by the
 * engine before that change, checked to be the same game
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
	cellsSeen,
	connect,
	createMap,
	createWorldFromMap,
	decodeSave,
	defineCellLayer,
	encodeSave,
	foliagePack,
	ignite,
	loadWorld,
	loopback,
	type MapEnvironment,
	rememberedCells,
	type Rules,
	saveWorld,
	SessionHost,
	setFoliage,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, flatTerrain, order, run, TEST_PLAYERS, testWorld } from '@v12-engine/engine/testing'

const WRITE = !!process.env.WRITE_FIXTURE
const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url)
const sha = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex')

const scout: UnitTypeDef = { id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 5 }, sight: 6 }
const blightGame: Rules = {
	id: 'blight',
	name: 'Blight',
	units: [scout],
	cellLayers: [
		defineCellLayer({ id: 'blight', name: 'Blight' }),
		defineCellLayer({ id: 'mud', name: 'Mud' }),
		defineCellLayer({ id: 'ash', name: 'Ash' })
	]
}
const WIDTH = 48
const cell = (x: number, z: number) => z * WIDTH + x
const block = (x0: number, z0: number, x1: number, z1: number, width = WIDTH) => {
	const cells: number[] = []
	for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) cells.push(z * width + x)
	return cells
}

/**
 * Three teams, each a scout, and three layers changed out of their sight: blight over most of the map (twice where
 * it is worse), ash set and set back (a layer each team remembers nothing of, as saves have kept it), a cell of mud;
 * the third team's scout gone to look at a part, which it was told of
 */
async function memoryWorld(): Promise<World> {
	const map = createMap({ name: 'Blight', width: WIDTH, depth: WIDTH, players: 3, game: 'blight' })
	map.players[0].team = 1
	map.players[1].team = 2
	map.players[2].team = 3
	const world = await createWorldFromMap({ map, rules: blightGame, seed: 1 })
	world.spawn('scout', 1, { x: 6, z: 6 })
	world.spawn('scout', 2, { x: 42, z: 42 })
	const third = world.spawn('scout', 3, { x: 6, z: 42 })
	run(world, 0.2)
	world.setCells('blight', block(14, 14, 40, 40), 1)
	world.setCells('blight', block(20, 20, 30, 30), 2)
	world.setCells('ash', [cell(25, 25), cell(26, 25)], 1)
	world.setCells('ash', [cell(25, 25), cell(26, 25)], 0)
	world.setCells('mud', [cell(35, 15)], 3)
	world.place(third, { x: 12, z: 40 })
	run(world, 0.2)
	return world
}

/** What a save keeps of each team's cells, by team */
const savedCells = (save: { state: Record<string, unknown> }) =>
	Object.fromEntries(Object.entries(save.state['core.memory'] as Record<number, { cells?: unknown }>).map(([team, memory]) => [team, memory.cells]))

/** The cells the world remembers, by team, through the accessor */
const remembered = (world: World, teams: number[]) => Object.fromEntries(teams.map((team) => [team, rememberedCells(world, team)]))

describe('remembered cells in a save', () => {
	it.runIf(WRITE)('(writes the save of before)', async () => {
		const world = await memoryWorld()
		mkdirSync(fixture(''), { recursive: true })
		writeFileSync(fixture('rememberedCells.save.json'), encodeSave(saveWorld(world)))
		world.dispose()
	})

	it.skipIf(WRITE)('are saved as saves kept them before: the same world, the same bytes', async () => {
		const before = readFileSync(fixture('rememberedCells.save.json'), 'utf8')
		const world = await memoryWorld()
		const now = encodeSave(saveWorld(world))
		// what each team remembers, the part this changed, first, for a readable failure
		expect(savedCells(decodeSave(now))).toEqual(savedCells(decodeSave(before)))
		expect(now === before).toBe(true)
		world.dispose()
	})

	it.skipIf(WRITE)('of before load: remembered as they were, saved again to the byte, told as they come into sight', async () => {
		const before = readFileSync(fixture('rememberedCells.save.json'), 'utf8')
		const loaded = await loadWorld(decodeSave(before), { rules: blightGame })
		const kept = savedCells(decodeSave(before))
		// as the save has them, an empty layer too (ash)
		expect(Object.keys(kept[1] as object)).toEqual(['blight', 'ash', 'mud'])
		expect(remembered(loaded, [1, 2, 3])).toEqual(kept)
		expect(encodeSave(saveWorld(loaded, { reseat: false })) === before).toBe(true)

		const told = new Map<number, number>()
		loaded.events.on(cellsSeen, (event) => event.team === 1 && event.layer === 'blight' && event.cells.forEach((at) => told.set(at, event.value)))
		const first = [...loaded.entities.values()].find((entity) => entity.owner === 1)!
		loaded.place(first, { x: 22, z: 22 })
		run(loaded, 0.2)
		expect(told.size).toBeGreaterThan(50)
		for (const [at, value] of told) {
			expect(value).toBe(loaded.terrain.cells.blight[at])
			expect((kept[1] as Record<string, Record<number, number>>).blight[at]).toBe(0)
			expect(rememberedCells(loaded, 1)?.blight?.[at]).toBeUndefined()
		}
		loaded.dispose()
	})

	it('round trip: a world loaded remembers what the world saved did, and saves it the same', async () => {
		const world = await memoryWorld()
		const save = encodeSave(saveWorld(world))
		const loaded = await loadWorld(decodeSave(save), { rules: blightGame })
		expect(remembered(loaded, [1, 2, 3])).toEqual(remembered(world, [1, 2, 3]))
		expect(rememberedCells(world, 1)?.blight?.[cell(25, 25)]).toBe(0)
		expect(rememberedCells(world, 1)?.ash).toEqual({})
		expect(encodeSave(saveWorld(loaded, { reseat: false })) === save).toBe(true)
		// both go on the same: changed again, and seen
		for (const each of [world, loaded]) {
			each.setCells('mud', block(30, 30, 34, 34), 5)
			each.setCells('blight', block(20, 20, 22, 22), 0)
		}
		expect(remembered(loaded, [1, 2, 3])).toEqual(remembered(world, [1, 2, 3]))
		const second = (each: World) => [...each.entities.values()].find((entity) => entity.owner === 2)!
		for (const each of [world, loaded]) each.place(second(each), { x: 30, z: 30 })
		run(world, 0.3)
		run(loaded, 0.3)
		expect(remembered(loaded, [1, 2, 3])).toEqual(remembered(world, [1, 2, 3]))
		expect(encodeSave(saveWorld(loaded)) === encodeSave(saveWorld(world))).toBe(true)
		world.dispose()
		loaded.dispose()
	})
})

const fireGame: Rules = (() => {
	const fixture = fixtureGame()
	return {
		...fixture,
		tiles: [{ id: 'grass', name: 'Grass' }],
		cellLayers: [defineCellLayer({ id: 'grass', name: 'Grass', values: [{ value: 1, name: 'Dry grass', foliage: { flammable: 1, burns: 4 } }] })],
		packs: [...fixture.packs!, foliagePack({ layer: 'grass', fire: {} })]
	}
})()
const STATE = 'grass.state'
const FIRE = 112

/**
 * A field of dry grass 112 cells a side alight in a column and blown east; three teams in corners, out of sight of most
 * of it, the third's second soldier walking across it: each team comes to remember over 10,000 cells
 */
async function fireWorld(seed = 5): Promise<World> {
	const terrain = flatTerrain(FIRE)
	const players = [...TEST_PLAYERS.map((player) => ({ ...player })), { id: 3, name: 'Third', team: 3, color: [0, 1, 0] as [number, number, number] }]
	const painter = await testWorld(fireGame, { terrain, players })
	setFoliage(painter, 'grass', { kind: 'rect', x: FIRE / 2, z: FIRE / 2, width: FIRE, depth: FIRE }, 1)
	painter.dispose()
	const world = await testWorld(fireGame, { terrain, players, seed })
	world.setEnvironment({ wind: { around: 90, strength: 0.5 } } as Partial<MapEnvironment>)
	world.spawn('soldier', 1, { x: 3, z: 3 })
	world.spawn('soldier', 2, { x: FIRE - 3, z: FIRE - 3 })
	world.spawn('soldier', 3, { x: 3, z: FIRE - 3 })
	order(world, [world.spawn('soldier', 3, { x: 3, z: 50 })], { type: 'move', point: { x: 80, z: 50 } })
	ignite(world, 'grass', { kind: 'rect', x: 20, z: FIRE / 2, width: 2, depth: FIRE - 20 })
	return world
}

/** What a player who joins now is sent of the state layer */
async function joinerSees(world: World, player: number): Promise<Uint8Array> {
	const host = new SessionHost(world)
	const [client, server] = loopback()
	host.connect(player, server)
	const session = await connect(client, { rules: fireGame })
	const cells = new Uint8Array(session.terrain.cells[STATE] ?? new Uint8Array(world.terrain.width * world.terrain.depth))
	session.dispose()
	host.dispose()
	return cells
}

describe('a big fire remembered', () => {
	it('is saved, told and sent to who joins as before, to the byte', async () => {
		const world = await fireWorld()
		const hashes: string[] = []
		const seen: unknown[] = []
		world.events.on(cellsSeen, (event) => seen.push([world.tick, event.team, event.layer, event.value, [...event.cells]]))
		let most = 0
		for (let i = 0; i < 8; i++) {
			run(world, 5)
			if (!WRITE) for (const team of [1, 2, 3]) most = Math.max(most, Object.keys(rememberedCells(world, team)?.[STATE] ?? {}).length)
			// without the save's hash of the rules (`WorldSave.hash`, the game's code among it): a change to the pack's code
			// changes that field and nothing else of the save, and is no change to what is remembered
			hashes.push(sha(encodeSave({ ...saveWorld(world), hash: '' })))
		}
		hashes.push(sha(JSON.stringify(seen)))
		for (const player of [1, 2]) hashes.push(sha(await joinerSees(world, player)))
		world.dispose()
		if (WRITE) writeFileSync(fixture('rememberedCells.fire.json'), `${JSON.stringify({ hashes }, null, '\t')}\n`)
		else {
			expect(hashes).toEqual(JSON.parse(readFileSync(fixture('rememberedCells.fire.json'), 'utf8')).hashes)
			// past where a record of numbers by cell turned into an array of the map's size
			expect(most).toBeGreaterThan(10_000)
		}
		expect(seen.length).toBeGreaterThan(20)
	}, 60_000)

	it.skipIf(WRITE)(
		'is sent to who joins a world loaded mid-fire as their team knows it',
		async () => {
			const world = await fireWorld()
			run(world, 15)
			const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: fireGame })
			world.dispose()
			run(loaded, 2)
			const known = rememberedCells(loaded, 1)?.[STATE] ?? {}
			expect(Object.keys(known).length).toBeGreaterThan(3000)
			const expected = new Uint8Array(loaded.terrain.cells[STATE])
			for (const [at, was] of Object.entries(known)) expected[Number(at)] = was
			const sent = await joinerSees(loaded, 1)
			expect(sha(sent)).toBe(sha(expected))
			// the world's own is as it is: burning and burnt where the team remembers grass
			expect(Object.keys(known).some((at) => loaded.terrain.cells[STATE][Number(at)] !== known[Number(at)])).toBe(true)
			loaded.dispose()
		},
		60_000
	)

	it.skipIf(WRITE)(
		'comes out the same from a save taken mid-fire: the rules, what each team remembers, and what it is told',
		async () => {
			const report = await checkDeterminism(() => fireWorld(9), { ticks: 600, from: 300, rules: fireGame, every: 60 })
			expect(report.twice).toBeNull()
			expect(report.fromSave ?? null).toBeNull()

			// the check leaves the memory out (it is the screens'): compared here, with what each is told
			const world = await fireWorld(9)
			run(world, 10)
			const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: fireGame })
			const told = new Map<World, unknown[]>([
				[world, []],
				[loaded, []]
			])
			for (const [each, list] of told)
				each.events.on(cellsSeen, (event) => list.push([each.tick, event.team, event.layer, event.value, [...event.cells]]))
			for (let i = 0; i < 4; i++) {
				run(world, 2.5)
				run(loaded, 2.5)
				expect(remembered(loaded, [1, 2, 3])).toEqual(remembered(world, [1, 2, 3]))
			}
			expect(told.get(loaded)).toEqual(told.get(world))
			expect(told.get(world)!.length).toBeGreaterThan(0)
			expect(sha(encodeSave(saveWorld(loaded)))).toBe(sha(encodeSave(saveWorld(world))))
			world.dispose()
			loaded.dispose()
		},
		120_000
	)
})

describe('after thousands of changes', () => {
	it('a team is told the cells it remembers, as they are now, as they come into its sight, and nothing else', async () => {
		const SIZE = 96
		const map = createMap({ name: 'Blight', width: SIZE, depth: SIZE, players: 3, game: 'blight' })
		map.players.forEach((player, i) => (player.team = i + 1))
		const world = await createWorldFromMap({ map, rules: blightGame, seed: 4 })
		const scouts = [world.spawn('scout', 1, { x: 8, z: 8 }), world.spawn('scout', 2, { x: 88, z: 88 }), world.spawn('scout', 3, { x: 8, z: 88 })]
		run(world, 0.2)
		const teams = [1, 2, 3]
		const layers = ['blight', 'mud']
		/** What each team last knew of each cell changed out of its sight: the model the engine is held to */
		const model = new Map(teams.map((team) => [team, new Map(layers.map((layer) => [layer, new Map<number, number>()]))]))
		const sees = (team: number, at: number) => world.fog.isVisible(team, (at % SIZE) + 0.5, Math.floor(at / SIZE) + 0.5)
		const told: { team: number; layer: string; value: number; cells: readonly number[] }[] = []
		world.events.on(cellsSeen, (event) => told.push({ ...event, cells: [...event.cells] }))
		let state = 12345
		const random = (n: number) => {
			state = (Math.imul(state, 1103515245) + 12345) >>> 0
			return state % n
		}
		let changes = 0
		for (let round = 0; round < 60; round++) {
			for (let k = 0; k < 4; k++) {
				const layer = layers[random(2)]
				const x = random(SIZE - 10)
				const z = random(SIZE - 10)
				const cells = block(x, z, x + 1 + random(10), z + 1 + random(10), SIZE)
				const value = random(4)
				const was = cells.map((at) => world.terrain.cells[layer]?.[at] ?? 0)
				const changed = new Set(world.setCells(layer, cells, value))
				cells.forEach((at, i) => {
					if (!changed.has(at)) return
					changes++
					for (const team of teams) {
						const known = model.get(team)!.get(layer)!
						if (sees(team, at)) known.delete(at)
						else {
							const knew = known.get(at) ?? was[i]
							if (knew === value) known.delete(at)
							else known.set(at, knew)
						}
					}
				})
			}
			// the scouts walk about
			if (round % 5 === 0)
				for (const unit of scouts) order(world, [unit], { type: 'move', point: { x: 5 + random(SIZE - 10), z: 5 + random(SIZE - 10) } })
			told.length = 0
			run(world, 0.2)
			for (const event of told) {
				const known = model.get(event.team)!.get(event.layer)!
				for (const at of event.cells) {
					// one it remembered, told as it is now
					expect(known.has(at)).toBe(true)
					expect(event.value).toBe(world.terrain.cells[event.layer][at])
					known.delete(at)
				}
				expect([...event.cells]).toEqual([...event.cells].sort((a, b) => a - b))
			}
			for (const team of teams) {
				const expected = Object.fromEntries(
					layers.filter((layer) => model.get(team)!.get(layer)!.size).map((layer) => [layer, Object.fromEntries(model.get(team)!.get(layer)!)])
				)
				const now = rememberedCells(world, team) ?? {}
				expect(Object.fromEntries(Object.entries(now).filter(([, cells]) => Object.keys(cells).length))).toEqual(expected)
				// nothing it remembers is in its sight once the fog has looked
				for (const [layer, cells] of Object.entries(now))
					for (const at in cells) expect([layer, at, sees(team, Number(at))]).toEqual([layer, at, false])
			}
		}
		expect(changes).toBeGreaterThan(5000)
		world.dispose()
	}, 120_000)
})
