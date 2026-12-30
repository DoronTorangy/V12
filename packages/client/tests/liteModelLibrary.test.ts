/**
 * The lite twins of the client's `ModelLibrary` files (category E): `modelClipsFile.test.ts`, `modelSharing.test.ts`,
 * `sharedSkins.test.ts`, `sharedVertices.test.ts` and `propAnimator.test.ts`. On the renderer of our own a unit's model
 * is read once by the units' `UnitModels` (`lite/units/models.ts`): its file of clips laid first, the clips of a file
 * kept once for every model of a rig, a picture once for its bytes, the parts of one material one geometry that every
 * unit of the model is a copy over; the scenery's models (`lite/scenery`) are batches of copies over one geometry a
 * model. Each `describe` names the old file. The files are the shared art's, read from the disk (`liteUnitsStage.ts`),
 * on the test renderer (`@v12-engine/render/testing`).
 */
import { clientLog } from '#client/client/log'
import type { MapDoodad } from '@v12-engine/engine'
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GameState } from '#client/client/GameState'
import type { DetailTarget } from '#client/client/WorldDetail'
import type { ModelDef } from '#client/client/looks'
import { readLooksEntry } from '#client/client/looksFile'
import { SceneryView } from '#client/lite/scenery/SceneryView'
import { Animator, isAnimationKind } from '#client/lite/units/Animator'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitModels } from '#client/lite/units/models'
import type { PartShadows } from '#client/lite/units/parts'
import { PoseRows } from '#client/lite/units/pose'
import { UNIT_MODEL } from '#client/lite/units/shaders'
import {
	type Clip,
	CLIP_FPS,
	type ClipPlayer,
	LINEAR,
	maskBonesOf,
	maskOf,
	POSE_FLOATS,
	type Rig,
	ROTATION,
	Skeleton
} from '#client/lite/units/skeleton'
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'
import { keptRenderer, model as artModel } from './liteUnitsStage'

afterEach(() => vi.restoreAllMocks())

/** A GLB of these nodes and no mesh, with these clips, each turning the first node a quarter about y over a second */
function glb(nodes: string[], clips: string[]): Uint8Array {
	const times = new Float32Array([0, 1])
	const turns = new Float32Array([0, 0, 0, 1, 0, 0.7071068, 0, 0.7071068])
	const bin = new Uint8Array(times.byteLength + turns.byteLength)
	bin.set(new Uint8Array(times.buffer), 0)
	bin.set(new Uint8Array(turns.buffer), times.byteLength)
	const json = {
		asset: { version: '2.0' },
		scene: 0,
		scenes: [{ nodes: [0] }],
		nodes: nodes.map((name, i) => ({ name, ...(i + 1 < nodes.length && { children: [i + 1] }) })),
		accessors: [
			{ bufferView: 0, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
			{ bufferView: 1, componentType: 5126, count: 2, type: 'VEC4' }
		],
		bufferViews: [
			{ buffer: 0, byteOffset: 0, byteLength: times.byteLength },
			{ buffer: 0, byteOffset: times.byteLength, byteLength: turns.byteLength }
		],
		buffers: [{ byteLength: bin.byteLength }],
		...(clips.length && {
			animations: clips.map((name) => ({
				name,
				samplers: [{ input: 0, output: 1 }],
				channels: [{ sampler: 0, target: { node: 0, path: 'rotation' } }]
			}))
		})
	}
	const pad = (bytes: Uint8Array, fill: number) => {
		const out = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(fill)
		out.set(bytes)
		return out
	}
	const text = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20)
	const body = pad(bin, 0)
	const file = new Uint8Array(12 + 8 + text.length + 8 + body.length)
	const view = new DataView(file.buffer)
	view.setUint32(0, 0x46546c67, true)
	view.setUint32(4, 2, true)
	view.setUint32(8, file.length, true)
	view.setUint32(12, text.length, true)
	view.setUint32(16, 0x4e4f534a, true)
	file.set(text, 20)
	view.setUint32(20 + text.length, body.length, true)
	view.setUint32(24 + text.length, 0x004e4942, true)
	file.set(body, 28 + text.length)
	return file
}

/**
 * The units' models on the test renderer: the shared art's files from the disk, and these besides (by path); each
 * file's fetches counted
 */
function library(files: Record<string, Uint8Array> = {}) {
	keptRenderer()
	const fetched: string[] = []
	;(globalThis as Record<string, unknown>).fetch = async (url: string) => {
		fetched.push(url)
		const own = files[url]
		if (own) return { ok: true, status: 200, arrayBuffer: async () => own.slice().buffer }
		if (url.startsWith('gone')) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }
		return { ok: true, status: 200, arrayBuffer: async () => artModel(url) }
	}
	const renderer = createTestRenderer()
	const pictures = vi.spyOn(renderer, 'picture')
	const poses = new PoseRows(renderer)
	const models = new UnitModels(renderer, { modelUrl: (src) => src }, poses, {
		skeletons: 8,
		copies: 8,
		shadows: { small: 0, near: 0, smallFade: 0 } as unknown as PartShadows
	})
	return { renderer, models, fetched, pictures }
}

const KNIGHT: ModelDef = { src: 'characters/knight.glb', scale: 0.7 }
/** The knight's rig's nodes, as a file of clips names them: its hips over its spine */
const RIG_NODES = ['hips', 'spine']

describe('modelClipsFile.test.ts: ModelDef.clipsFile', () => {
	it('plays the file’s clips on the model’s nodes by their names, ahead of its own', async () => {
		const { models } = library({ 'k.clips.glb': glb(RIG_NODES, ['Slash', 'Idle_A']) })
		const model = await models.load({ ...KNIGHT, clipsFile: 'k.clips.glb' })
		expect(model.clipNames.slice(0, 2)).toEqual(['Slash', 'Idle_A'])
		// the first of a name the one played: the file's Idle_A, a turn of the hips alone
		const idle = model.clips.get('Idle_A')!
		expect(idle.tracks.map((track) => model.rig.names[track.node])).toEqual(['hips'])
		expect(model.clips.get('Slash')!.to).toBeGreaterThan(model.clips.get('Slash')!.from)
		// the model's own after them
		expect(model.clipNames).toContain('Melee_1H_Attack_Chop')
	})

	it('is not ready until they are laid', async () => {
		const { models } = library({ 'k.clips.glb': glb(RIG_NODES, ['Slash']) })
		const def = { ...KNIGHT, clipsFile: 'k.clips.glb' }
		const loading = models.load(def)
		expect(models.loaded(def)).toBeUndefined()
		await loading
		expect(models.loaded(def)?.clipNames[0]).toBe('Slash')
	})

	it('lays them once, whoever asks', async () => {
		const { models, fetched } = library({ 'k.clips.glb': glb(RIG_NODES, ['Slash']) })
		const def = { ...KNIGHT, clipsFile: 'k.clips.glb' }
		const [a, b] = await Promise.all([models.load(def), models.load({ ...def, scale: 2 })])
		// (another size of the same file is the same model: a unit's size is its own)
		expect(b).toBe(a)
		await models.load(def)
		// models of another file laying it: read once; the same clips for a model of the same nodes
		const mage = await models.load({ src: 'characters/mage.glb', scale: 1, clipsFile: 'k.clips.glb' })
		const skeleton = await models.load({ src: 'characters/skeleton_rogue.glb', scale: 1, clipsFile: 'k.clips.glb' })
		expect(skeleton.clips.get('Slash')).toBe(mage.clips.get('Slash'))
		expect(fetched.filter((url) => url === 'k.clips.glb')).toHaveLength(1)
	})

	it('says a file that did not load, and draws the model without it', async () => {
		const { models } = library()
		const error = vi.spyOn(clientLog, 'error').mockImplementation(() => undefined)
		const def = { ...KNIGHT, clipsFile: 'gone.clips.glb' }
		const model = await models.load(def)
		expect(error).toHaveBeenCalledOnce()
		expect(String(error.mock.calls[0][1])).toContain('gone.clips.glb')
		expect(models.loaded(def)).toBe(model)
		expect(models.missing(def)).toBe(false)
		// its own clips, as made
		expect(model.clipNames).toContain('Melee_1H_Attack_Chop')
	})

	it('lays the file again as it is now, previews bytes, and takes either away (`setClips`)', async () => {
		const files: Record<string, Uint8Array> = { 'k.clips.glb': glb(RIG_NODES, ['One']) }
		const { models } = library(files)
		const def = { ...KNIGHT, clipsFile: 'k.clips.glb' }
		await models.load(def)
		const own = (models.loaded(def)!.clipNames as string[]).filter((name) => !['One', 'Two', 'Tried'].includes(name))
		files['k.clips.glb'] = glb(RIG_NODES, ['One', 'Two'])
		const again = await models.setClips(KNIGHT.src, 'k.clips.glb')
		expect(again?.keys.size).toBe(1)
		again?.retire()
		expect(models.loaded(def)!.clipNames).toEqual(['One', 'Two', ...own])
		await models.setClips(KNIGHT.src, '#preview', glb(RIG_NODES, ['Tried']))
		expect(models.loaded(def)!.clipNames).toEqual(['Tried', 'One', 'Two', ...own])
		await models.setClips(KNIGHT.src, '#preview', null)
		expect(models.loaded(def)!.clipNames).toEqual(['One', 'Two', ...own])
		// the file laid again taken away: the look's own file of clips still laid (its `clipsFile`)
		await models.setClips(KNIGHT.src, 'k.clips.glb', null)
		expect(models.loaded(def)!.clipNames).toEqual(['One', 'Two', ...own])
	})

	it('reads an animation file’s table from looks.json, and refuses what is no animation file (the client’s reader, which lite reads with)', () => {
		const animationFiles = { 'animations/walk.anim.glb': { bones: { Arm: 'arm' } }, 'animations/idle.anim.glb': {} }
		const entry = readLooksEntry(
			{ height: 1, model: { src: 'k.glb', scale: 1, animations: { walk: 'animations/walk.anim.glb' }, animationFiles } },
			'k'
		)
		expect(entry.model?.animationFiles).toEqual(animationFiles)
		const read = (files: unknown) => readLooksEntry({ height: 1, model: { src: 'k.glb', scale: 1, animationFiles: files } }, 'k')
		expect(() => read({ 'walk.glb': {} })).toThrow(/an animation file is a \.anim\.glb/)
		expect(() => read({ 'walk.anim.glb': { bones: 3 } })).toThrow(/bones/)
		expect(readLooksEntry({ height: 1, model: { src: 'k.glb', scale: 1, clipsFile: 'k.clips.glb' } }, 'k').model?.clipsFile).toBe('k.clips.glb')
		expect(() => readLooksEntry({ height: 1, model: { src: 'k.glb', scale: 1, clipsFile: 3 } }, 'k')).toThrow(/clipsFile/)
	})
})

describe('modelSharing.test.ts: what the models’ files share', () => {
	it('keeps one picture for a picture in two files (a pack’s atlas in every model of it)', async () => {
		const { models, pictures } = library()
		const [minion, warrior] = [
			{ src: 'characters/skeleton_minion.glb', scale: 1 },
			{ src: 'characters/skeleton_warrior.glb', scale: 1 }
		]
		await models.load(minion)
		const one = pictures.mock.calls.length
		await models.load(warrior)
		// (the skeletons' atlas, in both files: the second's is the first's)
		expect(pictures.mock.calls.length).toBe(one)
		expect(models.loaded(warrior)!.pieces[0].picture).toBe(models.loaded(minion)!.pieces[0].picture)
		// another picture another
		await models.load(KNIGHT)
		expect(pictures.mock.calls.length).toBe(one + 1)
		expect(models.loaded(KNIGHT)!.pieces[0].picture).not.toBe(models.loaded(minion)!.pieces[0].picture)
	})

	it('tells small pictures apart by every byte', async () => {
		const { models, pictures } = library()
		const of = (bytes: number[]) =>
			(models as unknown as { pictureOf(bytes: Uint8Array, mime: string): Promise<unknown> }).pictureOf(new Uint8Array(bytes), 'image/png')
		const a = await of([1, 2, 3, 4, 5, 6, 7, 8, 9])
		const b = await of([1, 2, 3, 4, 5, 6, 7, 0, 9])
		expect(await of([1, 2, 3, 4, 5, 6, 7, 8, 9])).toBe(a)
		expect(b).not.toBe(a)
		expect(pictures).toHaveBeenCalledTimes(2)
	})

	it('keeps one copy of a clip’s keys for models of a rig whose nodes are in another order', async () => {
		// a file of clips laid on two models whose nodes are the same names in another order (the hips under the spine)
		const files = { 'k.clips.glb': glb(RIG_NODES, ['Slash']), 'reversed.glb': glb([...RIG_NODES].reverse(), []) }
		const { models, fetched } = library(files)
		const knight = await models.load({ ...KNIGHT, clipsFile: 'k.clips.glb' })
		const mage = await models.load({ src: 'characters/mage.glb', scale: 1, clipsFile: 'k.clips.glb' })
		const a = knight.clips.get('Slash')!
		const b = mage.clips.get('Slash')!
		// each laid on its own nodes, the keys and the timelines one copy
		expect(a.tracks[0].values).toBe(b.tracks[0].values)
		expect(a.timelines[0]).toBe(b.timelines[0])
		expect(knight.rig.names[a.tracks[0].node]).toBe(mage.rig.names[b.tracks[0].node])
		expect(fetched.filter((url) => url === 'k.clips.glb')).toHaveLength(1)
		// and a rig's own file of clips: the knight's and the rogue's medium rig, the same keys
		const rogue = await models.load({ src: 'characters/skeleton_rogue.glb', scale: 1 })
		const idle = (model: typeof rogue) => model.clips.get('Idle_A')!.tracks.find((track) => model.rig.names[track.node] === 'hips')!.values
		expect(idle(rogue)).toBe(idle(knight))
	})

	it('tells large pictures apart by every byte', async () => {
		const { models, pictures } = library()
		const of = (bytes: Uint8Array) =>
			(models as unknown as { pictureOf(bytes: Uint8Array, mime: string): Promise<unknown> }).pictureOf(bytes, 'image/png')
		// two atlases of 64 KB that differ in one byte between where a sample of every 16th would look
		const a = new Uint8Array(65536).map((_, i) => i * 7)
		const b = a.slice()
		b[1001] ^= 1
		const first = await of(a)
		expect(await of(b)).not.toBe(first)
		expect(await of(a.slice())).toBe(first)
		expect(pictures).toHaveBeenCalledTimes(2)
	})

	it("keeps one copy of a clip's keys that two models of a rig have (their rig's file of clips)", async () => {
		const { models, fetched } = library()
		const mage = await models.load({ src: 'characters/mage.glb', scale: 1 })
		const skeleton = await models.load({ src: 'characters/skeleton_rogue.glb', scale: 1 })
		// (two files whose nodes are the same: the same clips, keys and all)
		expect(skeleton.clips.get('Idle_A')).toBe(mage.clips.get('Idle_A'))
		await models.load(KNIGHT)
		expect(fetched.filter((url) => url.endsWith('rig_medium_clips.glb'))).toHaveLength(1)
	})

	it('lets go of a file without taking the picture another file shows from it, and of the picture with the last (`release`)', async () => {
		const { models, pictures, renderer } = library()
		const [minion, warrior] = [
			{ src: 'characters/skeleton_minion.glb', scale: 1 },
			{ src: 'characters/skeleton_warrior.glb', scale: 1 }
		]
		await models.load(minion)
		const alone = renderer.live().length
		await models.load(warrior)
		const atlas = models.loaded(warrior)!.pieces[0].picture
		const kept = models.pictureCount
		const both = renderer.live().length
		// the first let go: its batches gone, the atlas the second shows kept
		expect(models.release(minion)).toBe(true)
		expect(models.loaded(minion)).toBeUndefined()
		expect(renderer.live().length).toBe(both - alone)
		expect(models.pictureCount).toBe(kept)
		expect(models.loaded(warrior)!.pieces[0].picture).toBe(atlas)
		const freed = vi.spyOn(atlas, 'dispose')
		await Promise.resolve()
		expect(freed).not.toHaveBeenCalled()
		// the last of them: the atlas with it, freed on the card; read anew, another picture made
		expect(models.release(warrior)).toBe(true)
		expect(models.pictureCount).toBe(kept - 1)
		for (let i = 0; i < 3; i++) await Promise.resolve()
		expect(freed).toHaveBeenCalledTimes(1)
		const made = pictures.mock.calls.length
		await models.load(minion)
		expect(pictures.mock.calls.length).toBe(made + 1)
		expect(models.release({ src: 'characters/none.glb', scale: 1 })).toBe(false)
	})
})

/** The units' view over the fixture game, the knight's files from the disk */
async function unitsStage(look: Partial<UnitVisual> = {}, options: Partial<ConstructorParameters<typeof UnitsView>[1]> = {}) {
	keptRenderer()
	const world = await testWorld()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [24, 8, 16], target: [24, 0, 24] })
	renderer.frame(0)
	const visual: UnitVisual = { height: 1.8, shapes: [], model: KNIGHT, ...look }
	const view = new UnitsView(renderer, {
		ground: session.terrain,
		state,
		visualOf: () => visual,
		assets: { modelUrl: (src) => src },
		aspect: () => renderer.aspect,
		baked: false,
		...options
	})
	const tick = (dt = 1 / 20) => {
		for (const taken of session.update(dt)) view.sync(state.apply(taken))
		view.frame(session.alpha, dt)
		renderer.frame(dt * 1000)
	}
	const geometries = () => renderer.recorded.geometries.filter((each) => !each.disposed)
	const drawing = () => renderer.live((batch) => batch.count > 0 && batch.material.kind.name === 'unit model')
	return { world, state, view, renderer, tick, geometries, drawing }
}

describe('sharedSkins.test.ts: the merged parts of characters, shared', () => {
	it('draws every unit of a model in a colour with the first’s vertices: a copy more, no geometry nor batch more', async () => {
		const { world, view, renderer, tick, geometries, drawing } = await unitsStage()
		world.spawn('soldier', PLAYER, { x: 23, z: 24 })
		tick()
		await view.prepare([KNIGHT])
		tick()
		const made = geometries().length
		const batches = renderer.recorded.batches.length
		const first = drawing()
		expect(first.length).toBeGreaterThan(0)
		for (let i = 0; i < 4; i++) world.spawn('soldier', PLAYER, { x: 24 + i, z: 24 })
		tick()
		tick()
		expect(geometries().length).toBe(made)
		expect(renderer.recorded.batches.length).toBe(batches)
		expect(drawing()).toEqual(first)
		for (const batch of first) expect(batch.count).toBe(5)
		// the parts of one material one geometry: a knight is one draw a material, its nine parts merged
		expect(new Set(first.map((batch) => (batch as TestBatch).geometry)).size).toBe(first.length)
	})

	it('keeps a unit drawn as the others go, and lets go of the vertices with the view', async () => {
		const { world, view, state, renderer, tick, geometries, drawing } = await unitsStage()
		const units = [0, 1, 2].map((i) => world.spawn('soldier', PLAYER, { x: 23 + i, z: 24 }))
		tick()
		await view.prepare([KNIGHT])
		tick()
		const made = geometries().length
		const first = drawing()
		world.kill(units[0])
		world.kill(units[1])
		tick()
		// (their corpses let go of by the game: they sink and are gone)
		state.corpses.clear()
		for (let i = 0; i < 60 * 6; i++) {
			view.frame(1, 1 / 60)
			renderer.frame(1000 / 60)
		}
		expect(geometries().length).toBe(made)
		expect(drawing().map((batch) => batch.count)).toEqual(first.map(() => 1))
		view.dispose()
		for (const batch of first) expect((batch.geometry as unknown as { disposed: boolean }).disposed).toBe(true)
	})

	it('makes copies with their parts by name (`merge: false`) as they were', async () => {
		const { models } = library()
		const merged = await models.load(KNIGHT)
		const parts = await models.load({ ...KNIGHT, merge: false })
		expect(parts).not.toBe(merged)
		const names = parts.pieces.filter((piece) => !piece.held).map((piece) => piece.part)
		expect(names).toEqual(expect.arrayContaining(['Knight_ArmLeft', 'Knight_Body', 'Knight_HelmetVisor']))
		// more pieces than the merged model's (one a material), none of them its geometry
		expect(parts.pieces.length).toBeGreaterThan(merged.pieces.length)
		expect(parts.pieces.every((piece) => merged.pieces.every((other) => other.geometry !== piece.geometry))).toBe(true)
		expect(merged.pieces.every((piece) => piece.part === undefined)).toBe(true)
		// the same triangles in all
		const triangles = (model: typeof merged) => model.pieces.reduce((sum, piece) => sum + piece.triangles, 0)
		expect(triangles(parts)).toBe(triangles(merged))
	})
})

describe('sharedVertices.test.ts: copies of a model each drawing copies of their own over its vertices', () => {
	const globals = globalThis as Record<string, unknown>
	const scenery = () => {
		globals.fetch = async (url: string) => {
			const bytes = readFileSync(fileURLToPath(new URL(`../../assets/groups/${url.slice(0, url.indexOf('/'))}/models/${url}`, import.meta.url)))
			return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
		}
		globals.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} })
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [8, 20, -8], target: [8, 0, 8] })
		const view = new SceneryView(renderer, { heightAt: () => 0 }, { assets: { modelUrl: (src) => src, levelsOf: () => undefined } })
		const settled = async () => {
			for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
			view.frame()
			renderer.frame()
		}
		return { renderer, view, settled }
	}
	let ids = 0
	const doodad = (x: number, z: number): MapDoodad => ({ id: ++ids, model: 'items/sword.glb', x, z, yaw: 0, scale: [1, 1, 1] })

	it('gives each its own copies over the one geometry of the model, which outlasts any of them', async () => {
		const { renderer, view, settled } = scenery()
		// a forest of swords (copies, not merged) here, and another far off in another chunk
		const near = Array.from({ length: 16 }, (_, i) => doodad(i, 0))
		const far = Array.from({ length: 16 }, (_, i) => doodad(i, 200))
		view.set([...near, ...far])
		await settled()
		/** The copies over each geometry of the swords' (a piece of the model each), in the view (those cast apart for the shadows are copies over it too) */
		const byGeometry = () => {
			const copies = new Map<unknown, number>()
			for (const batch of renderer.live((each) => each.count > 0 && !each.options.box && each.options.seen !== false))
				copies.set(batch.geometry, (copies.get(batch.geometry) ?? 0) + batch.count)
			return copies
		}
		const both = byGeometry()
		expect(both.size).toBeGreaterThan(0)
		for (const count of both.values()) expect(count).toBe(32)
		// the far ones gone: the copies left draw on over the same, which is not let go of
		view.set(near)
		await settled()
		const left = byGeometry()
		expect([...left.keys()]).toEqual([...both.keys()])
		for (const count of left.values()) expect(count).toBe(16)
		for (const geometry of left.keys()) expect((geometry as { disposed: boolean }).disposed).toBe(false)
	})
})

/** A rig of a node a clip, each at rest unturned */
function rigOf(names: readonly string[]): Rig {
	const rest = new Float32Array(names.length * POSE_FLOATS)
	for (let node = 0; node < names.length; node++) rest.set([0, 0, 0, 0, 0, 0, 1, 1, 1, 1], node * POSE_FLOATS)
	const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
	return {
		names: names.map((name) => `${name}-node`),
		parents: new Int16Array(names.length).fill(-1),
		rest,
		joints: new Int16Array(names.map((_, node) => node)),
		inverseBind: new Float32Array(names.flatMap(() => identity)),
		base: new Float32Array(identity)
	}
}

/** A clip turning its own node about y over 2 seconds */
function clipOf(name: string, node: number): Clip {
	const end = 2 * CLIP_FPS
	return {
		name,
		from: 0,
		to: end,
		timelines: [new Float32Array([0, end])],
		tracks: [
			{ node, path: ROTATION, timeline: 0, values: new Float32Array([0, 0, 0, 1, 0, Math.sin(1.5), 0, Math.cos(1.5)]), mode: LINEAR, constant: false }
		]
	}
}

/** The units' animator over clips of these names, its players by name */
function animatorOf(names: string[], model: Partial<ModelDef> = {}) {
	const rig = rigOf(names)
	const skeleton = new Skeleton(rig)
	const players = new Map<string, ClipPlayer>()
	const animator = new Animator(
		{ src: 'a.glb', scale: 1, ...model },
		{
			names,
			make: (name) => {
				let player = players.get(name)
				const index = names.indexOf(name)
				if (!player && index >= 0) players.set(name, (player = skeleton.player(clipOf(name, index))))
				return player
			},
			bones: maskBonesOf(rig),
			mask: (kept) => maskOf(rig, kept)
		}
	)
	return { animator, players }
}

describe('propAnimator.test.ts: a clip by its kind', () => {
	it('knows the kinds of animation', () => {
		expect(isAnimationKind('attack')).toBe(true)
		expect(isAnimationKind('Idle_A')).toBe(false)
	})

	it('is the usual clip of the kind, or the one the model maps', () => {
		const usual = animatorOf(['Idle_A', 'Melee_1H_Attack_Chop', 'Swing']).animator
		expect(usual.find('attack')?.name).toBe('Melee_1H_Attack_Chop')
		expect(usual.find('Swing')?.name).toBe('Swing')
		expect(usual.find('cast')).toBeUndefined()
		const { animator: mapped, players } = animatorOf(['Idle_A', 'Melee_1H_Attack_Chop', 'Swing'], { animations: { attack: 'Swing' } })
		expect(mapped.find('attack')?.name).toBe('Swing')
		expect(mapped.playClip('attack')).toBe(true)
		expect(players.get('Swing')!.isPlaying).toBe(true)
		expect(players.get('Melee_1H_Attack_Chop')?.isPlaying ?? false).toBe(false)
		expect(mapped.playClip('cast')).toBe(false)
	})

	it('lets a clip named as a kind win over the kind', () => {
		expect(animatorOf(['attack', 'Melee_1H_Attack_Chop']).animator.find('attack')?.name).toBe('attack')
	})

	it('finds a clip by the end of a prefixed name', () => {
		expect(animatorOf(['Armature|Wave']).animator.find('Wave')?.name).toBe('Armature|Wave')
	})
})

describe('propAnimator.test.ts: a prop on lite’s Animator (`UnitsView.prop`, the props lane of `LiteCinematicBridge`)', () => {
	/** A prop of the knight on the units' view, its animator as it plays, and frames of `dt` (the world's and the renderer's) */
	async function propStage(model: Partial<ModelDef> = {}, options: Parameters<UnitsView['prop']>[2] = {}) {
		const stage = await unitsStage()
		const prop = (await stage.view.prop({ ...KNIGHT, ...model }, { x: 24, z: 24 }, options))!
		const record = () => (stage.view as unknown as { records: Map<number, { body?: { animator: Animator }; visible: boolean }> }).records.get(prop.id)
		const animator = () => record()!.body!.animator
		const frame = (dt: number) => {
			stage.view.frame(1, dt)
			stage.renderer.frame(dt * 1000)
		}
		frame(1 / 60)
		return { ...stage, prop, record, animator, frame }
	}

	it('is drawn as a unit of its model, on a skeleton of its own, where it is put and turned', async () => {
		const { prop, record, drawing, frame } = await propStage({}, { facing: 1 })
		expect(record()?.visible).toBe(true)
		expect(drawing().length).toBeGreaterThan(0)
		expect(prop.root.position.x).toBe(24)
		expect(prop.root.rotation.y).toBe(1)
		prop.place({ x: 26, z: 25 }, 2)
		frame(1 / 60)
		expect([prop.root.position.x, prop.root.position.z, prop.root.rotation.y]).toEqual([26, 25, 2])
	})

	it('is as tall as its model stands to what picks its level of detail, not a cell high', async () => {
		const tracked: DetailTarget[] = []
		const picker = { track: (target: DetailTarget) => (tracked.push(target), { target, levels: [{}], level: 0, shadow: 0, untrack: () => {} }) }
		const { view } = await unitsStage({}, { detail: { picker } as unknown as ConstructorParameters<typeof UnitsView>[1]['detail'] })
		await view.prop(KNIGHT, { x: 24, z: 24 }, { scale: 3 })
		expect(tracked).toHaveLength(1)
		expect(tracked[0].height).toBeGreaterThan(5)
		expect(tracked[0].y).toBeGreaterThan(2.5)
	})

	it('has its bones turned after its clip, the moment of the clip it is held in too, until told no longer', async () => {
		const { prop, frame } = await propStage()
		prop.show('Idle_A', 0.5)
		frame(1 / 60)
		const hand = { x: 0, y: 0, z: 0 }
		let turned = 0
		const turn = (angle: number) =>
			prop.bones((bones) => {
				turned++
				bones.rotate(bones.find('spine') < 0 ? 0 : bones.find('spine'), { x: 0, y: 1, z: 0 }, angle)
				bones.worldOf(bones.find('head'), hand)
			})
		turn(0)
		frame(1 / 60)
		const before = { ...hand }
		expect(turned).toBe(1)
		turn(Math.PI)
		frame(1 / 60)
		const after = { ...hand }
		// (what hangs from it goes with it, and lies where it lay the frame before though it is turned again each frame)
		frame(1 / 60)
		expect(hand.x).toBeCloseTo(after.x, 4)
		expect(after.y).toBeCloseTo(before.y, 1)
		prop.bones(null)
		frame(1 / 60)
		expect(turned).toBe(3)
	})

	it('rises as its root is raised (a ghost, `client.ghost` on lite), blended where its look is see-through, fading by its share', async () => {
		const { prop, frame, view, renderer } = await propStage({ material: { '*': { alpha: 0.5 } } })
		for (let i = 0; i < 30; i++) frame(1 / 60)
		const ground = prop.root.position.y
		prop.root.position.y = ground + 2
		frame(1 / 60)
		expect(prop.root.position.y).toBeCloseTo(ground + 2)
		// (not below its ground)
		prop.root.position.y = ground - 5
		frame(1 / 60)
		expect(prop.root.position.y).toBeCloseTo(ground)
		const blended = renderer.recorded.materials.filter((each) => each.blend)
		expect(blended.length).toBeGreaterThan(0)
		expect(blended.every((each) => /\bblend\b/.test(each.flags) && each.order === 20)).toBe(true)
		// its share faded: a blended piece is not dithered, how much is there its alpha the less
		view.setAlpha(prop.id, 0.3)
		frame(1 / 60)
		const source = UNIT_MODEL.view('blend dither')
		expect(source).toContain('look.surface.z * in.tint.a')
		expect(source).not.toContain('ditheredOut(in.tint.a')
	})

	it('plays a clip by its kind, and says a clip its model has not', async () => {
		const { prop, animator } = await propStage()
		expect(prop.play('attack', false)).toBe(true)
		expect(animator().state().now?.clip).toBe('Melee_1H_Attack_Chop')
		expect(prop.play('nothing')).toBe(false)
	})

	it('starts with the clip it is given', async () => {
		const { animator } = await propStage({}, { clip: 'walk' })
		expect(animator().state().loop?.clip).toBe('Running_A')
	})

	it('walks at the pace it moves, by the stride', async () => {
		const { prop, animator, frame } = await propStage({ stride: 4, scale: 1 })
		prop.play('walk')
		// 6 a second against a stride of 4: one and a half times
		for (let i = 0; i < 3; i++) {
			prop.place({ x: 24 + (i + 1) * 0.1, z: 24 })
			frame(1 / 60)
		}
		expect(animator().state().loop).toMatchObject({ clip: 'Running_A' })
		expect(animator().state().loop?.ratio).toBeCloseTo(1.5, 5)
		// standing still: slowest, not stopped
		frame(1 / 60)
		expect(animator().state().loop?.ratio).toBeCloseTo(0.5, 5)
	})

	it('goes back to its stance after a clip, and fires its marks', async () => {
		const { prop, animator, frame } = await propStage({ clips: { Melee_1H_Attack_Chop: { marks: [{ name: 'hit', at: 0.5 }] } } })
		prop.play('idle')
		const marks: string[] = []
		prop.play('attack', false, {
			marks: [
				{ at: 'hit', run: () => marks.push('hit') },
				{ at: 0.9, run: () => marks.push('late') }
			]
		})
		const length = animator().seconds('Melee_1H_Attack_Chop')!
		for (let t = 0; t < length * 0.7; t += 1 / 60) frame(1 / 60)
		expect(marks).toEqual(['hit'])
		for (let t = 0; t < length * 0.6 + 0.5; t += 1 / 60) frame(1 / 60)
		expect(marks).toEqual(['hit', 'late'])
		expect(animator().state().now?.clip).toBe('Idle_A')
	})

	it('is drawn no more once removed', async () => {
		const { prop, record, drawing, frame } = await propStage({}, { clip: 'idle' })
		prop.remove()
		frame(1 / 60)
		expect(record()).toBeUndefined()
		expect(drawing()).toEqual([])
	})
})
