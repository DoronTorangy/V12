/**
 * The scenery the wind moves (`lite/scenery/sway.ts`): what a file's material asks for, how far each vertex goes, what
 * of it is kept where doodads are merged into a chunk, the wind handed to the shader, and that only what asks is drawn
 * by the swaying kind, at every level of detail alike
 */
import type { MapDoodad } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SceneWind } from '#client/client/wind'
import { SceneryModels } from '#client/lite/scenery/models'
import { mergeSources, placeDoodad } from '#client/lite/scenery/place'
import { SceneryView } from '#client/lite/scenery/SceneryView'
import { SWAY_FLOATS, SWAY_REACH, SWAY_WIND_FLOATS, swayOf, swayWeights, writeSwayWind } from '#client/lite/scenery/sway'

const SWAY = { much: 0.4, from: 1, to: 3 }

/** A file of the shared art, its materials saying what is asked of them here */
function treeSaying(extras: unknown): ArrayBuffer {
	const file = readFileSync(fileURLToPath(new URL('../../assets/groups/wilds/models/wilds/fir_1.glb', import.meta.url)))
	const length = file.readUInt32LE(12)
	const json = JSON.parse(file.subarray(20, 20 + length).toString()) as { materials: { extras?: unknown }[] }
	for (const material of json.materials) material.extras = extras
	const text = Buffer.from(JSON.stringify(json))
	const said = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
	const head = Buffer.from(file.subarray(0, 20))
	head.writeUInt32LE(20 + said.length + file.length - 20 - length, 8)
	head.writeUInt32LE(said.length, 12)
	return Uint8Array.from(Buffer.concat([head, said, file.subarray(20 + length)])).buffer
}

function serve(files: Record<string, unknown>): void {
	vi.stubGlobal('fetch', async (url: string) => ({ ok: true, status: 200, arrayBuffer: async () => treeSaying(files[url]) }))
	vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }))
}
afterEach(() => vi.unstubAllGlobals())

const assets = { modelUrl: (src: string) => src, levelsOf: () => undefined }

describe('what a file asks of the wind', () => {
	it('is read where it is whole, and nothing where it is not', () => {
		expect(swayOf({ sway: SWAY })).toEqual(SWAY)
		for (const extras of [undefined, {}, { sway: { much: 1 } }, { sway: { much: 0, from: 0, to: 1 } }, { sway: { much: 1, from: 2, to: 2 } }])
			expect(swayOf(extras)).toBeUndefined()
	})

	it('moves a point by its height: nothing at the foot of it, all of it at the top; upside down for what hangs', () => {
		const positions = new Float32Array([0, 0, 0, 0, 1, 0, 5, 2, 0, 0, 3, 0, 0, 9, 0])
		const weights = (sway: typeof SWAY) => Array.from(swayWeights(positions, sway)).filter((_, i) => i % SWAY_FLOATS === 0)
		const stands = weights(SWAY)
		expect(stands.slice(0, 2)).toEqual([0, 0])
		expect(stands[2]).toBeCloseTo(0.4 * 0.5 ** 1.5)
		expect(stands[3]).toBeCloseTo(0.4)
		expect(stands[4]).toBeCloseTo(0.4)
		const hangs = weights({ much: 0.4, from: 3, to: 1 })
		expect(hangs[1]).toBeCloseTo(0.4)
		expect(hangs[3]).toBe(0)
	})

	it('keeps it where doodads are merged: how far in the world, the foot of each, a part as wide as it may reach', () => {
		const positions = new Float32Array([0, 0, 0, 0, 3, 0, 1, 3, 0])
		const doodad: MapDoodad = { id: 7, model: 'fir', x: 10, z: 20, yaw: 90, scale: [2, 2, 2] }
		const place = new Float32Array(16)
		placeDoodad(doodad, 0, 3, place)
		const source = { id: 7, place, part: 0, positions, normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), indices: new Uint32Array([0, 1, 2]) }
		const still = mergeSources([source])
		const merged = mergeSources([{ ...source, sways: swayWeights(positions, SWAY) }])
		expect(still.sways).toBeUndefined()
		expect(merged.positions).toEqual(still.positions)
		expect(Array.from(merged.sways!.subarray(0, 3))).toEqual([0, 10, 20])
		expect(merged.sways![3]).toBeCloseTo(0.8)
		expect(merged.parts.boxes[0]).toBeCloseTo(still.parts.boxes[0] - 0.8 * SWAY_REACH)
		expect(merged.parts.boxes[4]).toBeCloseTo(still.parts.boxes[4] + 0.8 * SWAY_REACH)
	})
})

describe('the wind the swaying scenery reads', () => {
	it('is the scene’s: still where the map has none, its waves and gusts as the grass has them', () => {
		const wind = new SceneWind()
		const out = new Float32Array(SWAY_WIND_FLOATS)
		wind.frame(0.1)
		writeSwayWind(out, wind, 0.1)
		expect(out[3]).toBe(0)
		wind.set({ around: 90, strength: 0.8, gusts: 0 })
		wind.gust({ x: 4, z: 5 }, { radius: 6, strength: 1 })
		wind.frame(0.1)
		const before = out[4]
		writeSwayWind(out, wind, 0.1)
		expect(out[3]).toBeCloseTo(0.8)
		expect(out[4]).toBeGreaterThan(before)
		expect(Array.from(out.subarray(0, 3))).toEqual(Array.from(wind.waves.subarray(0, 3)))
		expect(out[5]).toBe(1)
		expect(Array.from(out.subarray(8, 10))).toEqual([4, 5])
	})
})

describe('what is drawn by it', () => {
	it('is the looks that ask alone, a lighter level swaying as its full model says', async () => {
		serve({ 'still.glb': undefined, 'fir.glb': { sway: SWAY }, 'fir.lod1.glb': undefined })
		const models = new SceneryModels(createTestRenderer(), assets)
		const still = await models.load('still.glb')
		expect(models.swaying).toBe(false)
		expect(still.pieces.every((piece) => !piece.look.sways && !piece.sways)).toBe(true)
		const fir = await models.load('fir.glb')
		expect(models.swaying).toBe(true)
		expect(fir.pieces.some((piece) => piece.look.sways)).toBe(true)
		const lod = await models.load('fir.lod1.glb', fir)
		expect(lod.pieces.map((piece) => piece.sways)).toEqual(fir.pieces.map((piece) => piece.sways))
		models.dispose()
	})

	it('stands in the world with the wind written a frame, and with none where the scene has none', async () => {
		serve({ 'fir.glb': { sway: SWAY } })
		const wind = new SceneWind()
		wind.set({ around: 0, strength: 1 })
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [8, 20, -8], target: [8, 0, 8] })
		const view = new SceneryView(renderer, { heightAt: () => 0 }, { assets, wind })
		view.set([{ id: 1, model: 'fir.glb', x: 2, z: 2, yaw: 0, scale: [1, 1, 1] }])
		await view.prepare()
		wind.frame(0.1)
		view.frame(0.1)
		renderer.frame()
		expect(renderer.live((batch) => batch.count > 0).length).toBeGreaterThan(0)
		view.dispose()
	})
})
