/**
 * The screen (cinematic plan B4): the screen lane's clips sampled into the state the renderer's pass draws (bars in
 * and out, a fade, a vignette, a flash; a knob no clip names left alone), `cut.screen` eased on the cut's clock, the
 * screen put back when a cinematic is over but its fade, the bars' shares for a ratio on a frame, colours read, the
 * layers' transform under a crop
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import {
	barShares,
	betweenScreens,
	type CinematicPose,
	CinematicPlayer,
	Cut,
	DEFAULT_SCREEN,
	EaseRegistry,
	layerTransform,
	plainScreen,
	readCinematic,
	screenAt,
	type ScreenClip,
	screenColor,
	type ScreenState
} from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'
import type { CinematicHost } from '#client/client/cinematics/player'

const eases = new EaseRegistry()
const clip = (at: number, more: Record<string, unknown>): ScreenClip => ({ at, ...more }) as ScreenClip

/** A stage with a screen of plain data */
function staged() {
	let screen: ScreenState = { ...DEFAULT_SCREEN }
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }) as CinematicPose, setPose: () => {}, shake: () => {} },
		screen: {
			get: () => screen,
			set: (state: Partial<ScreenState>) => (screen = { ...screen, ...state }),
			reset: () => (screen = { ...DEFAULT_SCREEN })
		},
		where: () => undefined,
		playClip: () => true,
		say: () => () => {}
	} as Stage
	const cut = new Cut(stage)
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		await Promise.resolve()
	}
	return { cut, stage, run, screen: () => screen }
}

describe('the screen lane', () => {
	it('eases a letterbox in over `in`, holds it and takes it out over `out`', () => {
		const items = [clip(1, { for: 4, letterbox: 2.39, in: 0.5, out: 1, ease: 'linear' })]
		expect(screenAt(items, 0.5, eases)).toEqual({ bars: { kind: 'none', ratio: true, amount: 0 } })
		expect(screenAt(items, 1.25, eases).bars).toEqual({ kind: 'letterbox', ratio: 2.39, amount: 0.5 })
		expect(screenAt(items, 3, eases).bars).toEqual({ kind: 'letterbox', ratio: 2.39, amount: 1 })
		expect(screenAt(items, 4.5, eases).bars!.amount).toBeCloseTo(0.5)
		expect(screenAt(items, 5, eases).bars!.amount).toBe(0)
		// an aspect, and a pillarbox, are bars of their kind
		expect(screenAt([clip(0, { for: 2, aspect: 4 / 3, in: 0 })], 1, eases).bars).toMatchObject({ kind: 'aspect', ratio: 4 / 3, amount: 1 })
		expect(screenAt([clip(0, { for: 2, pillarbox: true, in: 0 })], 1, eases).bars).toMatchObject({ kind: 'pillarbox', ratio: true })
	})

	it('names only the knobs its clips name, and the last clip begun has a knob', () => {
		const items = [
			clip(0, { for: 10, fade: 1, fadeColor: '#fff', in: 2, out: 0 }),
			clip(4, { for: 2, vignette: 0.8, vignetteSoft: 0.3, in: 0, out: 0 }),
			clip(5, { for: 3, fade: 0.5, in: 0, out: 0 }),
			clip(8, { for: 0.5, flash: 'red' })
		]
		const at1 = screenAt(items, 1, eases)
		expect(Object.keys(at1).sort()).toEqual(['fade', 'overlay', 'vignette'])
		// half way in, along the default ease (gently): under half
		expect(at1.fade!.color).toEqual([1, 1, 1])
		expect(at1.fade!.opacity).toBeCloseTo(0.5)
		expect(at1.vignette).toEqual({ amount: 0, softness: 0.5 })
		expect(at1.overlay).toEqual(DEFAULT_SCREEN.overlay)
		expect(screenAt(items, 4.5, eases).vignette).toEqual({ amount: 0.8, softness: 0.3 })
		// the later fade clip takes the knob, black as it names no colour
		expect(screenAt(items, 6, eases).fade).toEqual({ color: [0, 0, 0], opacity: 0.5 })
		// a flash: all red at its start, clearing over its length
		expect(screenAt(items, 8, eases).overlay).toEqual({ color: [1, 0, 0], opacity: 1, blend: 'normal' })
		expect(screenAt(items, 8.25, eases).overlay!.opacity).toBeCloseTo(0.25)
		expect(screenAt(items, 8.6, eases).overlay!.opacity).toBe(0)
	})

	it('crops, stretches, tints, blurs and lays a picture over, each so far in as the clip is', () => {
		const items = [
			clip(0, {
				for: 2,
				crop: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
				stretch: { x: 2, y: 1 },
				tint: 1,
				tintColor: '#0000ff',
				blur: 8,
				overlay: 'textures/frame.png',
				overlayOpacity: 0.5,
				blend: 'multiply',
				in: 1,
				out: 0,
				ease: 'linear'
			})
		]
		const half = screenAt(items, 0.5, eases)
		expect(half.crop).toEqual({ x: 0.125, y: 0.125, w: 0.75, h: 0.75 })
		expect(half.stretch).toEqual({ x: 1.5, y: 1 })
		expect(half.tint).toEqual({ color: [0, 0, 1], amount: 0.5 })
		expect(half.blur).toBe(4)
		expect(half.overlay).toEqual({ color: [1, 1, 1], texture: 'textures/frame.png', opacity: 0.25, blend: 'multiply' })
		// an overlay of a colour has no picture
		expect(screenAt([clip(0, { for: 1, overlay: '#ff0000', in: 0 })], 0.5, eases).overlay).toMatchObject({
			color: [1, 0, 0],
			texture: undefined,
			opacity: 1
		})
	})

	it('reads its clips with their fields checked', () => {
		const read = (item: Record<string, unknown>) =>
			readCinematic({ id: 'screen', lanes: [{ id: 's', kind: 'screen', items: [item] }] }).lanes[0].items[0]
		expect(read({ at: 0, for: 2, letterbox: 2.39, blend: 'screen', crop: { x: 0, y: 0, w: 1, h: 0.5 } })).toMatchObject({
			letterbox: 2.39,
			blend: 'screen',
			crop: { h: 0.5 }
		})
		expect(() => read({ at: 0, letterbox: 0 })).toThrow(/letterbox is a ratio over 0/)
		expect(() => read({ at: 0, blend: 'burn' })).toThrow(/blend is one of/)
		expect(() => read({ at: 0, fade: -1 })).toThrow(/fade is 0 or more/)
		expect(() => read({ at: 0, crop: { x: 0 } })).toThrow(/crop.y is a number/)
		expect(() => read({ at: 0, value: 1 })).toThrow(/is a clip of the screen/)
	})

	it('plays from a def onto the stage, sampled at the cut’s time', async () => {
		const { cut, run, screen } = staged()
		const def = readCinematic({
			id: 'bars',
			lanes: [
				{
					id: 's',
					kind: 'screen',
					items: [
						{ at: 0, for: 2, letterbox: 2.39, in: 0.5, out: 0.5, ease: 'linear' },
						{ at: 1, for: 1, fade: 1, in: 0, out: 0 }
					]
				}
			]
		})
		const done = cut.play(def)
		await run(0.25)
		expect(screen().bars.amount).toBeCloseTo(0.5, 1)
		await run(1)
		expect(screen().bars.amount).toBe(1)
		expect(screen().fade.opacity).toBe(1)
		await run(1)
		await done
		expect(screen().bars.amount).toBe(0)
		expect(screen().fade.opacity).toBe(0)
	})
})

describe('the screen in code', () => {
	it('cut.screen eases on the cut’s clock, and a pause holds it', async () => {
		const { cut, run, screen } = staged()
		const done = cut.screen.letterbox(2.39, 1, { color: 'white', soft: 0.02 })
		await run(0.5)
		expect(screen().bars).toMatchObject({ kind: 'letterbox', ratio: 2.39 })
		expect(screen().bars.amount).toBeCloseTo(0.5)
		expect(screen().barColor).toEqual([1, 1, 1])
		cut.clock.pause()
		await run(0.5)
		expect(screen().bars.amount).toBeCloseTo(0.5)
		cut.clock.resume()
		await run(0.6)
		await done
		expect(screen().bars.amount).toBe(1)
		// a fade, a vignette, a tint, a blur and a flash set their knobs and leave the others
		void cut.screen.fade('#000', 0.5, 0)
		void cut.screen.vignette(0.7, 0.3, 0)
		void cut.screen.tint('#00f', 0.4, 0)
		void cut.screen.blur(6, 0)
		await run(0.1)
		expect(screen()).toMatchObject({
			bars: { amount: 1 },
			fade: { opacity: 0.5 },
			vignette: { amount: 0.7, softness: 0.3 },
			tint: { color: [0, 0, 1], amount: 0.4 },
			blur: 6
		})
		void cut.screen.flash('white', 0.5)
		expect(screen().overlay).toEqual({ color: [1, 1, 1], opacity: 1, blend: 'normal' })
		await run(0.6)
		expect(screen().overlay.opacity).toBe(0)
		void cut.screen.overlay('textures/frame.png', { opacity: 0.5, blend: 'multiply', seconds: 0 })
		await run(0.1)
		expect(screen().overlay).toEqual({ color: [1, 1, 1], texture: 'textures/frame.png', opacity: 0.5, blend: 'multiply' })
		void cut.screen.crop({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, 0)
		void cut.screen.aspect(4 / 3, 0)
		await run(0.1)
		expect(screen().crop).toEqual({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 })
		expect(screen().bars).toMatchObject({ kind: 'aspect', ratio: 4 / 3, amount: 1 })
		void cut.screen.reset(0)
		await run(0.1)
		expect(plainScreen(screen())).toBe(true)
		// cut.fade is the screen's fade, to its colour
		void cut.fade(1, 0)
		await run(0.1)
		expect(screen().fade).toEqual({ color: [0, 0, 0], opacity: 1 })
	})

	it('is put back when the cinematic is over, but its fade', async () => {
		const { cut: _cut, stage } = staged()
		let screen = stage.screen!
		const host: CinematicHost = {
			stage,
			log: { info() {}, warn() {}, error() {}, debug() {} } as never,
			entry: () => undefined,
			hold: () => () => {},
			lockInput: () => () => {},
			hideHud: () => () => {},
			frame: () => {},
			camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, easeTo: () => {} },
			held: () => false,
			preload: async () => {}
		}
		const player = new CinematicPlayer(host)
		const playing = player.play(async (cut) => {
			await cut.screen.letterbox(2.39, 0)
			await cut.screen.vignette(0.5, 0.5, 0)
			await cut.fade(1, 0)
		})
		for (let i = 0; i < 10; i++) {
			player.frame(1 / 60)
			await Promise.resolve()
		}
		await playing.done
		screen = stage.screen!
		expect(screen.get().bars.amount).toBe(0)
		expect(screen.get().vignette.amount).toBe(0)
		expect(screen.get().fade.opacity).toBe(1)
	})
})

describe('the screen’s arithmetic', () => {
	it('bars of a ratio on a frame: above and below where the picture is wider, at the sides where narrower', () => {
		const frame = 16 / 9
		expect(barShares({ kind: 'letterbox', ratio: 2.39, amount: 1 }, frame).top).toBeCloseTo((1 - frame / 2.39) / 2)
		expect(barShares({ kind: 'letterbox', ratio: 2.39, amount: 0.5 }, frame).top).toBeCloseTo((1 - frame / 2.39) / 4)
		expect(barShares({ kind: 'letterbox', ratio: 4 / 3, amount: 1 }, frame)).toEqual({ top: 0, bottom: 0, left: 0, right: 0 })
		expect(barShares({ kind: 'aspect', ratio: 4 / 3, amount: 1 }, frame).left).toBeCloseTo((1 - 4 / 3 / frame) / 2)
		expect(barShares({ kind: 'aspect', ratio: 2.39, amount: 1 }, frame).left).toBe(0)
		expect(barShares({ kind: 'letterbox', ratio: true, amount: 1 }, frame)).toEqual({ top: 0.11, bottom: 0.11, left: 0, right: 0 })
		expect(barShares({ kind: 'pillarbox', ratio: true, amount: 1 }, frame, 0.2)).toEqual({ top: 0, bottom: 0, left: 0.2, right: 0.2 })
		expect(barShares({ kind: 'none', ratio: true, amount: 1 }, frame).top).toBe(0)
	})

	it('reads colours, steps between states, and moves the layers with a crop', () => {
		expect(screenColor('#ff8000')).toEqual([1, 128 / 255, 0])
		expect(screenColor('#fff')).toEqual([1, 1, 1])
		expect(screenColor('rgb(255 0 0)')).toEqual([1, 0, 0])
		expect(screenColor('white')).toEqual([1, 1, 1])
		expect(screenColor([0.2, 0.3, 0.4])).toEqual([0.2, 0.3, 0.4])
		expect(screenColor('nothing')).toEqual([0, 0, 0])
		const to: ScreenState = { ...DEFAULT_SCREEN, bars: { kind: 'letterbox', ratio: 2.39, amount: 1 }, blur: 10 }
		const half = betweenScreens(DEFAULT_SCREEN, to, 0.5)
		expect(half.bars).toEqual({ kind: 'letterbox', ratio: 2.39, amount: 0.5 })
		expect(half.blur).toBe(5)
		// going back to none keeps the kind until it is there, so the bars slide out rather than vanish
		expect(betweenScreens(to, DEFAULT_SCREEN, 0.5).bars).toEqual({ kind: 'letterbox', ratio: 2.39, amount: 0.5 })
		expect(betweenScreens(to, DEFAULT_SCREEN, 1).bars.kind).toBe('none')
		expect(layerTransform(DEFAULT_SCREEN.crop, DEFAULT_SCREEN.stretch)).toBe('')
		expect(layerTransform({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, { x: 1, y: 1 })).toBe('scale(2, 2) translate(-25%, -25%)')
		expect(layerTransform(DEFAULT_SCREEN.crop, { x: 1.5, y: 1 })).toContain('scale(1.5, 1)')
	})
})
