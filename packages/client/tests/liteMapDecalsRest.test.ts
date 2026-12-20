/**
 * The lite twin of `mapDecals.test.ts`, with `liteSkyWater`'s squares on the ground: the map's decals (EQ16,
 * `MapEnvironment.decals`) on the renderer (`lite/fx/mapDecals.ts`, over the test renderer). Kept with the map through
 * its file, moved and cut with it as it is resized, checked (the engine's and the client's rules, which lite's maps
 * go by); drawn as the ready-made looks say (`LITE_PRESET_DECALS`), a picture by its path where no look is named so;
 * the corners of a square on the ground as it is there, faced up; laid again where the ground under a decal changed,
 * not where it changed under none; one that is added (a rune) unlit, the rest lit; and cheap: 200 on a map of 256 one
 * draw, laid in a few milliseconds.
 *
 * Obsolete on lite: a mesh a picture made again only where its decals changed (`MapDecals.meshOf`, `lay` spied), and
 * the decals waiting for the effects to draw with: every decal of the map is a square or more in one stream of the
 * renderer's, laid again whole when the list is set (the cost below), made with the effects' sheets it is drawn from.
 */
import { checkMap, createMap, createRegistry, parseMap, resizeMap, serializeMap } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { createTestRenderer, type TestStream } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import type { MapDecal } from '#client/client/maps/looks'
import { LOOK_RULES } from '#client/client/maps/lookRules'
import { mapLooksResizer } from '#client/client/maps/resize'
import { LITE_PRESET_DECALS as LOOKS } from '#client/lite/client/presets'
import { decalDrawn, MapDecals, SQUARE_FLOATS } from '#client/lite/fx/mapDecals'
import { sheetsOf } from './liteFxFixture'

const SCORCH: MapDecal = { id: 1, name: 'crater', look: 'scorch', x: 10, z: 12, facing: 0.5, size: 3, tint: [1, 0.5, 0.5], fade: 0.25 }

/** The map's decals on the test renderer, on a ground that rises along x */
function laid(heightAt = (x: number) => x * 0.1) {
	const renderer = createTestRenderer()
	const decals = new MapDecals(
		renderer,
		sheetsOf(renderer),
		(x) => heightAt(x),
		() => LOOKS
	)
	const stream = () => renderer.recorded.streams.find((each) => each.options.name === 'map decals' && !each.disposed) as TestStream | undefined
	return { renderer, decals, stream }
}

describe('map decals on the renderer (mapDecals.test.ts)', () => {
	it('are kept with the map through its file', () => {
		const map = { ...createMap({ width: 32, depth: 32, game: 'camp' }), environment: { decals: [SCORCH] } }
		expect(parseMap(JSON.parse(JSON.stringify(serializeMap(map)))).environment?.decals).toEqual([SCORCH])
	})

	it('move with the map as it is resized, and go where they are off it', () => {
		const map = { ...createMap({ width: 32, depth: 32 }), environment: { decals: [SCORCH, { id: 2, look: 'blood', x: 2, z: 2 }] } }
		const cut = resizeMap(map, { left: -4, right: 0, top: 0, bottom: 0 }, [mapLooksResizer])
		expect(cut.environment?.decals).toEqual([{ ...SCORCH, x: 6 }])
	})

	it('are checked: on the map, of a look, of a size, faded within 0 to 1, an id each', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.environment = {
			decals: [
				{ id: 1, look: 'scorch', x: 40, z: 4 },
				{ id: 2, look: '', x: 4, z: 4 },
				{ id: 3, look: 'rune', x: 4, z: 4, size: 0, fade: 2 },
				{ id: 3, look: 'rune', x: 5, z: 5 }
			]
		}
		const rules = checkMap(map, createRegistry(fixtureGame()), LOOK_RULES).map((problem) => problem.rule)
		expect(rules).toEqual(expect.arrayContaining(['decal-past-edge', 'decal-none', 'decal-size', 'decal-fade', 'decal-id']))
		map.environment = { decals: [SCORCH] }
		expect(checkMap(map, createRegistry(fixtureGame()), LOOK_RULES).filter((problem) => problem.rule?.startsWith('decal'))).toEqual([])
	})

	it('are drawn as their ready-made look says, their tint over its tint and their fade under its opacity; a picture by its path where no look is named so', () => {
		const scorch = LOOKS.scorch!
		expect(decalDrawn(SCORCH, LOOKS)).toEqual({
			texture: 'fx/scorch.png',
			fallback: 'stain',
			add: false,
			color: [scorch.tint![0], scorch.tint![1] * 0.5, scorch.tint![2] * 0.5],
			alpha: scorch.opacity! * 0.75,
			size: 3
		})
		expect(decalDrawn({ id: 2, look: 'rune', x: 0, z: 0 }, LOOKS).size).toBe(LOOKS.rune!.size)
		expect(decalDrawn({ id: 3, look: 'marks/paw.png', x: 0, z: 0 }, LOOKS)).toEqual({
			texture: 'marks/paw.png',
			fallback: undefined,
			add: false,
			color: [1, 1, 1],
			alpha: 1,
			size: 2
		})
	})

	it('lie on the ground as it is there, a square a cell, faced up, tinted and faded', () => {
		const { decals, stream } = laid()
		decals.set([SCORCH])
		// three cells across: 3 by 3 squares in one draw
		expect(decals.stats).toEqual({ decals: 1, squares: 9, draws: 1 })
		const floats = new Float32Array(stream()!.data)
		const drawn = decalDrawn(SCORCH, LOOKS)
		for (let i = 0; i < 9; i++) {
			const s = floats.subarray(i * SQUARE_FLOATS, (i + 1) * SQUARE_FLOATS)
			// its four corners' heights the ground's there, a little over it
			const xs = [s[0], s[0] + s[2], s[0] + s[2] + s[4], s[0] + s[4]]
			for (let c = 0; c < 4; c++) expect(s[8 + c]).toBeCloseTo(xs[c] * 0.1 + 0.03, 4)
			expect(s[17]).toBeGreaterThan(0.9)
			expect(Array.from(s.subarray(12, 16))).toEqual([...drawn.color, drawn.alpha].map(Math.fround))
		}
		// turned with it: a square's side along its facing
		expect(Math.atan2(floats[3], floats[2])).toBeCloseTo(-0.5, 5)
	})

	it('are laid again where the ground under one changed, not where it changed under none', () => {
		const { decals, stream } = laid()
		decals.set([SCORCH, { id: 2, look: 'blood', x: 30, z: 30 }])
		const sends = () => stream()!.sends.length
		const before = sends()
		decals.groundChanged({ x: 50, z: 50, width: 4, depth: 4 })
		expect(sends()).toBe(before)
		decals.groundChanged({ x: 28, z: 28, width: 4, depth: 4 })
		expect(sends()).toBe(before + 1)
		// one taken away: its squares gone
		decals.set([{ id: 2, look: 'blood', x: 30, z: 30 }])
		expect(decals.stats).toEqual({ decals: 1, squares: 4, draws: 1 })
	})

	it('are drawn unlit where they are added to the ground as light (a rune), lit by the sun, the sky and the lamps otherwise', () => {
		const { decals, stream } = laid()
		decals.set([SCORCH, { id: 2, look: 'rune', x: 4, z: 4 }])
		const floats = new Float32Array(stream()!.data)
		const adds = Array.from({ length: decals.stats.squares }, (_, i) => floats[i * SQUARE_FLOATS + 21])
		expect(adds.filter((add) => add === 1)).toHaveLength(9)
		expect(adds.filter((add) => add === 0)).toHaveLength(9)
		const source = stream()!.options.source
		expect(source).toContain('if (in.add < 0.5) {')
		expect(source).toMatch(/sunlit\(in\.world, in\.depth\)/)
	})

	it('cost little: 200 on a map of 256, three pictures, one draw, laid in a few milliseconds', () => {
		const { decals } = laid((x) => Math.sin(x / 9) * 2)
		const kinds = ['scorch', 'blood', 'rune']
		const many: MapDecal[] = Array.from({ length: 200 }, (_, i) => ({
			id: i + 1,
			look: kinds[i % 3],
			x: (i * 37) % 256,
			z: (i * 91) % 256,
			facing: i,
			size: 1 + (i % 4)
		}))
		const start = performance.now()
		decals.set(many)
		const took = performance.now() - start
		expect(decals.stats).toMatchObject({ decals: 200, draws: 1 })
		const again = performance.now()
		decals.groundChanged()
		const relaid = performance.now() - again
		expect(took).toBeLessThan(60)
		expect(relaid).toBeLessThan(60)
	})
})
