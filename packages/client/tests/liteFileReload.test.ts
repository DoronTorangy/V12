/**
 * The lite twin of `fileReload.test.ts`: models saved on disk while a game runs (E2E plan MF3) on the renderer of our
 * own. The units' models (`UnitModels.reload`) read a changed file anew and keep the one they have until it is let go
 * of, a file that does not load leaves the old, the file of clips is laid on the new, a file never read is nothing;
 * the units drawn with it are drawn again of the new (`UnitsView.reloadModels`), the scenery's doodads laid again from
 * it (`SceneryView.reload`), a shot's and an item's copies asked from then on of the new while those out stand on the
 * old (`RetiringBatches`), the items lying there drawn again of it (`GroundItemsView.reloaded`); the lite world as the client's `hotTarget` (`LiteWorldView.reloadFiles`): the addresses new
 * (`Assets.changed`), every one that reads models told, the ground's looks laid again where a texture changed. The
 * addresses of a file that changed and `hotFiles` are the client's, on no renderer, pinned by the old file as they are
 */
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureView } from '#client/api/testing'
import { GameState } from '#client/client/GameState'
import { ShotModels } from '#client/lite/projectiles/shotModels'
import { SceneryView } from '#client/lite/scenery/SceneryView'
import type { UnitVisual } from '#client/lite/units/looks'
import { GroundItemsView, ItemModels } from '#client/lite/units/items'
import { UnitModels } from '#client/lite/units/models'
import { PoseRows } from '#client/lite/units/pose'
import { UnitsView } from '#client/lite/units/UnitsView'
import { LiteWorldView } from '#client/lite/world/LiteWorldView'
import { PART_SHADOWS } from '#client/lite/units/parts'
import { PLAYER, testWorld } from './helpers'

/** A GLB of one node `bone`, a box `size` across, with these clips, each turning `bone` */
function glb(clips: string[], size = 1): Uint8Array {
	const h = size / 2
	const corners = [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => [i * h, j * h, k * h])))
	const positions = new Float32Array(corners.flat())
	const normals = new Float32Array(positions.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0))
	const indices = new Uint16Array([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5])
	const times = new Float32Array([0, 1])
	const turns = new Float32Array([0, 0, 0, 1, 0, 0.7071068, 0, 0.7071068])
	const parts = [positions, normals, indices, times, turns]
	const offsets: number[] = []
	let length = 0
	for (const part of parts) {
		offsets.push(length)
		length += Math.ceil(part.byteLength / 4) * 4
	}
	const bin = new Uint8Array(length)
	parts.forEach((part, i) => bin.set(new Uint8Array(part.buffer, part.byteOffset, part.byteLength), offsets[i]))
	const json = {
		asset: { version: '2.0' },
		scene: 0,
		scenes: [{ nodes: [0] }],
		nodes: [{ name: 'bone', mesh: 0 }],
		meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2 }] }],
		accessors: [
			{ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [-h, -h, -h], max: [h, h, h] },
			{ bufferView: 1, componentType: 5126, count: 8, type: 'VEC3' },
			{ bufferView: 2, componentType: 5123, count: indices.length, type: 'SCALAR' },
			{ bufferView: 3, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
			{ bufferView: 4, componentType: 5126, count: 2, type: 'VEC4' }
		],
		bufferViews: parts.map((part, i) => ({ buffer: 0, byteOffset: offsets[i], byteLength: part.byteLength })),
		buffers: [{ byteLength: bin.byteLength }],
		animations: clips.map((name) => ({ name, samplers: [{ input: 3, output: 4 }], channels: [{ sampler: 0, target: { node: 0, path: 'rotation' } }] }))
	}
	const pad = (bytes: Uint8Array, fill: number) => {
		const out = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(fill)
		out.set(bytes)
		return out
	}
	const text = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20)
	const file = new Uint8Array(12 + 8 + text.length + 8 + bin.length)
	const view = new DataView(file.buffer)
	view.setUint32(0, 0x46546c67, true)
	view.setUint32(4, 2, true)
	view.setUint32(8, file.length, true)
	view.setUint32(12, text.length, true)
	view.setUint32(16, 0x4e4f534a, true)
	file.set(text, 20)
	view.setUint32(20 + text.length, bin.length, true)
	view.setUint32(24 + text.length, 0x004e4942, true)
	file.set(bin, 28 + text.length)
	return file
}

/** The disk: what `fetch` reads, a file by its path (an address with a query, as `Assets.changed` makes one, the same file) */
let disk: Record<string, Uint8Array> = {}
beforeEach(() => {
	disk = {}
	vi.stubGlobal('fetch', async (url: string) => {
		const file = disk[url.split('?')[0]]
		if (!file) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }
		return { ok: true, status: 200, arrayBuffer: async () => file.slice().buffer }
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
})
afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

function unitModels() {
	const renderer = createTestRenderer()
	const poses = new PoseRows(renderer, 32, 64)
	const models = new UnitModels(renderer, { modelUrl: (src) => src }, poses, { skeletons: 4, copies: 4, shadows: PART_SHADOWS })
	return { renderer, models }
}

describe('a unit’s model changed on disk (fileReload.test.ts)', () => {
	it('is loaded anew: the clips of the new file, the old one kept until it is let go', async () => {
		disk['a.glb'] = glb(['Idle'])
		const { models, renderer } = unitModels()
		const def = { src: 'a.glb', scale: 1 }
		const before = await models.load(def)
		expect(before.clipNames).toEqual(['Idle'])
		const drawn = before.sets(false, '')
		disk['a.glb'] = glb(['Run', 'Jump'])
		const reloaded = await models.reload(['a.glb'])
		expect(reloaded?.keys.size).toBe(1)
		// what is drawn now is of the new file; the batches made before still stand on the old
		expect(models.loaded(def)!.clipNames).toEqual(['Run', 'Jump'])
		expect(models.loaded(def)).not.toBe(before)
		expect(await models.load(def)).toBe(models.loaded(def))
		const geometries = () => renderer.recorded.geometries.filter((each) => !each.disposed).length
		const standing = geometries()
		expect(drawn.every((set) => !renderer.recorded.batches.find((batch) => batch.geometry === set.geometry)?.disposed)).toBe(true)
		reloaded!.retire()
		// the old's triangles let go of; the new untouched by letting the old go
		expect(geometries()).toBeLessThan(standing)
		expect(models.loaded(def)!.clipNames).toEqual(['Run', 'Jump'])
	})

	it('is nothing to a file no model was read from', async () => {
		disk['a.glb'] = glb(['Idle'])
		const { models } = unitModels()
		expect(await models.reload(['a.glb'])).toBeUndefined()
		await models.load({ src: 'a.glb', scale: 1 })
		expect(await models.reload(['b.glb'])).toBeUndefined()
	})

	it('leaves the file there was when the new one does not load, and takes the next that does', async () => {
		disk['a.glb'] = glb(['Idle'])
		const { models } = unitModels()
		const def = { src: 'a.glb', scale: 1 }
		await models.load(def)
		// a save caught half written: the bytes do not parse
		disk['a.glb'] = glb(['Idle']).slice(0, 40)
		const failed = await models.reload(['a.glb'])
		expect(failed?.keys.size).toBe(0)
		expect(models.loaded(def)!.clipNames).toEqual(['Idle'])
		disk['a.glb'] = glb(['Done'])
		const taken = await models.reload(['a.glb'])
		taken!.retire()
		expect(models.loaded(def)!.clipNames).toEqual(['Done'])
	})

	it('reads again one that could not be read before', async () => {
		const { models } = unitModels()
		const def = { src: 'late.glb', scale: 1 }
		await expect(models.load(def)).rejects.toBeDefined()
		expect(models.missing(def)).toBe(true)
		disk['late.glb'] = glb(['Idle'])
		const reloaded = await models.reload(['late.glb'])
		expect(reloaded?.keys.size).toBe(1)
		expect(models.missing(def)).toBe(false)
		expect(models.loaded(def)!.clipNames).toEqual(['Idle'])
	})

	it('lays the file of clips on the new model again, and reads the model anew when its file of clips changes', async () => {
		disk['k.glb'] = glb(['Idle'])
		disk['k.clips.glb'] = glb(['Slash'])
		const { models } = unitModels()
		const def = { src: 'k.glb', scale: 1, clipsFile: 'k.clips.glb' }
		await models.load(def)
		disk['k.glb'] = glb(['Walk'])
		;(await models.reload(['k.glb']))!.retire()
		expect(models.loaded(def)!.clipNames).toEqual(['Slash', 'Walk'])
		disk['k.clips.glb'] = glb(['Thrust'])
		;(await models.reload(['k.clips.glb']))!.retire()
		expect(models.loaded(def)!.clipNames).toEqual(['Thrust', 'Walk'])
	})
})

describe('a model saved while it is still being read', () => {
	/** Files read only once they are let through, in the order they were asked for */
	const held = () => {
		const waiting: (() => void)[] = []
		vi.stubGlobal('fetch', async (url: string) => {
			const file = disk[url.split('?')[0]]
			await new Promise<void>((resolve) => waiting.push(resolve))
			return { ok: true, status: 200, arrayBuffer: async () => file.slice().buffer }
		})
		return async (at = 0) => {
			waiting.splice(at, 1)[0]?.()
			for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		}
	}

	it('is drawn as it was saved, whichever is read first, and never of triangles that are gone (Lite’s error 855)', async () => {
		disk['a.glb'] = glb(['Idle'])
		const through = held()
		const { models } = unitModels()
		const def = { src: 'a.glb', scale: 1 }
		const first = models.load(def)
		disk['a.glb'] = glb(['Run'])
		const reloading = models.reload(['a.glb'])
		// the new one's bytes first, where they are asked for already; then the old one's; then whatever is left
		await through(1)
		await through()
		await through()
		await first
		;(await reloading)!.retire()
		expect(models.loaded(def)!.clipNames).toEqual(['Run'])
		expect(() => models.loaded(def)!.sets(false, '')).not.toThrow()
	})

	it('leaves the triangles of one saved twice at once alone: those drawn are the last saved', async () => {
		disk['a.glb'] = glb(['Idle'])
		const { models, renderer } = unitModels()
		const def = { src: 'a.glb', scale: 1 }
		await models.load(def)
		disk['a.glb'] = glb(['Run'])
		const both = await Promise.all([models.reload(['a.glb']), models.reload(['a.glb'])])
		for (const each of both) each!.retire()
		expect(() => models.loaded(def)!.sets(false, '')).not.toThrow()
		// and nothing of the two before is left on the card
		const alive = renderer.recorded.geometries.filter((each) => !each.disposed)
		expect(alive.length).toBe(models.loaded(def)!.pieces.length)
	})
})

describe('the units drawn with a model changed on disk (fileReload.test.ts: everything drawn with it drawn again)', () => {
	it('are drawn again of the new file, their old batches let go of', async () => {
		disk['soldier.glb'] = glb(['Idle'])
		const world = await testWorld(undefined, undefined)
		world.fog.setRevealed(PLAYER, true)
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [20, 30, 4], target: [20, 0, 20] })
		const looks = fixtureView().units.looks as Record<string, UnitVisual>
		const soldierLook: UnitVisual = { ...looks['soldier']!, model: { src: 'soldier.glb', scale: 1 } }
		const units = new UnitsView(renderer, {
			ground: session.terrain,
			state,
			visualOf: (entity) => (entity.def.id === 'soldier' ? soldierLook : looks[entity.def.id]),
			assets: { modelUrl: (src) => src },
			aspect: () => renderer.aspect
		})
		const play = async (seconds: number) => {
			for (let i = 0; i < seconds * 20; i++) {
				for (const snapshot of session.update(1 / 20)) units.sync(state.apply(snapshot))
				units.frame(1, 1 / 20)
				renderer.frame(50)
				await new Promise((resolve) => setTimeout(resolve, 0))
			}
		}
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		await play(0.3)
		expect(units.clipsOf(soldier.id)).toEqual(['Idle'])
		const live = () => renderer.live((batch) => batch.material.kind.name.startsWith('unit') && batch.count > 0)
		const before = live()
		disk['soldier.glb'] = glb(['Run', 'Jump'])
		await units.reloadModels(['soldier.glb'])
		await play(0.2)
		expect(units.clipsOf(soldier.id)).toEqual(['Run', 'Jump'])
		expect(units.drawn(soldier.id)?.visible).toBe(true)
		// (the batches it was drawn in before let go of, others in their place)
		for (const batch of before) expect(batch.disposed || !live().includes(batch)).toBe(true)
		expect(live().length).toBeGreaterThan(0)
		// a file of no unit's: nothing drawn again
		const now = live()
		await units.reloadModels(['other.glb'])
		await play(0.1)
		expect(live()).toEqual(now)
		units.dispose()
	})
})

describe('the scenery drawn with a model changed on disk (fileReload.test.ts: the map’s scenery drawn again)', () => {
	it('lays its doodads again from the new file, the old triangles let go of; a file that does not load leaves them', async () => {
		disk['rock.glb'] = glb([], 2)
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [8, 20, -8], target: [8, 0, 8] })
		const view = new SceneryView(renderer, { heightAt: () => 0 }, { assets: { modelUrl: (src) => src, levelsOf: () => undefined } })
		const settled = async () => {
			for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
			view.frame()
			renderer.frame()
		}
		const rock = { id: 1, model: 'rock.glb', x: 2, z: 2, yaw: 0, scale: [1, 1, 1] as [number, number, number] }
		view.set([rock, { ...rock, id: 2, x: 4 }])
		await settled()
		expect(view.sizeOf('rock.glb')?.[0]).toBeCloseTo(2)
		const old = view.modelOf('rock.glb')!
		disk['rock.glb'] = glb([], 5)
		await view.reload(['rock.glb'])
		await settled()
		expect(view.sizeOf('rock.glb')?.[0]).toBeCloseTo(5)
		expect(view.all.map((doodad) => doodad.id).sort()).toEqual([1, 2])
		expect(view.drawnAs(1)).toBeDefined()
		expect(view.stats).toMatchObject({ doodads: 2 })
		const geometry = renderer.recorded.geometries.find((each) => each === (old.pieces[0].geometry as unknown))
		expect(geometry?.disposed).toBe(true)
		// half written: drawn as it was
		disk['rock.glb'] = glb([], 5).slice(0, 40)
		await view.reload(['rock.glb'])
		await settled()
		expect(view.sizeOf('rock.glb')?.[0]).toBeCloseTo(5)
		expect(view.drawnAs(2)).toBeDefined()
		// a file of no doodad's: nothing laid again
		const version = view.version
		await view.reload(['tree.glb'])
		expect(view.version).toBe(version)
		view.dispose()
	})
})

describe('the scenery that plays a clip, its model changed on disk', () => {
	it('is drawn on: no batch is made of the triangles let go of (what stopped the page with Lite’s error 855)', async () => {
		disk['sheep.glb'] = glb(['idle'])
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [8, 20, -8], target: [8, 0, 8] })
		const view = new SceneryView(renderer, { heightAt: () => 0 }, { assets: { modelUrl: (src) => src, levelsOf: () => undefined } })
		let standing = 0
		view.props = {
			prop: async () => {
				standing++
				return { clips: ['idle'], play: () => true, hold: () => {}, remove: () => void standing-- }
			}
		}
		const settled = async () => {
			for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
			view.frame()
			renderer.frame()
		}
		const sheep = { id: 1, model: 'sheep.glb', animation: 'idle', x: 2, z: 2, yaw: 0, scale: [1, 1, 1] as [number, number, number] }
		view.set([sheep, { ...sheep, id: 2, x: 4 }])
		await settled()
		expect([view.drawnAs(1), standing]).toEqual(['own', 2])
		await view.reload(['sheep.glb'])
		await expect(settled()).resolves.toBeUndefined()
		expect([view.drawnAs(1), view.drawnAs(2), standing]).toEqual(['own', 'own', 2])
		// taken away, nothing of it is laid
		const made = renderer.recorded.batches.length
		view.remove(1)
		await settled()
		expect([renderer.recorded.batches.length, standing]).toEqual([made, 1])
		view.dispose()
	})
})

describe('a shot’s model changed on disk (fileReload.test.ts: what was drawn from the old stands until it is drawn again)', () => {
	it('gives its copies of the new from then on; the old batches go once their last copy is removed', async () => {
		disk['arrow.glb'] = glb([], 1)
		const renderer = createTestRenderer()
		const shots = new ShotModels(renderer, { modelUrl: (src) => src })
		expect(shots.add('arrow.glb')).toBeUndefined()
		for (let i = 0; i < 10; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		const flying = shots.add('arrow.glb')!
		flying.set(1, 1, 1, 0, 0, 1)
		shots.flush()
		const batchesOf = () => renderer.recorded.batches.filter((batch) => !batch.disposed)
		const oldBatches = batchesOf()
		disk['arrow.glb'] = glb([], 3)
		expect([...(await shots.reload(['arrow.glb']))]).toEqual(['arrow.glb'])
		const next = shots.add('arrow.glb')!
		next.set(2, 1, 1, 0, 0, 1)
		shots.flush()
		// both out: the old on the old batches, the new on new ones
		expect(oldBatches.every((batch) => !batch.disposed)).toBe(true)
		expect(batchesOf().length).toBeGreaterThan(oldBatches.length)
		flying.remove()
		shots.flush()
		expect(oldBatches.every((batch) => batch.disposed)).toBe(true)
		expect(batchesOf().length).toBeGreaterThan(0)
		next.remove()
		shots.dispose()
	})
})

describe('an item’s model changed on disk (fileReload.test.ts: what lies on the ground drawn again)', () => {
	it('draws the items of it again of the new file, the old batches let go of once none is left on them', async () => {
		disk['sword.glb'] = glb([], 1)
		const renderer = createTestRenderer()
		const models = new ItemModels(renderer, { modelUrl: (src) => src })
		const items = new GroundItemsView({
			state: { items: [{ id: 1, item: 'sword', x: 2, z: 2 }] } as never,
			terrain: { heightAt: () => 0 },
			renderer,
			itemLook: () => ({ model: { src: 'sword.glb', scale: 1 } }),
			models
		})
		items.frame()
		for (let i = 0; i < 10; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		items.frame()
		expect(items.drawnAs(1)).toBe('model')
		const old = renderer.recorded.batches.filter((batch) => !batch.disposed && batch.count > 0 && batch.material.kind.name !== 'kit-shapes')
		expect(old.length).toBeGreaterThan(0)
		disk['sword.glb'] = glb([], 4)
		items.reloaded(await models.reload(['sword.glb']))
		items.frame()
		expect(items.drawnAs(1)).toBe('model')
		expect(old.every((batch) => batch.disposed)).toBe(true)
		expect(renderer.recorded.batches.some((batch) => !batch.disposed && batch.count > 0)).toBe(true)
		items.dispose()
		models.dispose()
	})
})

describe('the lite world, told of files changed on disk (fileReload.test.ts: the client as a hotTarget with files)', () => {
	it('makes their addresses new, tells every view that reads models, and lays the ground again where a texture changed', async () => {
		const told: string[] = []
		const world = {
			assets: { changed: vi.fn() },
			units: { reloadModels: vi.fn(async (files: readonly string[]) => void told.push(`units ${files}`)) },
			doodads: { reload: vi.fn(async (files: readonly string[]) => void told.push(`scenery ${files}`)) },
			reloaders: [async (files: readonly string[]) => void told.push(`shots ${files}`)],
			terrainView: { setLooks: vi.fn() },
			groundLooks: vi.fn(() => ({})),
			groundOf: {}
		}
		const reload = (changed: { models: string[]; textures: string[] }) => LiteWorldView.prototype.reloadFiles.call(world as unknown as LiteWorldView, changed)
		await reload({ models: ['units/hero.glb'], textures: [] })
		expect(world.assets.changed.mock.calls).toEqual([['models', 'units/hero.glb']])
		expect(told.sort()).toEqual(['scenery units/hero.glb', 'shots units/hero.glb', 'units units/hero.glb'])
		expect(world.terrainView.setLooks).not.toHaveBeenCalled()
		await reload({ models: [], textures: ['grass.png'] })
		expect(world.assets.changed).toHaveBeenLastCalledWith('textures', 'grass.png')
		expect(world.terrainView.setLooks).toHaveBeenCalledOnce()
		expect(told).toHaveLength(3)
	})
})
