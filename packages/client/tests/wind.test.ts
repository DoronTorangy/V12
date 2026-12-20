/**
 * The wind (W1): one value for everything that moves with it. Its way from degrees around as the sun's, its gusts
 * within bounds, the still map as it always was; the Look panel's Wind as settings.
 * The grass's (GRASS-PLAN GR10): a wind that gets up over seconds (`over`) moves the grass with no step, the waves
 * rolling on as it does; still air sways as it always did; local gusts spread and die down in their slots; each
 * style's wind in the style table's row
 */
import { describe, expect, it } from 'vitest'
import { blendEnvironment } from '#client/client/ease'
import { type WindFrameState, windFrame, writeWindRow } from '#client/client/foliageWind'
import { GUST_SLOTS, SceneWind } from '#client/client/wind'
import { readMapBushes, windDirection } from '@v12-engine/client'
import type { MapEnvironment } from '@v12-engine/engine'

/** A layer's frame of the wind, as `FoliageFrame` keeps it */
const frameState = (): WindFrameState => ({
	wind: new Float32Array([0, 1, 0.8, 0.6]),
	lean: 0,
	sway: 1,
	waves: new Float32Array(4),
	modelWind: new Float32Array(4),
	gusts: new Float32Array(GUST_SLOTS * 8),
	steadied: false
})

describe('the wind', () => {
	it('blows the way its degrees say, clockwise from north as the sun’s', () => {
		const close = (a: { x: number; z: number }, b: { x: number; z: number }) => {
			expect(a.x).toBeCloseTo(b.x)
			expect(a.z).toBeCloseTo(b.z)
		}
		close(windDirection(0), { x: 0, z: -1 })
		close(windDirection(90), { x: 1, z: 0 })
		close(windDirection(180), { x: 0, z: 1 })
		close(windDirection(270), { x: -1, z: 0 })
	})

	it('is still without one, the grass swaying as it always has; with one, its strength comes and goes in gusts, within bounds', () => {
		const wind = new SceneWind()
		expect(wind.now).toEqual({ x: 0.8, z: 0.6, strength: 0, blowing: false })
		wind.set({ around: 90, strength: 0.5, gusts: 1 })
		const seen: number[] = []
		for (let i = 0; i < 600; i++) {
			wind.frame(0.05)
			seen.push(wind.now.strength)
			expect(Math.hypot(wind.now.x, wind.now.z)).toBeCloseTo(1)
			// a gust turns it a little: still towards the east
			expect(wind.now.x).toBeGreaterThan(0.9)
		}
		expect(Math.min(...seen)).toBeGreaterThanOrEqual(0.5 * 0.5)
		expect(Math.max(...seen)).toBeLessThanOrEqual(0.5 * 1.3)
		expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.15)
		// steady: no gusts
		wind.set({ around: 90, strength: 0.5, gusts: 0 })
		wind.frame(1)
		expect(wind.now.strength).toBeCloseTo(0.5)
		expect(wind.now.x).toBeCloseTo(1)
		// a strength of 0 is no wind
		wind.set({ around: 90, strength: 0 })
		expect(wind.now.blowing).toBe(false)
	})

	it('keeps the sway of before in still air: as much, as fast, no lean, no waves', () => {
		const wind = new SceneWind()
		const state = frameState()
		for (let i = 0; i < 10; i++) {
			wind.frame(0.1)
			windFrame(state, wind.now, wind, {}, 0.1, false)
		}
		expect(state.wind[0]).toBeCloseTo(1)
		expect([...state.wind.slice(1)].map((n) => +n.toFixed(4))).toEqual([1, 0.8, 0.6])
		expect(state.lean).toBe(0)
		expect(state.waves[3]).toBe(0)
		// a steady wind: the sway of before, as fast and as far as it is strong, the waves as strong as it is
		wind.set({ around: 90, strength: 0.5, gusts: 0 })
		for (let i = 0; i < 40; i++) {
			wind.frame(0.1)
			windFrame(state, wind.now, wind, {}, 0.1, false)
		}
		expect(state.wind[1]).toBeCloseTo(0.25 + 1.9 * 0.5)
		expect(state.lean).toBeCloseTo(0.45)
		expect(state.wind[2]).toBeCloseTo(1, 2)
		expect(state.waves[3]).toBeCloseTo(0.5)
		expect(state.waves[1]).toBeCloseTo(1, 2)
	})

	it('gets up from still air over the seconds the rules say (`over`) with no step, and the waves roll on faster', () => {
		const wind = new SceneWind()
		const state = frameState()
		const from: MapEnvironment = {}
		const to: MapEnvironment = { wind: { around: 90, strength: 1, gusts: 0 } }
		const dt = 1 / 60
		const seen: { amount: number; strength: number; phase: number; waves: number; x: number; lean: number }[] = []
		// three seconds of easing, as `Environment` eases it (`blendEnvironment` a frame, `SceneWind.set`), and one more
		for (let i = 0; i <= 4 * 60; i++) {
			wind.set(blendEnvironment(from, to, (i * dt) / 3).wind)
			wind.frame(dt)
			windFrame(state, wind.now, wind, {}, dt, false)
			seen.push({ amount: state.wind[1], strength: state.waves[3], phase: state.wind[0], waves: wind.waves[0], x: state.wind[2], lean: state.lean })
		}
		expect(seen[0].amount).toBeCloseTo(1)
		expect(seen[0].strength).toBe(0)
		expect(seen.at(-1)!.amount).toBeCloseTo(2.15)
		expect(seen.at(-1)!.strength).toBeCloseTo(1)
		expect(seen.at(-1)!.lean).toBeCloseTo(0.9)
		for (let i = 1; i < seen.length; i++) {
			const [a, b] = [seen[i - 1], seen[i]]
			// no step: each frame a little more, never a jump
			expect(b.amount).toBeGreaterThanOrEqual(a.amount)
			expect(b.amount - a.amount).toBeLessThan(0.02)
			expect(Math.abs(b.lean - a.lean)).toBeLessThan(0.02)
			expect(b.strength).toBeGreaterThanOrEqual(a.strength - 1e-6)
			expect(b.strength - a.strength).toBeLessThan(0.02)
			// the way it sways turns to the wind's, not at once
			expect(Math.abs(b.x - a.x)).toBeLessThan(0.05)
			// the sway and the waves go on, faster as it gets up
			expect(b.phase).toBeGreaterThan(a.phase)
			expect(b.waves).toBeGreaterThan(a.waves)
		}
		const rate = (at: number) => (seen[at + 30].waves - seen[at].waves) / (30 * dt)
		expect(rate(200)).toBeGreaterThan(rate(5) * 2.5)
		// a storm: the waves roll at 8 cells a second, a wave every 12 cells
		expect(rate(200) * 12).toBeCloseTo(8, 1)
	})

	it('turns the short way round as it eases from one way to another', () => {
		const at = (t: number) => blendEnvironment({ wind: { around: 350, strength: 0.5 } }, { wind: { around: 10, strength: 0.5 } }, t).wind!.around
		expect(at(0.5)).toBeCloseTo(360)
		expect(at(0.25)).toBeCloseTo(355)
		expect(blendEnvironment({ wind: { around: 10, strength: 0.5 } }, { wind: { around: 350, strength: 0.5 } }, 0.5).wind!.around).toBeCloseTo(0)
	})

	it('blows local gusts in their slots: a ring spreading and dying down, a push one way, gone at their end', () => {
		const wind = new SceneWind()
		wind.gust({ x: 10, z: 20 }, { radius: 6, strength: 1.5 })
		expect(wind.gusting).toBe(1)
		const g = wind.gusts
		expect([g[0], g[1]]).toEqual([10, 20])
		expect(g[3]).toBeCloseTo(1.5)
		expect(g[7]).toBe(0)
		const fronts: number[] = []
		const pushes: number[] = []
		for (let i = 0; i < 5; i++) {
			wind.frame(0.1)
			fronts.push(g[2])
			pushes.push(g[3])
		}
		// its front spreads out to its radius, and it dies down
		for (let i = 1; i < 5; i++) {
			expect(fronts[i]).toBeGreaterThan(fronts[i - 1])
			expect(pushes[i]).toBeLessThan(pushes[i - 1])
		}
		expect(fronts[4]).toBeLessThanOrEqual(6)
		// gone after its 0.6 s
		wind.frame(0.11)
		expect(wind.gusting).toBe(0)
		expect([...g.slice(0, 8)]).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
		// a push one way: its way, up at once, its own seconds
		wind.gust({ x: 5, z: 5 }, { radius: 4, strength: 1, around: 90, lasts: 2 })
		wind.frame(0.5)
		expect(g[7]).toBe(1)
		expect(g[4]).toBeCloseTo(1)
		expect(g[5]).toBeCloseTo(0)
		expect(g[2]).toBe(4)
		expect(g[3]).toBeCloseTo(1)
		wind.frame(1.2)
		expect(g[3]).toBeGreaterThan(0)
		expect(g[3]).toBeLessThan(0.5)
		wind.frame(0.31)
		expect(wind.gusting).toBe(0)
		// a few at once: one more takes the place of the one nearest its end
		for (let i = 0; i < GUST_SLOTS; i++) {
			wind.gust({ x: i, z: 0 }, { radius: 2, strength: 1, lasts: 1 + i })
			wind.frame(0.1)
		}
		expect(wind.gusting).toBe(GUST_SLOTS)
		wind.gust({ x: 99, z: 0 }, { radius: 2, strength: 1 })
		expect(wind.gusting).toBe(GUST_SLOTS)
		// the first (0.4 of 1 s gone) was nearest its end
		expect(g[0]).toBe(99)
		// what is no gust is none
		const before = [...g]
		wind.gust({ x: 50, z: 1 }, { radius: 0, strength: 1 })
		wind.gust({ x: 50, z: 1 }, { radius: 2, strength: Number.NaN })
		expect([...g]).toEqual(before)
		// a layer's frame reads the scene's gusts
		const state = frameState()
		windFrame(state, wind.now, wind, {}, 0.016, false)
		expect(state.gusts).toBe(wind.gusts)
	})

	it('says each style’s wind in its row of the style table, as the shader reads it back', () => {
		const bytes = new Map<string, number>()
		const table = { set: (style: number, row: number, channel: number, value: number) => bytes.set(`${style}.${row}.${channel}`, value) }
		/** What the shader makes of a style's row: its bytes in halves */
		const read = (style: number) => {
			const [g, b, a] = [1, 2, 3].map((channel) => bytes.get(`${style}.0.${channel}`)!)
			const high = (byte: number) => Math.floor(byte / 16)
			const low = (byte: number) => byte - high(byte) * 16
			return {
				sway: bytes.get(`${style}.0.0`)! / 32,
				stiffness: +(high(g) / 15).toFixed(3),
				waves: +(low(g) * 0.1).toFixed(3),
				flutter: +(high(b) * 0.1).toFixed(3),
				lean: +(low(b) * 0.1).toFixed(3),
				speed: +(high(a) * 0.2).toFixed(3),
				sheen: +(low(a) * 0.1).toFixed(3)
			}
		}
		writeWindRow(table as never, 1, undefined, 32)
		expect(read(1)).toEqual({ sway: 1, stiffness: 0.4, waves: 1, flutter: 0.3, lean: 1, speed: 1, sheen: 0.3 })
		// a stiff reed and a soft meadow
		writeWindRow(table as never, 2, { sway: 0.5, stiffness: 0.9, waves: 0.2, flutter: 0, lean: 0.3, speed: 1.4, sheen: 0.1 }, 32)
		expect(read(2)).toEqual({ sway: 0.5, stiffness: 0.933, waves: 0.2, flutter: 0, lean: 0.3, speed: 1.4, sheen: 0.1 })
		writeWindRow(table as never, 3, { stiffness: 0, waves: 1.5, flutter: 1, sheen: 1 }, 32)
		expect(read(3)).toMatchObject({ stiffness: 0, waves: 1.5, flutter: 1, sheen: 1 })
		// past what a half byte holds: its most
		writeWindRow(table as never, 4, { waves: 9, speed: 9, sheen: 5 }, 32)
		expect(read(4)).toMatchObject({ waves: 1.5, speed: 3, sheen: 1 })
	})

	it('reads a look’s wind from a map or a game’s file, and refuses what is none of it', () => {
		expect(readMapBushes({ wind: { stiffness: 0.9, waves: 0, sheen: 0.5 } }, 'bush')).toEqual({ wind: { stiffness: 0.9, waves: 0, sheen: 0.5 } })
		expect(() => readMapBushes({ wind: { gale: 1 } }, 'bush')).toThrow(/not a field of the wind/)
		expect(() => readMapBushes({ wind: { stiffness: 2 } }, 'bush')).toThrow(/0 to 1/)
		expect(() => readMapBushes({ wind: 1 }, 'bush')).toThrow(/how it moves/)
	})

	it('hands a model its look’s wind, and sways it as fast as its look says', () => {
		const wind = new SceneWind()
		const state = frameState()
		windFrame(state, wind.now, wind, { wind: { stiffness: 0.8, waves: 0.5, flutter: 0.1, lean: 0.2, speed: 2 } }, 1, true)
		expect([...state.modelWind].map((n) => +n.toFixed(3))).toEqual([0.8, 0.5, 0.1, 0.2])
		expect(state.wind[0]).toBeCloseTo(2)
		// the old `sway`
		windFrame(state, wind.now, wind, { sway: 0.4 }, 0, true)
		expect(state.sway).toBe(0.4)
	})
})
