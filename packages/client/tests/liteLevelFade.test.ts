/**
 * The lite twin of `levelFade.test.ts` (with `liteScenery`'s "a fade between two levels": every pixel by the one or the
 * other): the fade of scenery between levels of detail on the renderer. Only what fades is drawn by a shader that
 * can discard (the kinds' `fade` flag: the dither is in that variant alone); a copy or a merged chunk fades by the share
 * it carries (the fourth float beside its matrix: under 1 fading in, over 1 fading out, 1 whole), whole where nothing
 * fades; the pattern's threshold a pixel keeps is in 0..1, one function for copies and chunks alike. A merged chunk
 * changing level fades as copies do: the level it leaves drawn by a share going out, the one it comes to by one coming
 * in, the same fading material, and whole again once the fade is over.
 *
 * Obsolete on lite: Babylon's material plugin (`LevelFadePlugin`: its defines a mesh, `hardBindForSubMesh` called for
 * it, its uniforms bound at each draw whatever the material bound before, B30): the share is a copy's own float in the
 * batch, read by the shader of the fading variant, nothing bound a draw.
 *
 * Not on lite (a gap, in the check's list): the pattern turned an eighth a frame while the frames are blended
 * (`temporalLevelFades`, PF5; `lite/scenery/shaders.ts` TODO(TAA)): it stands still.
 */
import type { MapDoodad } from '@v12-engine/engine'
import { FRAME, patternTurn } from '@v12-engine/render'
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ditherAt, fadeIn, fadeKeeps, fadeOut } from '#client/lite/scenery/levels'
import { SCENERY_PLAIN, SCENERY_TEXTURED } from '#client/lite/scenery/shaders'
import { SceneryView } from '#client/lite/scenery/SceneryView'

let time = 0
beforeEach(() => {
	time = 0
	vi.spyOn(performance, 'now').mockImplementation(() => time * 1000)
	const globals = globalThis as Record<string, unknown>
	globals.fetch = async (url: string) => {
		const bytes = readFileSync(fileURLToPath(new URL(`../../../apps/my-game/public/models/${url}`, import.meta.url)))
		return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
	}
	globals.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} })
	globals.ImageData ??= class {
		constructor(
			readonly data: Uint8ClampedArray,
			readonly width: number,
			readonly height: number
		) {}
	}
})
afterEach(() => vi.restoreAllMocks())

describe('the fade between levels of detail on the renderer (levelFade.test.ts)', () => {
	it('is in the shader of what fades alone, one function for copies and chunks, its threshold in 0..1', () => {
		for (const kind of [SCENERY_TEXTURED, SCENERY_PLAIN]) {
			const fading = kind.view('fade')!
			const whole = kind.view('')!
			expect(fading).toContain('levelFadeOut(')
			expect(whole).not.toContain('levelFadeOut')
			expect(fading.match(/fn levelFadeAt\(/g)).toHaveLength(1)
			expect(fading).toMatch(/fract\(\(f32\(v\) \+ 0\.5\) \/ 64\.0 \+ frameTurn\(\)\)/)
		}
		for (let y = 0; y < 8; y++)
			for (let x = 0; x < 8; x++) {
				const here = ditherAt(x, y)
				expect(here).toBeGreaterThanOrEqual(0)
				expect(here).toBeLessThan(1)
			}
	})

	it('turns its pattern an eighth a frame while the frames are blended (TAA, PF5), every eighth in eight frames, and stands still otherwise (levelFadeTurn)', () => {
		// the frame's turn (frameTurn() in WGSL: the frame's skyWay.w), as the renderer writes it each frame
		const still = Array.from({ length: 8 }, (_, frame) => patternTurn(frame, false))
		expect(still).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
		const turns = Array.from({ length: 16 }, (_, frame) => patternTurn(frame, true))
		expect(new Set(turns.slice(0, 8)).size).toBe(8)
		expect(turns.every((turn) => turn >= 0 && turn < 1 && (turn * 8) % 1 === 0)).toBe(true)
		// each frame far from the last: never the next eighth
		for (let at = 1; at < turns.length; at++) expect(Math.abs(turns[at] - turns[at - 1])).toBeGreaterThan(0.125)
		// again after eight
		expect(turns.slice(8)).toEqual(turns.slice(0, 8))
		// every pixel on its share of the eight frames: a copy coming a quarter in drawn a quarter of the frames each
		for (let y = 0; y < 8; y++)
			for (let x = 0; x < 8; x++) {
				const drawn = turns.slice(0, 8).filter((turn) => fadeKeeps(fadeIn(0.25), ditherAt(x, y, turn))).length
				expect(drawn).toBe(2)
			}
		// the WGSL reads it from the frame's block, in the frame's own text (FRAME)
		expect(FRAME).toContain('fn frameTurn() -> f32')
		expect(FRAME).toContain('return frame.skyWay.w;')
	})

	it('fades a copy by the share it carries: 1 whole, under 1 coming, over 1 going, whole at either end', () => {
		expect(fadeOut(0)).toBe(1)
		expect(fadeIn(0.25)).toBe(0.25)
		expect(fadeOut(0.25)).toBe(1.25)
		// at its end the one come is on every pixel, the one gone on none
		for (let y = 0; y < 8; y++)
			for (let x = 0; x < 8; x++) {
				expect(fadeKeeps(fadeIn(1), ditherAt(x, y))).toBe(true)
				expect(fadeKeeps(fadeOut(1), ditherAt(x, y))).toBe(false)
				expect(fadeKeeps(1, ditherAt(x, y))).toBe(true)
			}
	})

	it('fades a merged chunk changing level by its share, in the fading variant, and draws it whole once done', async () => {
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [0, 10, -10], target: [0, 0, 20] })
		const FIR = 'nature/fir_medium_1.glb'
		const view = new SceneryView(
			renderer,
			{ heightAt: () => 0 },
			{
				assets: { modelUrl: (src) => src, levelsOf: () => [{ src: 'nature/fir_medium_1.lod1.glb', ratio: 0.4 }] },
				detail: { game: { models: { [FIR]: [{}, { ratio: 0.4, from: 40 }] } } as never },
				log: { warn: () => undefined, info: () => undefined, error: () => undefined } as never
			}
		)
		view.batching = { fade: 0.5 }
		const doodads: MapDoodad[] = [0, 2, 4].map((x, i) => ({ id: i + 1, model: FIR, x, z: 10, yaw: 0, scale: [1, 1, 1] }))
		await view.prepare()
		renderer.frame()
		const merged = () => renderer.live((batch: TestBatch) => !!batch.options.parts && batch.options.seen !== false && batch.count > 0)
		view.set(doodads)
		await view.prepare()
		view.frame()
		expect(view.stats).toMatchObject({ chunks: 1, merged: 3 })
		// whole, and not by the fading variant
		expect(merged().every((batch) => batch.extra![3] === 1 && !batch.material.flags.includes('fade'))).toBe(true)
		// the camera drawn back a little a frame (a jump lays everything out at once, with no fade): the chunk goes to its
		// lighter level, fading
		for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		let z = -10
		while (z > -300 && !merged().some((batch) => batch.material.flags.includes('fade'))) {
			z -= 1
			Object.assign(renderer.camera, { position: [0, 10, z], target: [0, 0, z + 30] })
			time += 0.001
			view.frame()
		}
		time += 0.125
		view.frame()
		const fading = merged()
		const shares = fading.map((batch) => batch.extra![3])
		expect(fading.every((batch) => batch.material.flags.includes('fade'))).toBe(true)
		expect(shares.some((share) => share > 1)).toBe(true)
		expect(shares.some((share) => share < 1)).toBe(true)
		// over: the level come to drawn whole
		time += 1
		view.frame()
		expect(merged().every((batch) => batch.extra![3] === 1 && !batch.material.flags.includes('fade'))).toBe(true)
		expect(view.stats.levels[1]).toBe(3)
	})
})
