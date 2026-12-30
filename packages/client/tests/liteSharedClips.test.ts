/**
 * The rest of the lite twin of `sharedClips.test.ts` (`liteUnitsLooks` has one file of clips laid on every model of the
 * rig by its nodes' names, the same keys each on its own nodes; `liteModelLibrary` one copy of a clip's keys for every
 * rig a file is laid on): a rig's clips in the files a character's file says (`asset.extras.clips`), on the units'
 * models of the renderer of our own (`lite/units/models.ts` `UnitModels`). The files are read beside the model's (its
 * folder), each once for every model of the rig, the first of a name the one played, in the order the file says; the
 * knight's clips are its rig's file's; a character whose file of clips does not load does not load, naming it.
 *
 * Obsolete on lite: the keys copied for each character where the game says no to sharing them
 * (`GameView.units.share.animations` false, the client's `ModelLibrary.share`): Babylon's `Animation` of a group could
 * be changed by what played it; on lite a clip's keys are arrays no player writes (every player samples them,
 * `sampleInto`), so they are one copy whatever is said. The clips not listed with the scene's nor played by it
 * (Babylon's `AnimationGroup`s of the file's own container): there is no scene of groups on lite.
 */
import { gzipSync } from 'node:zlib'
import { createTestRenderer } from '@v12-engine/render/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ModelDef } from '#client/client/looks'
import { UnitModels } from '#client/lite/units/models'
import type { PartShadows } from '#client/lite/units/parts'
import { PoseRows } from '#client/lite/units/pose'
import { keptRenderer, model as artModel } from './liteUnitsStage'

afterEach(() => vi.restoreAllMocks())

/** A binary glTF's JSON changed and the file made again around it */
function withJson(given: ArrayBuffer, change: (json: Record<string, any>) => void): Uint8Array {
	const file = new Uint8Array(given)
	const view = new DataView(given)
	const length = view.getUint32(12, true)
	const json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + length)))
	change(json)
	const rest = file.subarray(20 + length)
	let text = new TextEncoder().encode(JSON.stringify(json))
	if (text.length % 4) text = Uint8Array.from([...text, ...new Array(4 - (text.length % 4)).fill(0x20)])
	const out = new Uint8Array(20 + text.length + rest.length)
	const header = new DataView(out.buffer)
	header.setUint32(0, 0x46546c67, true)
	header.setUint32(4, 2, true)
	header.setUint32(8, out.length, true)
	header.setUint32(12, text.length, true)
	header.setUint32(16, 0x4e4f534a, true)
	out.set(text, 20)
	out.set(rest, 20 + text.length)
	return out
}

/** A GLB of these nodes and no mesh, with these clips, each turning the first node a quarter about y over a second */
function clipsFile(nodes: string[], clips: string[]): Uint8Array {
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
		animations: clips.map((name) => ({
			name,
			samplers: [{ input: 0, output: 1 }],
			channels: [{ sampler: 0, target: { node: 0, path: 'rotation' } }]
		}))
	}
	const text = new TextEncoder().encode(JSON.stringify(json))
	const padded = new Uint8Array(Math.ceil(text.length / 4) * 4).fill(0x20)
	padded.set(text)
	const file = new Uint8Array(12 + 8 + padded.length + 8 + bin.length)
	const view = new DataView(file.buffer)
	view.setUint32(0, 0x46546c67, true)
	view.setUint32(4, 2, true)
	view.setUint32(8, file.length, true)
	view.setUint32(12, padded.length, true)
	view.setUint32(16, 0x4e4f534a, true)
	file.set(padded, 20)
	view.setUint32(20 + padded.length, bin.length, true)
	view.setUint32(24 + padded.length, 0x004e4942, true)
	file.set(bin, 28 + padded.length)
	return file
}

/** The units' models over the test renderer, the shared art's files from the disk and these of the test's */
function library(files: Record<string, Uint8Array> = {}) {
	keptRenderer()
	const fetched: string[] = []
	;(globalThis as Record<string, unknown>).fetch = async (url: string) => {
		fetched.push(url)
		const own = files[url]
		if (own) return { ok: true, status: 200, arrayBuffer: async () => own.slice().buffer }
		if (url.includes('nowhere')) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }
		return { ok: true, status: 200, arrayBuffer: async () => artModel(url) }
	}
	const renderer = createTestRenderer()
	const models = new UnitModels(renderer, { modelUrl: (src) => src }, new PoseRows(renderer), {
		skeletons: 8,
		copies: 8,
		shadows: { small: 0, near: 0, smallFade: 0 } as unknown as PartShadows
	})
	return { models, fetched }
}

const KNIGHT: ModelDef = { src: 'characters/knight.glb', scale: 1 }

describe('a rig’s clips shared by its characters on lite (sharedClips.test.ts)', () => {
	it('reads the files a character’s file says beside it, once for every model of the rig, its clips the rig’s', async () => {
		const { models, fetched } = library()
		const knight = await models.load(KNIGHT)
		const mage = await models.load({ src: 'characters/mage.glb', scale: 1 })
		expect(fetched.filter((url) => url === 'characters/rig_medium_clips.glb')).toHaveLength(1)
		expect(knight.clipNames).toContain('Running_A')
		expect(mage.clipNames).toEqual(knight.clipNames)
	})

	it('plays the first of a name among the files, in the order its file says them', async () => {
		const knightFile = withJson(artModel('characters/knight.glb'), (json) => {
			json.asset.extras = { ...json.asset.extras, clips: ['k.first.glb', 'rig_medium_clips.glb'] }
		})
		const { models } = library({
			'units/knight.glb': knightFile,
			'units/k.first.glb': clipsFile(['hips', 'spine'], ['Idle_A']),
			'units/rig_medium_clips.glb': new Uint8Array(artModel('characters/rig_medium_clips.glb'))
		})
		const knight = await models.load({ src: 'units/knight.glb', scale: 1 })
		// the first file's Idle_A, a turn of the hips alone; the rig's walk after it
		const idle = knight.clips.get('Idle_A')!
		expect(idle.tracks.map((track) => knight.rig.names[track.node])).toEqual(['hips'])
		expect(knight.clipNames[0]).toBe('Idle_A')
		expect(knight.clipNames).toContain('Running_A')
	})

	it('plays the clips of a gzipped file, a model’s own or its rig’s, as those of the plain one', async () => {
		const plain = clipsFile(['hips', 'spine'], ['Kneel', 'Weep'])
		const { models } = library({ 'units/plain.glb': plain, 'units/packed.glb': new Uint8Array(gzipSync(plain)) })
		const [of, packed] = await Promise.all(['plain', 'packed'].map((name) => models.load({ ...KNIGHT, clipsFile: `units/${name}.glb` })))
		expect(packed.clipNames).toEqual(expect.arrayContaining(['Kneel', 'Weep', 'Running_A']))
		expect(packed.clips.get('Kneel')).toEqual(of.clips.get('Kneel'))
	})

	it('says a character whose clips do not load did not load', async () => {
		const knightFile = withJson(artModel('characters/knight.glb'), (json) => {
			json.asset.extras = { ...json.asset.extras, clips: ['nowhere.glb'] }
		})
		const { models } = library({ 'units/knight.glb': knightFile })
		await expect(models.load({ src: 'units/knight.glb', scale: 1 })).rejects.toThrow(/nowhere\.glb/)
	})
})
