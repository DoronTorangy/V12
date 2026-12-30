/**
 * The lite twin of `modelMaterials.test.ts` and `unitMaterials.test.ts`: a model's materials as its look says
 * (`ModelDef.material`) and one unit's own (`kit.setMaterial`) on the renderer's units (`lite/units`). What a look says
 * of a material, the keys it is kept by and one unit's own laid over its model are the client's own functions, with no
 * renderer in them (`client/materialDefs.ts`); the def laid over a material of a model's file is the units' kind's
 * (`materialSaid`: its colour, its picture's times it, what shines, both sides), a model's copies kept apart by what it
 * says (`modelKey`), and what the units' kind has not (a PBR material's metal and roughness, a normal map,
 * highlights, how opaque) said once. One unit's own: kept on it by name, taken off with null, drawn again once its model with them is read (another model: a crowd of its own far off), the
 * last asked drawn, what it was doing going on. Each `describe` names the old file
 */
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GameState } from '#client/client/GameState'
import { clientLog } from '#client/client/log'
import type { ModelDef } from '#client/client/looks'
import { readLooksEntry, readMaterialDef } from '#client/client/looksFile'
import { materialDefKey, materialDefOf, modelMaterialsKey, withMaterials } from '#client/client/materialDefs'
import type { ModelMaterial } from '#client/lite/scenery/gltf'
import type { UnitVisual } from '#client/lite/units/looks'
import { fileMaterial, highlightsOf, materialSaid, modelKey, rimOf } from '#client/lite/units/models'
import { SceneryModels, sceneryMaterialSaid } from '#client/lite/scenery/models'
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'

const file = (name = 'armor'): ModelMaterial => ({
	name,
	colour: [1, 1, 1],
	image: 0,
	alpha: 'opaque',
	alphaCutOff: 0.5,
	doubleSided: false,
	emissive: [0, 0, 0]
})

describe('modelMaterials.test.ts: what a look says of a material', () => {
	const knight: ModelDef = { src: 'knight.glb', scale: 1, material: { '*': { color: [0.5, 0.5, 0.5], roughness: 0.4 }, armor: { color: [1, 0, 0] } } }

	it('is what it says of every one, with the name’s own over it', () => {
		expect(materialDefOf(knight, 'armor')).toEqual({ color: [1, 0, 0], roughness: 0.4 })
		expect(materialDefOf(knight, 'cloth')).toEqual({ color: [0.5, 0.5, 0.5], roughness: 0.4 })
		expect(materialDefOf({ src: 'a.glb', scale: 1 } as ModelDef, 'armor')).toBeUndefined()
	})

	it('is kept by what it says', () => {
		expect(materialDefKey(undefined)).toBe('')
		expect(materialDefKey({ color: [1, 0, 0] })).toBe(materialDefKey({ color: [1, 0, 0] }))
		expect(materialDefKey({ color: [1, 0, 0] })).not.toBe(materialDefKey({ color: [0, 1, 0] }))
		expect(modelMaterialsKey(knight)).toContain('armor=')
		expect(modelMaterialsKey({ src: 'a.glb', scale: 1 } as ModelDef)).toBe('')
	})
})

describe('modelMaterials.test.ts: a material dressed as its def says (the units’ kind)', () => {
	afterEach(() => vi.restoreAllMocks())

	it('takes its colour (its picture’s times it), what shines, both sides', () => {
		const dressed = materialSaid(file(), { color: [1, 0.5, 0], emissive: [0, 0, 1], backFaces: true }, 'a.glb')
		expect(dressed.colour).toEqual([1, 0.5, 0])
		expect(dressed.emissive).toEqual([0, 0, 1])
		expect(dressed.doubleSided).toBe(true)
		// its picture kept: the colour multiplies it in the kind's shader
		expect(dressed.image).toBe(0)
	})

	it('has the colour its file multiplies its picture by only where the look asks for it, under what the look says', () => {
		const leaves: ModelMaterial = { ...file('leaves'), pictureColour: [0.3, 0.6, 0.2] }
		const oak: ModelDef = { src: 'oak.glb', scale: 1 }
		expect(fileMaterial(oak, leaves).colour).toEqual([1, 1, 1])
		const asked: ModelDef = { ...oak, fileColours: true }
		expect(fileMaterial(asked, leaves).colour).toEqual([0.3, 0.6, 0.2])
		expect(fileMaterial(asked, file()).colour).toEqual([1, 1, 1])
		expect(materialSaid(fileMaterial(asked, leaves), { color: [1, 0, 0] }, 'oak.glb').colour).toEqual([1, 0, 0])
		expect(modelKey(asked)).not.toBe(modelKey(oak))
	})

	it('leaves what it does not say as made', () => {
		const made = { ...file(), colour: [0.3, 0.3, 0.3] as [number, number, number] }
		const dressed = materialSaid(made, { emissive: [1, 1, 1] }, 'b.glb')
		expect(dressed.colour).toEqual([0.3, 0.3, 0.3])
		expect(dressed.doubleSided).toBe(false)
	})

	it('takes a standard one’s highlights, a PBR one’s metal and roughness, each of its own sort alone, a normal map, how opaque', () => {
		const def = {
			color: [0, 1, 0] as [number, number, number],
			specular: [0.2, 0.2, 0.2] as [number, number, number],
			metallic: 1,
			roughness: 0.25,
			normalTexture: 'bumps.png',
			alpha: 0.5
		}
		// a standard one (the units’ as the client makes them): its highlights; a PBR one’s metal and roughness left, as the units’ kind has none
		const standard = materialSaid(file('plate'), def, 'c.glb')
		expect(standard).toMatchObject({ colour: [0, 1, 0], specular: [0.2, 0.2, 0.2], opacity: 0.5, normalTexture: 'bumps.png' })
		expect(standard.metallic).toBeUndefined()
		expect(highlightsOf(standard, false)).toEqual({ highlight: [0.2, 0.2, 0.2, 64], surface: [0, 1, 0.5, 1] })
		// a PBR one (`materials: 'pbr'`): its metal and roughness, no highlights' colour
		const pbr = materialSaid(file('plate'), def, 'c.glb', true)
		expect(pbr).toMatchObject({ metallic: 1, roughness: 0.25, opacity: 0.5 })
		expect(pbr.specular).toBeUndefined()
		const { highlight, surface } = highlightsOf(pbr, true)
		expect(surface[0]).toBe(1)
		expect(surface[2]).toBe(0.5)
		// smoother, the narrower: 2^(1 + 10 * 0.75)
		expect(highlight[3]).toBeCloseTo(Math.pow(2, 8.5))
		// nothing said: no highlights, opaque
		expect(highlightsOf(file(), false)).toEqual({ highlight: [0, 0, 0, 64], surface: [0, 1, 1, 1] })
		expect(materialSaid(file(), { alpha: 1 }, 'c.glb').opacity).toBeUndefined()
	})

	it('has an edge of light round it, and its picture’s alpha blended, as the look says', () => {
		const said = materialSaid(file('skin'), { rim: { color: [0.5, 0.6, 1], strength: 2, width: 0.2 }, soft: true }, 'd.glb')
		expect(said).toMatchObject({ rim: { color: [0.5, 0.6, 1] }, soft: true })
		// as bright as it is, the falloff the steeper the narrower
		expect(rimOf(said.rim!)).toEqual([1, 1.2, 2, 5])
		expect(rimOf({ color: [1, 1, 1], width: 1 })).toEqual([1, 1, 1, 1])
		const plain = materialSaid(file('skin'), {}, 'd.glb')
		expect(plain.rim).toBeUndefined()
		expect(plain.soft).toBeUndefined()
		// read from a file of looks as data
		expect(readMaterialDef({ rim: { color: [1, 1, 1], width: 0.5 }, soft: true }, 'skin')).toEqual({
			rim: { color: [1, 1, 1], width: 0.5 },
			soft: true
		})
		expect(() => readMaterialDef({ soft: 1 }, 'skin')).toThrow(/soft/)
	})

	it('draws a scenery model’s def (an item’s, a shot’s) as far as the scenery’s kind goes, the rest said once', () => {
		const warn = vi.spyOn(clientLog, 'warn').mockImplementation(() => undefined)
		const made = sceneryMaterialSaid(
			file('gem'),
			{ color: [1, 0, 1], emissive: [0, 0, 1], backFaces: true, specular: [1, 1, 1], alpha: 0.5 },
			'gem.glb'
		)
		sceneryMaterialSaid(file('gem'), { color: [1, 0, 1], emissive: [0, 0, 1], backFaces: true, specular: [1, 1, 1], alpha: 0.5 }, 'gem.glb')
		expect(made).toMatchObject({ colour: [1, 0, 1], emissive: [0, 0, 1], doubleSided: true })
		expect(warn).toHaveBeenCalledTimes(1)
		expect(String(warn.mock.calls[0][1])).toMatch(/specular, alpha/)
		// drawn by a name of its own where it says anything of its materials
		const models = new SceneryModels(createTestRenderer() as never, { modelUrl: (src) => src, levelsOf: () => undefined })
		expect(models.keyOf({ src: 'gem.glb', scale: 1 })).toBe('gem.glb')
		const key = models.keyOf({ src: 'gem.glb', scale: 1, material: { '*': { color: [1, 0, 1] } } })
		expect(key).not.toBe('gem.glb')
		expect(key.startsWith('gem.glb|')).toBe(true)
	})

	it('keeps a model’s shared copies apart by what it says of its materials', () => {
		const a: ModelDef = { src: 'tower.glb', scale: 1 }
		const b: ModelDef = { ...a, material: { '*': { color: [1, 0, 0] } } }
		expect(modelKey(a)).not.toBe(modelKey(b))
		expect(modelKey(b)).toBe(modelKey({ ...a, material: { '*': { color: [1, 0, 0] } } }))
	})
})

describe('modelMaterials.test.ts: one unit’s own materials, laid over its model', () => {
	const model: ModelDef = { src: 'footman.glb', scale: 1, material: { armor: { color: [0.5, 0.5, 0.5], roughness: 0.2 } } }

	it('are its model itself where there are none', () => {
		expect(withMaterials(model, undefined)).toBe(model)
		expect(withMaterials(model, {})).toBe(model)
	})

	it('make a def of their own, the same each time for the same, laid over what the look says', () => {
		const gold = withMaterials(model, { armor: { color: [1, 0.8, 0] } })
		expect(gold).not.toBe(model)
		expect(withMaterials(model, { armor: { color: [1, 0.8, 0] } })).toBe(gold)
		expect(gold.material?.armor).toEqual({ color: [1, 0.8, 0], roughness: 0.2 })
		expect(modelKey(gold)).not.toBe(modelKey(model))
		expect(model.material?.armor.color).toEqual([0.5, 0.5, 0.5])
	})
})

describe('modelMaterials.test.ts: a look’s materials, as data in looks.json', () => {
	it('are read whole, their colours kept to 0..1', () => {
		const entry = readLooksEntry({
			model: {
				src: 'knight.glb',
				scale: 1,
				material: { '*': { roughness: 2, backFaces: true }, armor: { color: [1.5, 0.5, -1], emissive: [0, 0, 1], texture: 'gold.png' } }
			}
		})
		expect(entry.model?.material).toEqual({
			'*': { roughness: 1, backFaces: true },
			armor: { color: [1, 0.5, 0], emissive: [0, 0, 1], texture: 'gold.png' }
		})
	})

	it('say what is wrong', () => {
		const model = (material: unknown) => () => readLooksEntry({ model: { src: 'knight.glb', scale: 1, material } })
		expect(model([])).toThrow(/material is its materials/)
		expect(model({ armor: { color: [1, 0] } })).toThrow(/color/)
		expect(model({ armor: { texture: '../secret.png' } })).toThrow(/texture/)
		expect(readMaterialDef({ alpha: 0.5 }, 'it')).toEqual({ alpha: 0.5 })
	})
})

/** A unit's world on the test renderer, a type drawn with the shared art's tree, its look's materials as given */
async function units(material?: ModelDef['material']) {
	const renderer = createTestRenderer()
	vi.stubGlobal('fetch', async (url: string) => {
		const path = url.split('?')[0]
		const bytes = readFileSync(fileURLToPath(new URL(`../../assets/groups/${path.slice(0, path.indexOf('/'))}/models/${path}`, import.meta.url)))
		return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
	})
	vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }))
	vi.stubGlobal(
		'ImageData',
		class {
			constructor(
				readonly data: Uint8ClampedArray,
				readonly width: number,
				readonly height: number
			) {}
		}
	)
	const world = await testWorld()
	world.fog.setRevealed(PLAYER, true)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const model: ModelDef = { src: 'forest/common_tree_4.glb', scale: 1, ...(material && { material }) }
	const visual: UnitVisual = { height: 4, shapes: [{ shape: 'cylinder', size: [0.5, 3, 0.5], offset: [0, 1.5, 0], color: [0.3, 0.6, 0.2] }], model }
	const view = new UnitsView(renderer, {
		ground: session.terrain,
		state,
		visualOf: (entity) => (entity.def.id === 'soldier' ? visual : undefined),
		assets: { modelUrl: (src) => src, levelsOf: () => [] }
	})
	Object.assign(renderer.camera, { position: [24, 8, 18], target: [24, 0, 24] })
	const tick = () => {
		for (const taken of session.update(1 / 20)) view.sync(state.apply(taken))
		view.frame(session.alpha, 1 / 20)
		renderer.frame(50)
	}
	const settle = async () => {
		for (let i = 0; i < 30; i++) await new Promise((resolve) => setTimeout(resolve, 0))
	}
	/** The colours of the pieces of the model a unit is drawn with now, by its material block (rgb) */
	const colours = (id: number) => {
		const record = (
			view as unknown as { records: Map<number, { body?: { model: { pieces: { uniforms: { data: Float32Array }; held: boolean }[] } } }> }
		).records.get(id)
		return record?.body?.model.pieces
			.filter((piece) => !piece.held)
			.map((piece) => [...piece.uniforms.data.slice(0, 3)].map((each) => Math.round(each * 100) / 100))
	}
	const recordOf = (id: number) => (view as unknown as { records: Map<number, { materials?: object; model?: ModelDef }> }).records.get(id)
	return { world, view, model, tick, settle, colours, recordOf }
}

describe('modelMaterials.test.ts: the units’ models with a look’s def', () => {
	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it('draws every copy that says the same with one model, its def over each material', async () => {
		const { world, view, model, tick, settle, colours } = await units({ '*': { color: [1, 0, 0] } })
		const a = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		const b = world.spawn('soldier', PLAYER, { x: 26, z: 24 })
		tick()
		await view.prepare([model])
		await settle()
		tick()
		expect(colours(a.id)?.length).toBeGreaterThan(0)
		expect(colours(a.id)!.every((rgb) => rgb.join() === '1,0,0')).toBe(true)
		expect(colours(b.id)).toEqual(colours(a.id))
	})

	it('draws a material less than opaque blended, out of the velocity, how opaque in its block; one with highlights lit by them', async () => {
		const { world, view, model, tick, settle } = await units({ '*': { alpha: 0.4, specular: [0.3, 0.3, 0.3] } })
		const a = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		tick()
		await view.prepare([model])
		await settle()
		tick()
		const record = (
			view as unknown as {
				records: Map<
					number,
					{
						body?: {
							model: {
								pieces: { uniforms: { data: Float32Array }; blend?: boolean; held: boolean }[]
								all: { batch?: { material: { blend: boolean; flags: string; order: unknown } } }[]
							}
						}
					}
				>
			}
		).records.get(a.id)
		const pieces = record!.body!.model.pieces.filter((piece) => !piece.held)
		expect(pieces.length).toBeGreaterThan(0)
		for (const piece of pieces) {
			expect(piece.blend).toBe(true)
			expect([...piece.uniforms.data.slice(8, 16)].map((each) => Math.round(each * 100) / 100)).toEqual([0.3, 0.3, 0.3, 64, 0, 1, 0.4, 1])
		}
	})
})

describe('unitMaterials.test.ts: a unit’s own materials', () => {
	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it('are kept on it by name, laid one over another, taken off by name, and drawn once its model with them is read', async () => {
		const { world, view, model, tick, settle, colours, recordOf } = await units()
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		const other = world.spawn('soldier', PLAYER, { x: 26, z: 24 })
		tick()
		await view.prepare([model])
		await settle()
		tick()
		const plain = colours(unit.id)
		view.setMaterial(unit.id, '*', { color: [1, 0.8, 0] })
		view.setMaterial(unit.id, 'nothing', { emissive: [0, 0, 1] })
		// (drawn as it was until its model with them is read; the last asked is the one drawn)
		await settle()
		tick()
		expect(recordOf(unit.id)?.materials).toEqual({ '*': { color: [1, 0.8, 0] }, nothing: { emissive: [0, 0, 1] } })
		expect(colours(unit.id)!.every((rgb) => rgb.join() === '1,0.8,0')).toBe(true)
		// its alone: another of the type as it was, a model of its own (a crowd of its own far off)
		expect(colours(other.id)).toEqual(plain)
		expect(recordOf(unit.id)?.model).not.toBe(recordOf(other.id)?.model)
		view.setMaterial(unit.id, '*', null)
		await settle()
		tick()
		expect(recordOf(unit.id)?.materials).toEqual({ nothing: { emissive: [0, 0, 1] } })
		expect(colours(unit.id)).toEqual(plain)
		view.setMaterial(unit.id, 'nothing', null)
		await settle()
		tick()
		expect(recordOf(unit.id)?.materials).toBeUndefined()
		expect(recordOf(unit.id)?.model).toBe(model)
		// one not drawn: nothing
		expect(() => view.setMaterial(99, '*', { color: [1, 0, 0] })).not.toThrow()
	})

	it('make the same model for every unit that has the same, its clip going on as it is drawn again', async () => {
		const { world, view, model, tick, settle, recordOf } = await units()
		const a = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		const b = world.spawn('soldier', PLAYER, { x: 26, z: 24 })
		tick()
		await view.prepare([model])
		await settle()
		tick()
		const resume = vi.fn()
		view.setMaterial(a.id, '*', { color: [1, 0.8, 0] })
		view.setMaterial(b.id, '*', { color: [1, 0.8, 0] })
		await settle()
		tick()
		expect(recordOf(a.id)?.model).toBe(recordOf(b.id)?.model)
		expect(recordOf(a.id)?.model?.material?.['*']).toEqual({ color: [1, 0.8, 0] })
		// what it was doing goes on: its animator's state handed to the new body
		const records = (view as unknown as { records: Map<number, { body?: { animator: { resume: (state: unknown) => void; state: () => unknown } } }> })
			.records
		const body = records.get(a.id)!.body!
		vi.spyOn(body.animator, 'state').mockReturnValue({ now: { clip: 'Idle', at: 0.4 } })
		const spy = vi.spyOn(Object.getPrototypeOf(body.animator), 'resume').mockImplementation(resume)
		view.setMaterial(a.id, '*', { color: [0, 0.8, 1] })
		await settle()
		tick()
		expect(resume).toHaveBeenCalledWith({ now: { clip: 'Idle', at: 0.4 } })
		spy.mockRestore()
	})
})
