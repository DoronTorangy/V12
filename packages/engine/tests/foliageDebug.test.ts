/**
 * The debug commands of grass and bushes (the editor's Play here): a layer's grass set alight, put out, cut and grown
 * back in a circle (`debug.foliage`), refused without the pack or the layer; the wind turned
 * (`debug.wind`); a layer's styles put in the place of the game's while it plays (`debug.cellStyles`), so that a style
 * that stops hiding shows who stands in it at once, and one that slows weighs the ways again
 */
import { describe, expect, it } from 'vitest'
import {
	type CellLayerDef,
	defineCellLayer,
	environmentChanged,
	FOLIAGE_STATE,
	foliageAt,
	foliagePack,
	foliageStateLayer,
	groundSpeedOfCell,
	LocalSession,
	patchAt,
	type Rules,
	type SessionEvent,
	setFoliage,
	type World
} from '@v12-engine/engine'
import { foliageRuined } from '@v12-engine/engine'
import { cellStylesCommand, foliageCommand, windCommand } from '@v12-engine/engine/debug'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const STATE = foliageStateLayer('grass')

const grass: CellLayerDef = defineCellLayer({
	id: 'grass',
	name: 'Grass',
	values: [
		{ value: 1, name: 'Dry grass', foliage: { flammable: 1, burns: 4 } },
		{ value: 2, name: 'Tall grass', foliage: { conceals: true, flammable: 1, burns: 6 } }
	]
})

function grassGame(pack = true): Rules {
	const fixture = fixtureGame()
	return { ...fixture, cellLayers: [grass], packs: [...fixture.packs!, ...(pack ? [foliagePack({ layer: 'grass' })] : [])] }
}

const rect = (x: number, z: number, width: number, depth: number) => ({ kind: 'rect' as const, x: x + width / 2, z: z + depth / 2, width, depth })

const said = (events: SessionEvent[]) =>
	events
		.filter((event) => event.type === 'message')
		.map((event) => (event as { message: { key: string; params?: { why?: string } } }).message)
		.map((message) => message.params?.why ?? message.key)

/** How many cells of the state layer hold a value */
const count = (world: World, value: number) => (world.terrain.cells[STATE] ?? []).reduce((sum: number, each: number) => sum + (each === value ? 1 : 0), 0)

async function field(game = grassGame()) {
	const world = await testWorld(game, { size: 48 })
	setFoliage(world, 'grass', rect(10, 10, 20, 20), 1)
	const session = new LocalSession(world, PLAYER, { debug: true })
	return { world, session }
}

describe('the foliage brush of the debug tools', () => {
	it('sets grass alight in a circle, puts it out, and cuts it', async () => {
		const { world, session } = await field()
		session.send(foliageCommand.make({ act: 'ignite', layer: 'grass', point: { x: 20, z: 20 }, radius: 2 }))
		run(world, 0.1)
		expect(count(world, FOLIAGE_STATE.burning)).toBeGreaterThan(8)
		expect(foliageAt(world, 'grass', 20.5, 20.5)?.burning).toBe(true)
		session.send(foliageCommand.make({ act: 'extinguish', layer: 'grass', point: { x: 20, z: 20 }, radius: 6 }))
		run(world, 0.05)
		expect(count(world, FOLIAGE_STATE.burning)).toBe(0)
		expect(foliageAt(world, 'grass', 20.5, 20.5)?.state).toBe('burnt')
		// cut: through ruin, as a firebreak cuts
		session.send(foliageCommand.make({ act: 'cut', layer: 'grass', point: { x: 12, z: 12 }, radius: 1.5 }))
		run(world, 0.05)
		expect(foliageAt(world, 'grass', 12.5, 12.5)?.state).toBe('cut')
		expect(said(session.snapshot().events)).toEqual([])
		world.dispose()
	})

	it('grows grass back, ruin and regrow being built (GR12)', async () => {
		const { world, session } = await field()
		world.setCells(STATE, rect(10, 10, 4, 4), FOLIAGE_STATE.burnt)
		const ruined: string[] = []
		world.events.on(foliageRuined, ({ how }) => ruined.push(how))
		session.send(foliageCommand.make({ act: 'regrow', layer: 'grass', point: { x: 12, z: 12 }, radius: 3 }))
		run(world, 0.05)
		expect(foliageAt(world, 'grass', 12.5, 12.5)?.state).toBe('whole')
		// the brush's cut is ruin's
		session.send(foliageCommand.make({ act: 'cut', layer: 'grass', point: { x: 12, z: 12 }, radius: 1.5 }))
		run(world, 0.05)
		expect(foliageAt(world, 'grass', 12.5, 12.5)?.state).toBe('cut')
		expect(ruined).toEqual(['cut'])
		expect(said(session.snapshot().events)).toEqual([])
		world.dispose()
	})

	it('is refused without the foliage pack, for a layer the game has not, and to who may not use the debug tools', async () => {
		const { world, session } = await field(grassGame(false))
		session.send(foliageCommand.make({ act: 'ignite', layer: 'grass', point: { x: 20, z: 20 }, radius: 2 }))
		run(world, 0.05)
		expect(said(session.snapshot().events)[0]).toMatch(/no foliage pack/)
		world.dispose()

		const other = await field()
		other.session.send(foliageCommand.make({ act: 'ignite', layer: 'reeds', point: { x: 20, z: 20 }, radius: 2 }))
		const plain = new LocalSession(other.world, ENEMY)
		plain.send(foliageCommand.make({ act: 'ignite', layer: 'grass', point: { x: 20, z: 20 }, radius: 2 }))
		run(other.world, 0.05)
		expect(said(other.session.snapshot().events)[0]).toMatch(/no layer of cells "reeds"/)
		expect(said(plain.snapshot().events)).toEqual(['debugNotAllowed'])
		expect(count(other.world, FOLIAGE_STATE.burning)).toBe(0)
		other.world.dispose()
	})
})

describe('the wind of the debug tools', () => {
	it('turns the world’s wind and makes it stronger, what is not said kept', async () => {
		const { world, session } = await field()
		const told: { wind?: unknown }[] = []
		world.events.on(environmentChanged, ({ environment }) => told.push(environment as { wind?: unknown }))
		session.send(windCommand.make({ strength: 0.7, around: 450 }))
		run(world, 0.05)
		expect(told.at(-1)?.wind).toEqual({ around: 90, strength: 0.7 })
		session.send(windCommand.make({ strength: 2 }))
		run(world, 0.05)
		expect(told.at(-1)?.wind).toEqual({ around: 90, strength: 1 })
		world.dispose()
	})
})

describe('a layer’s styles pushed into a game playing', () => {
	it('hides or shows who stands in a style at once, and slows the ground where its speed changed', async () => {
		const world = await testWorld(grassGame(), { size: 64 })
		setFoliage(world, 'grass', rect(20, 20, 6, 6), 2)
		const hidden = world.spawn('soldier', ENEMY, { x: 23, z: 23 })
		const watcher = world.spawn('soldier', PLAYER, { x: 30, z: 23 })
		order(world, [hidden, watcher], { type: 'hold' })
		run(world, 0.2)
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(false)
		const session = new LocalSession(world, PLAYER, { debug: true })
		const values = grass.values!.map((value) => (value.value === 2 ? { ...value, foliage: { ...value.foliage, conceals: false, speed: 0.5 } } : value))
		session.send(cellStylesCommand.make({ layer: 'grass', values }))
		run(world, 0.1)
		expect(patchAt(world, 'grass', 23, 23)).toBe(0)
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(true)
		expect(foliageAt(world, 'grass', 23, 23)?.style).toMatchObject({ conceals: false, speed: 0.5 })
		expect(groundSpeedOfCell(world, 23, 23)).toBeCloseTo(0.5)
		// and back: hidden again
		session.send(cellStylesCommand.make({ layer: 'grass', values: grass.values! }))
		run(world, 0.1)
		expect(patchAt(world, 'grass', 23, 23)).toBeGreaterThan(0)
		expect(world.isVisibleTo(hidden, PLAYER)).toBe(false)
		world.dispose()
	})

	it('is refused for a layer the game has not, or values that are none', async () => {
		const world = await testWorld(grassGame(), { size: 32 })
		const session = new LocalSession(world, PLAYER, { debug: true })
		session.send(cellStylesCommand.make({ layer: 'reeds', values: [] }))
		run(world, 0.05)
		expect(said(session.snapshot().events)[0]).toMatch(/no layer of cells "reeds"/)
		expect(() => cellStylesCommand.make({ layer: 'grass', values: [{ value: 0, name: 'Nothing' }] })).not.toThrow()
		const before = world.registry.cellLayers
		session.send({ type: 'debug.cellStyles', layer: 'grass', values: [{ value: 3, name: 'Bad', foliage: { flammable: 4 } }] } as never)
		run(world, 0.05)
		expect(world.registry.cellLayers).toBe(before)
		world.dispose()
	})
})
