/**
 * The video lane (CN39): a video file over the scene for a clip's stretch, on the stage's interface layer, in a box of
 * the screen eased to another over the clip, faded in and out; in time with the cinematic's clock (its rate, a pause, a
 * line that holds it, a seek), taken away at the clip's end, a seek out of it, a skip; the element kept for a scrub
 */
import { fake } from '#client/api/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Cut, nullCinematicStage, type Stage } from '#client/client/cinematic'
import { cinematicLength, readCinematic } from '#client/client/cinematics/def'
import type { AnyLane } from '#client/client/cinematics/lanes'
import { type CutVideo, videoLane, videoStyleAt } from '#client/client/cinematics/lanes/video'
import { EaseRegistry } from '#client/client/cinematics/eases'

/** The page's video elements, as a browser's would be told what to do: where they are, whether they play, how fast */
beforeEach(() => {
	const state = new WeakMap<HTMLMediaElement, { time: number; paused: boolean }>()
	const of = (element: HTMLMediaElement) => {
		let kept = state.get(element)
		if (!kept) state.set(element, (kept = { time: 0, paused: true }))
		return kept
	}
	const proto = HTMLMediaElement.prototype
	vi.spyOn(proto, 'play').mockImplementation(function (this: HTMLMediaElement) {
		of(this).paused = false
		return Promise.resolve()
	})
	vi.spyOn(proto, 'pause').mockImplementation(function (this: HTMLMediaElement) {
		of(this).paused = true
	})
	vi.spyOn(proto, 'load').mockImplementation(() => {})
	vi.spyOn(proto, 'paused', 'get').mockImplementation(function (this: HTMLMediaElement) {
		return of(this).paused
	})
	vi.spyOn(proto, 'duration', 'get').mockReturnValue(10)
	vi.spyOn(proto, 'currentTime', 'get').mockImplementation(function (this: HTMLMediaElement) {
		return of(this).time
	})
	vi.spyOn(proto, 'currentTime', 'set').mockImplementation(function (this: HTMLMediaElement, time: number) {
		of(this).time = time
	})
})
afterEach(() => {
	vi.restoreAllMocks()
	document.body.replaceChildren()
})

/** A stage whose interface is written down, and whose videos are at `/videos/<path>` */
function staged(withUi = true) {
	const mounted: { element: HTMLVideoElement; layer: string }[] = []
	const warned: string[] = []
	const stage = fake<Stage>({
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: () => undefined,
		playClip: () => false,
		videoUrl: (path: string) => (path === 'missing.mp4' ? undefined : `/videos/${path}`),
		ui: withUi
			? {
					mount: (element: HTMLElement, layer: string) => {
						const entry = { element: element as HTMLVideoElement, layer }
						mounted.push(entry)
						document.body.append(element)
						return () => (mounted.splice(mounted.indexOf(entry), 1), element.remove())
					},
					pin: () => () => {}
				}
			: null
	})
	const cut = new Cut(stage)
	vi.spyOn(cut.log, 'warn').mockImplementation((_, message) => void warned.push(message))
	const frames = (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) cut.frame(1 / 60)
	}
	return { cut, mounted, warned, frames }
}

const film = (items: Record<string, unknown>[], length = 10) =>
	readCinematic({ id: 'film', lanes: [{ id: 'video', kind: 'video', items: items.map((item) => ({ at: 1, ...item })) }], length })

describe('a video clip as the file has it', () => {
	it('reads its box, its fit, its time in the file and where it goes', () => {
		const def = film([{ for: 4, video: 'intro.mp4', x: 0.5, fit: 'cover', loop: true, start: 2, rate: 0.5, to: { width: 0.25 }, layer: 'hud' }])
		expect(def.lanes[0].items[0]).toMatchObject({ video: 'intro.mp4', x: 0.5, fit: 'cover', loop: true, start: 2, rate: 0.5, to: { width: 0.25 } })
		expect(() => film([{ video: 'a.mp4', fit: 'stretch' }])).toThrow(/fit/)
		expect(() => film([{ video: 'a.mp4', rate: 0 }])).toThrow(/rate/)
		expect(() => film([{ video: 'a.mp4', to: 3 }])).toThrow(/box/)
		expect(videoLane.editor?.media?.({ at: 0, video: 'intro.mp4', start: 2 })).toEqual({ kind: 'video', name: 'intro.mp4', from: 2 })
	})
})

describe('a video played', () => {
	it('is put up at its moment, the whole screen, and follows the cinematic’s clock from where in the file it starts', () => {
		const { cut, mounted, frames } = staged()
		void cut.play(film([{ for: 3, video: 'intro.mp4', start: 2 }])).catch(() => {})
		frames(0.5)
		expect(mounted).toEqual([])
		frames(1)
		const [{ element, layer }] = mounted
		expect(layer).toBe('screen')
		expect(element.getAttribute('src')).toBe('/videos/intro.mp4')
		expect(element.paused).toBe(false)
		expect({ left: element.style.left, top: element.style.top, width: element.style.width, height: element.style.height }).toEqual({
			left: '0%',
			top: '0%',
			width: '100%',
			height: '100%'
		})
		expect(element.style.objectFit).toBe('contain')
		// half a second into the clip: 2.5 s into the file, give or take what it may drift
		expect(Math.abs(element.currentTime - 2.5)).toBeLessThanOrEqual(1 / 6 + 0.02)
	})

	it('holds its frame while the cinematic is paused, at the moment a seek lands on, and plays on as it goes on', () => {
		const { cut, mounted, frames } = staged()
		void cut.play(film([{ for: 4, video: 'intro.mp4', start: 1, rate: 2 }])).catch(() => {})
		frames(1.5)
		const element = mounted[0].element
		cut.clock.pause()
		expect(element.paused).toBe(true)
		cut.seek(2.25)
		// the same element, at once where the clip puts it: 1.25 s in, at twice the speed
		expect(mounted).toHaveLength(1)
		expect(mounted[0].element).toBe(element)
		expect(element.currentTime).toBeCloseTo(3.5)
		expect(element.paused).toBe(true)
		cut.clock.resume()
		frames(1 / 60)
		expect(element.paused).toBe(false)
		expect(element.playbackRate).toBe(2)
		cut.clock.setRate(0.5)
		frames(1 / 60)
		expect(element.playbackRate).toBe(1)
	})

	it('holds while a line holds the clock', () => {
		const { cut, mounted, frames } = staged()
		void cut.play(film([{ for: 4, video: 'intro.mp4' }])).catch(() => {})
		frames(1.5)
		const element = mounted[0].element
		const letGo = cut.clock.hold()
		frames(1 / 60)
		expect(element.paused).toBe(true)
		letGo()
		frames(1 / 60)
		expect(element.paused).toBe(false)
	})

	it('moves its box and fades over the clip', () => {
		const { cut, mounted } = staged()
		void cut.play(film([{ for: 2, video: 'intro.mp4', x: 0, width: 0.5, to: { x: 0.5 }, in: 0.5, out: 0.5 }])).catch(() => {})
		cut.clock.pause()
		cut.seek(1.25)
		const element = mounted[0].element
		expect(element.style.left).toBe('6.25%')
		expect(element.style.width).toBe('50%')
		expect(Number(element.style.opacity)).toBeCloseTo(0.5)
		cut.seek(2)
		expect(element.style.left).toBe('25%')
		expect(Number(element.style.opacity)).toBeCloseTo(1)
		cut.seek(2.875)
		expect(Number(element.style.opacity)).toBeCloseTo(0.25)
	})

	it('is taken away at its end, at a seek out of it, and at a skip', () => {
		const { cut, mounted, frames } = staged()
		void cut.play(film([{ for: 1, video: 'intro.mp4' }])).catch(() => {})
		frames(1.5)
		expect(mounted).toHaveLength(1)
		frames(0.6)
		expect(mounted).toEqual([])
		expect(document.querySelector('video')).toBeNull()
		cut.seek(1.5)
		expect(mounted).toHaveLength(1)
		cut.seek(5)
		expect(mounted).toEqual([])
		cut.seek(1.5)
		expect(mounted).toHaveLength(1)
		cut.skip()
		expect(mounted).toEqual([])
	})

	it('with no `for`, lasts until its file ends, its element and its end heard by code', async () => {
		const { cut, mounted, frames } = staged()
		const heard: string[] = []
		cut.on('lane:video:start', (_, event) => void heard.push(`start ${(event.clip?.handle as CutVideo).element === mounted[0]?.element}`))
		cut.on('item:film:end', (_, event) => void heard.push(`end ${event.why}`))
		void cut.play(film([{ video: 'intro.mp4', id: 'film' }])).catch(() => {})
		frames(1.5)
		const element = mounted[0].element
		expect((cut.runningOf('film')?.handle as CutVideo).element).toBe(element)
		element.dispatchEvent(new Event('ended'))
		await Promise.resolve()
		expect(mounted).toEqual([])
		expect(heard).toEqual(['start true', 'end ended'])
		expect(cut.running()).toEqual([])
	})

	it('plays none of a file the stage has not, said; nor on a stage with no interface', () => {
		const { cut, mounted, warned, frames } = staged()
		void cut.play(film([{ for: 1, video: 'missing.mp4' }])).catch(() => {})
		frames(1.5)
		expect(mounted).toEqual([])
		expect(warned).toEqual(['no video "missing.mp4" here'])
		const bare = staged(false)
		void bare.cut.play(film([{ for: 1, video: 'intro.mp4' }])).catch(() => {})
		bare.frames(1.5)
		expect(document.querySelector('video')).toBeNull()
	})

	it('is silent at volume 0, and plays silent where the page may not play its sound yet', async () => {
		const { cut, mounted, warned, frames } = staged()
		void cut.play(film([{ for: 2, video: 'quiet.mp4', volume: 0 }])).catch(() => {})
		frames(1.5)
		expect(mounted[0].element.muted).toBe(true)
		cut.skip()
		const loud = staged()
		const play = vi.mocked(HTMLMediaElement.prototype.play)
		play.mockImplementationOnce(() => Promise.reject(new Error('NotAllowedError')))
		void loud.cut.play(film([{ for: 2, video: 'loud.mp4' }])).catch(() => {})
		loud.frames(1.5)
		await Promise.resolve()
		await Promise.resolve()
		expect(loud.mounted[0].element.muted).toBe(true)
		expect(loud.warned).toEqual(['the page may not play "loud.mp4" with sound yet: played silent'])
		expect(warned).toEqual([])
	})
})

/** A frame of a clip's style, as the lane draws it (CN51) */
const styleAt = (clip: Parameters<typeof videoStyleAt>[0], seconds: number, length = clip.for) =>
	videoStyleAt(clip, seconds, length, new EaseRegistry())

describe('a video coming in and going out', () => {
	it('reads a transition, or seconds of a fade, and what is wrong with one', () => {
		const def = film([{ for: 4, video: 'a.mp4', in: { kind: 'wipe', seconds: 0.6, from: 'left', ease: 'outQuad' }, out: 0.5 }])
		expect(def.lanes[0].items[0]).toMatchObject({ in: { kind: 'wipe', seconds: 0.6, from: 'left', ease: 'outQuad' }, out: 0.5 })
		expect(() => film([{ video: 'a.mp4', in: { kind: 'spin' } }])).toThrow(/in\.kind/)
		expect(() => film([{ video: 'a.mp4', out: { from: 'middle' } }])).toThrow(/out\.from/)
		expect(() => film([{ video: 'a.mp4', in: 'fast' }])).toThrow(/transition/)
	})

	it('is a function of the clip’s time: a wipe, an iris, a slide, a zoom, a blur, a flip', () => {
		const linear = { seconds: 1, ease: 'linear' }
		expect(styleAt({ for: 4, in: { kind: 'wipe', from: 'left', ...linear } }, 0.25).clipPath).toBe('inset(0 75% 0 0)')
		expect(styleAt({ for: 4, in: { kind: 'wipe', from: 'bottom', ...linear } }, 0.5).clipPath).toBe('inset(50% 0 0 0)')
		expect(styleAt({ for: 4, in: { kind: 'wipe', ...linear } }, 2).clipPath).toBe('inset(0 0% 0 0)')
		expect(styleAt({ for: 4, in: { kind: 'iris', ...linear } }, 0.5).clipPath).toBe('circle(35.5% at 50% 50%)')
		// from beyond the screen's left: its own width and as far as it is from the side
		expect(styleAt({ for: 4, x: 0.5, width: 0.25, in: { kind: 'slide', from: 'left', ...linear } }, 0).transform).toBe('translateX(-300%)')
		expect(styleAt({ for: 4, in: { kind: 'slide', from: 'right', ...linear } }, 0.5).transform).toBe('translateX(50%)')
		const zoom = styleAt({ for: 4, in: { kind: 'zoom', scale: 0.5, ...linear } }, 0.5)
		expect([zoom.transform, zoom.opacity]).toEqual(['scale(0.75)', '0.5'])
		const blur = styleAt({ for: 4, in: { kind: 'blur', blur: 10, ...linear } }, 0.5)
		expect([blur.filter, blur.opacity]).toEqual(['blur(5px)', '0.5'])
		expect(styleAt({ for: 4, in: { kind: 'flip', from: 'right', ...linear } }, 0.5).transform).toBe('perspective(1200px) rotateY(45deg)')
		// what a clip does not use is not its: the element's style there is the game's
		expect(Object.keys(styleAt({ for: 4, in: 0.5 }, 0.25))).toEqual(['left', 'top', 'width', 'height', 'opacity'])
	})

	it('goes out by its end, its length its `for` or what is left of its file; eased inOutQuad when it does not say', () => {
		expect(styleAt({ for: 4, out: { kind: 'wipe', from: 'right', seconds: 1, ease: 'linear' } }, 3.75).clipPath).toBe('inset(0 0 0 75%)')
		expect(styleAt({ out: { kind: 'iris', seconds: 2, ease: 'linear' } }, 8, 9).clipPath).toBe('circle(35.5% at 50% 50%)')
		// a length not known: shown whole
		expect(styleAt({ out: { kind: 'iris', seconds: 2 } }, 8, undefined).clipPath).toBe('circle(71% at 50% 50%)')
		expect(styleAt({ for: 4, in: { kind: 'zoom', seconds: 1 } }, 0.25).transform).toBe('scale(0.125)')
		// a plain fade is straight, as it was
		expect(styleAt({ for: 4, in: { seconds: 1 } }, 0.25).opacity).toBe('0.25')
	})

	it('is drawn by the Inspector as its kind has it: a side for a slide, a wipe, a flip; plain seconds as a fade', () => {
		const shown = (item: Record<string, unknown>) =>
			(videoLane.editor?.fields ?? [])
				.filter((field) => (field.key === 'in' || field.key.startsWith('in.')) && (!field.when || field.when({ at: 0, video: 'a.mp4', ...item })))
				.map((field) => field.key)
		expect(shown({})).toEqual(['in.kind'])
		expect(shown({ in: 0.5 })).toEqual(['in.kind', 'in'])
		expect(shown({ in: { kind: 'wipe' } })).toEqual(['in.kind', 'in.seconds', 'in.from', 'in.ease'])
		expect(shown({ in: { kind: 'zoom' } })).toEqual(['in.kind', 'in.seconds', 'in.scale', 'in.ease'])
		expect(shown({ in: { kind: 'iris' } })).toEqual(['in.kind', 'in.seconds', 'in.at.x', 'in.at.y', 'in.ease'])
	})

	it('opens an iris where `at` says, shares of its box, wide enough at last to reach its farthest corner', () => {
		const def = film([{ for: 4, video: 'a.mp4', in: { kind: 'iris', at: { x: 0.25, y: 1 } } }])
		expect(def.lanes[0].items[0]).toMatchObject({ in: { kind: 'iris', at: { x: 0.25, y: 1 } } })
		expect(() => film([{ video: 'a.mp4', in: { kind: 'iris', at: 0.5 } }])).toThrow(/in\.at/)
		expect(() => film([{ video: 'a.mp4', out: { kind: 'iris', at: { x: 'left' } } }])).toThrow(/out\.at\.x/)
		const linear = { kind: 'iris' as const, seconds: 1, ease: 'linear' }
		// from a corner: twice as far as from the middle
		expect(styleAt({ for: 4, in: { ...linear, at: { x: 0, y: 0 } } }, 0.5).clipPath).toBe('circle(71% at 0% 0%)')
		expect(styleAt({ for: 4, in: { ...linear, at: { x: 0.25 } } }, 2).clipPath).toBe('circle(106.5% at 25% 50%)')
		expect(styleAt({ for: 4, out: { ...linear, at: { x: 0.75, y: 0.25 } } }, 3.5).clipPath).toBe('circle(53.25% at 75% 25%)')
	})

	it('wipes in at the moment a seek lands on, paused or not', () => {
		const { cut, mounted, frames } = staged()
		void cut.play(film([{ for: 4, video: 'intro.mp4', in: { kind: 'wipe', from: 'top', seconds: 1, ease: 'linear' } }])).catch(() => {})
		frames(1.25)
		const element = mounted[0].element
		expect(element.style.clipPath).toMatch(/^inset\(0(px)? 0(px)? 7[0-9.]+% 0(px)?\)$/)
		cut.clock.pause()
		cut.seek(1.5)
		expect(element.style.clipPath).toMatch(/^inset\(0(px)? 0(px)? 50% 0(px)?\)$/)
		frames(1)
		expect(element.style.clipPath).toMatch(/^inset\(0(px)? 0(px)? 50% 0(px)?\)$/)
	})
})

describe('a video’s look', () => {
	it('reads its filters, its blend, its class and styles, and a look to ease to', () => {
		const def = film([
			{
				for: 2,
				video: 'a.mp4',
				sepia: 0.5,
				hue: 30,
				blend: 'screen',
				class: 'old-film',
				css: { outline: '1px solid red' },
				to: { sepia: 1, scale: 2 }
			}
		])
		expect(def.lanes[0].items[0]).toMatchObject({
			sepia: 0.5,
			hue: 30,
			blend: 'screen',
			class: 'old-film',
			css: { outline: '1px solid red' },
			to: { sepia: 1, scale: 2 }
		})
		expect(() => film([{ video: 'a.mp4', blend: 'add' }])).toThrow(/blend/)
		expect(() => film([{ video: 'a.mp4', css: { color: 1 } }])).toThrow(/css\.color/)
		expect(() => film([{ video: 'a.mp4', to: { sepia: 'yes' } }])).toThrow(/to\.sepia/)
	})

	it('is drawn as CSS, eased to `to` over the clip', () => {
		const half = styleAt({ for: 2, ease: 'linear', sepia: 0, brightness: 1.2, to: { sepia: 1, rotate: 90 }, radius: 8, shadow: 12 }, 1)
		expect(half).toMatchObject({
			filter: 'brightness(1.2) sepia(0.5) drop-shadow(0 4px 12px rgba(0, 0, 0, 0.5))',
			transform: 'rotate(45deg)',
			borderRadius: '8px'
		})
		// a blur coming in after the clip's own filters
		expect(styleAt({ for: 2, grayscale: 1, in: { kind: 'blur', seconds: 1, ease: 'linear' } }, 0.5).filter).toBe('grayscale(1) blur(8px)')
		// a slide's move before its turn and size, about its middle
		expect(styleAt({ for: 2, rotate: 10, scale: 0.5, in: { kind: 'slide', from: 'top', seconds: 1, ease: 'linear' } }, 0.5).transform).toBe(
			'translateY(-50%) rotate(10deg) scale(0.5)'
		)
	})

	it('has every number `to` eases in the Inspector, after the clip’s own, left out of a new clip', () => {
		const keys = (videoLane.editor?.fields ?? []).map((field) => field.key)
		const ends = (videoLane.editor?.fields ?? []).filter((field) => field.key.startsWith('to.'))
		expect(ends.map((field) => field.key).sort()).toEqual(
			[
				'x',
				'y',
				'width',
				'height',
				'opacity',
				'blur',
				'brightness',
				'contrast',
				'saturate',
				'grayscale',
				'sepia',
				'hue',
				'invert',
				'radius',
				'rotate',
				'scale',
				'shadow'
			]
				.map((key) => `to.${key}`)
				.sort()
		)
		expect(ends.every((field) => field.optional && field.kind === 'number')).toBe(true)
		expect(keys.indexOf('to.x')).toBeGreaterThan(keys.indexOf('class'))
		expect(ends.find((field) => field.key === 'to.grayscale')).toMatchObject({ label: 'End grey', min: 0, max: 1 })
		expect(ends.find((field) => field.key === 'to.x')?.label).toBe('End X')
	})

	it('is put on the element, with the game’s own; what code put on it of the rest stays, and is gone with the clip', () => {
		const { cut, mounted, frames } = staged()
		cut.on('lane:video:start', (_, { clip }) => {
			const { element } = clip!.handle as CutVideo
			element.style.outline = '2px solid gold'
			element.style.filter = 'sepia(1)'
		})
		const look = { blend: 'screen', class: 'old-film', css: { boxShadow: '0 0 4px red' }, border: 2, radius: 6, to: { radius: 10 } }
		void cut.play(film([{ for: 2, video: 'intro.mp4', ease: 'linear', ...look }])).catch(() => {})
		frames(1.5)
		const element = mounted[0].element
		expect(element.className).toBe('old-film')
		expect(element.style.mixBlendMode).toBe('screen')
		expect(element.style.boxShadow).toBe('0 0 4px red')
		expect(element.style.border).toBe('2px solid white')
		frames(0.5)
		expect(element.style.borderRadius).toBe('8px')
		expect(element.style.outline).toContain('gold')
		expect(element.style.filter).toBe('sepia(1)')
		frames(1.2)
		expect(mounted).toEqual([])
		expect(element.getAttribute('style')).toBeNull()
		expect(element.className).toBe('')
	})
})

describe('a video clip with no `for`', () => {
	it('is as long as what is left of its file once a clip of it read its head: a seek lands in it, the cinematic counts it', () => {
		const clip = { at: 1, video: 'long.mp4', start: 2, rate: 2 }
		const def = film([clip])
		// never loaded: its length not known, so a seek more than 3 s into it does not start it, and it adds nothing
		expect(videoLane.length?.(def.lanes[0].items[0] as never)).toBeUndefined()
		expect(cinematicLength({ ...def, length: undefined }, [videoLane as AnyLane])).toBe(1)
		const { cut, mounted, frames } = staged()
		void cut.play(def).catch(() => {})
		cut.clock.pause()
		cut.seek(4.5)
		expect(mounted).toEqual([])
		cut.seek(1.5)
		expect(mounted).toHaveLength(1)
		// the file says it is 10 s long: 8 s of it from 2 s in, at twice the speed
		mounted[0].element.dispatchEvent(new Event('loadedmetadata'))
		expect(videoLane.length?.(def.lanes[0].items[0] as never)).toBe(4)
		expect(videoLane.length?.({ ...clip, loop: true })).toBeUndefined()
		expect(videoLane.length?.({ ...clip, for: 1 })).toBe(1)
		expect(cinematicLength({ ...def, length: undefined }, [videoLane as AnyLane])).toBe(5)
		cut.seek(4.5)
		expect(mounted).toHaveLength(1)
		expect(mounted[0].element.currentTime).toBeCloseTo(9)
		cut.seek(5.5)
		expect(mounted).toEqual([])
		// played on, it is over at the file's end, by the cinematic's clock
		cut.seek(4.5)
		cut.clock.resume()
		frames(0.6)
		expect(mounted).toEqual([])
	})
})

describe('a video of code’s (`cut.video`)', () => {
	it('plays from now for its `for`, heard and reached as a clip of the lane, and is done then', async () => {
		const { cut, mounted, frames } = staged()
		const heard: string[] = []
		cut.on('item:intro:start', (_, { clip }) => void heard.push(`start ${(clip!.handle as CutVideo).clip.video}`))
		cut.on('lane:video:end', (_, { why }) => void heard.push(`end ${why}`))
		frames(1)
		const video = cut.video('intro.mp4', { for: 2, id: 'intro', start: 1, in: { kind: 'iris', seconds: 1, ease: 'linear' } })!
		expect(mounted.map((each) => each.element)).toEqual([video.element])
		expect(cut.runningOf('intro')?.handle).toBe(video)
		expect(cut.running({ lane: 'video' })).toHaveLength(1)
		frames(0.5)
		expect(video.time).toBeCloseTo(0.5, 1)
		expect(video.element.style.clipPath).toMatch(/^circle\(3[0-9.]+% at 50% 50%\)$/)
		expect(video.element.paused).toBe(false)
		let done = false
		void video.done.then(() => (done = true))
		frames(1.6)
		await Promise.resolve()
		expect(done).toBe(true)
		expect(video.playing).toBe(false)
		expect(mounted).toEqual([])
		expect(heard).toEqual(['start intro.mp4', 'end done'])
		expect(cut.running()).toEqual([])
	})

	it('with no `for` lasts until its file ends; is stopped by code, and by a skip', async () => {
		const { cut, mounted, frames } = staged()
		const why: string[] = []
		cut.on('clip:end', (_, event) => void why.push(event.why!))
		const whole = cut.video('intro.mp4')!
		frames(0.5)
		whole.element.dispatchEvent(new Event('ended'))
		await Promise.resolve()
		await Promise.resolve()
		expect(whole.playing).toBe(false)
		const stopped = cut.video('intro.mp4', { for: 5 })!
		stopped.stop()
		await Promise.resolve()
		const skipped = cut.video('intro.mp4', { for: 5 })!
		expect(mounted).toHaveLength(1)
		cut.skip()
		expect(skipped.playing).toBe(false)
		expect(mounted).toEqual([])
		expect(why).toEqual(['ended', 'stopped', 'stopped'])
		// none after the cinematic is over, and its options checked as a file's are
		expect(cut.video('intro.mp4')).toBeUndefined()
		expect(() => staged().cut.video('intro.mp4', { fit: 'stretch' as 'fill' })).toThrow(/cut\.video\.fit/)
	})
})
