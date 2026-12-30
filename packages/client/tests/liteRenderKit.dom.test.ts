/**
 * The lite twin of `renderKit.test.ts`, its services (C4): what one renderer gives the others and the game, provided by
 * name and asked for by it (`lite/kit/services.ts`: `LiteServices`, the kit's `provide`, `require`, `optional`). A name
 * nobody provides is thrown naming it where it is required and nothing where it is optional; a name is provided once.
 * The lite client provides its own (`units`: the units' view; `marks`: a ring on the ground) to a game's renderers
 * (`GameView.lite.renderers`) and to the game (`client.renderer.kit`), and the names the game knows go through them:
 * a clip, a tint, a ring, what breaks apart (with no physics); its sound, its looks, the daylight, the fog. What is
 * Babylon's alone (a model's meshes, a scene's physics) is not here; the client draws no blood on this renderer (`bleed` said once, a game's own taken).
 * The rest of the old file (the client's own renderers replaced or taken away) is `liteGroundItems`', and here the
 * units, statics, rings and marks a game takes away or draws itself (C16, `rendererFrame.dom.test.ts`): none of them
 * drawn by the lite client's views, the game's own asked in their place.
 */
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameView } from '#client/client/view'
import { LiteGameClient, liteView } from '#client/lite/client/index'
import { fixtureView } from '#client/api/testing'
import { LITE_MARKS, LITE_UNITS, type LiteRendererFactory, LiteServices, liteService, type LiteRenderKit } from '#client/lite/kit/index'
import { PLAYER, testWorld } from './helpers'

describe('the kit’s services (renderKit.test.ts: provide, require, optional)', () => {
	it('throws, naming the service, where no renderer provides what is asked for; nothing where it is optional', () => {
		const services = new LiteServices()
		expect(() => services.require(LITE_UNITS)).toThrow(/no renderer provides `units`/)
		expect(services.optional(liteService('spells'))).toBeUndefined()
	})

	it('hands out a service provided, once', () => {
		const services = new LiteServices()
		const ROADS = liteService<{ lit(): boolean }>('roads')
		const roads = { lit: () => true }
		services.provide(ROADS, roads)
		expect(services.require(ROADS)).toBe(roads)
		expect(services.optional(ROADS)).toBe(roads)
		// (by its name: the same service made again, as a game's other renderer would)
		expect(services.require(liteService('roads'))).toBe(roads)
		expect(() => services.provide(ROADS, { lit: () => false })).toThrow(/`roads` is provided twice/)
		services.withdraw(ROADS)
		expect(services.optional(ROADS)).toBeUndefined()
	})
})

/** The page's sound, as far as the client's mixer asks of it before anything plays */
class FakeAudio {
	readonly destination = {}
	readonly currentTime = 0
	state = 'suspended'
	createDynamicsCompressor() {
		return {
			...{ threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 } },
			connect() {},
			disconnect() {}
		}
	}
	createGain() {
		return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} }
	}
	resume() {
		return Promise.resolve()
	}
	close() {
		return Promise.resolve()
	}
	addEventListener() {}
	removeEventListener() {}
}

/** A canvas's 2D drawing that draws nothing (the HUD's overlay): every call answered */
function drawing(this: HTMLCanvasElement) {
	const canvas = this
	return new Proxy({} as Record<string, unknown>, {
		get: (_target, key) =>
			key === 'canvas'
				? canvas
				: key === 'getImageData'
					? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
					: key === 'measureText'
						? () => ({ width: 10 })
						: () => ({ addColorStop: () => undefined }),
		set: () => true
	})
}

beforeEach(() => {
	vi.stubGlobal('AudioContext', FakeAudio)
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(drawing as never)
	vi.stubGlobal('fetch', () => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }))
	vi.spyOn(console, 'error').mockImplementation(() => {})
	vi.spyOn(console, 'warn').mockImplementation(() => {})
	vi.spyOn(console, 'info').mockImplementation(() => {})
})

afterEach(() => {
	document.body.replaceChildren()
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

function canvases() {
	const page = document.createElement('main')
	const canvas = document.createElement('canvas')
	const overlay = document.createElement('canvas')
	page.append(canvas, overlay)
	document.body.append(page)
	return { canvas, overlay }
}

describe('the lite client’s kit (renderKit.test.ts: the client’s renderers provide, the names go through the services)', () => {
	it('has the client provide units and marks to a game’s renderers and to the game, and a game’s renderers share theirs', async () => {
		const ROADS = liteService<{ lit(): boolean }>('roads')
		const seen: Record<string, unknown> = {}
		const view = liteView({ units: { looks: {}, items: { looks: { potion: { color: [1, 0, 0] } } }, ink: { width: 3 } } } as GameView, {
			visuals: {},
			renderers: [
				(kit: LiteRenderKit) => {
					kit.provide(ROADS, { lit: () => true })
					seen.units = kit.require(LITE_UNITS)
					seen.marks = kit.optional(LITE_MARKS)
					seen.blood = kit.optional(liteService('blood'))
					try {
						kit.require(liteService('nothing'))
					} catch (error) {
						seen.nothing = (error as Error).message
					}
					return { frame() {}, dispose() {} }
				},
				(kit: LiteRenderKit) => {
					seen.roads = kit.require(ROADS).lit()
					return { frame() {}, dispose() {} }
				}
			]
		})
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER, { ownsWorld: true })
		const renderer = createTestRenderer({ card: true, map: { width: session.terrain.width, depth: session.terrain.depth } })
		const client = new LiteGameClient({ ...canvases(), session, view, renderer })
		renderer.frames(2, 16)
		expect(seen.units).toBeDefined()
		expect(seen.marks).toBeDefined()
		expect(seen.blood).toBeUndefined()
		expect(seen.nothing).toMatch(/no renderer provides `nothing`/)
		expect(seen.roads).toBe(true)

		// the game's: the same services, and the names it knows through them
		const kit = client.renderer.kit as unknown as LiteRenderKit & Record<string, (...args: never[]) => unknown> & { looks: Record<string, unknown> }
		expect(kit.require(ROADS).lit()).toBe(true)
		expect(kit.require(LITE_UNITS)).toBe(seen.units)
		expect(() => kit.provide(ROADS, { lit: () => false })).toThrow(/`roads` is provided twice/)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		renderer.frames(2, 16)
		const playClip = kit.playClip as unknown as (id: number, clip: string) => boolean
		expect(playClip(soldier.id, 'Idle')).toBe(false)
		expect((kit.clipsOf as unknown as (id: number) => string[])(soldier.id)).toEqual([])
		const units = kit.require(LITE_UNITS)
		const tint = vi.spyOn(units, 'tint')
		;(kit.tint as unknown as (id: number, color: [number, number, number]) => void)(soldier.id, [1, 0, 0])
		expect(tint).toHaveBeenCalledWith(soldier.id, [1, 0, 0])
		const ring = vi.spyOn(kit.require(LITE_MARKS), 'ring')
		;(kit.ring as unknown as (x: number, z: number, c: [number, number, number], a: number, b: number) => void)(1, 1, [1, 1, 1], 1, 2)
		expect(ring).toHaveBeenCalledOnce()
		// the game's looks, the daylight, the fog
		expect((kit.looks.itemLook as (item: string) => unknown)('potion')).toEqual({ color: [1, 0, 0] })
		expect(kit.looks.ink).toEqual({ width: 3 })
		expect(typeof (kit.daylight as unknown as () => number)()).toBe('number')
		expect(typeof (kit.sees as unknown as (x: number, z: number) => boolean)(10, 10)).toBe('boolean')
		;(kit.setInking as unknown as (on: boolean) => void)(true)
		expect((kit as unknown as { inking: boolean }).inking).toBe(true)
		expect(client.inking).toBe(true)
		// what breaks apart flies with no physics (the units' debris); nothing for no pieces
		const breakApart = kit.breakApart as unknown as (at: { x: number; z: number }, pieces: object[]) => boolean
		expect(breakApart({ x: 10, z: 10 }, [{ shape: 'box', size: [0.3, 0.3, 0.3], color: [0.5, 0.5, 0.5], count: 3 }])).toBe(true)
		expect(breakApart({ x: 10, z: 10 }, [])).toBe(false)
		// no blood drawn by the client here: said, not thrown
		expect(() => (kit.bleed as unknown as (at: { x: number; z: number }, look: object) => void)({ x: 1, z: 1 }, {})).not.toThrow()
		client.dispose()
	})

	it('draws none of the units, statics, rings and marks a game takes away, and asks its own in their place (C16)', async () => {
		const asked: string[] = []
		const own =
			(name: string, made: object): LiteRendererFactory =>
			(kit) => (kit.provide(liteService(name), made), { frame() {}, dispose() {} })
		const rings = {
			setSelection: (before: ReadonlySet<number>) => void asked.push(`rings: selection, ${before.size} before`),
			setPreview: () => void asked.push('rings: preview')
		}
		const marks = { ring: () => void asked.push('marks: ring') }
		const looks = fixtureView().units.looks
		const make = async (replace: GameView['replace'], lite: Record<string, LiteRendererFactory | null> = {}) => {
			// (what the units' view draws, as a game's renderer is handed it: `LiteRenderKit.drawn`)
			let drawing: LiteRenderKit | undefined
			const watch: LiteRendererFactory = (kit) => ((drawing = kit), { frame() {}, dispose() {} })
			const view = liteView({ ...fixtureView(), replace } as GameView, { visuals: looks as never, replace: lite, renderers: [watch] })
			const world = await testWorld()
			const session = new LocalSession(world, PLAYER, { ownsWorld: true })
			const renderer = createTestRenderer({ card: true, map: { width: session.terrain.width, depth: session.terrain.depth } })
			const client = new LiteGameClient({ ...canvases(), session, view, renderer })
			const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
			const tree = world.spawn('tree', 0, { x: 14, z: 14 })
			renderer.frames(3, 16)
			const kit = client.renderer.kit as unknown as LiteRenderKit & Record<string, (...args: never[]) => unknown>
			const drawn = (id: number) => !!drawing!.drawn(id)
			return { client, kit, drawn, renderer, soldier, tree }
		}
		// nothing said: the client's own draw both, and the marks' service is the client's
		const plain = await make(undefined)
		expect([plain.drawn(plain.soldier.id), plain.drawn(plain.tree.id)]).toEqual([true, true])
		expect(plain.kit.optional(LITE_MARKS)).toBeDefined()
		plain.client.dispose()
		// the units taken away (null), the statics by a Babylon renderer (not run here, not drawn): neither drawn
		const none = await make({ units: null, statics: (() => ({})) as never })
		expect([none.drawn(none.soldier.id), none.drawn(none.tree.id)]).toEqual([false, false])
		// (and what the game asks of the units says nothing provides them)
		expect(() => none.kit.require(LITE_UNITS)).toThrow(/no renderer provides `units`/)
		none.client.dispose()
		// the game's own for this renderer: theirs asked, the client's not drawn, the statics still the client's
		const theirs = await make(undefined, {
			units: own('units', { drawn: () => ({ x: 0, y: 0, z: 0, visible: true }) }),
			rings: own('rings', rings),
			marks: own('marks', marks)
		})
		expect([theirs.drawn(theirs.soldier.id), theirs.drawn(theirs.tree.id)]).toEqual([false, true])
		expect(theirs.kit.require(LITE_UNITS).drawn(theirs.soldier.id)).toEqual({ x: 0, y: 0, z: 0, visible: true })
		// a ring on the ground: the game's marks; the selection and a box's preview: the game's rings, none drawn by the client
		;(theirs.kit.ring as unknown as (x: number, z: number, c: [number, number, number], a: number, b: number) => void)(1, 1, [1, 1, 1], 1, 2)
		const drawnBefore = theirs.renderer.live(() => true).length
		;(theirs.client as unknown as { controller: { select(ids: number[]): void } }).controller.select([theirs.soldier.id])
		theirs.renderer.frames(2, 16)
		expect(asked).toEqual(['marks: ring', 'rings: selection, 0 before'])
		expect(theirs.renderer.live(() => true).length).toBe(drawnBefore)
		theirs.client.dispose()
	})

	it('takes a game’s blood where its renderer provides it', async () => {
		const bled: unknown[] = []
		const view = liteView({ units: { looks: {} } } as GameView, {
			visuals: {},
			renderers: [
				(kit: LiteRenderKit) => {
					kit.provide(liteService<{ bleed(at: unknown): void }>('blood'), { bleed: (at) => void bled.push(at) })
					return { frame() {}, dispose() {} }
				}
			]
		})
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER, { ownsWorld: true })
		const renderer = createTestRenderer({ card: true, map: { width: session.terrain.width, depth: session.terrain.depth } })
		const client = new LiteGameClient({ ...canvases(), session, view, renderer })
		;(client.renderer.kit.bleed as (at: { x: number; z: number }, look: object) => void)({ x: 2, z: 3 }, {})
		expect(bled).toEqual([{ x: 2, z: 3 }])
		client.dispose()
	})
})
