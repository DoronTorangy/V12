/**
 * Category A on lite, the foliage's: what the old tests pinned of the state the foliage's material plugin handed
 * Babylon's shaders (`FoliagePlugin`: the frame, the ruin's clock and glow, the state texture's texels, the walked
 * texture), and the pieces it injected, held as the same state of the lite `FoliageView` (`lite/foliage`) on the test
 * renderer (`@v12-engine/render/testing`) and the same facts of the lite kinds' WGSL (`FOLIAGE_GRASS`, `FOLIAGE_MODEL`,
 * `FOLIAGE_MODEL_PLAIN`: what the renderer makes its pipelines of; one language, not Babylon's two). Each `describe`
 * names the old file.
 *
 * Lite's part keeps its clock in whole milliseconds, a frame of 1/60 s 17 of them: the seconds waited are a frame or
 * two longer than the old tests', within what they held to.
 */
import {
	createWorld,
	defineCellLayer,
	FOLIAGE_STATE,
	foliagePack,
	foliageStateLayer,
	LocalSession,
	type Rules,
	type Snapshot,
	Terrain,
	type Vec2
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { type CellWalker, cellWalkers } from '#client/client/cellLayerViews'
import { FIRE_LIGHTS, FIRE_SQUARE, GRASS_FLAMES } from '#client/client/foliageFire'
import type { FoliageLook } from '#client/client/foliageLook'
import { foliageLookParts } from '#client/client/foliageLook'
import { PRESET_FX } from '#client/client/fx/presets'
import { GameState } from '#client/client/GameState'
import type { LightDef, LightsQuality } from '#client/client/lights'
import { readMapBushes } from '#client/client/maps/mapBushes'
import { bushNoise, foliageDraws, leanToward } from '#client/lite/foliage/bushes'
import { fireLights } from '#client/lite/foliage/fireLights'
import {
	type CellLayerContext,
	type CellLayerFrame,
	FOLIAGE_GRASS,
	FOLIAGE_MODEL,
	FOLIAGE_MODEL_PLAIN,
	FOLIAGE_STATE_CHANNEL,
	FOLIAGE_STYLE_ROW,
	FOLIAGE_UNIFORMS,
	FoliageView,
	RuinPaints
} from '#client/lite/foliage/index'
import { growOver, growStep, growUnit, writeRuinRows } from '#client/lite/foliage/ruin'
import { recoverCode } from '#client/lite/foliage/walked'
import { Quat } from '#client/lite/maths/index'
import { ENEMY, PLAYER, run } from './helpers'

const { burning: BURNING, burnt: BURNT, growing: GROWING, cut: CUT } = FOLIAGE_STATE

/** A frame of the part's, at a place, walkers as given */
const frameOf = (size: number, walkers: () => readonly CellWalker[] = () => []): CellLayerFrame => ({
	dt: 1 / 60,
	focus: { x: size / 2, z: size / 2 },
	wind: { blowing: false, strength: 0, x: 0, z: 0 },
	walkers
})

interface Options {
	size?: number
	cells?: Uint8Array
	/** How many seconds a style burns, as the rules say */
	burns?: number
	more?: Partial<CellLayerContext>
	renderer?: TestRenderer
}

/** A layer of grass on the test renderer, every cell grass (or as given), with its state layer; frames by the second */
async function fieldOf(look: FoliageLook = {}, options: Options = {}) {
	const size = options.size ?? 32
	const renderer = options.renderer ?? createTestRenderer({ map: { width: size, depth: size } })
	Object.assign(renderer.camera, { position: [size / 2, 30, size / 2 - 20], target: [size / 2, 0, size / 2] })
	const state = new Uint8Array(size * size)
	const terrain = new Terrain(size, size, new Float32Array((size + 1) * (size + 1)).fill(1), undefined, {
		cells: { bush: options.cells ?? new Uint8Array(size * size).fill(1), [foliageStateLayer('bush')]: state }
	})
	const context: CellLayerContext = {
		layer: 'bush',
		renderer,
		terrain,
		cells: () => terrain.cells.bush,
		log: () => undefined,
		burns: () => options.burns ?? 8,
		...options.more
	}
	const part = new FoliageView(context, look)
	part.lay()
	await part.ready
	const walkers: CellWalker[] = []
	const told = frameOf(size, () => walkers)
	/** Frames for so many seconds */
	const wait = (seconds: number) => {
		for (let f = 0; f < Math.round(seconds * 60); f++) part.frame(told)
	}
	/** Cells set to a state, as the rules tell them */
	const set = (cells: readonly number[], value: number, seen?: boolean) => {
		for (const cell of cells) state[cell] = value
		part.layState(cells, undefined, seen)
	}
	return { part, renderer, terrain, state, wait, set, walkers, told, dispose: () => part.dispose() }
}

/** How far a cell has gone (grown, or burnt), as the shader works it out of its texel and the clock: 0 started, 1 done */
function doneOf(part: FoliageView, cell: number): number {
	const step = part.state.get(cell, FOLIAGE_STATE_CHANNEL.spare)
	if (!step) return 1
	const unit = growUnit(step)
	const back = part.frameState.ruin[0] - part.state.get(cell, FOLIAGE_STATE_CHANNEL.time) * unit
	const round = 256 * unit
	return Math.min(1, Math.max(0, (back - round * Math.floor(back / round)) / growOver(step)))
}

/** The names of the members of the struct its `uniforms` are, as a kind's WGSL declares them */
function declared(source: string): string[] {
	const type = /var<uniform>\s+uniforms\s*:\s*(\w+)/.exec(source)?.[1]
	const body = type && new RegExp(`struct\\s+${type}\\s*\\{([^}]*)\\}`).exec(source)?.[1]
	return [...(body ?? '').matchAll(/(\w+)\s*:/g)].map((match) => match[1])
}

describe('foliageFar.test.ts: grass thinned with the distance', () => {
	it('tells the shader where the camera is and how far tufts go, a quarter kept when it says no more', async () => {
		const { part, renderer, told, dispose } = await fieldOf({ far: { from: 20, to: 60 } }, { size: 16 })
		Object.assign(renderer.camera, { position: [10, 20, -30] })
		part.frame(told)
		expect([...part.frameState.eye].slice(0, 3)).toEqual([10, 20, -30])
		expect([...part.frameState.far].map((value) => Math.round(value * 100) / 100)).toEqual([20, 60, 0.25, 0])
		dispose()
	})

	it('keeps what it says, within what it can: never nothing', async () => {
		const { part, told, dispose } = await fieldOf({ far: { from: 5, to: 50, keep: 0 } }, { size: 16 })
		part.frame(told)
		expect(part.frameState.far[2]).toBeCloseTo(0.02)
		dispose()
	})

	it('is off when the look says nothing, or a distance that goes nowhere', async () => {
		for (const look of [{}, { far: { from: 30, to: 30 } }]) {
			const { part, told, dispose } = await fieldOf(look, { size: 16 })
			part.frame(told)
			expect(part.frameState.far[0]).toBe(0)
			dispose()
		}
	})
})

describe('foliageFire.test.ts: a blade burning', () => {
	it('is stamped once as its cell catches, and how far it has burnt comes from the clock alone', async () => {
		const { part, set, wait, dispose } = await fieldOf({}, { size: 64, burns: 8 })
		wait(2.2)
		set([40], BURNING)
		expect(part.state.get(40, FOLIAGE_STATE_CHANNEL.spare)).toBe(growStep(8))
		const time = part.state.get(40, FOLIAGE_STATE_CHANNEL.time)
		wait(1 / 60)
		expect(doneOf(part, 40)).toBeLessThan(0.03)
		// nothing written again as it burns: no texel changed, nothing to send
		part.state.upload()
		wait(2)
		expect(part.state.pending).toBe(false)
		expect(part.state.get(40, FOLIAGE_STATE_CHANNEL.time)).toBe(time)
		expect(doneOf(part, 40)).toBeCloseTo(0.25, 1)
		wait(4)
		expect(doneOf(part, 40)).toBeCloseTo(0.75, 1)
		dispose()
	})

	it('is half burnt where it came into sight burning, or as the part is made: not burnt from the start again', async () => {
		const { part, state, set, wait, dispose } = await fieldOf({}, { size: 64, burns: 6 })
		wait(1)
		set([100], BURNING, true)
		wait(1 / 60)
		expect(doneOf(part, 100)).toBeCloseTo(0.5, 1)
		// a map loaded with grass burning: all of it read
		state[200] = BURNING
		part.layState()
		wait(1 / 60)
		expect(doneOf(part, 200)).toBeCloseTo(0.5, 1)
		set([100], BURNT)
		expect(part.state.get(100, FOLIAGE_STATE_CHANNEL.state)).toBe(BURNT)
		dispose()
	})

	it('is marked burnt out on this screen only where the rules have not said it is burnt (out of sight)', async () => {
		const { part, set, wait, dispose } = await fieldOf({}, { size: 64, burns: 4 })
		set([10, 11], BURNING)
		wait(3.9)
		set([10], BURNT)
		part.state.upload()
		wait(1.8)
		expect(part.state.get(11, FOLIAGE_STATE_CHANNEL.spare)).toBe(0)
		expect(doneOf(part, 11)).toBe(1)
		expect(part.state.get(10, FOLIAGE_STATE_CHANNEL.spare)).toBe(growStep(4))
		wait(20)
		expect(doneOf(part, 11)).toBe(1)
		dispose()
	})

	it('hands the pixels the glow of its burning edge', async () => {
		const { part, wait, dispose } = await fieldOf({}, { size: 16 })
		wait(0.05)
		// the glow's colour, the layer's (orange when the look says none), times how bright
		expect(part.frameState.ruin[4]).toBeGreaterThan(part.frameState.ruin[6])
		dispose()
	})
})

/** An effect played on the fake effects: where, with what, whether it was stopped, how often moved */
interface Played {
	effect: unknown
	at: { x: number; z: number }
	params: Record<string, unknown>
	stopped: boolean
	moved: number
}

/**
 * A field of grass as `fieldOf`'s, with the fire's means (`CellLayerContext.fx`, `lights`, `loop`): fake effects, the
 * fire's lights (`fireLights`) on fake lamps at a quality, sounds kept
 */
async function fireFieldOf(options: { look?: FoliageLook; sees?: (x: number, z: number) => boolean; quality?: LightsQuality; amount?: number } = {}) {
	const played: Played[] = []
	const fx = {
		host: { amount: () => options.amount ?? 1 },
		get: () => undefined,
		play: (effect: unknown, play: { at: { x: number; z: number }; params: Record<string, unknown> }) => {
			const entry: Played = { effect, at: play.at, params: play.params, stopped: false, moved: 0 }
			played.push(entry)
			return {
				stop: () => (entry.stopped = true),
				move: (to: { at?: { x: number; z: number } }) => {
					entry.at = to.at as { x: number; z: number }
					entry.moved++
				},
				set: (params: Record<string, unknown>) => (entry.params = { ...entry.params, ...params })
			}
		}
	}
	const lamps: { def: LightDef }[] = []
	const lit = {
		add: (def: LightDef) => {
			const handle = { def: { ...def }, set: (change: Partial<LightDef>) => Object.assign(handle.def, change), dispose: () => undefined }
			lamps.push(handle)
			return handle
		}
	}
	const sounds: { name: string; at: Vec2 }[] = []
	const loudness: number[] = []
	const field = await fieldOf(options.look ?? {}, {
		size: 64,
		more: {
			fx: fx as never,
			lights: fireLights(lit, () => options.quality ?? 'high'),
			sees: options.sees ?? (() => true),
			play: (name, at) => void sounds.push({ name, at }),
			loop: () => ({ volume: (level: number) => void loudness.push(level), stop: () => undefined }) as never
		}
	})
	const alive = () => played.filter((each) => !each.stopped)
	return {
		...field,
		played,
		alive,
		flames: () => alive().filter((each) => each.effect === GRASS_FLAMES),
		lamps,
		lit: () => lamps.filter((lamp) => lamp.def.on).length,
		sounds,
		loudness
	}
}

/** The cells of a square of the map (`FIRE_SQUARE` a side) whose corner is at `x`, `z`, on a map 64 a side */
const squareAt = (x: number, z: number): number[] => {
	const cells: number[] = []
	for (let dz = 0; dz < FIRE_SQUARE; dz++) for (let dx = 0; dx < FIRE_SQUARE; dx++) cells.push((z + dz) * 64 + x + dx)
	return cells
}

describe('foliageFire.test.ts: flames, smoke, embers, light and sound over a front (the client’s FoliageFireView on lite’s FoliageView)', () => {
	it('plays one effect over a square of cells, not one a cell', async () => {
		const { set, wait, flames, alive, dispose } = await fireFieldOf()
		set(squareAt(32, 32), BURNING)
		wait(0.1)
		expect(flames()).toHaveLength(1)
		expect(flames()[0].at).toEqual({ x: 34, z: 34 })
		// smoke and embers over its region, the ready-made ones
		expect(alive().filter((each) => each.effect === PRESET_FX.smoke)).toHaveLength(1)
		expect(alive().filter((each) => each.effect === PRESET_FX.embers)).toHaveLength(1)
		dispose()
	})

	it('plays over the squares nearest where the camera looks, as many as there is room for, moving them as the front goes', async () => {
		const { set, wait, flames, played, dispose } = await fireFieldOf()
		const front: number[] = []
		for (let x = 0; x < 64; x += FIRE_SQUARE) front.push(...squareAt(x, 0), ...squareAt(x, 32))
		set(front, BURNING)
		wait(0.1)
		expect(flames()).toHaveLength(32)
		const first = played.length
		const near: number[] = []
		for (let x = 0; x < 64; x += FIRE_SQUARE) near.push(...squareAt(x, 32))
		set(near, BURNT)
		const far: number[] = []
		for (let x = 0; x < 64; x += FIRE_SQUARE) far.push(...squareAt(x, 8))
		set(far, BURNING)
		wait(0.3)
		expect(played.length).toBe(first)
		expect(flames()).toHaveLength(32)
		expect(flames().every((each) => each.at.z < 16)).toBe(true)
		expect(flames().filter((each) => each.moved > 0).length).toBeGreaterThan(0)
		set([...front.filter((cell) => cell < 32 * 64), ...far], BURNT)
		wait(0.3)
		expect(flames()).toHaveLength(0)
		dispose()
	})

	it('picks the nearest where there is less room (a lower quality of effects)', async () => {
		const { set, wait, flames, dispose } = await fireFieldOf({ amount: 0.25 })
		const all: number[] = []
		for (let z = 0; z < 64; z += FIRE_SQUARE) for (let x = 0; x < 64; x += FIRE_SQUARE) all.push(...squareAt(x, z))
		set(all, BURNING)
		wait(0.1)
		expect(flames()).toHaveLength(8)
		const far = (each: { at: { x: number; z: number } }) => Math.hypot(each.at.x - 32, each.at.z - 32)
		expect(Math.max(...flames().map(far))).toBeLessThan(8)
		dispose()
	})

	it('plays nothing, lights nothing and is silent for a fire the player does not see, or out of view', async () => {
		const fogged = await fireFieldOf({ sees: () => false })
		fogged.set([...squareAt(32, 32), ...squareAt(36, 32)], BURNING)
		fogged.wait(0.5)
		expect(fogged.played).toHaveLength(0)
		expect(fogged.lit()).toBe(0)
		expect(fogged.sounds).toHaveLength(0)
		expect(Math.max(0, ...fogged.loudness)).toBe(0)
		// (the shader still chars what the player last saw burning)
		expect(fogged.part.state.get(32 * 64 + 32, FOLIAGE_STATE_CHANNEL.spare)).toBeGreaterThan(0)
		fogged.dispose()
		// behind the camera, which looks north from the south edge: the renderer's view of its last frame
		const away = await fireFieldOf()
		Object.assign(away.renderer.camera, { position: [32, 10, 2], target: [32, 0, 64] })
		away.renderer.frame()
		away.set(squareAt(0, 0), BURNING)
		away.wait(0.5)
		expect(away.flames()).toHaveLength(0)
		away.set(squareAt(32, 40), BURNING)
		away.wait(0.5)
		expect(away.flames()).toHaveLength(1)
		away.dispose()
	})

	it('lights a few lights along the front, made ahead as the layer is, none at low quality', async () => {
		const high = await fireFieldOf()
		// made ahead, unlit
		expect(high.lamps).toHaveLength(FIRE_LIGHTS)
		expect(high.lit()).toBe(0)
		const all: number[] = []
		for (let z = 16; z < 48; z += FIRE_SQUARE) for (let x = 0; x < 64; x += FIRE_SQUARE) all.push(...squareAt(x, z))
		high.set(all, BURNING)
		high.wait(0.1)
		expect(high.lit()).toBe(FIRE_LIGHTS)
		expect(high.lamps).toHaveLength(FIRE_LIGHTS)
		high.set(all, BURNT)
		high.set(squareAt(4, 4), BURNING)
		high.wait(0.3)
		expect(high.lamps).toHaveLength(FIRE_LIGHTS)
		expect(high.lit()).toBe(1)
		high.dispose()
		const low = await fireFieldOf({ quality: 'low' })
		low.set(all, BURNING)
		low.wait(0.3)
		expect(low.lit()).toBe(0)
		low.dispose()
	})

	it('crackles louder the more burns near, and a catch is heard where the player looks', async () => {
		const { set, wait, sounds, loudness, dispose } = await fireFieldOf()
		wait(0.05)
		set(squareAt(32, 32), BURNING)
		wait(0.3)
		expect(sounds).toEqual([{ name: 'foliage-catch', at: { x: 32.5, z: 32.5 } }])
		const some = loudness.at(-1)!
		expect(some).toBeGreaterThan(0)
		const more: number[] = []
		for (let z = 24; z < 40; z += FIRE_SQUARE) for (let x = 24; x < 40; x += FIRE_SQUARE) more.push(...squareAt(x, z))
		set(more, BURNING, true)
		wait(0.3)
		expect(loudness.at(-1)!).toBeGreaterThan(some)
		expect(sounds).toHaveLength(1)
		dispose()
	})

	it('is each style’s: none of a style that says false, its own effects, smoke for one that smokes', async () => {
		const two = squareAt(8, 8)
		const three: number[] = []
		for (let z = 24; z < 36; z += FIRE_SQUARE) for (let x = 24; x < 36; x += FIRE_SQUARE) three.push(...squareAt(x, z))
		const { part, terrain, state, set, wait, alive, flames, dispose } = await fireFieldOf({
			look: { fire: { smoke: 'smoke' }, styles: { 2: { fire: false }, 3: { fire: { flames: 'burning-ground', smoky: 2 } } } }
		})
		for (const cell of two) terrain.cells.bush[cell] = 2
		for (const cell of three) terrain.cells.bush[cell] = 3
		part.lay()
		set([...two, ...three], BURNING)
		wait(0.3)
		expect(state[two[0]]).toBe(BURNING)
		expect(flames()).toHaveLength(0)
		const played = alive()
		expect(played.filter((each) => each.effect === PRESET_FX['burning-ground'])).toHaveLength(9)
		const smoke = played.filter((each) => each.effect === PRESET_FX.smoke)
		expect(smoke).toHaveLength(1)
		expect(smoke[0].params.rate).toBeGreaterThan(10)
		dispose()
	})
})

describe('foliageRuin.test.ts: a step of growing', () => {
	it('says a time to within a few hundredths, its clock’s step a power of two that 256 of are at least twice it', () => {
		for (const seconds of [0.3, 0.7, 1, 2, 3.3, 8, 20, 60, 90, 600, 3600, 15000]) {
			const step = growStep(seconds)
			expect(step).toBeGreaterThanOrEqual(1)
			expect(step).toBeLessThanOrEqual(255)
			expect(Math.abs(growOver(step) / seconds - 1)).toBeLessThan(0.025)
			const unit = growUnit(step)
			expect(Number.isInteger(Math.log2(unit))).toBe(true)
			expect(256 * unit).toBeGreaterThanOrEqual(2 * growOver(step))
			expect(growOver(step) / unit).toBeGreaterThan(64)
			expect(32768 % (256 * unit)).toBe(0)
		}
	})
})

describe('foliageRuin.test.ts: grass growing back on the screen', () => {
	const still = (size = 32): CellLayerFrame => ({ ...frameOf(size), dt: 0 })

	it('grows from nothing to whole over the time the rules said, and is marked grown once it is up', async () => {
		const { part, state, wait, dispose } = await fieldOf()
		wait(3.3)
		state[40] = GROWING
		state[41] = CUT
		part.layState([40, 41], 8)
		expect(part.state.get(40, FOLIAGE_STATE_CHANNEL.state)).toBe(GROWING)
		expect(part.state.get(40, FOLIAGE_STATE_CHANNEL.spare)).toBe(growStep(8))
		expect(part.state.get(41, FOLIAGE_STATE_CHANNEL.spare)).toBe(0)
		part.frame(still())
		expect(doneOf(part, 40)).toBeLessThan(0.02)
		wait(2)
		expect(doneOf(part, 40)).toBeCloseTo(0.25, 1)
		wait(4)
		expect(doneOf(part, 40)).toBeCloseTo(0.75, 1)
		wait(1.85)
		expect(doneOf(part, 40)).toBeGreaterThan(0.95)
		wait(0.3)
		expect(part.state.get(40, FOLIAGE_STATE_CHANNEL.spare)).toBe(0)
		wait(30)
		expect(doneOf(part, 40)).toBe(1)
		dispose()
	})

	it('is half grown where it was first seen growing, or as the part is made', async () => {
		const { part, state, wait, dispose } = await fieldOf()
		wait(1)
		state[100] = GROWING
		part.layState([100])
		part.frame(still())
		expect(doneOf(part, 100)).toBeCloseTo(0.5, 1)
		state[200] = GROWING
		part.layState()
		expect(part.state.get(200, FOLIAGE_STATE_CHANNEL.spare)).toBeGreaterThan(0)
		wait(10)
		expect(part.state.get(100, FOLIAGE_STATE_CHANNEL.spare)).toBe(0)
		expect(part.state.get(200, FOLIAGE_STATE_CHANNEL.spare)).toBe(0)
		dispose()
	})

	it('told growing again is stamped again, and an earlier time up does not mark it grown', async () => {
		const { part, state, wait, dispose } = await fieldOf()
		state[7] = GROWING
		part.layState([7], 2)
		wait(1)
		state[7] = CUT
		part.layState([7])
		state[7] = GROWING
		part.layState([7], 6)
		wait(1.5)
		expect(part.state.get(7, FOLIAGE_STATE_CHANNEL.spare)).toBe(growStep(6))
		expect(doneOf(part, 7)).toBeCloseTo(0.25, 1)
		wait(5)
		expect(part.state.get(7, FOLIAGE_STATE_CHANNEL.spare)).toBe(0)
		dispose()
	})
})

describe('foliageRuin.test.ts: the look of ruined grass', () => {
	it('is each style’s, in the style table (the layer’s under the style’s)', async () => {
		const { part, terrain, wait, dispose } = await fieldOf({
			ruined: { stubble: 0.3, crushed: [0.6, 0.5, 0.1], burnt: [0.1, 0.1, 0.1] },
			styles: { 2: { ruined: { stubble: 0.5, burnt: [0.2, 0, 0] } } }
		})
		wait(0.1)
		const table = part.styleTable
		const row = FOLIAGE_STYLE_ROW.ruin
		const read = (style: number, r: number) => [0, 1, 2, 3].map((channel) => table.get(style, r, channel))
		expect(read(1, row)).toEqual([153, 128, 26, 77])
		expect(read(1, row + 1)).toEqual([26, 26, 26, 255])
		terrain.cells.bush![0] = 2
		part.lay([0])
		expect(read(2, row)).toEqual([153, 128, 26, 128])
		expect(read(2, row + 1)).toEqual([51, 0, 0, 255])
		writeRuinRows(table, 3, undefined)
		expect(read(3, row)[3]).toBe(38)
		dispose()
	})

	it('hands the shader its clock', async () => {
		const { part, wait, dispose } = await fieldOf()
		wait(0.1)
		expect(part.frameState.ruin[0]).toBeCloseTo(0.1, 1)
		dispose()
	})
})

describe('foliageRuin.test.ts: the look of ruined grass as data', () => {
	it('is read and checked (`readMapBushes`, the lite layers’ reader too), for the layer and for a style', () => {
		const ruined = { stubble: 0.2, crushed: [0.5, 0.4, 0.2], burnt: [0.05, 0.05, 0.05], paint: { cut: 'stripes', burnt: false } }
		expect(readMapBushes({ ruined, styles: { 2: { ruined: { stubble: 0.4 } } } }, 'grass')).toEqual({ ruined, styles: { 2: { ruined: { stubble: 0.4 } } } })
		expect(() => readMapBushes({ ruined: { stubble: 2 } }, 'grass')).toThrow(/grass\.ruined\.stubble is a number from 0 to 1/)
		expect(() => readMapBushes({ ruined: { ash: 1 } }, 'grass')).toThrow(/grass\.ruined\.ash: not a field of it/)
		expect(() => readMapBushes({ ruined: false }, 'grass')).toThrow(/grass\.ruined is \{ stubble, crushed, burnt, paint \}/)
	})
})

describe('foliageRuin.test.ts: the ground under ruined grass', () => {
	it('is painted as the look says, ash under the burnt where it says nothing, each made as a cell of it comes', () => {
		const SIZE = 32
		const state = new Uint8Array(SIZE * SIZE)
		const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)), undefined, { cells: { [foliageStateLayer('bush')]: state } })
		const laid: { color?: unknown; picture?: unknown; removed: boolean }[] = []
		const context = {
			layer: 'bush',
			renderer: createTestRenderer(),
			terrain,
			cells: () => undefined,
			asset: (path: string) => path,
			groundPaintEvery: 0,
			ground: {
				resolution: 1,
				add: (paint: { color?: unknown; picture?: unknown }) => {
					const entry = { color: paint.color, picture: paint.picture, removed: false }
					laid.push(entry)
					return { change: () => undefined, wrote: () => undefined, remove: () => (entry.removed = true) }
				}
			}
		} as unknown as CellLayerContext
		const frame: CellLayerFrame = { dt: 1 / 30, focus: { x: 0, z: 0 }, wind: { blowing: false, strength: 0, x: 0, z: 0 }, walkers: () => [] }
		const paints = new RuinPaints(context, () => terrain.cells[foliageStateLayer('bush')])
		paints.look(undefined)
		paints.lay()
		expect(paints.laid).toBe(0)
		state[5] = CUT
		paints.lay([5])
		expect(paints.laid).toBe(0)
		state[6] = BURNT
		paints.lay([6])
		paints.frame(frame)
		expect(paints.laid).toBe(1)
		expect(laid).toEqual([{ color: [0.17, 0.155, 0.14], picture: undefined, removed: false }])
		paints.look({ cut: 'mown', burnt: false })
		paints.frame(frame)
		expect(paints.laid).toBe(1)
		expect(laid[0].removed).toBe(true)
		expect(laid[1].picture).toBeDefined()
		paints.dispose()
	})
})

describe('foliageWalked.test.ts: walked grass', () => {
	const SIZE = 96
	const cellOf = (x: number, z: number) => Math.floor(z) * SIZE + Math.floor(x)
	const screen = (look: FoliageLook, cells?: Uint8Array) => fieldOf(look, { size: SIZE, cells })

	it('is parted by every one of 200 walkers, not twelve: the springs for the nearest, the texture for all', async () => {
		const { part, walkers, wait } = await screen({ walked: { flatten: 0.6 } })
		const walk = part.walk!
		for (let i = 0; i < 200; i++) walkers.push({ id: i + 1, x: 4.5 + (i % 20) * 4.4, z: 4.5 + Math.floor(i / 20) * 8.6, moving: true, own: true })
		wait(0.1)
		let sprung = 0
		let pushed = 0
		for (const walker of walkers) {
			const c = cellOf(walker.x, walker.z)
			expect(walk.laidAt(c)).toBeGreaterThan(100)
			if (part.shake.holds(walker.id)) sprung++
			else if (walk.pushedAt(c) > 0) pushed++
		}
		expect(sprung).toBe(12)
		expect(sprung + pushed).toBe(200)
	})

	it('leaves a trail that stays and stands up again over `recover`, and lets go of what stood up', async () => {
		const { part, walkers, wait } = await screen({ walked: { flatten: 1, recover: 4 } })
		const walk = part.walk!
		const walker: CellWalker = { id: 1, x: 10.5, z: 40.5, moving: true, own: true }
		walkers.push(walker)
		for (let f = 0; f < 60; f++) {
			walker.x = 10.5 + f / 6
			wait(1 / 60)
		}
		walkers.length = 0
		const behind = cellOf(12.5, 40.5)
		const laid = walk.laidAt(behind)
		expect(laid).toBeGreaterThan(150)
		wait(2)
		expect(walk.laidAt(behind)).toBeLessThan(laid * 0.75)
		expect(walk.laidAt(behind)).toBeGreaterThan(laid * 0.2)
		wait(2.5)
		expect(walk.laidAt(behind)).toBe(0)
		wait(1)
		expect(walk.written).toBe(0)
		expect(walk.data[behind * 8 + 4]).toBe(0)
	})

	it('stays down for `recover: 0`, until laid otherwise', async () => {
		const { part, walkers, wait } = await screen({ walked: { flatten: 0.8, recover: 0 } })
		walkers.push({ id: 1, x: 20.5, z: 20.5, moving: true, own: true })
		wait(0.2)
		walkers.length = 0
		wait(30)
		const c = cellOf(20.5, 20.5)
		expect(part.walk!.laidAt(c)).toBe(Math.round(0.8 * 255))
		// (the screen's handle's `flatten` is the part's)
		part.flatten([c], 0)
		expect(part.walk!.laidAt(c)).toBe(0)
	})

	it('stands up at once where it leaves no trail (`trail: false`), and lays down by each style its own', async () => {
		const cells = new Uint8Array(SIZE * SIZE).fill(1)
		for (let z = 0; z < SIZE; z++) for (let x = 48; x < SIZE; x++) cells[z * SIZE + x] = 2
		const { part, walkers, wait } = await screen(
			{ walked: { flatten: 1, recover: 30, trail: false, settle: 0.5 }, styles: { 2: { walked: { flatten: 0.4, trail: true } } } },
			cells
		)
		const walk = part.walk!
		walkers.push({ id: 1, x: 20.5, z: 20.5, moving: true, own: true }, { id: 2, x: 70.5, z: 20.5, moving: true, own: true })
		wait(0.2)
		walkers.length = 0
		expect(walk.laidAt(cellOf(20.5, 20.5))).toBe(255)
		expect(walk.laidAt(cellOf(70.5, 20.5))).toBeCloseTo(0.4 * 255, -1)
		wait(1)
		expect(walk.laidAt(cellOf(20.5, 20.5))).toBe(0)
		expect(walk.laidAt(cellOf(70.5, 20.5))).toBeGreaterThan(90)
	})

	it('is moved by those `who` says, and bushes drawn as models are never laid down', async () => {
		const cells = new Uint8Array(SIZE * SIZE).fill(1)
		cells[cellOf(60.5, 60.5)] = 3
		const { part, walkers, wait } = await screen(
			{ walked: { flatten: 1, who: 'friends' }, styles: { 3: { models: [{ src: 'forest/bush_common.glb' }] } } },
			cells
		)
		const walk = part.walk!
		walkers.push({ id: 1, x: 20.5, z: 20.5, moving: true, own: true }, { id: 2, x: 40.5, z: 20.5, moving: true, own: false })
		walkers.push({ id: 3, x: 60.5, z: 60.5, moving: true, own: true })
		wait(0.2)
		expect(walk.laidAt(cellOf(20.5, 20.5))).toBeGreaterThan(0)
		expect(walk.laidAt(cellOf(40.5, 20.5))).toBe(0)
		expect(walk.pushedAt(cellOf(40.5, 20.5))).toBe(0)
		expect(walk.laidAt(cellOf(60.5, 60.5))).toBe(0)
	})

	it('reaches by the size of each with `radius: size`, the springs too', async () => {
		const { part, walkers, wait } = await screen({ walked: { radius: 'size' } })
		const walk = part.walk!
		walkers.push({ id: 1, x: 20.5, z: 20.5, moving: true, own: true, radius: 1.3 })
		for (let i = 0; i < 12; i++) walkers.push({ id: 10 + i, x: 40.5 + i * 3, z: 40.5, moving: true, own: true })
		walkers.push({ id: 2, x: 20.5, z: 80.5, moving: true, own: true, radius: 0.3 })
		wait(0.1)
		if (!part.shake.holds(1)) expect(walk.pushedAt(cellOf(22.6, 20.5))).toBeGreaterThan(0)
		expect(walk.pushedAt(cellOf(22.6, 80.5))).toBe(0)
		expect(walk.pushedAt(cellOf(20.5, 80.5)) || +part.shake.holds(2)).toBeGreaterThan(0)
	})

	it('sends up only the part that changed: the bands of rows, as far across as they changed', async () => {
		const { part, renderer, walkers, wait } = await screen({ walked: { flatten: 1 } })
		wait(0.05)
		const texture = renderer.recorded.textures.find((each) => each.options.label === 'foliage-bush-walked')!
		const before = texture.writes.length
		walkers.push({ id: 1, x: 30.5, z: 40.5, moving: true, own: true }, { id: 2, x: 34.5, z: 42.5, moving: true, own: true })
		wait(1 / 60)
		const sent = texture.writes.slice(before)
		expect(sent.length).toBe(1)
		const region = sent[0].region!
		// the eight rows of the band 40 to 47, the texels of cells about the two
		expect(region.y).toBe(40)
		expect(region.height).toBe(8)
		expect(region.x).toBeGreaterThanOrEqual(2 * 27)
		expect(region.x! + region.width!).toBeLessThanOrEqual(2 * 39)
		expect(sent[0].length).toBe(region.width! * region.height! * 4)
		// a frame with nothing new written sends nothing
		walkers.length = 0
		const after = texture.writes.length
		wait(1 / 60)
		expect(texture.writes.length).toBe(after)
		void part
	})

	it('goes on writing with 200 walkers frame after frame', async () => {
		const { part, walkers, wait } = await screen({ walked: { flatten: 0.6 } })
		for (let i = 0; i < 200; i++) walkers.push({ id: i + 1, x: 10 + (i % 20) * 3, z: 10 + Math.floor(i / 20) * 3, moving: true, own: true })
		for (let f = 0; f < 600; f++) {
			for (const walker of walkers) walker.z = 10 + ((walker.z - 10 + 0.05) % 60)
			wait(1 / 60)
		}
		expect(part.walk!.written).toBeGreaterThan(200)
	})

	it('declares every uniform of the grass and the bushes once, as the layer’s block lays them out', () => {
		for (const kind of [FOLIAGE_GRASS, FOLIAGE_MODEL, FOLIAGE_MODEL_PLAIN]) {
			const names = declared(kind.view(''))
			expect(new Set(names).size, names.join()).toBe(names.length)
			expect(names).toEqual([...FOLIAGE_UNIFORMS])
		}
	})

	it('reads `walked` in a map’s look of bushes, and refuses what it is not', () => {
		expect(readMapBushes({ walked: { bend: 1, radius: 'size', flatten: 0.5, recover: 0, trail: false, who: 'friends' } }, 'grass')).toEqual({
			walked: { bend: 1, radius: 'size', flatten: 0.5, recover: 0, trail: false, who: 'friends' }
		})
		expect(() => readMapBushes({ walked: { flatten: 2 } }, 'grass')).toThrow(/flatten/)
		expect(() => readMapBushes({ walked: { who: 'enemies' } }, 'grass')).toThrow(/who/)
		expect(recoverCode(0)).toBe(0)
		expect(recoverCode(8)).toBe(45)
	})
})

describe('foliageWalked.test.ts: walked grass, two screens', () => {
	it('is moved by a hidden unit on no screen of a player who does not see it', async () => {
		const SIZE = 96
		const grass = defineCellLayer({ id: 'grass', name: 'Grass', values: [{ value: 1, name: 'Tall', foliage: { conceals: true } }] })
		const game = fixtureGame()
		const rules: Rules = { ...game, cellLayers: [grass], packs: [...(game.packs ?? []), foliagePack({ layer: 'grass', fire: false })] }
		const cells = new Uint8Array(SIZE * SIZE)
		for (let z = 40; z < 56; z++) for (let x = 40; x < 56; x++) cells[z * SIZE + x] = 1
		const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)), undefined, { cells: { grass: cells } })
		const world = await createWorld({
			terrain,
			rules,
			seed: 1,
			players: [
				{ id: PLAYER, name: 'One', team: 1, color: [0, 0, 1] },
				{ id: ENEMY, name: 'Two', team: 2, color: [1, 0, 0] }
			]
		})
		const hidden = world.spawn('soldier', ENEMY, { x: 48, z: 48 })
		world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		run(world, 0.2)
		const screens = await Promise.all(
			[PLAYER, ENEMY].map(async (player) => {
				const session = new LocalSession(world, player)
				const state = new GameState(session.registry, session.playerId, session.team)
				const look = await fieldOf({ walked: { flatten: 1, who: 'all' } }, { size: SIZE, cells: new Uint8Array(world.terrain.cells.grass!) })
				const walked = new Map<number, Vec2>()
				const into: CellWalker[] = []
				const told = frameOf(SIZE, () => cellWalkers(state, 1, into, walked, { x: 0, z: 0 }))
				return { session, state, look, told }
			})
		)
		const tell = () => {
			for (const { session, state } of screens) for (const snapshot of session.update(1 / world.tickRate) as Snapshot[]) state.apply(snapshot)
		}
		world.issue({ type: 'order', player: ENEMY, entities: [hidden.id], order: { type: 'move', point: { x: 52, z: 48 } } })
		for (let i = 0; i < 30; i++) {
			world.step()
			tell()
			for (const { look, told } of screens) for (let f = 0; f < Math.round(60 / world.tickRate); f++) look.part.frame(told)
		}
		const [mine, theirs] = screens
		expect(mine!.state.get(hidden.id)).toBeUndefined()
		expect(theirs!.state.get(hidden.id)).toBeDefined()
		const near = (part: FoliageView) => {
			let written = 0
			for (let z = 40; z < 56; z++) for (let x = 40; x < 56; x++) if (part.walk!.laidAt(z * SIZE + x) || part.walk!.pushedAt(z * SIZE + x)) written++
			return written
		}
		expect(near(theirs!.look.part)).toBeGreaterThan(0)
		expect(near(mine!.look.part)).toBe(0)
		expect(mine!.look.part.walk!.written).toBe(0)
	})
})

/** A bush model of one quad, a unit tall: what the scenery's models would load (as `liteShadowCasters` makes one) */
function bushModel(renderer: TestRenderer) {
	const geometry = renderer.geometry({
		positions: new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, -0.5, -0.5, 1, -0.5]),
		normals: new Float32Array(12),
		colours: new Float32Array(12),
		indices: new Uint32Array([0, 1, 2, 0, 2, 3])
	} as never)
	const leaf = { key: 'leaf', plain: true, cutout: false, twoSided: true, colour: [0.3, 0.6, 0.2, 1] as const, material: () => renderer.material({}) }
	return {
		src: 'a.glb',
		pieces: [{ look: leaf, geometry, positions: new Float32Array(0), normals: new Float32Array(0), indices: new Uint32Array(0) }],
		min: [-0.5, 0, -0.5],
		max: [0.5, 1, 0.5],
		size: [1, 1, 1],
		triangles: 2,
		byName: new Map(),
		sways: new Map()
	}
}

/** A layer with bushes over the test renderer, every model the quad */
async function bushesOf(look: FoliageLook, cells: Uint8Array, size = 96) {
	const renderer = createTestRenderer({ map: { width: size, depth: size } })
	const model = bushModel(renderer)
	const made = await fieldOf(look, { size, cells, renderer, more: { models: { load: async () => model } as never } })
	await (made.part.models as unknown as { ready: Promise<void> } | undefined)?.ready
	made.part.frame(made.told)
	const bushes = () => renderer.live((batch) => batch.material.kind.name.startsWith('foliage model'))
	const grass = () => renderer.live((batch) => batch.material.kind.name === FOLIAGE_GRASS.name)
	return { ...made, bushes, grass }
}

const BUSHES: FoliageLook = { models: [{ src: 'a.glb' }, { src: 'b.glb', weight: 0.5 }], density: 0.7, height: 1.6 }

describe('bushModels.test.ts: what a look draws', () => {
	it('is grass, models or both, by the layer and its styles', () => {
		expect(foliageDraws(foliageLookParts({}))).toEqual({ grass: true, models: false })
		expect(foliageDraws(foliageLookParts(BUSHES))).toEqual({ grass: false, models: true })
		expect(foliageDraws(foliageLookParts({ draw: 'grass', models: [{ src: 'a.glb' }] }))).toEqual({ grass: true, models: false })
		expect(foliageDraws(foliageLookParts({ styles: { 3: { draw: 'models', models: [{ src: 'a.glb' }] } } }))).toEqual({ grass: true, models: true })
		expect(foliageDraws(foliageLookParts({ ...BUSHES, styles: { 2: { draw: 'grass' }, 3: false } }))).toEqual({ grass: true, models: true })
		expect(foliageDraws(foliageLookParts({ draw: 'models' }))).toEqual({ grass: false, models: false })
	})

	it('draws grass and bushes side by side on one layer, each value as its style says', async () => {
		const SIZE = 96
		const cells = new Uint8Array(SIZE * SIZE)
		for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) cells[z * SIZE + x] = x < SIZE / 2 ? 1 : 2
		const look: FoliageLook = { density: 3, styles: { 2: { draw: 'models', models: [{ src: 'a.glb' }], density: 1 } } }
		const { part, bushes, grass, dispose } = await bushesOf(look, cells)
		expect(part.models).toBeDefined()
		expect(part.chunks).toBeDefined()
		let copies = 0
		for (const batch of bushes()) {
			copies += batch.count
			for (let i = 0; i < batch.count; i++) expect(batch.matrices[i * 16 + 12]).toBeGreaterThanOrEqual(SIZE / 2)
		}
		expect(copies).toBe((SIZE * SIZE) / 2)
		let tufts = 0
		for (const batch of grass()) {
			tufts += batch.count
			for (let i = 0; i < batch.count; i++) expect(batch.matrices[i * 16 + 12]).toBeLessThan(SIZE / 2)
		}
		expect(tufts).toBe((SIZE * SIZE * 3) / 2)
		expect(part.drawn).toBe(tufts + copies)
		dispose()
	})

	it('shakes the bushes of a style beside the grass by the springs, a disturb and a rustle, and never lays them down (GR11)', async () => {
		const SIZE = 96
		const cells = new Uint8Array(SIZE * SIZE)
		for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) cells[z * SIZE + x] = x < SIZE / 2 ? 1 : 2
		const look: FoliageLook = { density: 3, walked: { flatten: 1 }, styles: { 2: { draw: 'models', models: [{ src: 'a.glb' }], density: 1 } } }
		const { part, walkers, wait, dispose } = await bushesOf(look, cells)
		expect((part.models as unknown as { frameState: unknown }).frameState).toBe(part.frameState)
		expect(part.frameState.shake).toBe(part.shake)
		const inBush = { id: 1, x: SIZE * 0.75 + 0.5, z: SIZE / 2 + 0.5, moving: true, own: true }
		const inGrass = { id: 2, x: SIZE * 0.25 + 0.5, z: SIZE / 2 + 0.5, moving: true, own: true }
		walkers.push(inBush, inGrass)
		wait(6 / 60)
		expect(part.shake.holds(inBush.id)).toBe(true)
		const at = (walker: { x: number; z: number }) => Math.floor(walker.z) * SIZE + Math.floor(walker.x)
		expect(part.walk!.laidAt(at(inGrass))).toBeGreaterThan(200)
		expect(part.walk!.laidAt(at(inBush))).toBe(0)
		walkers.length = 0
		wait(4)
		expect(part.shake.active).toBe(0)
		part.disturb(SIZE * 0.75, SIZE / 4, 1.5)
		expect(part.shake.active).toBe(1)
		wait(1 / 60)
		expect(part.shake.places[2]).toBeGreaterThan(0)
		dispose()
	})
})

describe('bushModels.test.ts: the bushes by chunks', () => {
	it('leans towards a way on the ground', () => {
		for (const [dx, dz] of [
			[1, 0],
			[0, 1],
			[-0.6, 0.8]
		] as const) {
			const q = leanToward(dx, dz, 0.4, Quat.Identity())
			// up, turned by the rotation
			const up = [2 * (q.x * q.y - q.w * q.z), 1 - 2 * (q.x * q.x + q.z * q.z), 2 * (q.y * q.z + q.w * q.x)]
			expect(up[0] * dx + up[2] * dz).toBeCloseTo(Math.sin(0.4), 5)
			expect(up[1]).toBeCloseTo(Math.cos(0.4), 5)
		}
	})

	it('noise is smooth and of 0 to 1', () => {
		let last = bushNoise(0, 0, 8, 1)
		for (let x = 0.1; x < 20; x += 0.1) {
			const n = bushNoise(x, 3, 8, 1)
			expect(n).toBeGreaterThanOrEqual(0)
			expect(n).toBeLessThanOrEqual(1)
			expect(Math.abs(n - last)).toBeLessThan(0.1)
			last = n
		}
	})
})

describe('bushModels.test.ts: the shadows and the state of the cells', () => {
	it('casts no shadow as before, and every bush with `shadow: true`', async () => {
		const SIZE = 32
		for (const [shadow, casts] of [
			[undefined, false],
			[false, false],
			[true, true]
		] as const) {
			const { bushes, dispose } = await bushesOf({ models: [{ src: 'a.glb' }], density: 1, shadow }, new Uint8Array(SIZE * SIZE).fill(1), SIZE)
			expect(bushes().length).toBeGreaterThan(0)
			expect(bushes().every((batch) => !!batch.options.castsShadows === casts)).toBe(true)
			dispose()
		}
	})

	it("hands the bushes the layer's state and their ruin's clock", async () => {
		const { part, dispose } = await bushesOf(BUSHES, new Uint8Array(32 * 32).fill(1), 32)
		expect(part.frameState.modelRuin[0]).toBeCloseTo(0.15)
		expect(part.state).toBeDefined()
		dispose()
	})
})
