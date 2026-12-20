/**
 * The lite twin of `trails.bench.ts`: trails at different frame rates on the renderer of our own (`FxView`'s
 * `FxTrails`): what 24 of them (each an orbit with a soft trail) cost a frame, and how far each reaches behind its head,
 * at 30, 60, 120 and 240 frames a second. The CPU's part only (the test renderer, no card: the effects moved on and
 * the frame's callbacks run), the same seconds of play at each rate. A trail reaches as far at every rate: its
 * sections are kept by the time gone by, not by the frames. Run with `npm run bench -- liteTrails`.
 */
import { expect, it } from 'vitest'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import type { FxPart } from '@v12-engine/client'
import { FxView } from '@v12-engine/client/lite-views'

const RATES = [30, 60, 120, 240]
const SECONDS = 6
/** The floats of a trail's section, its place first (`lite/fx/trails.ts`) */
const SECTION = 10

/** How far a trail reaches: its farthest section from its newest */
function extent(sections: Float32Array): number {
	const n = sections.length / SECTION
	const head = (n - 1) * SECTION
	let most = 0
	for (let i = 0; i < n; i++)
		most = Math.max(
			most,
			Math.hypot(
				sections[i * SECTION] - sections[head],
				sections[i * SECTION + 1] - sections[head + 1],
				sections[i * SECTION + 2] - sections[head + 2]
			)
		)
	return most
}

/** The lite effects on the test renderer, their sheets a stand-in (a layer a picture; no canvas, no card) */
function effects(renderer: TestRenderer): FxView {
	const names: string[] = []
	const layerOf = (name: string) => (names.includes(name) ? names.indexOf(name) : names.push(name) - 1)
	const sheets = {
		texture: { resource: { texture: 'fx sheets' }, write() {}, mips() {}, dispose() {} },
		size: 256,
		get used() {
			return names.length
		},
		layers: (name: string, flipbook?: { columns: number; rows: number }) => ({
			first: layerOf(name),
			frames: flipbook ? flipbook.columns * flipbook.rows : 1
		}),
		drawn: (key: string) => layerOf(key),
		ready: async () => undefined,
		dispose: () => undefined
	}
	// (its constructor is the module's own: `create` makes the sheets on a card)
	const Made = FxView as unknown as new (renderer: TestRenderer, host: object, sheets: object, options: object) => FxView
	return new Made(renderer, { groundAt: () => 0, entity: () => undefined }, sheets, {})
}

it('trails at 30, 60, 120 and 240 frames a second, on lite', () => {
	const lines: string[] = []
	const reaches: number[] = []
	for (const rate of RATES) {
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [0, 10, -10], target: [0, 0, 0] })
		const fx = effects(renderer)
		const started: { sections: Float32Array }[] = []
		const start = fx.trails.start.bind(fx.trails)
		fx.trails.start = (...args) => {
			const trail = start(...args)
			started.push(trail as unknown as { sections: Float32Array })
			return trail
		}
		const parts: FxPart[] = []
		for (let i = 0; i < 24; i++) parts.push({ orbit: { radius: 1.5, turns: 0.5, phase: i / 24 }, trail: { width: 0.2, soft: true } })
		fx.play({ parts }, { at: { x: 0, z: 0 } })
		const dt = 1 / rate
		const frames = Math.round(SECONDS * rate)
		let spent = 0
		for (let frame = 0; frame < frames; frame++) {
			const at = performance.now()
			fx.update(dt)
			renderer.frame(dt * 1000)
			if (frame >= rate) spent += performance.now() - at
		}
		const reach = started.reduce((sum, trail) => sum + extent(trail.sections), 0) / started.length
		reaches.push(reach)
		const perFrame = spent / (frames - rate)
		lines.push(
			`${rate} fps: ${(perFrame * 1000).toFixed(0)} µs a frame, ${(perFrame * rate).toFixed(2)} ms a second of play; a trail reaches ${reach.toFixed(2)} (${started.length} trails)`
		)
		fx.dispose()
		renderer.dispose()
	}
	console.log(`\nLITE trails\n${lines.join('\n')}\n`)
	// as far behind its head at every rate
	for (const reach of reaches) expect(Math.abs(reach - reaches[1]) / reaches[1]).toBeLessThan(0.1)
})
