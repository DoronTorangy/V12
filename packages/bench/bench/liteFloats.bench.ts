/**
 * The lite twin of `floats.bench.ts` (indicators-plan F4, F6) on the renderer of our own: what `FloatingText` costs a
 * frame and allocates with every kind of the ready-made set on, on the overlay and drawn in the world (its planes and
 * layers there `LiteFloatWorld`'s: one stream of plates, a texture of layers written as the words change), on the dev
 * sandbox with a fight going on and more hits thrown in. Then what a float leaves to be collected, by the client's
 * functions (V8's sampling heap profile, counting what is collected too), on the overlay and in the world.
 * `FloatingText` is the client's own on both paths. The canvas is a stand-in (Node has none): what the words' drawing
 * and sending to the card cost is the page's. Run with `npm run bench -- liteFloats`.
 */
import { Session } from 'node:inspector/promises'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { expect, it } from 'vitest'
import { LocalSession, type SessionEvent } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { type FloatSet, presetFloats } from '@v12-engine/client'
import { LiteFloatWorld } from '@v12-engine/client/lite-views'
import { FloatingText } from '../../client/src/client/game/floatingText'
import { GameState } from '../../client/src/client/GameState'
import { fight, PLAYER } from './fight'

const FRAME = 1 / 60
const FRAMES = 1200

/** The screen as the client has one (`floats.bench.ts`' own) */
const projectTo = (x: number, y: number, z: number, out: { x: number; y: number }) => {
	out.x = x * 8
	out.y = z * 8 - y * 8
	return true
}

/** A set drawn in the world */
function inWorld(set: FloatSet): FloatSet {
	const out: Record<string, unknown> = {}
	for (const [kind, def] of Object.entries(set)) out[kind] = def && typeof def === 'object' ? { ...def, render: 'world' } : def
	return out as FloatSet
}

/** The ready-made set with nothing merged and no limits: every hit a float of its own */
function unmerged(): FloatSet {
	const set: Record<string, unknown> = {}
	for (const [kind, def] of Object.entries(presetFloats())) set[kind] = def && { ...def, merge: undefined, most: undefined, within: undefined }
	return set as FloatSet
}

const LOADS: { name: string; hits: number; set: FloatSet; world?: boolean }[] = [
	// on the overlay: the client's own on both paths, with the lite world handed all the same
	{ name: 'the fight alone, nothing set', hits: 0, set: {} },
	{ name: 'the fight alone, every kind', hits: 0, set: presetFloats() },
	{ name: '4 hits a frame, merged', hits: 4, set: presetFloats() },
	{ name: '30 hits a frame, merged', hits: 30, set: presetFloats() },
	{ name: 'about 1,000 up, each its own', hits: 18, set: unmerged() },
	// in the world (F6): plates of one stream and a layer each, drawn again as the words change
	{ name: 'world: 4 hits a frame, merged', hits: 4, set: inWorld(presetFloats()), world: true },
	{ name: 'world: about 50 up, each its own', hits: 1, set: inWorld(unmerged()), world: true },
	{ name: 'world: about 200 up, each its own', hits: 3, set: inWorld(unmerged()), world: true }
]

/** A canvas that draws nothing (Node has none), its pixels one buffer read back */
function noCanvas(): void {
	const pixels = new Uint8ClampedArray(1024 * 128 * 4)
	const context = new Proxy(
		{ measureText: (text: string) => ({ width: text.length * 9 }), getImageData: () => ({ data: pixels }) } as Record<string, unknown>,
		{ get: (target, key) => target[key as string] ?? (() => undefined), set: () => true }
	)
	;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas ??= class {
		constructor(
			public width: number,
			public height: number
		) {}
		getContext() {
			return context
		}
	}
}

/** The floats' world on the test renderer: the plates of `LiteFloatWorld`, the camera's view matrix as the world's maths have it */
function liteWorld(): { renderer: TestRenderer; options: { scene: () => object; world: (scene: object) => never } } {
	noCanvas()
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [64, 30, 40], target: [64, 0, 64] })
	// looking along z, tipped down: its right and up as Babylon's view matrix lays them (0, 4, 8 and 1, 5, 9)
	const view = new Float32Array([1, 0, 0, 0, 0, 0.8, 0.6, 0, 0, -0.6, 0.8, 0, 0, 0, 0, 1])
	return { renderer, options: { scene: () => renderer, world: (scene) => new LiteFloatWorld(scene, renderer, () => view) as never } }
}

// what is left to be collected first, on code no load has run through yet: after the loads in the same process (the
// world's floats among them) a float on the overlay was measured leaving 38 B a frame, 0.1 B alone, as the old bench's
for (const inTheWorld of [false, true])
	it(`what floats ${inTheWorld ? 'in the world ' : ''}leave to be collected, on lite`, async () => {
		setDebugChecks(false)
		const world = await fight()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const target = [...state.entities.values()].find((entity) => entity.isUnit)!
		const lasting: FloatSet = {}
		for (const [kind, def] of Object.entries(presetFloats()))
			(lasting as Record<string, unknown>)[kind] = def && { ...def, merge: undefined, most: undefined, within: undefined, seconds: 1e6 }
		const shown = liteWorld()
		const floating = new FloatingText(state, session.terrain, {
			heightOf: () => 2,
			random: () => 0.5,
			set: inTheWorld ? inWorld(lasting) : lasting,
			...(shown.options as object)
		})
		const hit = { type: 'damage', id: target.id, amount: 12.5, damageType: 'physical', attack: true, crit: false } as SessionEvent
		for (let round = 0; round < 3; round++) {
			for (let i = 0; i < 1000; i++) floating.add(hit)
			for (let f = 0; f < 100; f++) floating.update(0.001, projectTo)
			// (the texture of layers made by the card after the first asking)
			await new Promise((made) => setTimeout(made, 0))
			floating.clear()
		}
		if (inTheWorld) expect(floating.counts.world.textures).toBeGreaterThan(0)
		const inspector = new Session()
		inspector.connect()
		const sample = async (run: () => void) => {
			await inspector.post('HeapProfiler.startSampling', {
				samplingInterval: 128,
				includeObjectsCollectedByMajorGC: true,
				includeObjectsCollectedByMinorGC: true
			})
			run()
			const { profile } = await inspector.post('HeapProfiler.stopSampling')
			let bytes = 0
			const walk = (node: { selfSize: number; callFrame: { url: string }; children: unknown[] }) => {
				if (/packages\/client/.test(node.callFrame.url)) bytes += node.selfSize
				for (const child of node.children) walk(child as typeof node)
			}
			walk(profile.head as never)
			return bytes
		}
		const made = await sample(() => {
			for (let i = 0; i < 1000; i++) floating.add(hit)
		})
		const framed = await sample(() => {
			for (let f = 0; f < 300; f++) floating.update(0.001, projectTo)
		})
		inspector.disconnect()
		floating.dispose()
		shown.renderer.dispose()
		world.dispose()
		process.stdout.write(
			`LITE FLOATS${inTheWorld ? ' IN THE WORLD' : ''}, left to be collected: ${(made / 1000).toFixed(0)} B a new float, ${(framed / 300 / 1000).toFixed(1)} B a float a frame\n`
		)
		// the old bench's guard: a float a frame leaves next to nothing
		expect(framed / 300 / 1000).toBeLessThan(2)
	}, 600000)

it('floating text under load, on lite', async () => {
	setDebugChecks(false)
	const results: string[] = []
	for (const load of LOADS) {
		const world = await fight()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		let seed = 7
		const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
		const shown = liteWorld()
		const floating = new FloatingText(state, session.terrain, {
			set: load.set,
			heightOf: () => 2,
			random: next,
			focus: () => ({ x: 64, z: 64 }),
			...(shown.options as object)
		})
		const targets = [...state.entities.values()].filter((entity) => entity.isUnit).map((entity) => entity.id)
		let time = 0
		let allocated = 0
		let counted = 0
		let up = 0
		let events = 0
		for (let i = 0; i < FRAMES; i++) {
			// (the texture of layers is the card's to make: there after the first frame's asking)
			if (i === 1) await new Promise((made) => setTimeout(made, 0))
			const changes: SessionEvent[] = []
			for (const snapshot of session.update(FRAME)) changes.push(...state.apply(snapshot).events)
			for (let h = 0; h < load.hits; h++) {
				const id = targets[Math.floor(next() * targets.length)]
				changes.push({ type: 'damage', id, amount: 5 + next() * 40, damageType: 'physical', attack: true, crit: next() < 0.1 } as SessionEvent)
			}
			events += changes.length
			const heapBefore = process.memoryUsage().heapUsed
			const start = performance.now()
			for (const event of changes) floating.add(event)
			floating.update(FRAME, projectTo)
			shown.renderer.frame(FRAME * 1000)
			time += performance.now() - start
			const grew = process.memoryUsage().heapUsed - heapBefore
			if (grew >= 0) {
				allocated += grew
				counted++
			}
			up += floating.counts.up
		}
		const drawn = floating.counts.world
		results.push(
			`${load.name.padEnd(40)} ${(time / FRAMES).toFixed(4)} ms ${(allocated / counted / 1024).toFixed(1)} KB a frame, ${Math.round(up / FRAMES)} up, ${(events / FRAMES).toFixed(1)} events, ${(drawn.drawn / FRAMES).toFixed(2)} drawn a frame, ${drawn.planes} plates, ${drawn.textures} layers`
		)
		if (load.world) {
			expect(drawn.planes).toBeGreaterThan(0)
			expect(drawn.textures).toBeGreaterThan(0)
		}
		floating.dispose()
		shown.renderer.dispose()
		world.dispose()
	}
	process.stdout.write(`LITE FLOATS, the fight and more hits:\n${results.join('\n')}\n`)
}, 900000)
