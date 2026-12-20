/**
 * The lite twin of `firstSeen.test.ts`: the first-seen report on the renderer (`lite/client/firstSeen.ts`
 * `LiteFirstSeen`, `client.firstSeen` on lite), over the test renderer and a clock of the test's. A pipeline told the
 * first time a material asks for it in a pass (a batch seen, one that casts, one made ready ahead, a stream), not again
 * for another of the same; what made it and a model built as said around them (`during`); a frame over the budget
 * kept with what was made in it, the longest first, told to who listens, none behind a loading screen nor the wait
 * after it, a frame of seconds no hitch, the latest `FIRST_SEEN_HITCHES`; cleared; the renderer given back as it is
 * let go of. And the warm-up's pieces counted by it (`runLiteWarm`): what a piece's ask and the frames after it made.
 *
 * Obsolete on lite: a shader told as Babylon's engine makes its effect anew and not from its cache, named by its
 * shaders (`effectName`), one report shared by every scene of an engine (`firstSeenOf`).
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { FIRST_SEEN_HITCHES } from '#client/client/debug/FirstSeen'
import { LiteFirstSeen } from '#client/lite/client/firstSeen'
import { runLiteWarm } from '#client/lite/client/warm'
import { PART_BINDINGS, UNIT_PARTS } from '#client/lite/units/shaders'

/** A clock the test moves */
function clock() {
	let now = 1000
	return { now: () => now, pass: (ms: number) => (now += ms) }
}

function stage() {
	const renderer = createTestRenderer()
	const time = clock()
	const seen = new LiteFirstSeen(renderer, time.now)
	const geometry = renderer.geometry({ positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]), normals: new Float32Array(9) })
	const material = (flags = '') => renderer.kindMaterial(UNIT_PARTS, { flags, bindings: PART_BINDINGS, resources: {} })
	const batch = (flags = '', options = {}) => renderer.batch(geometry, material(flags), new Float32Array(16), 1, { extra: new Float32Array(8), ...options })
	/** A frame of the renderer's, `ms` long */
	const frame = (ms = 0) => {
		renderer.frame()
		time.pass(ms)
	}
	return { renderer, time, seen, batch, material, frame }
}

describe('the first-seen report on lite (firstSeen.test.ts)', () => {
	it('tells of a pipeline the first time a material asks for it in a pass, and not again for another of the same', () => {
		const { seen, batch } = stage()
		batch('', { castsShadows: true })
		const made = seen.events()
		expect(made.map((event) => [event.kind, event.name, event.material, event.defines, event.cause, event.first])).toEqual([
			['shader', 'unit parts', 'unit parts', '', 'frame', true],
			['shader', 'unit parts (shadow)', 'unit parts', '', 'frame', true]
		])
		batch('')
		batch('', { castsShadows: true })
		expect(seen.sample().shaders.count).toBe(2)
		// another variant: its own; one seen nowhere (cast alone): its cascade's
		batch('dither')
		batch('reveal', { seen: false, castsShadows: true })
		expect(seen.events().slice(2).map((event) => [event.name, event.defines])).toEqual([
			['unit parts', 'dither'],
			['unit parts (shadow)', 'reveal']
		])
	})

	it('tells of what is made ready ahead in both passes, its card’s time once made, and of a stream by its name', async () => {
		const { renderer, seen, material } = stage()
		await renderer.prepare(material('unlit'))
		const made = seen.events()
		expect(made.map((event) => event.name)).toEqual(['unit parts', 'unit parts (shadow)'])
		expect(made.every((event) => event.readyMs !== undefined)).toBe(true)
		expect(seen.compiling).toBe(0)
		await renderer.prepare(material('unlit'))
		expect(seen.events()).toHaveLength(2)
		renderer.stream({ name: 'fx sparks', source: '', bindings: [], resources: {}, attributes: [], stride: 4, vertices: 6, capacity: 4 } as never)
		expect(seen.events().at(-1)).toMatchObject({ kind: 'shader', name: 'fx sparks' })
	})

	it('says what made a pipeline or a model, as said around it', () => {
		const { seen, batch } = stage()
		seen.during({ cause: 'warm', unit: 'footman' }, () => batch('team'))
		const warm = seen.events().filter((event) => event.cause === 'warm')
		expect(warm).toHaveLength(1)
		expect(warm[0].unit).toBe('footman')
		expect(seen.sample().shaders.warm).toBe(1)
		seen.during({ cause: 'close-up', unit: 'archer' }, () => seen.model('ranger.glb', 12, { color: [0.2, 0.45, 0.95], mesh: 'character-ranger.glb' }))
		seen.model('ranger.glb', 9, { color: [0.2, 0.45, 0.95] })
		seen.model('ranger.glb', 9, { color: [1, 0, 0] })
		const models = seen.events().filter((event) => event.kind === 'model')
		expect(models.map((event) => [event.cause, event.unit, event.color, event.first])).toEqual([
			['close-up', 'archer', '0.2,0.45,0.95', true],
			['frame', undefined, '0.2,0.45,0.95', false],
			['frame', undefined, '1,0,0', true]
		])
		expect(seen.sample().models).toEqual({ count: 3, ms: 30, warm: 0 })
	})

	it('keeps a frame over the budget with what was made in it, the longest first, and tells who listens', () => {
		const { seen, frame, time } = stage()
		const heard: number[] = []
		const stop = seen.onHitch((hitch) => heard.push(Math.round(hitch.frameMs)))
		frame(10)
		// a frame of 40 ms that built two models
		frame()
		seen.model('knight.glb', 20)
		seen.model('mage.glb', 8)
		time.pass(40)
		frame(10)
		frame(10)
		const hitches = seen.hitches()
		expect(hitches).toHaveLength(1)
		expect(hitches[0].frameMs).toBe(40)
		expect(hitches[0].causes.map((cause) => cause.name)).toEqual(['knight.glb', 'mage.glb'])
		expect(hitches[0].causeMs).toBe(28)
		expect(heard).toEqual([40])
		stop()
		// over the budget with nothing made in it: kept, with no cause
		time.pass(20)
		frame(5)
		expect(seen.hitches().at(-1)).toMatchObject({ frameMs: 30, causes: [] })
		expect(heard).toEqual([40])
		// a budget of its own
		seen.overMs = 50
		time.pass(20)
		frame(5)
		expect(seen.hitches()).toHaveLength(2)
		// a frame of seconds is a hidden tab
		time.pass(5000)
		frame(5)
		expect(seen.hitches()).toHaveLength(2)
		seen.clear()
		expect(seen.hitches()).toEqual([])
		expect(seen.events()).toEqual([])
	})

	it('keeps no frame behind a loading screen, nor the wait from its last to the first after', () => {
		const { seen, frame, time } = stage()
		seen.loading = true
		frame(1)
		seen.model('knight.glb', 30)
		time.pass(80)
		frame(1)
		time.pass(500)
		seen.loading = false
		frame(5)
		frame(5)
		expect(seen.hitches()).toEqual([])
		expect(seen.events().map((event) => [event.name, event.cause])).toEqual([['knight.glb', 'loading']])
	})

	it('keeps the latest frames over the budget, at most as many as it keeps, and gives the renderer back as it goes', () => {
		const { renderer, seen, frame, batch } = stage()
		const callbacks = renderer.recorded.callbacks
		frame(1)
		for (let i = 0; i < FIRST_SEEN_HITCHES + 5; i++) frame(30 + i)
		frame(1)
		const hitches = seen.hitches()
		expect(hitches).toHaveLength(FIRST_SEEN_HITCHES)
		expect(hitches.at(-1)!.frameMs).toBe(30 + FIRST_SEEN_HITCHES + 4)
		seen.dispose()
		expect(renderer.recorded.callbacks).toBe(callbacks - 1)
		batch('blend')
		expect(seen.events()).toHaveLength(0)
	})
})

describe('the warm-up’s pieces counted by the first-seen report (warm.test.ts)', () => {
	it('counts what a piece’s ask made and what the frames after it made, the piece’s own, under warm', async () => {
		const { seen, batch, frame } = stage()
		/** An effect whose streams its frames make: one pipeline as it is played, two more by the frame after */
		const played: string[] = []
		const result = await runLiteWarm(
			{
				ready: async () => undefined,
				nextFrame: async () => {
					// (a frame later, as the page's are)
					await new Promise((resolve) => setTimeout(resolve, 0))
					frame(16)
					batch('dither')
					batch('reveal')
				},
				shaders: () => seen.sample().shaders.count,
				during: (context, make) => seen.during(context, make),
				fx: {
					names: () => ['fireball'],
					get: () => ({ parts: [] }),
					play: (effect) => {
						played.push(String(effect))
						batch('unlit')
						return { stop: () => undefined } as never
					},
					update: () => undefined
				},
				target: () => ({ x: 0, y: 0, z: 0 }),
				entities: () => [],
				types: () => [],
				modelOf: () => undefined
			},
			{ fx: ['fireball'], units: false, transitions: false }
		)
		expect(played).toEqual(['fireball'])
		expect(result.warmed.map((item) => [item.name, item.shaders, item.ready])).toEqual([['fireball', 3, true]])
		expect(result.shaders).toBe(3)
		expect(seen.sample().shaders.warm).toBe(1)
	})
})
