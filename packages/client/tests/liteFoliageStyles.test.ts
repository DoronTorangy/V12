/**
 * The lite twin of `foliageStyles.test.ts`, in part: styles of grass changed in place on the lite `FoliageView` over
 * the test renderer (`@v12-engine/render/testing`). A look taken in place (`relook`, `setScreen`) lays again only the
 * chunks holding the styles a change reaches, and nothing for what the shader reads (the sway: the style table; the
 * shakes, the levels, the sound); a style taken away is drawn as the layer, one said false not at all; the grass shaken
 * and laid flat from code (`disturb`, `flatten`: the walked texture, nothing laid); a value the game does not name
 * drawn as the layer and said once; styles as data (`readMapBushes`, `readCellLayersFile`).
 *
 * And over the lite layers (`LiteCellLayers`, the lite client's `client.cellLayers`): a screen's handle on a layer
 * (`client.foliage(layer)`, the client's `foliageHandle` over them), and a look given anew (`set`: the game's file
 * again, the rules' `setEnvironment` through `MapLook`) taken in place, this screen's changes still over it.
 */
import { createWorld, LocalSession, type MapEnvironment, type Rules, Terrain } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { createTestRenderer } from '@v12-engine/render/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { CELL_LAYERS_FILE, type CellLayersFile, layCellLayers, readCellLayersFile } from '#client/client/cellLayersFile'
import { layFiles, relayFile } from '#client/client/files/viewFile'
import { foliageHandle, type FoliageHandleViews } from '#client/client/foliageHandle'
import type { FoliageLook } from '#client/client/foliageLook'
import { foliage as clientFoliage } from '#client/client/foliageSource'
import { SWAY_STEP } from '#client/client/foliageTextures'
import { MapLook } from '#client/client/game/mapLook'
import { readMapBushes } from '#client/client/maps/mapBushes'
import { FoliageView } from '#client/lite/foliage/index'
import { foliage, groundPaint, LiteCellLayers } from '#client/lite/layers/index'
import { flatTerrain, PLAYER, run } from './helpers'

const SIZE = 64
/** The chunks (of 16 cells: 4 by 4 of them) that hold style 2: all of the first, and a cell of the sixth */
const CHUNKS_OF_2 = [0, 5]

function grassCells(): Uint8Array {
	const cells = new Uint8Array(SIZE * SIZE).fill(1)
	for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) cells[z * SIZE + x] = 2
	cells[20 * SIZE + 20] = 2
	return cells
}

async function screen(look: FoliageLook, values?: number[]) {
	const renderer = createTestRenderer({ map: { width: SIZE, depth: SIZE } })
	Object.assign(renderer.camera, { position: [SIZE / 2, 30, SIZE / 2 - 20], target: [SIZE / 2, 0, SIZE / 2] })
	const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)), undefined, { cells: { grass: grassCells() } })
	const logged: string[] = []
	const view = new FoliageView(
		{ layer: 'grass', renderer, terrain, cells: () => terrain.cells.grass, log: (message) => void logged.push(message), values: values && (() => values) },
		look
	)
	view.lay()
	await view.ready
	const laid = () => view.chunks!.laidCount
	const copies = (key: number) => {
		const chunk = (view as unknown as { grass: { extras: Float32Array; matrices: Float32Array; count: number }[][] }).grass[0][key]
		const out: { style: number; color: number[]; tall: number }[] = []
		for (let i = 0; i < (chunk?.count ?? 0); i++)
			out.push({ style: chunk.extras[i * 8 + 4], color: [...chunk.extras.subarray(i * 8, i * 8 + 3)], tall: chunk.matrices[i * 16 + 5] })
		return out
	}
	return { view, terrain, laid, copies, logged }
}

const tipOf = (copies: { style: number; color: number[] }[], style: number) => copies.find((copy) => copy.style === style)?.color
const tallest = (copies: { style: number; tall: number }[], style: number) =>
	Math.max(...copies.filter((copy) => copy.style === style).map((copy) => copy.tall))
const LAYER_TALLEST = 1.3 * 1.25

describe('styles of grass changed in place (foliageStyles.test.ts)', () => {
	const look: FoliageLook = { density: 2, styles: { 2: { height: 2, colors: { tip: [0.9, 0.8, 0.2] } } } }
	const styled = (style: FoliageLook | false): FoliageLook => ({ ...look, styles: { 2: style } })

	it('draws the look, each style over the layer: every cell its copies', async () => {
		const { view, copies } = await screen(look)
		expect(view.drawn).toBe(SIZE * SIZE * 2)
		expect(view.chunks!.laidCount).toBe(16)
		expect(tallest(copies(0), 2)).toBeGreaterThan(LAYER_TALLEST)
	})

	it('lays again only the chunks holding a style whose copies change, and nothing where only the shader’s part changes', async () => {
		const { view, laid, copies } = await screen(look)
		const before = laid()
		// a colour: in the copies' buffers, so the chunks with the style, and only those
		expect(view.relook(styled({ height: 2, colors: { tip: [0.1, 0.2, 0.9] } }))).toBe(true)
		expect(laid() - before).toBe(CHUNKS_OF_2.length)
		const tip = tipOf(copies(0), 2)!
		expect(tip[2]).toBeGreaterThan(tip[0])
		// the sway: the style table's, read as it draws: nothing laid, the table written
		const after = laid()
		expect(view.relook(styled({ height: 2, colors: { tip: [0.1, 0.2, 0.9] }, wind: { sway: 0.5 } }))).toBe(true)
		expect(laid()).toBe(after)
		expect(view.styleTable.get(2, 0, 0)).toBe(0.5 * SWAY_STEP)
		// how it is shaken, the levels, the sound: nothing laid
		const changed = { ...styled({ height: 2, colors: { tip: [0.1, 0.2, 0.9] }, wind: { sway: 0.5 } }), walked: { bend: 2.5 }, levels: { mid: 30, far: 60 }, sound: 'swish' }
		expect(view.relook(changed)).toBe(true)
		expect(laid()).toBe(after)
		expect(view.shake.strength).toBe(2.5)
		// how many to a cell, for the layer: every chunk, each holding a style that has it from the layer
		expect(view.relook({ ...changed, density: 3 })).toBe(true)
		expect(laid() - after).toBe(16)
		expect(view.drawn).toBe(SIZE * SIZE * 3)
	})

	it('draws a style as the layer once its own look is taken away, and none of a style said false', async () => {
		const { view, laid, copies } = await screen(look)
		const before = laid()
		view.relook({ density: 2 })
		expect(laid() - before).toBe(CHUNKS_OF_2.length)
		expect(tallest(copies(0), 2)).toBeLessThanOrEqual(LAYER_TALLEST + 1e-5)
		view.relook(styled(false))
		expect(copies(0)).toEqual([])
		view.relook(styled({ height: 3 }))
		expect(copies(0)).toHaveLength(16 * 16 * 2)
	})

	it('keeps this screen’s changes over a look given anew, which is taken in place', async () => {
		const { view, laid } = await screen(look)
		// this screen's change: style 2's foot red, over whatever look it is given
		view.setScreen((given) => ({ ...given, styles: { ...given.styles, 2: { ...(given.styles?.[2] || {}), colors: { foot: [1, 0, 0] } } } }))
		const before = laid()
		expect(view.relook({ density: 2, styles: { 2: { height: 4 } } })).toBe(true)
		const style = view.drawnLook.styles?.[2]
		expect(style).toMatchObject({ colors: { foot: [1, 0, 0] } })
		expect(laid() - before).toBe(CHUNKS_OF_2.length)
		// the same again: nothing laid
		view.relook({ density: 2, styles: { 2: { height: 4 } } })
		expect(laid() - before).toBe(CHUNKS_OF_2.length)
	})

	it('is made anew for models in place of grass: not taken in place', async () => {
		const { view } = await screen(look)
		expect(view.relook({ ...look, models: [{ src: 'forest/bush.glb' }] })).toBe(false)
	})

	it('shakes the grass at a place, and lays it flat on this screen: the walked texture, nothing laid', async () => {
		const { view, laid } = await screen(look)
		const before = laid()
		view.disturb(30, 30, 2)
		expect(view.shake.active).toBe(1)
		expect(view.walk!.pushedAt(30 * SIZE + 30)).toBeGreaterThan(0)
		view.flatten([30 * SIZE + 30])
		view.flatten([5], 0.5)
		expect(view.walk!.laidAt(30 * SIZE + 30)).toBe(255)
		expect(view.walk!.laidAt(5)).toBe(128)
		expect(view.walk!.laidAt(0)).toBe(0)
		expect(laid()).toBe(before)
	})
})

describe('a value on cells the game does not name (foliageStyles.test.ts)', () => {
	it('is drawn as the layer, whatever look the style has, and said once', async () => {
		const { view, copies, logged } = await screen({ styles: { 2: { height: 5, colors: { tip: [1, 0, 0] } } } }, [1])
		expect(tallest(copies(0), 2)).toBeLessThanOrEqual(LAYER_TALLEST + 1e-5)
		expect(logged).toEqual([expect.stringMatching(/value 2.*does not name.*as the layer/)])
		view.relook({ density: 4, styles: { 2: { height: 5, colors: { tip: [1, 0, 0] } } } })
		view.lay()
		expect(logged).toHaveLength(1)
	})
})

describe('styles as data (foliageStyles.test.ts: cellLayers.json, MapEnvironment.bushes)', () => {
	it('are read, each style checked as the layer’s look', () => {
		expect(readMapBushes({ density: 2, styles: { 2: { height: 2, tip: [1, 1, 0], shake: { who: 'friends' } }, 3: false } }, 'grass')).toEqual({
			density: 2,
			styles: { 2: { height: 2, tip: [1, 1, 0], shake: { who: 'friends' } }, 3: false }
		})
		expect(() => readMapBushes({ styles: { 0: {} } }, 'grass')).toThrow(/grass\.styles\.0: a style is a value from 1 to 255/)
		expect(() => readMapBushes({ styles: { 256: {} } }, 'grass')).toThrow(/1 to 255/)
		expect(() => readMapBushes({ styles: { x: {} } }, 'grass')).toThrow(/1 to 255/)
		expect(() => readMapBushes({ styles: [] }, 'grass')).toThrow(/by their value/)
		expect(() => readMapBushes({ styles: { 2: 'tall' } }, 'grass')).toThrow(/grass\.styles\.2 is a look/)
		expect(() => readMapBushes({ styles: { 2: { tip: [2, 0, 0] } } }, 'grass')).toThrow(/grass\.styles\.2\.tip/)
		expect(() => readMapBushes({ styles: { 2: { styles: {} } } }, 'grass')).toThrow(/grass\.styles\.2\.styles: not a field/)
		expect(readCellLayersFile({ grass: { styles: { 4: { density: 1 } } } })).toEqual({ grass: { styles: { 4: { density: 1 } } } })
	})

})

const made: (() => void)[] = []
afterEach(() => {
	for (const undo of made.splice(0)) undo()
})

/** A screen's layers on the renderer (`LiteCellLayers`), `grass` drawn with the look given, and its handle on it */
async function layers(look: Parameters<typeof foliage>[0], values?: number[]) {
	const renderer = createTestRenderer({ map: { width: SIZE, depth: SIZE } })
	Object.assign(renderer.camera, { position: [SIZE / 2, 30, SIZE / 2 - 20], target: [SIZE / 2, 0, SIZE / 2] })
	const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)), undefined, { cells: { grass: grassCells() } })
	const logged: string[] = []
	const views = new LiteCellLayers(renderer, terrain, { grass: foliage(look) }, { log: (message) => void logged.push(message), values: values && (() => values) })
	made.push(() => views.dispose())
	const part = () => views.of('grass').find((each) => each instanceof FoliageView) as FoliageView
	const handle = foliageHandle(views as unknown as FoliageHandleViews, 'grass')!
	await part().ready
	const laid = () => part().chunks!.laidCount
	const copies = (key: number) => {
		const chunk = (part() as unknown as { grass: { extras: Float32Array; count: number }[][] }).grass[0][key]
		const out: { style: number; color: number[] }[] = []
		for (let i = 0; i < (chunk?.count ?? 0); i++) out.push({ style: chunk.extras[i * 8 + 4], color: [...chunk.extras.subarray(i * 8, i * 8 + 3)] })
		return out
	}
	return { views, part, handle, laid, copies, logged }
}

describe('a screen’s handle on a layer of grass (foliageStyles.test.ts: client.foliage, over LiteCellLayers)', () => {
	const look: FoliageLook = { density: 2, styles: { 2: { height: 2, colors: { tip: [0.9, 0.8, 0.2] } } } }

	it('reads the look as drawn, each style over the layer, and the values with a look of their own', async () => {
		const { handle } = await layers(look)
		expect(handle.layer).toBe('grass')
		expect(handle.look).toEqual(look)
		expect(handle.style(2)).toEqual({ density: 2, height: 2, colors: { tip: [0.9, 0.8, 0.2] } })
		expect(handle.style(1)).toEqual({ density: 2 })
		expect(handle.styles()).toEqual([2])
		expect(handle.stats.chunks).toBe(16)
		expect(handle.stats.instances).toBe(SIZE * SIZE * 2)
	})

	it('lays again only the chunks holding a style whose copies change, and nothing where only the shader’s part changes', async () => {
		const { handle, part, laid, copies } = await layers(look)
		const told: number[] = []
		made.unshift(handle.onChange(() => told.push(laid())))
		const before = laid()
		const first = part()
		handle.setStyle(2, { colors: { tip: [0.1, 0.2, 0.9] } })
		expect(laid() - before).toBe(CHUNKS_OF_2.length)
		expect(part()).toBe(first)
		expect(handle.style(2)).toMatchObject({ height: 2, colors: { tip: [0.1, 0.2, 0.9] } })
		const tip = tipOf(copies(0), 2)!
		expect(tip[2]).toBeGreaterThan(tip[0])
		const after = laid()
		handle.setStyle(2, { wind: { sway: 0.5 } })
		expect(laid()).toBe(after)
		expect(part().styleTable.get(2, 0, 0)).toBe(0.5 * SWAY_STEP)
		handle.setLook({ walked: { bend: 2.5 }, levels: { mid: 30, far: 60 }, sound: 'swish' })
		expect(laid()).toBe(after)
		expect(part().shake.strength).toBe(2.5)
		handle.setLook({ density: 3 })
		expect(laid() - after).toBe(16)
		expect(handle.stats.instances).toBe(SIZE * SIZE * 3)
		expect(told).toHaveLength(4)
	})

	it('draws a style as the layer once its own look is taken away, and none of a style said false', async () => {
		const { handle, laid, copies } = await layers(look)
		const before = laid()
		handle.removeStyle(2)
		expect(handle.styles()).toEqual([])
		expect(handle.style(2)).toEqual({ density: 2 })
		expect(laid() - before).toBe(CHUNKS_OF_2.length)
		handle.setStyle(2, false)
		expect(handle.style(2)).toBe(false)
		expect(copies(0)).toEqual([])
		handle.setStyle(2, { height: 3 })
		expect(handle.style(2)).toEqual({ density: 2, height: 3 })
		expect(copies(0)).toHaveLength(16 * 16 * 2)
	})

	it('keeps this screen’s changes over a look given anew (client.cellLayers.set), which is taken in place', async () => {
		const { views, handle, part, laid } = await layers(look)
		handle.setStyle(2, { colors: { foot: [1, 0, 0] } })
		const first = part()
		const before = laid()
		views.set('grass', foliage({ density: 2, styles: { 2: { height: 4 } } }))
		expect(part()).toBe(first)
		expect(handle.style(2)).toEqual({ density: 2, height: 4, colors: { foot: [1, 0, 0] } })
		expect(laid() - before).toBe(CHUNKS_OF_2.length)
		views.set('grass', foliage({ density: 2, styles: { 2: { height: 4 } } }))
		expect(laid() - before).toBe(CHUNKS_OF_2.length)
		// a look of the client's `foliage` (a game's code for Babylon, its file laid over it): drawn by the renderer's grass
		views.set('grass', clientFoliage({ density: 2, styles: { 2: { height: 5 } } }) as never)
		expect(part()).toBe(first)
		expect(handle.style(2)).toEqual({ density: 2, height: 5, colors: { foot: [1, 0, 0] } })
	})

	it('makes the layer again where its parts cannot take the look in place, and goes on from there', async () => {
		const { views, handle, part } = await layers(look)
		const first = part()
		// grass and a paint: two parts for one, made anew
		views.set('grass', [foliage({ density: 1 }), groundPaint({ color: [0.2, 0.3, 0.1] })])
		expect(part()).not.toBe(first)
		expect(views.of('grass')).toHaveLength(2)
		expect(handle.look).toEqual({ density: 1 })
		handle.setStyle(2, { height: 3 })
		expect(handle.style(2)).toEqual({ density: 1, height: 3 })
	})

	it('makes the layer again for models in place of grass, and goes on from there', async () => {
		const { handle, part } = await layers(look)
		const first = part()
		handle.setLook({ models: [{ src: 'forest/bush.glb' }] })
		// (made anew with the look drawn: its models are the scenery's, which the lite client does not hand the layers yet)
		expect(part()).not.toBe(first)
		expect(handle.look.models).toEqual([{ src: 'forest/bush.glb' }])
		handle.setLook({ models: [] })
		expect(handle.style(2)).toMatchObject({ height: 2 })
	})

	it('shakes the grass at a place, and lays it flat on this screen: the walked texture, nothing laid', async () => {
		const { handle, part, laid } = await layers(look)
		const before = laid()
		handle.disturb({ x: 30, z: 30 }, 2)
		expect(part().shake.active).toBe(1)
		expect(part().walk!.pushedAt(30 * SIZE + 30)).toBeGreaterThan(0)
		handle.flatten({ kind: 'circle', x: 30.5, z: 30.5, radius: 1 })
		handle.flatten([5], 0.5)
		expect(part().walk!.laidAt(30 * SIZE + 30)).toBe(255)
		expect(part().walk!.laidAt(5)).toBe(128)
		expect(part().walk!.laidAt(0)).toBe(0)
		expect(laid()).toBe(before)
	})

	it('is none for a layer drawn without grass, and one a layer', async () => {
		const { views, handle } = await layers(look)
		expect(foliageHandle(views as unknown as FoliageHandleViews, 'grass')).toBe(handle)
		expect(foliageHandle(views as unknown as FoliageHandleViews, 'water')).toBeUndefined()
	})

	it('takes a look given as a function of the part’s context', async () => {
		const { handle } = await layers((context) => ({ density: 1, height: context.terrain.width / 32 }))
		expect(handle.look).toEqual({ density: 1, height: 2 })
		expect(handle.stats.instances).toBe(SIZE * SIZE)
	})

	it('says once, and draws nothing of, a part made for Babylon’s scene', async () => {
		const { views, logged } = await layers(look)
		const babylon = () => {
			throw new Error('no scene')
		}
		views.set('grass', [babylon as never, foliage(look)])
		views.set('grass', [babylon as never, foliage(look)])
		expect(views.of('grass')).toHaveLength(1)
		expect(logged.filter((line) => /threw as it was made/.test(line))).toHaveLength(1)
	})
})

describe('a look given anew (foliageStyles.test.ts: client.cellLayers.set, over LiteCellLayers)', () => {
	it('the game’s file laid over the code’s style by style, and taken again while it runs lays only the chunks it reaches', async () => {
		const code = { grass: foliage({ density: 2, styles: { 2: { height: 2 }, 3: { density: 5 } } }) }
		const first: CellLayersFile = { grass: { styles: { 2: { tip: [0.9, 0.8, 0.2] } } } }
		const view = layFiles({ units: { looks: {} }, ground: { cellLayers: code as never } }, [[CELL_LAYERS_FILE, first]])
		const { views, handle, laid } = await layers(undefined)
		views.set('grass', (view.ground!.cellLayers as Record<string, never>).grass)
		expect(handle.look).toEqual({ density: 2, styles: { 2: { height: 2, colors: { tip: [0.9, 0.8, 0.2] } }, 3: { density: 5 } } })
		const world = { cellLayers: views } as never
		const before = laid()
		const was = relayFile(view, CELL_LAYERS_FILE, { grass: { styles: { 2: { tip: [0.2, 0.3, 0.9] } } } })
		CELL_LAYERS_FILE.world!(world, view, was, {})
		expect(handle.style(2)).toEqual({ density: 2, height: 2, colors: { tip: [0.2, 0.3, 0.9] } })
		expect(laid() - before).toBe(CHUNKS_OF_2.length)
		const now = laid()
		CELL_LAYERS_FILE.world!(world, view, relayFile(view, CELL_LAYERS_FILE, { grass: { styles: { 2: { tip: [0.2, 0.3, 0.9] }, 3: { height: 9 } } } }), {})
		expect(handle.style(3)).toEqual({ density: 5, height: 9 })
		expect(laid()).toBe(now)
		expect(layCellLayers(code as never, {}).grass).toBe(code.grass)
	})

	it('the rules’ styles (world.setEnvironment) reach every screen, laid over the game’s look there, the chunks of the style alone laid again', async () => {
		const rules: Rules = {
			...fixtureGame(),
			cellLayers: [
				{
					id: 'grass',
					name: 'Grass',
					values: [
						{ value: 1, name: 'Meadow' },
						{ value: 2, name: 'Tall' }
					]
				}
			]
		}
		const world = await createWorld({
			terrain: flatTerrain(32),
			rules,
			seed: 1,
			players: [
				{ id: PLAYER, name: 'One', team: 1, color: [0, 0, 1] },
				{ id: 2, name: 'Two', team: 2, color: [1, 0, 0] }
			]
		})
		made.push(() => world.dispose())
		const screens = await Promise.all([PLAYER, 2].map(async (player) => {
			const session = new LocalSession(world, player)
			const drawn = await layers({ density: 2, styles: { 2: { height: 2 } } }, [1, 2])
			// (the lite client's: the game's lite layers under the map's bushes)
			const look = new MapLook({ apply: () => undefined }, drawn.views as never, { ground: { cellLayers: { grass: drawn.views.looks('grass')[0] } as never } }, {})
			return { session, drawn, look }
		}))
		const bushes = { grass: { styles: { 2: { tip: [0.1, 0.9, 0.1] } } } } as unknown as MapEnvironment['bushes']
		world.setEnvironment({ bushes }, { over: 4 })
		run(world, 0.1)
		for (const { session, drawn, look } of screens) {
			const told = session.snapshot().events.filter((event) => event.type === 'environment')
			const last = told.at(-1) as { environment: MapEnvironment; over?: number }
			expect(last.over).toBe(4)
			const before = drawn.laid()
			const first = drawn.part()
			look.replace(last.environment, { over: last.over })
			expect(drawn.part()).toBe(first)
			expect(drawn.handle.style(2)).toEqual({ density: 2, height: 2, colors: { tip: [0.1, 0.9, 0.1] } })
			expect(drawn.laid() - before).toBe(CHUNKS_OF_2.length)
		}
	})
})
