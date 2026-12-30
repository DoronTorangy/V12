/**
 * Time and the world's look in a cinematic (cinematic plan B6), on a stage of plain data: slow motion asked of the
 * stage (its game's speed where it runs in the page, the animations' everywhere: the stage's to tell apart) and put back
 * after its seconds or at the end; the time lane's clip; the hour drawn eased the short way round and the world's
 * back after; the env lane's hour sampled and its look applied as keys are reached; the map's look put back; the HUD's
 * parts kept; units hidden and tinted put back; a prop and an effect taken away when the cinematic is over
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it, vi } from 'vitest'
import { Cut, type FxPlay, readCinematic } from '@v12-engine/client'
import type { MapEnvironment } from '@v12-engine/engine'
import type { Stage } from '#client/client/cinematic'

function staged(local = true) {
	const rates: (number | null)[] = []
	let hour: number | null = null
	const looks: { change: Partial<MapEnvironment>; seconds: number }[] = []
	const restored: number[] = []
	let kept: string[] = []
	const hidden = new Map<number, boolean>()
	const tints = new Map<number, unknown>()
	const props: { removed: boolean; under: number }[] = []
	const effects: { stopped: boolean; overFog?: boolean }[] = []
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: () => ({ x: 4, z: 4 }),
		named: (name: string) => (name === 'gate' ? 5 : undefined),
		playClip: () => false,
		time: { local, rate: (rate: number | null) => void rates.push(rate) },
		env: {
			hour: (h: number | null) => void (hour = h),
			get hourNow() {
				return hour ?? 12
			},
			look: (change: Partial<MapEnvironment>, seconds: number) => void looks.push({ change, seconds }),
			restore: (seconds: number) => void restored.push(seconds)
		},
		hud: { kept: () => kept, keep: (parts: string[]) => void (kept = [...parts]) },
		hide: (id: number, on: boolean) => void hidden.set(id, on),
		tint: (id: number, color: unknown) => void tints.set(id, color),
		prop: async () => {
			const prop = { removed: false, under: 0 }
			props.push(prop)
			return {
				root: { position: { x: 0, y: 0, z: 0, set() {} }, rotation: { y: 0 } },
				play: () => true,
				remove: () => void (prop.removed = true),
				get under() {
					return prop.under
				},
				set under(depth: number) {
					prop.under = depth
				}
			}
		},
		fx: (_name: string, options: FxPlay) => {
			const effect = { stopped: false, overFog: options.overFog }
			effects.push(effect)
			return { stop: () => void (effect.stopped = true), hold: () => {}, length: Infinity, done: new Promise<void>(() => {}) }
		}
	} as unknown as Stage
	const cut = new Cut(stage)
	const frames = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		for (let i = 0; i < 5; i++) await Promise.resolve()
	}
	return { cut, frames, rates, hour: () => hour, looks, restored, kept: () => kept, hidden, tints, props, effects }
}

describe('slow motion', () => {
	it('asks the stage for a rate, and puts it back after its seconds; a freeze; the end puts it back', async () => {
		const { cut, frames, rates } = staged()
		expect(cut.speed.local).toBe(true)
		void cut.speed.slow(0.25, 1.2)
		expect(rates).toEqual([0.25])
		await frames(1)
		expect(rates).toEqual([0.25])
		await frames(0.3)
		expect(rates).toEqual([0.25, null])
		void cut.speed.freeze().catch(() => {})
		cut.skip()
		expect(rates).toEqual([0.25, null, 0, null])
		expect(staged(false).cut.speed.local).toBe(false)
	})

	it('the time lane slows the game for its clip', async () => {
		const { cut, frames, rates } = staged()
		void cut
			.play(readCinematic({ id: 't', lanes: [{ id: 't', kind: 'time', items: [{ at: 0.5, for: 1.2, rate: 0.3 }] }], length: 3 }))
			.catch(() => {})
		await frames(0.6)
		expect(rates).toEqual([0.3])
		await frames(1.3)
		expect(rates).toEqual([0.3, null])
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 't', kind: 'time', items: [{ at: 0, rate: -1 }] }] })).toThrow(/rate/)
	})
})

describe('the world’s look on the screen', () => {
	it('eases the hour drawn the short way round the clock, and gives the world’s back at the end', async () => {
		const { cut, frames, hour } = staged()
		void cut.env.hour(22, 1)
		await frames(0.5)
		expect(hour()).toBeCloseTo(17, 0)
		await frames(0.6)
		expect(hour()).toBeCloseTo(22)
		void cut.env.hour(2, 1).catch(() => {})
		await frames(0.5)
		// from 22 to 2 by midnight, not back through noon
		expect(hour()).toBeCloseTo(0, 0)
		cut.skip()
		expect(hour()).toBeNull()
	})

	it('changes the map’s look and puts it back; the env lane samples its hour and applies its look as keys are reached', async () => {
		const { cut, hour, looks, restored } = staged()
		void cut.env.weather({ kind: 'rain', amount: 0.8 } as never, 0.5).catch(() => {})
		expect(looks[0]).toEqual({ change: { weather: { kind: 'rain', amount: 0.8 } }, seconds: 0.5 })
		cut.skip()
		expect(restored).toEqual([0.5])
		// what a script does once it was skipped (it was loading) changes nothing: nothing would put it back
		cut.env.apply({ seeThrough: { on: false } }, 0)
		cut.env.showHour(3)
		expect(looks).toHaveLength(1)
		expect(hour()).toBeNull()
		const lane = staged()
		void lane.cut
			.play(
				readCinematic({
					id: 'night',
					lanes: [
						{
							id: 'env',
							kind: 'env',
							items: [
								{ at: 0, value: { hour: 12 } },
								{ at: 2, value: { hour: 22, fog: { start: 10, end: 60 }, over: 0.5 } }
							]
						}
					],
					length: 3
				})
			)
			.catch(() => {})
		await lane.frames(1)
		expect(lane.hour()).toBeCloseTo(17, 0)
		expect(lane.looks).toEqual([])
		await lane.frames(1.1)
		expect(lane.hour()).toBeCloseTo(22)
		expect(lane.looks).toEqual([{ change: { fog: { start: 10, end: 60 } }, seconds: 0.5 }])
		// a seek back before it: the map's look again
		lane.cut.seek(1)
		lane.cut.frame(0)
		expect(lane.restored).toEqual([0])
		void hour
	})
})

describe('the HUD, the units, props and effects', () => {
	it('keeps HUD parts, puts the units back, and takes props and effects away at the end', async () => {
		const { cut, kept, hidden, tints, props, effects } = staged()
		cut.hud.show(['minimap', 'objectives'])
		cut.hud.hide(['objectives'])
		expect(kept()).toEqual(['minimap'])
		cut.units.hide('gate')
		cut.units.tint(5, [1, 0, 0])
		const warn = vi.spyOn(cut.log, 'warn').mockImplementation(() => {})
		cut.units.hide('nobody')
		expect(warn).toHaveBeenCalled()
		const prop = await cut.prop('footman', { x: 3, z: 3 }, { clip: 'cheer' })
		expect(prop).toBeDefined()
		prop!.under = 2
		expect(props[0].under).toBe(2)
		cut.fx('fire', { on: 'gate' })
		cut.skip()
		expect(hidden.get(5)).toBe(false)
		expect(tints.get(5)).toBeNull()
		expect(props[0].removed).toBe(true)
		expect(effects[0].stopped).toBe(true)
	})
	it('an effect at a spot shows over the fog of war, as a prop does; one on a unit is seen with it', () => {
		const { cut, effects } = staged()
		cut.fx('fire', { at: { x: 3, z: 3 } })
		cut.fx('fire', { on: 'gate' })
		cut.fx('fire', { at: { x: 3, z: 3 }, overFog: false })
		void cut.play(readCinematic({ id: 'x', length: 1, lanes: [{ id: 'f', kind: 'fx', items: [{ at: 0, fx: 'fire', where: { x: 0, z: 0 } }] }] }))
		cut.frame(1 / 60)
		expect(effects.map(({ overFog }) => overFog)).toEqual([true, false, false, true])
	})
})
