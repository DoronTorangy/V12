/**
 * Grass and bushes in the rules (`foliagePack`): a style is a value of a layer of cells, said in code, in the game's
 * `data.json` or in a map's definitions; what happened to a cell is in the layer's state layer. A unit is hidden only
 * in a patch of cells whose style conceals and whose state still does, and seen over grass shorter than it where the
 * style says; a style's speed slows one on foot and weighs the ways, a change of state does not cut them again; both
 * layers are kept by a save, sent to who joins and remembered through the fog
 */
import { describe, expect, it, vi } from 'vitest'
import {
	type CellLayerDef,
	concealmentPack,
	connect,
	createMap,
	createWorldFromMap,
	decodeSave,
	defineCellLayer,
	encodeSave,
	FOLIAGE_STATE,
	foliageAt,
	foliagePack,
	foliageStateLayer,
	type GamePack,
	groundSpeedOfCell,
	layData,
	loadWorld,
	LocalSession,
	loopback,
	patchAt,
	type Rules,
	saveWorld,
	SessionHost,
	setFoliage,
	clearFoliage,
	rememberedCells,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, flatTerrain, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const STATE = foliageStateLayer('grass')

const grass: CellLayerDef = defineCellLayer({
	id: 'grass',
	name: 'Grass',
	values: [
		{ value: 1, name: 'Meadow', foliage: { flammable: 0.6 } },
		{ value: 2, name: 'Tall grass', foliage: { conceals: true } },
		{ value: 3, name: 'Thicket', foliage: { conceals: true, speed: 0.5 } },
		{ value: 4, name: 'Reeds', foliage: { conceals: true, concealsTaller: false, height: 1.2 } }
	]
})

/** The fixture game with the layer of grass and the pack on it, as `options` says, and a giant who stands 2 tall */
function grassGame(options: Partial<Parameters<typeof foliagePack>[0]> = {}, layers: CellLayerDef[] = [grass]): Rules {
	const fixture = fixtureGame()
	const soldier = fixture.units.find((unit) => unit.id === 'soldier')!
	return {
		...fixture,
		units: [...fixture.units, { ...soldier, id: 'giant', name: 'Giant', radius: 1 }],
		cellLayers: layers,
		packs: [...fixture.packs!, foliagePack({ layer: 'grass', ...options })]
	}
}

/** A rectangle of cells, from its corner, in cells */
const rect = (x: number, z: number, width: number, depth: number) => ({ kind: 'rect' as const, x: x + width / 2, z: z + depth / 2, width, depth })

/** A world of the game, a patch of style `value` at 20, 20 (6 by 6), someone of the enemy's in it and a watcher outside */
async function hidingWorld(value: number, game = grassGame()) {
	const world = await testWorld(game, { size: 64 })
	setFoliage(world, 'grass', rect(20, 20, 6, 6), value)
	const hidden = world.spawn('soldier', ENEMY, { x: 23, z: 23 })
	const watcher = world.spawn('soldier', PLAYER, { x: 30, z: 23 })
	order(world, [hidden, watcher], { type: 'hold' })
	run(world, 0.2)
	return { world, hidden, watcher }
}

describe('a style of grass', () => {
	it('is read where the game says it: its code, its data.json, the map’s definitions', async () => {
		const world = await testWorld(grassGame({ style: { burns: 6 } }), { size: 32 })
		setFoliage(world, 'grass', [0], 2)
		expect(foliageAt(world, 'grass', 0.5, 0.5)).toEqual({ cell: 0, value: 2, style: { burns: 6, conceals: true }, state: 'whole', burning: false, left: 0 })
		expect(foliageAt(world, 'grass', 1.5, 0.5)).toBeUndefined()
		expect(foliageAt(world, 'grass', -1, 0.5)).toBeUndefined()
		world.dispose()

		// the game's data.json: a value changed and one of its own
		const data = layData(grassGame(), { cellLayers: { grass: { values: { 1: { foliage: { conceals: true } }, 9: { name: 'Dry', foliage: { speed: 0.8 } } } } } })
		const fromData = await testWorld(data, { size: 32 })
		setFoliage(fromData, 'grass', [0], 1)
		setFoliage(fromData, 'grass', [1], 9)
		expect(foliageAt(fromData, 'grass', 0.5, 0.5)?.style).toEqual({ flammable: 0.6, conceals: true })
		expect(foliageAt(fromData, 'grass', 1.5, 0.5)?.style).toEqual({ speed: 0.8 })
		expect(groundSpeedOfCell(fromData, 1.5, 0.5)).toBeCloseTo(0.8)
		fromData.dispose()

		// a map's definitions, for that map alone
		const map = createMap({ name: 'Field', width: 32, depth: 32, players: 2, game: 'fixture' })
		map.definitions = { cellLayers: { grass: { values: { 2: { foliage: { conceals: false } } } } } }
		const fromMap = await createWorldFromMap({ map, rules: grassGame(), seed: 1 })
		setFoliage(fromMap, 'grass', [0], 2)
		expect(foliageAt(fromMap, 'grass', 0.5, 0.5)?.style.conceals).toBe(false)
		fromMap.dispose()
	})

	it('is painted checked, the cells whole again; cleared, none', async () => {
		const world = await testWorld(grassGame(), { size: 32 })
		expect(() => setFoliage(world, 'grass', [0], 7)).toThrow(/7 is no style of the layer "grass" \(1, 2, 3, 4/)
		expect(() => setFoliage(world, 'reeds', [0], 1)).toThrow(/no layer of cells "reeds"/)
		expect(setFoliage(world, 'grass', [33, 1, 0], 2)).toEqual([0, 1, 33])
		world.setCells(STATE, [0, 1], FOLIAGE_STATE.burnt)
		expect(foliageAt(world, 'grass', 0.5, 0.5)?.state).toBe('burnt')
		// the same style again: only the state changes
		expect(setFoliage(world, 'grass', [0, 1, 33], 2)).toEqual([0, 1])
		expect(foliageAt(world, 'grass', 0.5, 0.5)?.state).toBe('whole')
		world.setCells(STATE, [33], FOLIAGE_STATE.cut)
		expect(clearFoliage(world, 'grass', [33, 1])).toEqual([1, 33])
		expect(foliageAt(world, 'grass', 1.5, 1.5)).toBeUndefined()
		expect(world.terrain.cells[STATE][33]).toBe(FOLIAGE_STATE.whole)
		world.dispose()
	})

	it('of a pack is refused where it is no layer of grass', () => {
		expect(() => foliagePack({ layer: 'grass.state' })).toThrow(/state of a layer/)
		expect(() => foliagePack({ layer: 'grass', also: [{ layer: 'grass' }] })).toThrow(/given twice/)
		expect(foliagePack({ layer: 'grass', also: [{ layer: 'reeds' }] }).hooks).toHaveLength(2)
	})
})

describe('hiding in grass', () => {
	it('is in a style that conceals, not in one that does not', async () => {
		const tall = await hidingWorld(2)
		expect(tall.world.isVisibleTo(tall.hidden, PLAYER)).toBe(false)
		expect(tall.world.isVisibleTo(tall.hidden, ENEMY)).toBe(true)
		tall.world.dispose()
		const meadow = await hidingWorld(1)
		expect(meadow.world.isVisibleTo(meadow.hidden, PLAYER)).toBe(true)
		expect(patchAt(meadow.world, 'grass', 23, 23)).toBe(0)
		meadow.world.dispose()
	})

	it('is patch by patch of the cells that conceal: meadow between two patches does not join them', async () => {
		const world = await testWorld(grassGame(), { size: 64 })
		setFoliage(world, 'grass', rect(10, 20, 4, 4), 2)
		setFoliage(world, 'grass', rect(18, 20, 4, 4), 3)
		setFoliage(world, 'grass', rect(14, 21, 4, 1), 1)
		expect(patchAt(world, 'grass', 11, 21)).not.toBe(patchAt(world, 'grass', 19, 21))
		const hidden = world.spawn('soldier', ENEMY, { x: 20, z: 22 })
		world.spawn('soldier', PLAYER, { x: 11, z: 22 })
		order(world, [...world.units.values()], { type: 'hold' })
		run(world, 0.2)
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(false)
		// tall grass between them: one patch
		setFoliage(world, 'grass', rect(14, 21, 4, 1), 2)
		run(world, 0.1)
		expect(patchAt(world, 'grass', 11, 21)).toBe(patchAt(world, 'grass', 19, 21))
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(true)
		world.dispose()
	})

	it('is while it stands whole or grows back: not cut, burnt, burning or flattened', async () => {
		const { world, hidden } = await hidingWorld(2)
		const all = rect(20, 20, 6, 6)
		for (const [state, hides] of [
			['cut', false],
			['burnt', false],
			['burning', false],
			['flattened', false],
			['growing', true],
			['whole', true]
		] as const) {
			world.setCells(STATE, all, FOLIAGE_STATE[state])
			run(world, 0.1)
			expect([state, world.isVisibleTo(hidden, PLAYER)]).toEqual([state, !hides])
		}
		// a strip cut across it parts it in two
		world.setCells(STATE, rect(22, 20, 1, 6), FOLIAGE_STATE.cut)
		expect(patchAt(world, 'grass', 20.5, 23)).not.toBe(patchAt(world, 'grass', 24.5, 23))
		expect(patchAt(world, 'grass', 22.5, 23)).toBe(0)
		world.dispose()
	})

	it('sees over grass shorter than who stands in it, where the style says so', async () => {
		const { world, hidden } = await hidingWorld(4)
		const giant = world.spawn('giant', ENEMY, { x: 21, z: 21 })
		order(world, [giant], { type: 'hold' })
		run(world, 0.1)
		// a soldier (0.9 tall) is hidden in reeds 1.2 tall; a giant (2 tall) is not
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(false)
		expect(world.isVisibleTo(giant, PLAYER)).toBe(true)
		// in tall grass, which hides the tall too, the giant is hidden
		setFoliage(world, 'grass', rect(20, 20, 6, 6), 2)
		run(world, 0.1)
		expect(world.isVisibleTo(giant, PLAYER)).toBe(false)
		world.dispose()
		// how tall a unit stands is the game's to say
		const short = await hidingWorld(4, grassGame({ conceal: { heightOf: () => 5 } }))
		expect(short.world.isVisibleTo(short.hidden, PLAYER)).toBe(true)
		short.world.dispose()
	})

	it('keeps what the pack is told of it: reach, what hides, who sees anyway', async () => {
		const near = await hidingWorld(2, grassGame({ conceal: { reach: 8 } }))
		expect(near.world.isVisibleTo(near.hidden, PLAYER)).toBe(true)
		near.world.dispose()
		const seen = await hidingWorld(2, grassGame({ conceal: { seenBy: (_world, _entity, team) => team === PLAYER } }))
		expect(seen.world.isVisibleTo(seen.hidden, PLAYER)).toBe(true)
		seen.world.dispose()
		const none = await hidingWorld(2, grassGame({ conceal: { hides: () => false } }))
		expect(none.world.isVisibleTo(none.hidden, PLAYER)).toBe(true)
		none.world.dispose()
	})

	it('rustles where the pack says: the screens that do not see it shake the grass', async () => {
		const world = await testWorld(grassGame({ conceal: { rustle: true } }), { size: 64 })
		setFoliage(world, 'grass', rect(20, 20, 12, 6), 2)
		const hidden = world.spawn('soldier', ENEMY, { x: 17, z: 23 })
		world.spawn('soldier', PLAYER, { x: 26, z: 31 })
		const session = new LocalSession(world, PLAYER)
		const told: unknown[] = []
		order(world, [hidden], { type: 'move', point: { x: 29, z: 23 } })
		for (let i = 0; i < 40; i++) {
			world.step()
			for (const snapshot of session.update(world.dt)) for (const event of snapshot.events) if (event.type === 'rustle') told.push(event)
		}
		session.dispose()
		expect(told[0]).toMatchObject({ layer: 'grass', entered: true })
		expect(told.length).toBeGreaterThan(3)
		world.dispose()
	})
})

describe('the patches of a layer that follows another (`ConcealmentOptions.conceals`, `follows`)', () => {
	it('follow the cells that change, each asked once, and are not worked out over the whole map again', async () => {
		let asked = 0
		const fixture = fixtureGame()
		const game: Rules = {
			...fixture,
			cellLayers: [defineCellLayer({ id: 'bush', name: 'Bushes' })],
			packs: [
				...fixture.packs!,
				concealmentPack({
					layer: 'bush',
					follows: ['wet'],
					conceals: (world, cell) => (asked++, !world.terrain.cells.wet?.[cell])
				})
			]
		}
		const world = await testWorld(game, { size: 64 })
		world.setCells('bush', rect(20, 20, 4, 4), 1)
		expect(patchAt(world, 'bush', 21, 21)).toBeGreaterThan(0)
		// asked of the cells of the layer alone, each once
		expect(asked).toBe(16)
		// two cells wet (the others set as they were): each asked once as it changes, nothing more
		for (let i = 0; i < 10; i++) world.setCells('wet', [20 * 64 + 20 + (i % 4)], i % 2)
		expect(asked).toBe(18)
		world.step()
		world.step()
		expect(asked).toBe(18)
		expect(patchAt(world, 'bush', 21.5, 20.5)).toBe(0)
		expect(patchAt(world, 'bush', 20.5, 20.5)).toBeGreaterThan(0)
		// a strip wet across it parts it in two, each its own patch
		world.setCells('wet', rect(22, 20, 1, 4), 1)
		expect(patchAt(world, 'bush', 20.5, 22.5)).toBeGreaterThan(0)
		expect(patchAt(world, 'bush', 23.5, 22.5)).toBeGreaterThan(0)
		expect(patchAt(world, 'bush', 20.5, 22.5)).not.toBe(patchAt(world, 'bush', 23.5, 22.5))
		// dry again between them: one again, the whole worked out again once
		world.setCells('wet', rect(22, 20, 1, 4), 0)
		expect(patchAt(world, 'bush', 20.5, 22.5)).toBe(patchAt(world, 'bush', 23.5, 22.5))
		world.dispose()
	})

	it('come to what working them out whole does, however the cells change', async () => {
		const fixture = fixtureGame()
		const game: Rules = {
			...fixture,
			cellLayers: [defineCellLayer({ id: 'bush', name: 'Bushes' })],
			packs: [
				...fixture.packs!,
				concealmentPack({ layer: 'bush', follows: ['burnt'], conceals: (world, cell) => !world.terrain.cells.burnt?.[cell] })
			]
		}
		const SIZE = 40
		let seed = 1234
		const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
		const world = await testWorld(game, { size: SIZE })
		// patches of bushes with holes, and a few thin strips: what parts and joins
		for (let i = 0; i < 30; i++) world.setCells('bush', { kind: 'circle', x: next() * SIZE, z: next() * SIZE, radius: 1 + next() * 5 }, 1)
		for (let i = 0; i < 6; i++) world.setCells('bush', rect(Math.floor(next() * 30), Math.floor(next() * 40), 10, 1), 1)
		patchAt(world, 'bush', 0, 0)
		/** The patch of every cell as the world has them, and as a world loaded from its save works them out whole */
		const same = async () => {
			const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
			const one = new Map<number, number>()
			const other = new Map<number, number>()
			for (let cell = 0; cell < SIZE * SIZE; cell++) {
				const x = (cell % SIZE) + 0.5
				const z = Math.floor(cell / SIZE) + 0.5
				const a = patchAt(world, 'bush', x, z)
				const b = patchAt(loaded, 'bush', x, z)
				if (!a !== !b) return `cell ${cell}: ${a} here, ${b} worked out whole`
				if (!a) continue
				if ((one.get(a) ?? b) !== b || (other.get(b) ?? a) !== a) return `cell ${cell}: patches ${a} and ${b} are not the same cells`
				one.set(a, b)
				other.set(b, a)
			}
			loaded.dispose()
			return undefined
		}
		for (let round = 0; round < 12; round++) {
			// cells burnt and grown back, a few at a time and in strips, in a tick and out of one
			for (let i = 0; i < 25; i++) {
				const cell = Math.floor(next() * SIZE * SIZE)
				world.setCells(
					'burnt',
					next() < 0.2 ? rect(cell % SIZE, Math.floor(cell / SIZE), 1 + Math.floor(next() * 6), 1) : [cell],
					next() < 0.6 ? 1 : 0
				)
			}
			if (round % 3 === 0) world.step()
			expect(await same()).toBeUndefined()
		}
		world.dispose()
	})
})

describe('the speed of a style', () => {
	it('slows one on foot in it, as a layer’s speed does, value by value', async () => {
		const world = await testWorld(grassGame(), { size: 48 })
		setFoliage(world, 'grass', rect(0, 0, 4, 4), 3)
		setFoliage(world, 'grass', rect(4, 0, 4, 4), 2)
		expect(groundSpeedOfCell(world, 1, 1)).toBeCloseTo(0.5)
		expect(groundSpeedOfCell(world, 5, 1)).toBe(1)
		world.dispose()
		// the pack's own style for every value, and a layer's speed under the styles
		const based = await testWorld(grassGame({ style: { speed: 0.75 } }, [{ ...grass, speed: 0.9 }]), { size: 48 })
		setFoliage(based, 'grass', [0], 3)
		setFoliage(based, 'grass', [1], 2)
		expect(groundSpeedOfCell(based, 0.5, 0.5)).toBeCloseTo(0.5)
		expect(groundSpeedOfCell(based, 1.5, 0.5)).toBeCloseTo(0.75)
		based.dispose()
		const layered = await testWorld(grassGame({}, [{ ...grass, speed: 0.9 }]), { size: 48 })
		setFoliage(layered, 'grass', [1], 2)
		expect(groundSpeedOfCell(layered, 1.5, 0.5)).toBeCloseTo(0.9)
		layered.dispose()
	})

	it('walks slower through a thicket', async () => {
		const walked = async (value: number) => {
			const world = await testWorld(grassGame(), { size: 48 })
			setFoliage(world, 'grass', rect(0, 16, 48, 8), value)
			const unit = world.spawn('soldier', PLAYER, { x: 4, z: 20 })
			order(world, [unit], { type: 'move', point: { x: 40, z: 20 } })
			run(world, 2)
			const went = unit.pos.x - 4
			world.dispose()
			return went
		}
		const inGrass = await walked(2)
		const inThicket = await walked(3)
		// half the speed: a little under half the way, as it starts slower too
		expect(inThicket).toBeLessThan(inGrass * 0.55)
		expect(inThicket).toBeGreaterThan(inGrass * 0.35)
	})

	it('has the ways weighed again where the styles change, never where only the state does', async () => {
		const world = await testWorld(grassGame(), { size: 48 })
		const weighed = vi.spyOn(world.nav, 'groundChanged')
		setFoliage(world, 'grass', [5], 3)
		expect(weighed).toHaveBeenCalledWith([5], false)
		weighed.mockClear()
		world.setCells(STATE, [5, 6], FOLIAGE_STATE.burning)
		world.setCells(STATE, [5, 6], FOLIAGE_STATE.burnt)
		expect(weighed).not.toHaveBeenCalled()
		world.dispose()
		// a game whose styles slow nobody weighs nothing again
		const plain = await testWorld(
			grassGame({}, [defineCellLayer({ id: 'grass', name: 'Grass', values: [{ value: 1, name: 'Tall', foliage: { conceals: true } }] })]),
			{
				size: 48
			}
		)
		const never = vi.spyOn(plain.nav, 'groundChanged')
		setFoliage(plain, 'grass', [5], 1)
		expect(never).not.toHaveBeenCalled()
		plain.dispose()
	})
})

describe('grass and its state, kept', () => {
	/** A world of two teams, each a scout at its corner, a field of tall grass far from player 1, part of it cut */
	async function field(): Promise<World> {
		const map = createMap({ name: 'Field', width: 48, depth: 48, players: 2, game: 'fixture' })
		map.players[0].team = 1
		map.players[1].team = 2
		const world = await createWorldFromMap({ map, rules: grassGame(), seed: 1 })
		world.spawn('soldier', 1, { x: 6, z: 6 })
		world.spawn('soldier', 2, { x: 38, z: 38 })
		run(world, 0.2)
		return world
	}
	const at = (x: number, z: number) => z * 48 + x
	const patch = [at(36, 36), at(37, 36), at(36, 37)]

	it('in a save: the loaded world has both layers and hides as the one it was saved of', async () => {
		const { world, hidden } = await hidingWorld(2)
		world.setCells(STATE, rect(20, 20, 2, 6), FOLIAGE_STATE.cut)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: grassGame() })
		expect(foliageAt(loaded, 'grass', 20.5, 23)).toMatchObject({ value: 2, state: 'cut' })
		expect(foliageAt(loaded, 'grass', 23.5, 23)).toMatchObject({ value: 2, state: 'whole' })
		expect(loaded.isVisibleTo(loaded.entities.get(hidden.id)!, PLAYER)).toBe(false)
		expect(patchAt(loaded, 'grass', 20.5, 23)).toBe(0)
		// the cut cells grown back: hidden as before in both
		for (const each of [world, loaded]) each.setCells(STATE, rect(20, 20, 2, 6), FOLIAGE_STATE.whole)
		expect(patchAt(loaded, 'grass', 20.5, 23)).toBe(patchAt(world, 'grass', 20.5, 23))
		loaded.dispose()
		world.dispose()
	})

	it('through the fog: changed out of a team’s sight, both layers are told as they come into it', async () => {
		const world = await field()
		const far = new LocalSession(world, 1)
		far.snapshot()
		setFoliage(world, 'grass', patch, 2)
		world.setCells(STATE, patch, FOLIAGE_STATE.burnt)
		expect(rememberedCells(world, 1)).toEqual({
			grass: Object.fromEntries(patch.map((cell) => [cell, 0])),
			[STATE]: Object.fromEntries(patch.map((cell) => [cell, 0]))
		})
		const scout = [...world.entities.values()].find((entity) => entity.owner === 1)!
		world.place(scout, { x: 34, z: 34 })
		run(world, 0.2)
		const told = new Map<string, number[]>()
		for (const event of far.snapshot().events)
			if (event.type === 'cells')
				told.set(
					`${event.layer}:${event.value}`,
					[...event.at].sort((a, b) => a - b)
				)
		expect(told).toEqual(
			new Map([
				['grass:2', [...patch].sort((a, b) => a - b)],
				[`${STATE}:${FOLIAGE_STATE.burnt}`, [...patch].sort((a, b) => a - b)]
			])
		)
		// nothing more to tell after the first look
		expect(rememberedCells(world, 1)).toBeUndefined()
		far.dispose()
		world.dispose()
	})

	it('to a player who joins: the ground as the team knows it, both layers', async () => {
		const world = await field()
		setFoliage(world, 'grass', patch, 2)
		world.setCells(STATE, patch, FOLIAGE_STATE.cut)
		// near player 2's scout: player 2 sees it, player 1 does not
		const host = new SessionHost(world)
		const [nearClient, nearServer] = loopback()
		const [farClient, farServer] = loopback()
		host.connect(2, nearServer)
		host.connect(1, farServer)
		const near = await connect(nearClient, { rules: grassGame() })
		const far = await connect(farClient, { rules: grassGame() })
		expect(patch.map((cell) => near.terrain.cells.grass?.[cell])).toEqual([2, 2, 2])
		expect(patch.map((cell) => near.terrain.cells[STATE]?.[cell])).toEqual([2, 2, 2])
		expect(patch.map((cell) => far.terrain.cells.grass?.[cell] ?? 0)).toEqual([0, 0, 0])
		expect(patch.map((cell) => far.terrain.cells[STATE]?.[cell] ?? 0)).toEqual([0, 0, 0])
		near.dispose()
		far.dispose()
		host.dispose()
		world.dispose()
	})
})

describe('grass in the same game twice', () => {
	it('comes out the same twice and from a save, with units hiding, walking and the grass changing', async () => {
		const grassy = grassGame({ conceal: { rustle: true } })
		// the state changing as a fire or a mower would: a strip cut or grown back every tenth tick; and the thicket, which
		// slows, planted and grubbed up as the game goes, before the save and after it
		const mower: GamePack = {
			id: 'mower',
			systems: [
				{
					name: 'mower',
					phase: 'commands',
					update(world) {
						if (world.tick === 45) setFoliage(world, 'grass', rect(20, 20, 4, 12), 3)
						if (world.tick === 150) setFoliage(world, 'grass', rect(24, 26, 6, 4), 3)
						if (world.tick === 210) setFoliage(world, 'grass', rect(20, 20, 4, 6), 2)
						if (world.tick % 10) return
						const strip = (world.tick / 10) % 16
						world.setCells(STATE, rect(16 + strip, 16, 1, 16), world.tick % 20 ? FOLIAGE_STATE.cut : FOLIAGE_STATE.whole)
					}
				}
			]
		}
		const game: Rules = { ...grassy, packs: [...grassy.packs!, mower] }
		const report = await checkDeterminism(
			async () => {
				// the field painted in play, as the units walk in: a world loaded from a save cuts the ways of the slowing
				// thicket whole, the same as those of the world that went on
				const world = await testWorld(game, { terrain: flatTerrain(64) })
				world.step()
				setFoliage(world, 'grass', rect(16, 16, 16, 16), 2)
				setFoliage(world, 'grass', rect(28, 16, 4, 16), 4)
				for (let i = 0; i < 6; i++) {
					world.spawn('soldier', PLAYER, { x: 8 + i, z: 24 })
					world.spawn('archer', ENEMY, { x: 22 + (i % 3) * 2, z: 20 + Math.floor(i / 3) * 4 })
				}
				world.spawn('giant', ENEMY, { x: 30, z: 24 })
				for (const unit of [...world.units.values()].filter((entity) => entity.owner === PLAYER))
					order(world, [unit], { type: 'attackMove', point: { x: 48, z: 24 } })
				return world
			},
			{ ticks: 300, from: 90, rules: game, every: 30 }
		)
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})
})
