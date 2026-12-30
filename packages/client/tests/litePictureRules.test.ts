/**
 * The rest of category D on lite: what the old picture tests pinned beyond which passes run (`litePictureStages`),
 * held as the same fact of the renderer's own chain (`packages/render/src/picture.ts`, its WGSL in `post/shaders.ts`)
 * and of the client's renderer-free parts lite runs as they are. Each `describe` names the old file.
 *
 * - `pictureZones.test.ts`: the zones' own rules (`PictureZones`, the one `LiteEnvironment` runs: its mist and its
 *   lean of the light into the renderer's haze and the sun), the look laid over the map's (`withZones`, the lite
 *   picture's), the map check of them (`LOOK_RULES`);
 * - `occlusion.test.ts`: its passes in order, the samples of the hemisphere as
 *   the old client's (Babylon's `ThinSSAO2PostProcess`, its sixteen written down here);
 * - `taaShader.test.ts`: what is blended kept out of the velocity's layer;
 * - `temporalTarget.test.ts` and `transitionArmed.test.ts`: the chain has no copy to take off a camera, and the
 *   cinematics' transitions keep the picture through the screen's stages (`LiteTransitionPass`);
 * - `picturePasses.test.ts`, in part: the chain's own passes in their one order.
 *
 * The hemisphere is not exported (a package's tests import no other's source), so its function is taken out of
 * `picture.ts` as it is written and run (its types taken off, nothing else changed).
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkMap, createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { createScreenStages, type PictureSettings, pictureStages, PLAIN_PICTURE } from '@v12-engine/render'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { LOOK_RULES } from '#client/client/maps/lookRules'
import type { MapPictureZone } from '#client/client/maps/looks'
import { depthIn, PictureZones, zoneWeight } from '#client/client/pictureZones'
import { LiteTransitionPass } from '#client/lite/cinematics/LiteTransitionPass'
import { LiteDaylight } from '#client/lite/world/daylight'
import { LiteEnvironment } from '#client/lite/world/environment'
import { LitePicture, withZones } from '#client/lite/world/picture'
import { LitePicturePasses } from '#client/lite/world/picturePasses'
import { least, slowed } from './timing'

const here = dirname(fileURLToPath(import.meta.url))
const PICTURE_TS = readFileSync(join(here, '../../render/src/picture.ts'), 'utf8')
/** A function of `picture.ts` as it is written, run: its text from `function name(` to the closing brace at the line's start */
function pictureFunction<T>(name: string): T {
	const start = PICTURE_TS.indexOf(`function ${name}(`)
	const end = PICTURE_TS.indexOf('\n}\n', start)
	// (its types taken off: it is written with numbers alone)
	const js = PICTURE_TS.slice(start, end + 2).replace(/: number(\[\])?/g, '')
	return new Function(`${js}\nreturn ${name}`)() as T
}

const plain = (more: Partial<PictureSettings> = {}): PictureSettings => ({ ...PLAIN_PICTURE, tint: [1, 1, 1], vignetteColour: [0, 0, 0], ...more })

const swamp: MapPictureZone = {
	id: 1,
	shape: { kind: 'rect', x: 50, z: 50, width: 40, depth: 40 },
	blend: 10,
	look: { saturation: 0.5, tint: [0.4, 0.8, 0.3], tintAmount: 0.4, night: { exposure: 0.6 } },
	fog: { start: 5, end: 30, color: [0.3, 0.4, 0.2] },
	light: { tint: [0.6, 1, 0.6], amount: 0.5 }
}

describe('pictureZones.test.ts: how far into a zone the camera looks (the zones lite runs)', () => {
	it('is none outside and at the edge, all of it `blend` cells in, eased between; a circle and a polygon from their nearest edge', () => {
		const shape = swamp.shape as Extract<MapPictureZone['shape'], { kind: 'rect' }>
		expect(zoneWeight(shape, 10, { x: 0, z: 50 })).toBe(0)
		expect(zoneWeight(shape, 10, { x: 30, z: 50 })).toBe(0)
		expect(zoneWeight(shape, 10, { x: 35, z: 50 })).toBeCloseTo(0.5)
		expect(zoneWeight(shape, 10, { x: 33, z: 50 })).toBeLessThan(0.3)
		expect(zoneWeight(shape, 10, { x: 40, z: 50 })).toBe(1)
		expect(zoneWeight(shape, 0, { x: 30.01, z: 50 })).toBe(1)
		expect(depthIn({ kind: 'circle', x: 0, z: 0, radius: 10 }, { x: 4, z: 0 })).toBeCloseTo(6)
		const triangle = {
			kind: 'polygon' as const,
			x: 0,
			z: 0,
			points: [
				{ x: 0, z: 0 },
				{ x: 20, z: 0 },
				{ x: 0, z: 20 }
			]
		}
		expect(depthIn(triangle, { x: 2, z: 5 })).toBeCloseTo(2)
		expect(depthIn(triangle, { x: 30, z: 30 })).toBe(0)
	})
})

describe('pictureZones.test.ts: PictureZones on lite', () => {
	it('works out nothing while the camera looks into none; lays a zone in and out, its mist and its light', () => {
		const zones = new PictureZones()
		zones.set([swamp], [])
		expect(zones.frame({ x: 0, z: 0 })).toBe(false)
		expect(zones.looks).toEqual([])
		expect(zones.fog(undefined, [1, 1, 1])).toBeUndefined()
		expect(zones.tint()).toEqual([1, 1, 1])
		const looks = zones.looks
		expect(zones.frame({ x: 35, z: 50 })).toBe(true)
		expect(zones.looks).toBe(looks)
		expect(looks[0].weight).toBeCloseTo(0.5)
		expect(zones.frame({ x: 35, z: 50 })).toBe(false)
		// part of the way in: its mist over the map's
		const fog = zones.fog({ start: 45, end: 90 }, [1, 1, 1])!
		expect(fog.start).toBeCloseTo(25)
		expect(fog.end).toBeCloseTo(60)
		expect(fog.color![1]).toBeCloseTo(0.7)
		expect(zones.frame({ x: 50, z: 50 })).toBe(true)
		expect(looks[0].weight).toBe(1)
		expect(zones.fog(undefined, [1, 1, 1])).toEqual({ start: 5, end: 30, color: [0.3, 0.4, 0.2] })
		expect(zones.tint()).toEqual([0.8, 1, 0.8])
		expect(zones.frame({ x: 0, z: 0 })).toBe(true)
		expect(looks).toEqual([])
	})

	it('lies over a region where the region is; the editor’s look at one whole wherever the camera is', () => {
		const zones = new PictureZones()
		const over = { ...swamp, shape: { region: 'bog' } }
		zones.set([over], [{ id: 1, name: 'bog', shape: { kind: 'circle', x: 10, z: 10, radius: 5 } }])
		expect(zones.size).toBe(1)
		zones.frame({ x: 10, z: 10 })
		expect(zones.looks).toHaveLength(1)
		zones.set([over], [])
		expect(zones.size).toBe(0)
		const shown = new PictureZones()
		shown.set([swamp], [])
		shown.preview = 1
		expect(shown.frame({ x: 0, z: 0 })).toBe(true)
		expect(shown.looks[0].weight).toBe(1)
		shown.preview = undefined
		shown.frame({ x: 0, z: 0 })
		expect(shown.looks).toEqual([])
	})

	it('costs next to nothing a frame while the camera looks into none', () => {
		const zones = new PictureZones()
		zones.set(
			Array.from({ length: 64 }, (_, i) => ({ ...swamp, id: i, shape: { kind: 'rect' as const, x: 100 + i * 50, z: 100, width: 40, depth: 40 } })),
			[]
		)
		const focus = { x: 20, z: 20 }
		for (let i = 0; i < 1000; i++) zones.frame(focus)
		const frames = 20_000
		const each =
			(least(() => {
				for (let i = 0; i < frames; i++) zones.frame(focus)
			}) /
				frames) *
			1e6
		expect(each).toBeLessThan(1000 * slowed())
	})

	it('reaches the renderer through the lite world’s environment: the zone’s mist as the haze, its light as the sun’s lean', () => {
		const renderer = createTestRenderer()
		const daylight = new LiteDaylight(null)
		const environment = new LiteEnvironment(renderer, daylight, undefined, { size: () => ({ width: 128, depth: 128 }) })
		environment.apply({ pictureZones: [swamp] })
		environment.frame({ x: 0, z: 0 }, 0, 0)
		expect(renderer.world.haze).toBeUndefined()
		environment.frame({ x: 50, z: 50 }, 0, 0)
		const haze = renderer.world.haze!
		expect(haze.end - haze.start).toBeCloseTo(25)
		expect(haze.colour).toEqual([0.3, 0.4, 0.2])
		expect((daylight as unknown as { tintNow: number[] }).tintNow).toEqual([0.8, 1, 0.8])
		environment.frame({ x: 0, z: 0 }, 0, 0)
		expect(renderer.world.haze).toBeUndefined()
		expect((daylight as unknown as { tintNow: number[] }).tintNow).toEqual([1, 1, 1])
	})
})

describe('pictureZones.test.ts: the picture in a zone', () => {
	it('is the map’s with the zone’s over it, as much as the camera looks into it, by day and at night', () => {
		const map = { saturation: 1.2, contrast: 1.1 }
		const zone = { look: swamp.look!, weight: 0.5 }
		expect(withZones(map, [], 0)).toBe(map)
		const half = withZones(map, [zone], 0)
		expect(half.saturation).toBeCloseTo(0.85)
		expect(half.contrast).toBeCloseTo(1.1)
		expect(half.tintAmount).toBeCloseTo(0.2)
		const whole = withZones(map, [{ ...zone, weight: 1 }], 1)
		expect(whole.exposure).toBeCloseTo(0.6)
		expect(whole.saturation).toBeCloseTo(0.5)
	})

	it('into the renderer’s settings by the lite picture, and none of it once out', () => {
		const settings = plain()
		const picture = new LitePicture(settings)
		picture.look = { saturation: 1.2 }
		const zones = new PictureZones()
		zones.set([swamp], [])
		picture.frame(undefined, zones.looks, 0)
		expect(settings.saturation).toBeCloseTo(1.2)
		zones.frame({ x: 50, z: 50 })
		picture.frame(undefined, zones.looks, 0)
		expect(settings.saturation).toBeCloseTo(0.5)
		expect(settings.tintAmount).toBeCloseTo(0.4)
		zones.frame({ x: 0, z: 0 })
		picture.frame(undefined, zones.looks, 0)
		expect(settings.saturation).toBeCloseTo(1.2)
		expect(settings.tintAmount).toBe(0)
	})
})

describe('pictureZones.test.ts: the map check of picture zones', () => {
	it('says a zone over no region, a blend, a look or a mist out of bounds, and two of an id', () => {
		const registry = createRegistry({ units: [] } as unknown as Rules)
		const map = createMap({ width: 32, depth: 32 })
		map.environment = {
			pictureZones: [
				{ id: 1, shape: { region: 'nowhere' } },
				{ id: 2, shape: { kind: 'circle', x: 5, z: 5, radius: 3 }, blend: -1, look: { exposure: 20, night: { bloom: 9 } } },
				{ id: 2, shape: { kind: 'circle', x: 5, z: 5, radius: 3 }, fog: { start: 30, end: 10 }, light: { tint: [1, 0, 0], amount: 2 } }
			]
		}
		const problems = checkMap(map, registry, LOOK_RULES)
		expect(problems.map((problem) => problem.rule)).toEqual(
			expect.arrayContaining([
				'picture-zone-region',
				'picture-zone-blend',
				'picture-zone-range',
				'picture-zone-fog',
				'picture-zone-light',
				'picture-zone-id'
			])
		)
		const ranged = problems.filter((problem) => problem.rule === 'picture-zone-range')
		expect(ranged).toHaveLength(2)
		expect(ranged[0].about).toEqual({ pictureZone: 2 })
	})
})

describe('occlusion.test.ts: the ambient occlusion on the renderer', () => {
	it('runs its passes after the depths, then the finish combining it with the colour', () => {
		// its three passes (after the depths its samples and its blurs read), then the finish combining it with the colour
		// at the screen's pixels: no copy of the colour
		expect(pictureStages(plain({ occlusion: 0.6 })).passes.slice(0, 7)).toEqual([
			'blend',
			'occlusion, depth',
			'occlusion, block',
			'occlusion',
			'occlusion, blur across',
			'occlusion, blur down',
			'finish'
		])
	})

	it('samples the hemisphere as the old client did', () => {
		const hemisphere = pictureFunction<(samples: number) => number[]>('hemisphere')
		// Babylon's `ThinSSAO2PostProcess._sampleSphere` at sixteen samples, to seven places
		const theirs = [
			0, 0, 1, -0.3216018, 0, 0.946875, 0, 0.4485654, 0.89375, 0, -0.5416176, 0.840625, 0.4358003, 0.4358003, 0.7875, -0.4799445, -0.4799445,
			0.734375, -0.5176381, 0.5176381, 0.68125, 0.5502086, -0.5502086, 0.628125, 0.7558752, 0.3130938, 0.575, -0.7880895, -0.3264374, 0.521875,
			-0.3380361, 0.8160913, 0.46875, 0.3480644, -0.8403018, 0.415625, 0.3566547, 0.8610407, 0.3625, -0.363909, -0.8785541, 0.309375, -0.8930317,
			0.3699058, 0.25625, 0.9046192, -0.3747056, 0.203125
		]
		// (four floats a sample here, as the uniforms' vec4f; Babylon's three)
		const ours = hemisphere(16).filter((_, i) => i % 4 !== 3)
		expect(ours).toHaveLength(theirs.length)
		ours.forEach((value, i) => expect(value).toBeCloseTo(theirs[i], 6))
		// the eight of the low quality: within the hemisphere over the pixel, as many as it says
		const low = hemisphere(8)
		expect(low).toHaveLength(32)
		for (let i = 0; i < 8; i++) expect(Math.hypot(low[i * 4], low[i * 4 + 1], low[i * 4 + 2])).toBeCloseTo(1, 6)
		for (let i = 0; i < 8; i++) expect(low[i * 4 + 2]).toBeGreaterThan(0)
	})
})

describe('taaShader.test.ts: what the temporal blend’s velocity layer takes', () => {
	it('keeps what is blended and stands out of the velocity: the reprojection of what is behind it stands there', () => {
		// what stands takes its velocity from its depth and the two cameras: a pixel nothing moving drew needs no
		// material's velocity, and the blended write no depth (their batches draw over it, in their own task)
		const renderer = createTestRenderer()
		const geometry = renderer.geometry({ positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), indices: new Uint32Array([0, 1, 2]) } as never)
		const placed = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
		const still = renderer.batch(geometry, renderer.material({ alpha: 'blend', opacity: 0.5 }), placed.slice(), 1, { moving: false })
		expect(still.previous).toBeUndefined()
		expect(renderer.material({ alpha: 'blend', opacity: 0.5 }).blend).toBe(true)
	})

	it('a blended batch that moves is kept out of the velocity’s layer, as the client kept it out of the prepass’s (`blendedOutOfVelocity`)', () => {
		const renderer = createTestRenderer()
		const geometry = renderer.geometry({ positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), indices: new Uint32Array([0, 1, 2]) } as never)
		const placed = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
		// an opaque one that moves is drawn there: the renderer keeps its last frame's matrices
		const opaque = renderer.batch(geometry, renderer.material({}), placed.slice(), 1, { moving: true })
		expect(opaque.previous).toBeDefined()
		// one that blends is not, though it moves: what is behind it keeps the velocity of what it shows
		const glass = renderer.material({ alpha: 'blend', opacity: 0.5 })
		expect(renderer.batch(geometry, glass, placed.slice(), 1, { moving: true }).previous).toBeUndefined()
		// asked for by name it is: water covers what is under it, and its waves have a velocity of their own
		expect(renderer.batch(geometry, glass, placed.slice(), 1, { moving: true, velocity: true }).previous).toBeDefined()
	})
})

describe('temporalTarget.test.ts: the temporal blend straight into what the chain reads after it', () => {
	it('is the chain’s first pass, the next reading what it wrote: no copy of it, at any setting', () => {
		for (const settings of [plain(), plain({ tone: 'aces' }), plain({ occlusion: 0.6, bloom: 1 }), plain({ sharpen: 0.4, fxaa: false })]) {
			const { passes } = pictureStages(settings)
			expect(passes[0]).toBe('blend')
			expect(passes.filter((pass) => pass === 'blend')).toHaveLength(1)
			expect(passes).not.toContain('show')
		}
	})
})

/** The host of a `LiteTransitionPass` as the cinematics' side gives it: the renderer's stages */
function transitions() {
	const stages = createScreenStages()
	const asked: unknown[] = []
	const pass = new LiteTransitionPass({
		stages,
		settings: () => plain(),
		view: (async (options: unknown) => {
			asked.push(options)
			return { dispose() {}, live: false }
		}) as never,
		planes: () => ({ near: 1, far: 400 }),
		size: () => ({ width: 320, height: 200 }),
		project: () => undefined
	})
	return { stages, pass, asked }
}

describe('transitionArmed.test.ts: the transition while a cinematic plays', () => {
	it('keeps the picture through the screen’s stages while it plays, no pass of its own; a cut’s old shot the frame kept there', () => {
		const { stages, pass } = transitions()
		pass.frame()
		expect(stages.keep).toBe(false)
		pass.armed = true
		let kept = 0
		for (let i = 0; i < 10; i++) {
			pass.frame()
			if (stages.keep && !stages.transition) kept++
		}
		// ten frames of a cinematic: the picture through the stages, nothing drawn over it, no side view asked
		expect(kept).toBe(10)
		pass.begin(pass.registry.get('dissolve')!)
		expect(pass.active).toBe(true)
		pass.frame()
		expect(stages.transition).toMatchObject({ old: 'kept' })
		pass.end()
		pass.frame()
		expect(stages.transition).toBeUndefined()
		expect(stages.keep).toBe(true)
		pass.armed = false
		pass.frame()
		expect(stages.keep).toBe(false)
	})

	it('a cut is no transition: nothing drawn over the picture', () => {
		const { stages, pass, asked } = transitions()
		pass.armed = true
		pass.begin(pass.registry.get('cut') ?? ({ id: 'cut', builtIn: 'cut' } as never))
		pass.frame()
		expect(stages.transition).toBeUndefined()
		expect(asked).toEqual([])
	})
})

describe('picturePasses.test.ts: the chain’s passes in one order', () => {
	it('the temporal blend first, the occlusion, the bloom, the finish, the sharpening, FXAA, then the screen’s stages', () => {
		const all = pictureStages(plain({ occlusion: 0.6, bloom: 0.5, tone: 'aces', sharpen: 0.4 }))
		expect(all.passes).toEqual([
			'blend',
			'occlusion, depth',
			'occlusion, block',
			'occlusion',
			'occlusion, blur across',
			'occlusion, blur down',
			'bloom',
			'bloom, blur across',
			'bloom, blur down',
			'finish',
			'sharpen',
			'fxaa'
		])
		expect(pictureStages(plain(), { screen: true }).onto).toBe('screen stages')
	})
})

/** A pass of WGSL that does nothing to the picture: as the renderer takes a game's */
const SHADE = 'fn shade(uv: vec2f, colour: vec4f) -> vec4f { return colour; }'

/** A game's passes on the test renderer's chain, and what a frame of the chain draws of them */
function gamePasses() {
	const renderer = createTestRenderer()
	const passes = new LitePicturePasses(renderer.post)
	const errors: { name: string; error: unknown }[] = []
	passes.onError = (name, error) => errors.push({ name, error })
	const settings = renderer.post.settings
	/** The chain's passes this frame (`pictureStages`), with a look that has the bloom and the finish on */
	const drawn = () => pictureStages({ ...settings, bloom: 1, tone: 'aces' }).passes
	// (the card's word on a pass's WGSL comes a promise after it is made)
	const settle = async () => {
		for (let i = 0; i < 4; i++) await Promise.resolve()
		passes.frame()
	}
	return { renderer, passes, errors, drawn, settle }
}

describe('picturePasses.test.ts: a game’s own passes on the renderer’s chain', () => {
	it('go in their places among the picture’s: before the blend, before the occlusion, after FXAA, at the very end', async () => {
		const { passes, drawn, settle } = gamePasses()
		passes.add(SHADE, { name: 'outline' })
		passes.add(SHADE, { name: 'heat', before: 'tone' })
		passes.add(SHADE, { name: 'scratches', before: 'end' })
		passes.add(SHADE, { name: 'jittered', before: 'taa' })
		await settle()
		const all = drawn()
		expect(all.slice(0, 3)).toEqual(['pass jittered', 'blend', 'pass heat'])
		expect(all.slice(-3)).toEqual(['fxaa', 'pass outline', 'pass scratches'])
		// the picture's own between them, in their order
		expect(all.slice(3, -3)).toEqual(['bloom', 'bloom, blur across', 'bloom, blur down', 'finish'])
	})

	it('orders those of a place by their order, then as they were added', async () => {
		const { passes, drawn, settle } = gamePasses()
		passes.add(SHADE, { name: 'a', order: 1 })
		passes.add(SHADE, { name: 'b' })
		passes.add(SHADE, { name: 'c', order: -1 })
		await settle()
		expect(drawn().filter((pass) => pass.startsWith('pass '))).toEqual(['pass c', 'pass b', 'pass a'])
	})

	it('stay out of the chain until their shader is ready, and never with WGSL the card refuses (said once)', async () => {
		const { renderer, passes, errors, drawn, settle } = gamePasses()
		const pass = passes.add(SHADE, { name: 'slow' })
		// a frame before the card has answered: not drawn
		expect(pass.ready).toBe(false)
		expect(drawn()).not.toContain('pass slow')
		await settle()
		expect(pass.ready).toBe(true)
		expect(drawn()).toContain('pass slow')
		renderer.post.checkPass = (code) => (code.includes('broken') ? '3:1 unresolved value' : undefined)
		const broken = passes.add(`${SHADE} // broken`, { name: 'broken' })
		await settle()
		passes.frame()
		expect(broken.ready).toBe(false)
		expect(drawn()).not.toContain('pass broken')
		expect(errors.map((each) => each.name)).toEqual(['broken'])
		// WGSL that writes no `shade` is no pass: said as the maker's error
		passes.add('fn other() {}', { name: 'shapeless' })
		expect(errors.map((each) => each.name)).toEqual(['broken', 'shapeless'])
	})

	it('wait for a maker that takes a while, told where they go and whether they see the picture linear', async () => {
		const { passes, drawn, settle } = gamePasses()
		let done!: (wgsl: { wgsl: string }) => void
		const told: unknown[] = []
		const pass = passes.add(
			(context) => {
				told.push(context)
				return new Promise((resolve) => (done = resolve))
			},
			{ name: 'later', before: 'tone' }
		)
		await settle()
		expect(pass.pass).toBeUndefined()
		expect(drawn()).not.toContain('pass later')
		done({ wgsl: SHADE })
		await settle()
		expect(drawn()).toContain('pass later')
		expect(told).toEqual([{ before: 'tone', linear: true }])
	})

	it('go out with the picture but for the essential, and out and in again by `enabled`', async () => {
		const { passes, drawn, settle } = gamePasses()
		const outline = passes.add(SHADE, { name: 'outline' })
		passes.add(SHADE, { name: 'pixels', essential: true })
		await settle()
		const own = () => drawn().filter((pass) => pass.startsWith('pass '))
		expect(own()).toEqual(['pass outline', 'pass pixels'])
		passes.finished = false
		expect(own()).toEqual(['pass pixels'])
		passes.finished = true
		outline.enabled = false
		expect(own()).toEqual(['pass pixels'])
		outline.enabled = true
		expect(own()).toEqual(['pass outline', 'pass pixels'])
	})

	it('are let go of with `remove`, and all with the world', async () => {
		const { renderer, passes, drawn, settle } = gamePasses()
		const outline = passes.add(SHADE, { name: 'outline' })
		const pixels = passes.add(SHADE, { name: 'pixels' })
		await settle()
		outline.remove()
		expect(drawn()).not.toContain('pass outline')
		expect(passes.passes).toEqual([pixels])
		expect(renderer.post.settings.passes).toHaveLength(1)
		passes.dispose()
		expect(passes.passes).toEqual([])
		expect(renderer.post.settings.passes).toEqual([])
	})

	it('say a maker that fails, and go on without it; what is no WGSL refused by name', async () => {
		const { passes, errors, drawn, settle } = gamePasses()
		passes.add(
			() => {
				throw new Error('no')
			},
			{ name: 'broken' }
		)
		// an object with no WGSL given made, a maker that answers one, a def whose maker answers nothing
		passes.add({ name: 'babylon', isReady: () => true } as never, { name: 'post process' })
		passes.add((() => Promise.resolve({ name: 'sepia' })) as never, { name: 'sepia' })
		passes.addDefs([
			{ make: (() => undefined) as never, name: 'node' },
			{ wgsl: SHADE, name: 'own' }
		])
		await settle()
		expect(errors.map((each) => each.name)).toEqual(['broken', 'post process', 'node', 'sepia'])
		expect(errors.slice(1).every((each) => /a pass over the picture is WGSL/.test(String((each.error as Error).message)))).toBe(true)
		expect(drawn().filter((pass) => pass.startsWith('pass '))).toEqual(['pass own'])
	})

	it('costs nothing where none is added: the same passes, no target, every task of theirs left out of the frame', () => {
		const { renderer } = gamePasses()
		const settings = { ...renderer.post.settings, bloom: 1 }
		expect(pictureStages({ ...settings, passes: [] }).passes).toEqual(pictureStages(settings).passes)
	})

	it('reads its own block of uniforms (`game`: its size, the time, the values the game sets), the picture and the view’s depth', () => {
		const { renderer } = gamePasses()
		const pass = renderer.post.addPass('beforeScreen', SHADE, { name: 'tint' })
		pass.values.set([1, 0.5, 0.5, 1])
		expect(pass.values).toHaveLength(16)
		expect(renderer.post.settings.passes).toContain(pass)
	})
})
