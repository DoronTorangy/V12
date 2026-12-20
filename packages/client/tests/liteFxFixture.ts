/**
 * What the lite effects' tests share (the twin of `fxFixture.ts`): the lite `FxView` over the test renderer
 * (`@v12-engine/render/testing`), its sheets a stand-in that gives a layer a picture (no canvas, no card), a host that
 * writes down its calls, a burst, a stream, and a way to run it on
 */
import type { Lamp } from '@v12-engine/render'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import type { ParticleDef } from '#client/client/fx/index'
import { FxView, type FxViewHost } from '#client/lite/fx/FxView'
import type { FxSheets } from '#client/lite/fx/sheets'

export interface Calls {
	sounds: { name: string; at?: { x: number; z: number }; volume?: number }[]
	shakes: number[]
	flashes: { id: number; color: number[] }[]
}

/** The effects' sheets as far as the effects use them: a layer for each picture, by its name */
export function sheetsOf(renderer: TestRenderer): FxSheets {
	const names: string[] = []
	const layerOf = (name: string) => (names.includes(name) ? names.indexOf(name) : names.push(name) - 1)
	const texture = renderer.recorded.textures[0] ?? { resource: { texture: 'fx sheets' }, write() {}, mips() {}, dispose() {} }
	return {
		texture: texture as FxSheets['texture'],
		size: 256,
		get used() {
			return names.length
		},
		layers: (name, flipbook) => ({ first: layerOf(name), frames: flipbook ? flipbook.columns * flipbook.rows : 1 }),
		drawn: (key) => layerOf(key),
		ready: async () => undefined,
		dispose: () => undefined
	}
}

export function system(more: Partial<FxViewHost> = {}) {
	const calls: Calls = { sounds: [], shakes: [], flashes: [] }
	const entities = new Map<number, { x: number; y: number; z: number; visible: boolean }>()
	const renderer = createTestRenderer()
	// (as the old fixture's camera: at 0, 10, -10, looking along z)
	Object.assign(renderer.camera, { position: [0, 10, -10], target: [0, 10, 0] })
	const lamps: Lamp[] = []
	const add = renderer.lamps.add.bind(renderer.lamps)
	renderer.lamps.add = (options) => {
		const lamp = add(options)
		lamps.push(lamp)
		return lamp
	}
	const host: FxViewHost = {
		groundAt: () => 0,
		entity: (id) => entities.get(id),
		sound: (name, at, volume) => void calls.sounds.push({ name, at, volume }),
		shake: (_x, _z, strength) => void calls.shakes.push(strength),
		flash: (id, color) => void calls.flashes.push({ id, color }),
		...more
	}
	// (its constructor is the module's own: `create` makes the sheets on a card)
	const Made = FxView as unknown as new (renderer: TestRenderer, host: FxViewHost, sheets: FxSheets, options: object) => FxView
	const fx = new Made(renderer, host, sheetsOf(renderer), {})
	return { fx, calls, entities, renderer, lamps }
}

export const burst: ParticleDef = { bursts: [{ at: 0, count: 20 }], lifetime: 0.5 }
export const stream: ParticleDef = { rate: (p) => p.rate ?? 10, lifetime: 1 }

/** Moves the effects on, a frame of 60 at a time */
export const run = (fx: FxView, seconds: number) => {
	for (let t = 0; t < seconds - 1e-9; t += 1 / 60) fx.update(1 / 60)
}
