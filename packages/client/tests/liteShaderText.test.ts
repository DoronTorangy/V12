/**
 * Category A on lite: what the old tests pinned about the code a material plugin injected into the old renderer's shaders,
 * held as the same fact about the lite material kinds' WGSL (`MaterialKind.view`, `.cascade`: the source the renderer
 * makes its pipelines of). Each `describe` names the old file. The world's terms (`FRAME`: the mist, the clouds'
 * shadows, the fog of war, the haze; the sun through its cascades; the lamps) are written once in the renderer and
 * every kind is built on them, so a kind's own code is its source less `FRAME`: what it calls of them is what it has.
 */
import { FRAME, type MaterialKind, STANDARD } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { FOLIAGE_GRASS, FOLIAGE_MODEL, FOLIAGE_MODEL_PLAIN } from '#client/lite/foliage/shaders'
import { GROUND, WATER } from '#client/lite/ground/shaders'
import { KIT_SHAPES } from '#client/lite/kit/draw'
import { IMPOSTOR, SCENERY_PLAIN, SCENERY_SURFACED, SCENERY_SWAYING, SCENERY_TEXTURED } from '#client/lite/scenery/shaders'
import { CLOUD_PLANE } from '#client/lite/sky/CloudLayerView'
import { SKY } from '#client/lite/sky/SkyView'
import { UNIT_MODEL, UNIT_MODEL_SURFACED, UNIT_PARTS } from '#client/lite/units/shaders'
import { WATERFALL } from '#client/lite/water/WaterfallView'

/** Every kind of the world's: what stands, lies and moves in it */
const WORLD: Record<string, MaterialKind> = {
	STANDARD,
	SCENERY_TEXTURED,
	SCENERY_SWAYING,
	SCENERY_SURFACED,
	SCENERY_PLAIN,
	IMPOSTOR,
	GROUND,
	WATER,
	WATERFALL,
	KIT_SHAPES,
	UNIT_PARTS,
	UNIT_MODEL,
	UNIT_MODEL_SURFACED,
	FOLIAGE_GRASS,
	FOLIAGE_MODEL,
	FOLIAGE_MODEL_PLAIN
}
/** What takes the sun's shadows: all of them but water (the client's water and waterfalls took none) */
const SHADOWED = Object.keys(WORLD).filter((name) => name !== 'WATER' && name !== 'WATERFALL')

/** A kind's own code: its source less the frame's terms every kind has */
const own = (source: string) => source.split(FRAME).join('')
/** Whether a kind's own code calls a function */
const calls = (source: string, fn: string) => new RegExp(`\\b${fn}\\(`).test(own(source))
const overIn = (source: string) => calls(source, 'worldOver') || calls(source, 'worldOverFrom')
/** Whether every term of the world is laid over its colour: all at once (`worldOver`, `worldOverFrom`), or each (the ground's and the water's own order) */
const worldTerms = (source: string) => overIn(source) || ['worldFogOfWar', 'worldMist', 'worldCloud', 'worldHaze'].every((fn) => calls(source, fn))

describe('scenePlugins.test.ts: the world’s terms in every kind, and none in what is not the world', () => {
	it('are in every kind of the world’s; the sky and the cloud plane lay none but the haze', () => {
		for (const [name, kind] of Object.entries(WORLD)) expect(worldTerms(kind.view('')), name).toBe(true)
		expect(worldTerms(SKY.view(''))).toBe(false)
		expect(worldTerms(CLOUD_PLANE.view(''))).toBe(false)
	})
})

describe('cloudLayer.test.ts: the clouds’ shadows on every kind but themselves and the sky', () => {
	it('fall on every kind of the world’s, not on the cloud plane nor the sky', () => {
		for (const [name, kind] of Object.entries(WORLD)) {
			const source = kind.view('')
			expect(overIn(source) || calls(source, 'worldCloud'), name).toBe(true)
		}
		for (const kind of [CLOUD_PLANE, SKY]) {
			expect(calls(kind.view(''), 'worldCloud')).toBe(false)
			expect(calls(kind.view(''), 'worldOver')).toBe(false)
		}
		// and cast none: no pass of the cascades
		expect(CLOUD_PLANE.cascade('')).toBeUndefined()
		expect(SKY.cascade('')).toBeUndefined()
	})
})

describe('shadowFade.test.ts: the sun’s shadows in the shader of what takes them alone', () => {
	it('is read (`sunlit`, which fades over the shadows’ last reach) by what takes shadows, and not by what does not', () => {
		for (const name of SHADOWED) expect(calls(WORLD[name].view(''), 'sunlit'), name).toBe(true)
		for (const kind of [WATER, WATERFALL, SKY, CLOUD_PLANE]) expect(calls(kind.view(''), 'sunlit'), kind.name).toBe(false)
	})
})

describe('varyingBudget.test.ts: a shader’s outputs within WebGPU’s budget', () => {
	/** The locations the vertex stage hands the pixels: the struct its `vertexMain` returns */
	const outputs = (source: string): number => {
		const returned = source.match(/@vertex\s+fn\s+vertexMain\([^)]*\)\s*->\s*(\w+)/)?.[1]
		if (!returned) return 0
		const struct = source.match(new RegExp(`struct ${returned} \\{([^}]*)\\}`))?.[1] ?? ''
		return (struct.match(/@location\(/g) ?? []).length
	}
	it('every kind hands its pixels fewer than WebGPU’s 16 (maxInterStageShaderVariables), in the view’s pass and the cascades’', () => {
		for (const [name, kind] of Object.entries({ ...WORLD, SKY, CLOUD_PLANE })) {
			const view = outputs(kind.view(''))
			if (name in WORLD) expect(view, name).toBeGreaterThan(0)
			expect(view, name).toBeLessThanOrEqual(15)
			const cascade = kind.cascade('')
			if (cascade) expect(outputs(cascade), name).toBeLessThanOrEqual(15)
		}
	})
})
