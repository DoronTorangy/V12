/**
 * Floats in the world on the renderer of our own (`lite/fx/floatWorld.ts`), the lite twin of floatsWorld.dom.test.ts:
 * through the client's `FloatingText`, a float with `render: 'world'` is a plate facing the camera over its unit (its
 * record in the stream: its middle, the camera's right and up as its sides), seen through others and hidden by what
 * stands before it (blended, depth tested), not toned (blended untoned, the finish leaving the words as drawn), lit
 * where its style says; its layer taken as it is put up and given back
 * as it goes, for the next; a number counting up drawn again ten times a second at most; on the overlay where there
 * is no renderer.
 */
import { LocalSession } from '@v12-engine/engine'
import { type FloatDef, readFloatsEntry } from '@v12-engine/client'
import { blendState, type Renderer } from '@v12-engine/render'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FloatingText } from '#client/client/game/floatingText'
import { GameState } from '#client/client/GameState'
import { FLOAT_ORDER, LAYERS, LiteFloatWorld } from '#client/lite/fx/floatWorld'
import { PLAYER, testWorld } from './helpers'

const projectTo = (x: number, y: number, _z: number, out: { x: number; y: number }) => {
	out.x = x * 10
	out.y = -y * 10
	return true
}

const WORLD: FloatDef = { render: 'world', motion: { rise: 1 }, seconds: 1, fade: 'none' }

/** A 2D context as far as the words are drawn with it: words 50 pixels wide, pixels of nothing */
function fakeCanvas() {
	const context = new Proxy({} as Record<string | symbol, unknown>, {
		get: (target, key) =>
			key in target
				? target[key]
				: key === 'measureText'
					? () => ({ width: 50 })
					: key === 'getImageData'
						? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
						: () => undefined,
		set: (target, key, value) => ((target[key] = value), true)
	})
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
}

/** A renderer as far as the floats ask: their texture of layers, their stream, what each asked for */
function fakeRenderer() {
	const written: { layer?: number }[] = []
	const streams: { options: Record<string, unknown>; floats: Float32Array; count: number }[] = []
	const renderer = {
		texture: async () => ({ resource: {}, write: (_data: unknown, region: { layer?: number }) => void written.push(region), dispose() {} }),
		stream(options: Record<string, unknown>) {
			const data = new ArrayBuffer((options.capacity as number) * (options.stride as number))
			const stream = { options, floats: new Float32Array(data), count: 0 }
			streams.push(stream)
			return { data, capacity: options.capacity, get count() { return stream.count }, send: (count: number) => void (stream.count = count), dispose() {} }
		}
	} as unknown as Renderer
	return { renderer, written, streams }
}

/** The camera's view as Babylon's: looking along +z, its right +x, its up +y */
const VIEW = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])

async function setup(withRenderer = true) {
	fakeCanvas()
	const world = await testWorld()
	const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
	world.step()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const fake = fakeRenderer()
	const floating = new FloatingText(state, session.terrain, {
		heightOf: () => 2,
		scene: withRenderer ? () => fake.renderer as never : undefined,
		world: (scene) => new LiteFloatWorld(scene, fake.renderer, () => VIEW) as never
	})
	/** The plates drawn: each record's middle, its sides, how much shows, lit or not, its layer */
	const plates = () => {
		const stream = fake.streams[0]
		if (!stream) return []
		return Array.from({ length: stream.count }, (_, i) => {
			const r = stream.floats.subarray(i * 16, i * 16 + 16)
			return { at: [r[0], r[1], r[2]], shows: r[3], right: [r[4], r[5], r[6]], lit: r[7], up: [r[8], r[9], r[10]], layer: r[11] }
		})
	}
	/** A frame, its texture made by then (the card's, asked for with the first words) */
	const frame = async (dt: number) => {
		floating.update(dt, projectTo)
		await Promise.resolve()
	}
	const unit = state.get(soldier.id)!
	return { floating, plates, frame, unit, session, fake }
}

afterEach(() => vi.restoreAllMocks())

describe('a float in the world on the renderer', () => {
	it('is a plate facing the camera, blended and depth tested, not on the overlay, over its unit', async () => {
		const { floating, plates, frame, unit, session, fake } = await setup()
		floating.show({ ...WORLD, text: 'Hit' }, { on: unit.id })
		expect(floating.update(0.25, projectTo).count).toBe(0)
		await Promise.resolve()
		// its words drawn once the texture is there, its plate sent the frame after it is placed
		for (let i = 0; i < 4; i++) await frame(0.06)
		const [plate] = plates()
		expect(plate).toBeDefined()
		expect(fake.streams[0].options).toMatchObject({ blend: 'untoned', order: FLOAT_ORDER, vertices: 6 })
		expect(fake.streams[0].options.depthCompare).toBeUndefined()
		// its sides the camera's right and up
		expect(plate.right[0]).toBeGreaterThan(0)
		expect(plate.right[1]).toBeCloseTo(0)
		expect(plate.up[1]).toBeGreaterThan(0)
		expect(plate.up[0]).toBeCloseTo(0)
		expect(plate.lit).toBe(0)
		const ground = session.terrain.heightAt(unit.pos.x, unit.pos.z)
		expect(plate.at[0]).toBeCloseTo(unit.pos.x, 0)
		expect(plate.at[2]).toBeCloseTo(unit.pos.z, 0)
		expect(plate.at[1]).toBeGreaterThan(ground + 2.5)
		expect(plate.at[1]).toBeLessThan(ground + 3.6)
	})

	it('is not toned: laid over untoned, the view’s alpha left the share of a pixel to tone, the rest left as drawn by the finish', () => {
		// laid over as premultiplied, the view's alpha times what of the pixel is not the words'
		expect(blendState('untoned')).toEqual({
			color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
			alpha: { srcFactor: 'zero', dstFactor: 'one-minus-src-alpha' }
		})
	})

	it('is lit by the sun and the sky where its style says', async () => {
		const { floating, plates, frame, unit } = await setup()
		floating.show({ ...WORLD, style: { lit: true } }, { on: unit.id, amount: 5 })
		for (let i = 0; i < 4; i++) await frame(0.06)
		expect(plates()[0].lit).toBe(1)
	})

	it('goes with its seconds, its layer given back and taken by the next', async () => {
		const { floating, plates, frame, unit } = await setup()
		floating.show(WORLD, { on: unit.id, amount: 42 })
		for (let i = 0; i < 3; i++) await frame(0.06)
		expect(plates()).toHaveLength(1)
		expect(floating.counts.world).toMatchObject({ textures: LAYERS, free: LAYERS - 1, planes: 1 })
		await frame(1)
		await frame(0.01)
		expect(plates()).toHaveLength(0)
		expect(floating.counts.world).toMatchObject({ free: LAYERS, planes: 1 })
		// the next: the same words' record and layer, none made
		floating.show(WORLD, { on: unit.id, amount: 17 })
		for (let i = 0; i < 3; i++) await frame(0.06)
		expect(plates()).toHaveLength(1)
		expect(floating.counts.world).toMatchObject({ free: LAYERS - 1, planes: 1 })
		// many at once, then gone: each a plate, every layer back
		for (let i = 0; i < 20; i++) floating.show(WORLD, { on: unit.id, amount: i })
		for (let i = 0; i < 3; i++) await frame(0.06)
		expect(plates()).toHaveLength(21)
		floating.clear()
		await frame(0.01)
		expect(plates()).toHaveLength(0)
		expect(floating.counts.world.free).toBe(LAYERS)
		floating.dispose()
		expect(floating.counts.world.planes).toBe(0)
	})

	it('counting up is drawn again ten times a second at most, and its last number always', async () => {
		const { floating, frame, unit } = await setup()
		const def: FloatDef = { ...WORLD, seconds: 5, merge: { window: 1, countUp: 1 } }
		floating.show(def, { on: unit.id, amount: 10 })
		await frame(1 / 60)
		await frame(0.2)
		const before = floating.counts.world.drawn
		floating.show(def, { on: unit.id, amount: 90 })
		for (let i = 0; i < 66; i++) await frame(1 / 60)
		const drawings = floating.counts.world.drawn - before
		expect(floating.shown[0].value).toBe(100)
		expect(drawings).toBeGreaterThanOrEqual(9)
		expect(drawings).toBeLessThanOrEqual(13)
		const still = floating.counts.world.drawn
		for (let i = 0; i < 30; i++) await frame(1 / 60)
		expect(floating.counts.world.drawn).toBe(still)
	})

	it('is on the overlay where there is no renderer', async () => {
		const { floating, plates, unit } = await setup(false)
		floating.show(WORLD, { on: unit.id, amount: 3 })
		expect(floating.update(0.1, projectTo).count).toBe(1)
		expect(plates()).toHaveLength(0)
	})

	it('is data in floats.json: drawn in the world, lit', () => {
		expect(readFloatsEntry({ render: 'world', style: { lit: true } })).toEqual({ render: 'world', style: { lit: true } })
	})
})
