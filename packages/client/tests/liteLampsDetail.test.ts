/**
 * Category A on lite, the rest of what the old tests pinned of Babylon's materials that the lite views have:
 *
 * - `lampLight.test.ts`: where Babylon's standard shader was patched for the lamps (their light added after the cut at
 *   full, `LampLightPlugin`), every lit kind of the renderer's WGSL adds the lamps' light (`lampsLit`, the frame's) after
 *   the sky's and the sun's are clamped; a light's glowing ball (`LampHalos` under `WorldLamps`, on the test renderer):
 *   where the light is while it is on, in its colour, glowing, gone with it.
 * - `sceneDetail.test.ts`, in part: what of `WorldDetail`'s picking the lite scenery does without it
 *   (`lite/scenery/levels.ts`): the last level that applies by distance, held until the hold's nearer, nothing past the
 *   map's cull nor sooner than a thing's own nothing, the shadows' coarser levels.
 *
 * Each `describe` names the old file.
 */
import { LocalSession } from '@v12-engine/engine'
import { FRAME, STANDARD } from '@v12-engine/render'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createTestRenderer } from '@v12-engine/render/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type DetailTarget, WorldDetail } from '#client/client/WorldDetail'
import { liteDetailCamera } from '#client/lite/client/detailCamera'
import { GameState } from '#client/client/GameState'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'
import { GROUND } from '#client/lite/ground/shaders'
import { FOLIAGE_GRASS, FOLIAGE_MODEL, FOLIAGE_MODEL_PLAIN } from '#client/lite/foliage/shaders'
import { IMPOSTOR, SCENERY_PLAIN, SCENERY_TEXTURED } from '#client/lite/scenery/shaders'
import { DETAIL_HOLD, isNone, pickLevel, resolveLevels, shadowLevel } from '#client/lite/scenery/levels'
import { KIT_SHAPES } from '#client/lite/kit/draw'
import { UNIT_MODEL, UNIT_PARTS } from '#client/lite/units/shaders'
import { LampHalos } from '#client/lite/world/halos'
import { WorldLamps } from '#client/lite/world/lamps'

/** The kinds lit by the sun, the sky and the lamps: what Babylon's standard material drew */
const LIT = {
	STANDARD,
	GROUND,
	SCENERY_TEXTURED,
	SCENERY_PLAIN,
	IMPOSTOR,
	UNIT_PARTS,
	UNIT_MODEL,
	KIT_SHAPES,
	FOLIAGE_GRASS,
	FOLIAGE_MODEL,
	FOLIAGE_MODEL_PLAIN
}

/** A kind's own code: its source less the frame's terms every kind has */
const own = (source: string) => source.split(FRAME).join('')

describe('lampLight.test.ts: the lamps over the day’s light', () => {
	it('are added after the sky’s and the sun’s light are cut at full, in every lit kind: never cut themselves', () => {
		const found: string[] = []
		for (const [name, kind] of Object.entries(LIT)) {
			const source = own(kind.view(''))
			const cuts = cutsBeforeLamps(source)
			if (!cuts.length) continue
			found.push(name)
			// what is cut at full (`clamp` to 1, or `min` with 1) holds none of the lamps' light
			for (const cut of cuts) expect(cut, name).not.toMatch(/\blamps(Lit)?\(|\.diffuse/)
		}
		// the world's own: the ground, the scenery, the units, what the kit draws, the grass and the bushes, the renderer's standard
		expect(found.sort()).toEqual(Object.keys(LIT).sort())
	})
})

/**
 * What is cut at full just before the lamps' light is added in a kind's own code: the insides of each `clamp(…)` or
 * `min(…)` that `+ lamps(` or `+ <lampsLit's>.diffuse` follows
 */
function cutsBeforeLamps(source: string): string[] {
	const out: string[] = []
	const lit = /let (\w+) = lampsLit\(/.exec(source)?.[1]
	const after = new RegExp(`\\)\\s*\\+\\s*(lamps\\(${lit ? `|${lit}\\.diffuse` : ''})`, 'g')
	for (const match of source.matchAll(after)) {
		// back from the closing bracket to its opening one
		let depth = 0
		let at = match.index!
		for (; at >= 0; at--) {
			if (source[at] === ')') depth++
			else if (source[at] === '(' && --depth === 0) break
		}
		const call = /(clamp|min)$/.exec(source.slice(0, at))
		if (call) out.push(source.slice(at + 1, match.index!))
	}
	return out
}

describe('lampLight.test.ts: a light’s glowing ball', () => {
	function world() {
		const renderer = createTestRenderer()
		const lights = new WorldLamps(renderer.lamps, new LampHalos(renderer))
		const balls = () => renderer.live((batch) => batch.count > 0)
		return { renderer, lights, balls }
	}

	it('shows where the light is while it is on, in its colour, and glows', () => {
		const { lights, balls } = world()
		const lamp = lights.add({ x: 2, y: 3, z: 4, color: [1, 0, 0], halo: 0.5 })
		lights.frame(0, 1)
		const [ball] = balls()
		expect(ball).toBeDefined()
		expect([...ball.matrices.subarray(12, 15)]).toEqual([2, 3, 4])
		// by day a lamp of the night is out, and its ball with it: nothing of it drawn
		expect(ball.matrices[0]).toBe(0)
		lights.frame(0, 0)
		expect(ball.matrices[0]).toBeGreaterThan(0)
		// glowing in its colour
		expect(ball.glowColour).toEqual([1, 0, 0])
		// another colour: another ball; none: gone
		lamp.set({ color: [0, 0, 1] })
		lights.frame(0, 0)
		expect(balls()).toHaveLength(1)
		expect(balls()[0].glowColour).toEqual([0, 0, 1])
		lamp.set({ halo: 0 })
		lights.frame(0, 0)
		expect(balls()).toHaveLength(0)
		lamp.set({ halo: 1 })
		lights.frame(0, 0)
		expect(balls()).toHaveLength(1)
		lamp.dispose()
		lights.frame(0, 0)
		expect(balls()).toHaveLength(0)
	})
})

describe('sceneDetail.test.ts: the levels of scenery picked with no WorldDetail', () => {
	it('draws a thing at the last level that applies, by distance', () => {
		const levels = resolveLevels({ game: [{}, { from: 40 }, { draw: 'none', from: 200 }] })
		expect([10, 50, 300].map((distance) => pickLevel(levels, 0, distance))).toEqual([0, 1, 2])
		expect(isNone(levels[2])).toBe(true)
	})

	it('holds a level until it is nearer by the hold, and goes past it at its distance', () => {
		const levels = resolveLevels({ game: [{}, { from: 40 }] })
		let level = pickLevel(levels, 0, 39)
		const seen: number[] = []
		for (const distance of [40, 36, 40 * DETAIL_HOLD + 0.1, 40 * DETAIL_HOLD - 0.1, 39]) {
			level = pickLevel(levels, level, distance)
			seen.push(level)
		}
		expect(seen).toEqual([1, 1, 1, 0, 0])
	})

	it("draws nothing past the map's cull, nor sooner than its own nothing", () => {
		const culled = resolveLevels({ map: [{}] }, 100)
		expect(pickLevel(culled, 0, 120)).toBe(1)
		expect(isNone(culled[1])).toBe(true)
		const sooner = resolveLevels({ own: [{}, { draw: 'none', from: 60 }] }, 100)
		expect(sooner).toHaveLength(2)
		expect(pickLevel(sooner, 0, 80)).toBe(1)
		// who says, in order: its own, the map's for its model, the game's for it, the map's, the game's
		expect(resolveLevels({ own: [{ from: 1 }], mapModel: [{ from: 2 }], game: [{ from: 3 }] })[0].from).toBe(1)
		expect(resolveLevels({ mapModel: [{ from: 2 }], gameModel: [{ from: 4 }], game: [{ from: 3 }] })[0].from).toBe(2)
		expect(resolveLevels({ gameModel: [{ from: 4 }], map: [{ from: 5 }] })[0].from).toBe(4)
		expect(resolveLevels({ map: [{ from: 5 }], game: [{ from: 3 }] })[0].from).toBe(5)
	})

	it('scales every distance', () => {
		const levels = resolveLevels({ game: [{}, { from: 40 }] })
		expect(pickLevel(levels, 0, 30, 0.5)).toBe(1)
		expect(pickLevel(levels, 0, 30, 1)).toBe(0)
	})

	it('casts shadows at the level a level says, or as many coarser as the bias, never nothing by it', () => {
		const levels = resolveLevels({ game: [{}, { from: 40 }, { from: 80 }, { draw: 'none', from: 300 }] })
		expect(shadowLevel(levels, 0, 1)).toBe(1)
		expect(shadowLevel(levels, 1, 5)).toBe(2)
		expect(shadowLevel(levels, 3, 1)).toBe(-1)
		expect(shadowLevel(resolveLevels({ game: [{ shadow: 2 }, {}, {}] }), 0)).toBe(2)
	})
})

/**
 * The client's own `WorldDetail` on lite (`client.detail`), by the renderer's camera (`liteDetailCamera`): the same
 * picker the old tests held, its eye the renderer's, and the units' view drawing each unit at the level it picks
 * (`UnitsOptions.detail.picker`)
 */
describe('sceneDetail.test.ts: WorldDetail on lite, by the renderer’s camera', () => {
	let time = 0
	beforeEach(() => {
		time = 0
		vi.spyOn(performance, 'now').mockImplementation(() => time * 1000)
	})
	afterEach(() => vi.restoreAllMocks())

	/** The test renderer's camera at the origin looking along x, 1000 pixels tall, and a picker by it */
	function world() {
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [0, 0, 0], target: [1, 0, 0], fov: 0.8 })
		const detail = new WorldDetail(liteDetailCamera(renderer))
		detail.screen = () => 1000
		const move = (x: number, y = 0, z = 0) => Object.assign(renderer.camera, { position: [x, y, z], target: [x + 1, y, z] })
		return { renderer, detail, move }
	}

	/** A thing at a distance along x, 1 tall, of a model */
	function thing(x: number, more: Partial<DetailTarget> = {}): DetailTarget & { switches: number[] } {
		const switches: number[] = []
		return {
			kind: 'scenery',
			model: 'tree.glb',
			x,
			y: 0,
			z: 0,
			height: 1,
			can: () => true,
			switched: (level) => switches.push(level),
			switches,
			...more
		}
	}

	it('spends at most its budget a frame on switches (its budget, a tenth a frame, the jumps)', () => {
		const { detail, move } = world()
		detail.look = { levels: [{}, { from: 40 }] }
		const slow = () => thing(10, { switched: () => void (time += 0.0015) })
		const all = [slow(), slow(), slow()].map((target) => detail.track(target))
		detail.frame()
		expect(all.map((one) => one.level)).toEqual([0, 0, 0])
		move(-100)
		detail.frame()
		expect(all.map((one) => one.level)).toEqual([1, 1, 0])
		detail.frame()
		expect(all.map((one) => one.level)).toEqual([1, 1, 1])
		move(0)
		detail.budget.most.switches = 0
		detail.frame()
		expect(all.filter((one) => one.level === 0)).toHaveLength(0)
		detail.frame()
		expect(all.filter((one) => one.level === 0)).toHaveLength(1)
		detail.budget.free = true
		detail.frame()
		expect(all.map((one) => one.level)).toEqual([0, 0, 0])
		// a tenth a frame, all after a jump
		const many = world()
		many.detail.zoom = () => 100
		many.detail.look = { levels: [{}, { from: 40 }] }
		const things = Array.from({ length: 100 }, () => many.detail.track(thing(50)))
		many.detail.frame()
		expect(things.every((one) => one.level === 1)).toBe(true)
		many.move(20)
		many.detail.frame()
		expect(things.filter((one) => one.level === 0)).toHaveLength(10)
		many.move(-500)
		many.detail.frame()
		expect(things.every((one) => one.level === 1)).toBe(true)
	})

	it('picks by pixels on the screen (`under`), by region and in code, and keeps what is selected, hovered or important at full', () => {
		const { detail, renderer } = world()
		// a thing 1 tall 100 cells off on a screen 1000 tall at a field of 0.8: about 12 pixels
		detail.look = { levels: [{}, { under: 20 }] }
		const small = detail.track(thing(100))
		detail.frame()
		expect(small.level).toBe(1)
		// a narrower field of view: bigger on the screen
		renderer.camera.fov = 0.1
		detail.relevel()
		detail.frame()
		expect(small.level).toBe(0)
		renderer.camera.fov = 0.8
		small.untrack()
		detail.regionsAt = (x) => (x < 0 ? ['north'] : [])
		detail.look = { levels: [{}, { region: 'north' }, { when: (context) => context.hour > 20 }], important: (entity) => entity.id === 7 }
		let hour = 12
		detail.hour = () => hour
		const one = detail.track(thing(10))
		const important = detail.track(thing(10, { entity: { id: 7 } as never }))
		const selected = detail.track(thing(10, { entity: { id: 8 } as never }))
		detail.selected = (target) => target.entity?.id === 8
		detail.focus = () => ({ x: -5, z: 0 })
		detail.relevel()
		detail.frame()
		expect([one.level, important.level, selected.level]).toEqual([1, 0, 0])
		hour = 22
		detail.relevel()
		detail.frame()
		expect(one.level).toBe(2)
		detail.hovered = (target) => target === one.target
		detail.relevel()
		detail.frame()
		expect(one.level).toBe(0)
	})

	it('holds every level when frozen, draws all at full when asked; a view from far leaves out farther off', () => {
		const { detail } = world()
		detail.look = { levels: [{}, { draw: 'none', from: 100 }] }
		const one = detail.track(thing(150))
		detail.frame()
		expect(one.level).toBe(1)
		detail.full = true
		detail.frame()
		expect(one.level).toBe(0)
		detail.full = false
		detail.freeze = true
		detail.frame()
		expect(one.level).toBe(0)
		detail.freeze = false
		detail.frame()
		expect(one.level).toBe(1)
		detail.overview = 200
		one.due()
		detail.frame()
		expect(one.level).toBe(0)
	})

	it('counts the things and triangles at each level by kind, and the switches of the last second', () => {
		const { detail, move } = world()
		detail.look = { levels: [{}, { draw: 'none', from: 100 }] }
		const listened: number[] = []
		detail.onSwitch((_thing, level) => listened.push(level))
		detail.track(thing(10, { triangles: (index) => (index ? 0 : 500) }))
		detail.track(thing(150, { triangles: (index) => (index ? 0 : 500) }))
		detail.track(thing(150, { kind: 'unit' }))
		detail.frame()
		time = 1.5
		const stats = detail.stats
		expect(stats.things).toBe(3)
		expect(stats.levels.scenery).toEqual([1, 1])
		expect(stats.levels.unit).toEqual([0, 1])
		expect(stats.hidden).toMatchObject({ scenery: 1, unit: 1, tree: 0 })
		expect([stats.triangles, stats.fullTriangles]).toEqual([500, 1000])
		expect(stats.switches).toBe(2)
		expect(listened).toEqual([1, 1])
		move(0, 0, 0)
		time = 5
		expect(detail.stats.switches).toBe(0)
	})
})

/** A unit's world on the test renderer, a type drawn with the shared art's tree (`forest/common_tree_4.glb`), its units' levels the picker's */
async function unitsByDetail(look: Partial<UnitVisual> = {}) {
	const renderer = createTestRenderer()
	vi.stubGlobal('fetch', async (url: string) => {
		const path = url.split('?')[0]
		const bytes = readFileSync(fileURLToPath(new URL(`../../assets/groups/${path.slice(0, path.indexOf('/'))}/models/${path}`, import.meta.url)))
		return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
	})
	vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }))
	vi.stubGlobal(
		'ImageData',
		class {
			constructor(
				readonly data: Uint8ClampedArray,
				readonly width: number,
				readonly height: number
			) {}
		}
	)
	const world = await testWorld()
	world.fog.setRevealed(PLAYER, true)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const detail = new WorldDetail(liteDetailCamera(renderer))
	detail.screen = () => 1000
	const visual: UnitVisual = {
		height: 4,
		shapes: [{ shape: 'cylinder', size: [0.5, 3, 0.5], offset: [0, 1.5, 0], color: [0.3, 0.6, 0.2] }],
		model: { src: 'forest/common_tree_4.glb', scale: 1 },
		...look
	}
	const units = new UnitsView(renderer, {
		ground: session.terrain,
		state,
		visualOf: (entity) => (entity.def.id === 'soldier' ? visual : undefined),
		assets: { modelUrl: (src) => src, levelsOf: () => [] },
		detail: { picker: detail }
	})
	const from = (distance: number) => Object.assign(renderer.camera, { position: [24, distance * 0.8, 24 - distance * 0.6], target: [24, 0, 24] })
	const tick = () => {
		for (const taken of session.update(1 / 20)) units.sync(state.apply(taken))
		detail.frame()
		units.frame(session.alpha, 1 / 20)
		renderer.frame(50)
	}
	const models = () => renderer.live((batch) => batch.material.kind.name === 'unit model' && batch.count > 0).length
	return { world, units, detail, from, tick, models, visual }
}

describe('sceneDetail.test.ts: the units drawn at the level WorldDetail picks (UnitsOptions.detail.picker)', () => {
	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it('draws a unit at its level as the game says at run time (`look`, `relevel`), scaled by the quality, a selected one at full', async () => {
		const { world, units, detail, from, tick, models } = await unitsByDetail()
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		from(10)
		tick()
		await units.prepare([{ src: 'forest/common_tree_4.glb', scale: 1 }])
		tick()
		tick()
		expect(models()).toBeGreaterThan(0)
		// the game's levels, said while it runs: nothing past 40 cells
		detail.look = { levels: [{}, { draw: 'none', from: 40 }] }
		detail.relevel()
		from(60)
		tick()
		tick()
		expect(models()).toBe(0)
		expect(detail.levelOf({ entity: unit.id })).toBe(1)
		expect(detail.stats.levels.unit).toEqual([0, 1])
		expect(detail.stats.hidden.unit).toBe(1)
		// the quality's scale: everything farther
		detail.quality = 2
		detail.relevel()
		tick()
		tick()
		expect(models()).toBeGreaterThan(0)
		detail.quality = 1
		detail.relevel()
		tick()
		expect(models()).toBe(0)
		// selected: at full, whatever its distance
		detail.selected = (target) => target.entity?.id === unit.id
		detail.relevel()
		tick()
		tick()
		expect(detail.levelOf({ entity: unit.id })).toBe(0)
		expect(models()).toBeGreaterThan(0)
	})

	it('leaves a selected unit at its level where the look says so (`closer`), an important one at full', async () => {
		const { world, units, detail, from, tick } = await unitsByDetail({ detail: [{}, { draw: 'none', from: 40 }] })
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		from(10)
		tick()
		await units.prepare([{ src: 'forest/common_tree_4.glb', scale: 1 }])
		detail.look = { closer: false }
		detail.selected = (target) => target.entity?.id === unit.id
		detail.relevel()
		from(60)
		tick()
		tick()
		expect(detail.levelOf({ entity: unit.id })).toBe(1)
		detail.look = { closer: false, important: (entity) => entity.id === unit.id }
		detail.relevel()
		tick()
		tick()
		expect(detail.levelOf({ entity: unit.id })).toBe(0)
	})

	it('draws a unit on a skeleton of its own (a clip of the game’s) at its level, not held at full', async () => {
		const { world, units, detail, from, tick } = await unitsByDetail({ detail: [{}, { draw: 'none', from: 40 }] })
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		from(10)
		tick()
		await units.prepare([{ src: 'forest/common_tree_4.glb', scale: 1 }])
		tick()
		// (a skeleton of its own asked: as a clip of the game's played on it holds it)
		units.ownSkeleton(unit.id)
		from(60)
		tick()
		tick()
		expect(detail.levelOf({ entity: unit.id })).toBe(1)
	})
})
