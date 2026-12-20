/**
 * The rest of the lite twins of `scenePlugins.test.ts` and `pbr.test.ts` (the world's terms in every world kind and
 * none in the sky and the cloud plane, the fog of war over every kind's colour: `liteShaderText`): what a kind of a
 * game's own takes of the world. On the renderer a kind's WGSL is built on the frame's library (`FRAME`, exported to
 * games), which holds every term of the world over a lit colour in their order (`worldOver`: the haze, the clouds'
 * shadows, the mist, the fog of war) and each apart; a kind made into a batch is asked for its WGSL as it gives it,
 * with nothing laid in by a plugin.
 *
 * Obsolete on lite (scenePlugins): Babylon's material plugins registered with each engine and laid on the materials of
 * the world's scene alone (`registerScenePlugins`, `worldAwareScene`, `makeWorldAware`, a Node Material left out): the
 * renderer has no plugins and no second scene's materials to keep them off; a kind of a game's own lays the world's
 * terms by calling them. (pbr) The fog's code writing `finalColor` in a PBR shader and `color` in a standard one, in GLSL
 * and WGSL: Babylon's shader text; and the default environment leaving a game's own (`scene.environmentTexture`):
 * Babylon's image-based light for its PBR materials, which the renderer has not (its kinds are lit by the sun, the sky
 * and the lamps).
 */
import { FRAME, type MaterialKind } from '@v12-engine/render'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'

describe('the world’s terms in a kind of a game’s own (scenePlugins.test.ts, pbr.test.ts)', () => {
	it('are the frame library’s, every one over a lit colour in their order and each apart', () => {
		for (const term of ['worldOver', 'worldHaze', 'worldCloud', 'worldMist', 'worldFogOfWar'])
			expect(FRAME, term).toMatch(new RegExp(`fn ${term}\\(`))
		const over = FRAME.slice(FRAME.indexOf('fn worldOver('))
		expect(over).toMatch(/worldFogOfWar\(worldMist\(worldCloud\(worldSpace\(worldHaze\(/)
	})

	it('reach the card as the kind gives them, nothing laid in after', () => {
		const view = /* wgsl */ `${FRAME}
@vertex fn vertexMain(@location(0) position: vec3f) -> @builtin(position) vec4f { return vec4f(position, 1.0); }
@fragment fn fragmentMain() -> @location(0) vec4f { return vec4f(worldOver(vec3f(1.0), vec3f(0.0)), 1.0); }`
		const own: MaterialKind = { name: 'game own', streams: [], copyFloats: () => 0, view: () => view, cascade: () => undefined }
		const renderer = createTestRenderer()
		const material = (renderer as unknown as { kindMaterial(kind: MaterialKind, options: object): never }).kindMaterial(own, { flags: '' })
		renderer.batch(renderer.geometry({ positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]) }), material, new Float32Array(16), 1)
		const asked = [...renderer.recorded.shaders.values()].filter((shader) => shader.kind === own)
		expect(asked.map((shader) => shader.pass)).toEqual(['view'])
		expect(asked[0].source).toBe(view)
	})
})
