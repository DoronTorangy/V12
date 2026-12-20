/**
 * The lite twin of `debugView.test.ts`: the debug views on the renderer of our own (`lite/client/debugViews.ts`'
 * `LiteDebugViews`, in `LiteDebugTools`, on the test renderer). Every view it can show listed, the navmesh left out
 * and refused by name where the simulation is elsewhere, a view it has not refused by name; the navmesh drawn with the
 * line stream (its triangles' sides and its outline, worked out again as it changes), the levels of detail (a box round
 * each unit, a ring under each doodad, in its level's colour), what a click takes painted square by square over the
 * view, the fog's texture in the middle of it; one at a time, the one before taken away; the navmesh and the levels as
 * switches of the tools too; nothing left on once let go. `pickCells`, `pickColor` and `fogPicture` are the client's
 * (`client/debug/debugPictures.ts`), pinned by the old file. The shadows' cascades coloured, as the sun's reach is
 * shown: the renderer's debug view 2, every kind drawing which cascade it reads in its place (`debugView` in the
 * frame's WGSL); the wireframe and the overdraw, the renderer's views 3 and 4 (every kind's view shader in a pipeline
 * of its sides, or adding: packages/render `debugDraws.ts`). Not here: Babylon's scene's
 */
import { DEBUG_OVERDRAW, DEBUG_WIREFRAME, FRAME } from '@v12-engine/render'
import { createTestRenderer } from '@v12-engine/render/testing'
import { SCENERY_PLAIN, SCENERY_TEXTURED } from '#client/lite/scenery/shaders'
import { UNIT_MODEL, UNIT_PARTS } from '#client/lite/units/shaders'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fogPicture, pickColor } from '#client/client/debug/debugPictures'
import { PhaseTimes } from '#client/client/debug/PhaseTimes'
import { type LiteDebugHost, LiteDebugTools } from '#client/lite/client/debugTools'
import { LITE_DEBUG_VIEWS, LiteDebugViews, type LiteDebugViewsHost, levelColour } from '#client/lite/client/debugViews'

/** What a canvas's 2D drawing was asked, by the canvas: the squares filled (and their colour), the pictures put */
const drawn = new Map<HTMLCanvasElement, { filled: { x: number; y: number; colour: string }[]; put: Uint8ClampedArray[] }>()
beforeEach(() => {
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
		const canvas = this
		const kept = { filled: [] as { x: number; y: number; colour: string }[], put: [] as Uint8ClampedArray[] }
		drawn.set(canvas, kept)
		let fillStyle = ''
		return {
			canvas,
			set fillStyle(colour: string) {
				fillStyle = colour
			},
			get fillStyle() {
				return fillStyle
			},
			clearRect() {},
			fillRect: (x: number, y: number) => void kept.filled.push({ x, y, colour: fillStyle }),
			createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4), width, height }),
			putImageData: (picture: { data: Uint8ClampedArray }) => void kept.put.push(picture.data.slice())
		} as never
	})
})
afterEach(() => {
	document.body.replaceChildren()
	drawn.clear()
	vi.restoreAllMocks()
})

/** A view's canvas on the page, and the views over it: a navmesh of two triangles, a fog of 4 by 2, units and doodads at levels */
function stage(options: { nav?: boolean } = {}) {
	const renderer = createTestRenderer()
	const canvas = document.createElement('canvas')
	Object.defineProperties(canvas, { clientWidth: { value: 64 }, clientHeight: { value: 32 } })
	document.body.append(canvas)
	let version = 1
	const geometry = {
		triangles: [0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1],
		lines: [0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1]
	}
	const nav = { get version() { return version }, debugGeometry: () => geometry }
	const fog = { bytes: new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80]), width: 4, depth: 2 }
	const host: LiteDebugViewsHost = {
		renderer,
		canvas,
		nav: options.nav === false ? undefined : () => ({ version: nav.version, debugGeometry: () => ({ triangles: Float32Array.from(geometry.triangles), lines: Float32Array.from(geometry.lines) }) }),
		// the left a unit (7), then a doodad, the right quarter the ground
		pick: (x) => (x < 24 ? 7 : x < 48 ? 'doodad 3' : undefined),
		fog: () => fog,
		levels: (visit) => {
			visit({ min: [0, 0, 0], max: [1, 2, 1] }, 0, false)
			visit({ x: 5, y: 0, z: 5, reach: 1 }, 1, false)
			visit({ x: 9, y: 0, z: 9, reach: 2 }, 3, true)
		}
	}
	/** The segments the debug views' line streams were last sent */
	const segments = () =>
		renderer.recorded.streams.filter((stream) => !stream.disposed && String(stream.options.name).startsWith('debug ')).reduce((sum, stream) => sum + (stream.sends.at(-1) ?? 0), 0)
	const over = (role: string) => document.querySelector<HTMLCanvasElement>(`canvas[data-debug-view="${role}"]`)
	return { renderer, canvas, host, segments, over, geometry, fog, changed: () => version++ }
}

describe('the debug views on the renderer (debugView.test.ts)', () => {
	it('lists the views it can show, and leaves the navmesh out where the simulation is elsewhere, refused by name', async () => {
		const here = new LiteDebugViews(stage().host)
		expect(here.views.map((view) => view.kind)).toEqual(LITE_DEBUG_VIEWS.map((view) => view.kind))
		expect(here.views.map((view) => view.kind)).toEqual(['navmesh', 'detail', 'sun', 'cascades', 'wireframe', 'overdraw', 'pick', 'fog'])
		const remote = new LiteDebugViews(stage({ nav: false }).host)
		expect(remote.can('navmesh')).toBe(false)
		expect(remote.views.map((view) => view.kind)).not.toContain('navmesh')
		await expect(remote.show('navmesh')).rejects.toThrow(/navmesh/)
		expect(remote.shown).toBe(null)
		// a view it has not: refused by its name, nothing shown
		await expect(here.show('normals')).rejects.toThrow(/normals/)
		expect(here.shown).toBe(null)
	})

	it('draws the navmesh’s triangles’ sides and its outline with the line stream, again as it changes, and takes it away', async () => {
		const { host, segments, changed, geometry, renderer } = stage()
		const views = new LiteDebugViews(host)
		await views.show('navmesh')
		views.frame()
		// two triangles' three sides, and two lines of the outline
		expect(segments()).toBe(6 + 2)
		geometry.triangles.push(0, 0, 1, 1, 0, 1, 0, 0, 2)
		views.frame()
		expect(segments()).toBe(8)
		changed()
		views.frame()
		expect(segments()).toBe(9 + 2)
		await views.show(null)
		expect(segments()).toBe(0)
		expect(renderer.recorded.streams.every((stream) => stream.disposed)).toBe(true)
	})

	it('draws what is at which level: a box round a unit, a ring under a doodad, in its level’s colour', async () => {
		const { host, segments } = stage()
		const views = new LiteDebugViews(host)
		await views.show('detail')
		views.frame()
		// a box's twelve edges, two rings of twelve
		expect(segments()).toBe(12 + 12 + 12)
		expect(levelColour(0, false)).toEqual([0.2, 0.9, 0.3])
		expect(levelColour(1, false)).toEqual([1, 0.9, 0.2])
		expect(levelColour(3, false)).toEqual([1, 0.5, 0.1])
		expect(levelColour(3, true)).toEqual([0.25, 0.55, 1])
		views.dispose()
		expect(segments()).toBe(0)
	})

	it('paints what a click takes over the view, square by square, by its colour, the ground clear; taken away with the view', async () => {
		const { host, over } = stage()
		const views = new LiteDebugViews(host)
		await views.show('pick')
		const canvas = over('pick')!
		expect(canvas).not.toBeNull()
		for (let i = 0; i < 4; i++) views.frame()
		const { filled } = drawn.get(canvas)!
		expect(filled.length).toBeGreaterThan(0)
		expect(new Set(filled.map((each) => each.colour))).toEqual(new Set([pickColor(7), pickColor('doodad 3')]))
		// nothing painted where the ground is (the right quarter)
		expect(filled.every((each) => each.x < 48)).toBe(true)
		await views.show('sun')
		expect(over('pick')).toBeNull()
		expect(host.renderer.debug).toBe(1)
	})

	it('puts the fog’s texture in the middle of the view, north up, a copy every few frames', async () => {
		const { host, over, fog } = stage()
		const views = new LiteDebugViews(host)
		await views.show('fog')
		const canvas = over('fog')!
		expect([canvas.width, canvas.height]).toEqual([4, 2])
		views.frame()
		const expected = new Uint8ClampedArray(4 * 2 * 4)
		fogPicture(fog.bytes, 4, 2, expected)
		expect(drawn.get(canvas)!.put[0]).toEqual(expected)
		views.dispose()
		expect(over('fog')).toBeNull()
	})
})

describe('the debug tools’ views (debugView.test.ts: the panel’s choice, the switches)', () => {
	function tools(views?: Omit<LiteDebugViewsHost, 'renderer'>) {
		const { renderer } = stage()
		const client = {
			lite: renderer,
			state: { debug: undefined, players: new Map(), player: () => ({}) },
			session: { send: () => {}, registry: { units: { all: () => [] }, prefabs: { all: () => [] }, items: { all: () => [] }, formations: { all: () => [] } }, fog: () => ({ revealed: false }) },
			controller: { selection: [] },
			view: {},
			ui: {},
			fps: () => 60,
			focus: () => ({ x: 0, z: 0 }),
			fx: () => undefined,
			views
		} as unknown as LiteDebugHost
		return { tools: new LiteDebugTools(client, new PhaseTimes()), renderer }
	}

	it('switches the navmesh and the levels as the client’s switches do, one view at a time, and leaves nothing on once let go', async () => {
		const { host } = stage()
		const { tools: made, renderer } = tools({ canvas: host.canvas, nav: host.nav, pick: host.pick, fog: host.fog, levels: host.levels })
		const navmesh = made.toggles.find((toggle) => toggle.id === 'navmesh')!
		const levels = made.toggles.find((toggle) => toggle.id === 'detail-levels')!
		navmesh.set(true)
		await Promise.resolve()
		expect(made.view.shown).toBe('navmesh')
		expect(navmesh.get()).toBe(true)
		levels.set(true)
		await Promise.resolve()
		expect(made.view.shown).toBe('detail')
		expect(navmesh.get()).toBe(false)
		const choice = made.choices.find((each) => each.id === 'debug-view')!
		expect(choice.options.map((option) => option.value)).toEqual(['', 'navmesh', 'detail', 'sun', 'cascades', 'wireframe', 'overdraw', 'pick', 'fog'])
		choice.set('sun')
		await Promise.resolve()
		expect(renderer.debug).toBe(1)
		// the cascades: the renderer's view 2, which every kind draws in its place (its frame's `debugView`)
		choice.set('cascades')
		await Promise.resolve()
		expect(renderer.debug).toBe(2)
		expect(FRAME).toContain('fn debugView(lit: f32, viewDepth: f32) -> vec4f')
		expect(FRAME).toContain('if (viewDepth < frame.splits.x) { colour = vec3f(1.0, 0.3, 0.3); }')
		for (const kind of [UNIT_PARTS, UNIT_MODEL, SCENERY_TEXTURED, SCENERY_PLAIN])
			expect(kind.view('')).toContain('if (frame.shadow.w > 0.5) { return debugView(sunlit(in.world, in.depth), in.depth); }')
		// the wireframe and the overdraw: the renderer's views 3 and 4, every kind's view shader in a pipeline of its
		// sides or adding (packages/render debugDraws.ts), returning the frame's `debugView` there
		choice.set('wireframe')
		await Promise.resolve()
		expect(renderer.debug).toBe(DEBUG_WIREFRAME)
		choice.set('overdraw')
		await Promise.resolve()
		expect(renderer.debug).toBe(DEBUG_OVERDRAW)
		expect(FRAME).toContain('if (frame.shadow.w > 3.5) { return vec4f(1.0 / 3.0, 1.0 / 6.0, 1.0 / 12.0, 1.0); }')
		choice.set('sun')
		await Promise.resolve()
		made.update(0.016)
		made.dispose()
		expect(made.view.shown).toBe(null)
		expect(renderer.debug).toBe(0)
	})

	it('has no navmesh switch where the simulation is elsewhere, and only the sun where nothing else is given', () => {
		const { tools: bare } = tools()
		expect(bare.toggles.find((toggle) => toggle.id === 'navmesh')).toBeUndefined()
		expect(bare.view.views.map((view) => view.kind)).toEqual(['sun', 'cascades', 'wireframe', 'overdraw'])
	})
})
