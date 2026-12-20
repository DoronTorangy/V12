/**
 * The rest of the lite twin of `cinematicVideoPicture.dom.test.ts` (the videos handed to the renderer's stages in their
 * stacking, until removed: `liteCinematics`): a video in the picture on lite. What is drawn of it at a moment (the box,
 * the fit, a turn, a wipe, an iris, the colour filters, a colour keyed out) is the client's own `videoPlaneAt`, which
 * the lite screen pass hands the renderer each frame (`LiteScreenPass.video`'s `box`); the video lane, played by a cut
 * on a stage whose videos are the lite screen pass's (`LiteCinematicBridge`: `videos.show` → `screenPass.video`), hands
 * the stages the element and that box, on no page, and takes it away at the clip's end and at a skip; one that says
 * `layer: 'screen'` goes on the page, what of its look is the other's said; the Inspector's fields by where it is.
 *
 * Obsolete on lite: Babylon's `VideoTexture` and the video's `PostProcess` on the camera, let go with the clip, a skip
 * and the pass, and the texture's listener on its element's size (`forgetVideoResize`): the renderer copies the
 * element's frame into a texture of its own while the video is in the stages' list (`post/screen.ts`), the plane's
 * `texture` and `pass` none.
 * Not asserted here: the order of the screen's stages (the videos after the transition, before the blur and the frame,
 * so a fade, the bars and a tint go over them) is the renderer's chain (`post/screen.ts`), drawn on a card alone.
 */
import { fake } from '#client/api/testing'
import { createScreenStages } from '@v12-engine/render'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Cut, nullCinematicStage, type Stage } from '#client/client/cinematic'
import { readCinematic } from '#client/client/cinematics/def'
import { EaseRegistry } from '#client/client/cinematics/eases'
import { videoLane, videoPlaneAt } from '#client/client/cinematics/lanes/video'
import type { VideoPlaneFrame } from '#client/client/cinematics/videoPlane'
import { ViewTimers } from '#client/client/viewTimers'
import { LiteScreenPass } from '#client/lite/cinematics/index'

beforeEach(() => {
	const proto = HTMLMediaElement.prototype
	vi.spyOn(proto, 'play').mockImplementation(() => Promise.resolve())
	vi.spyOn(proto, 'pause').mockImplementation(() => {})
	vi.spyOn(proto, 'load').mockImplementation(() => {})
	vi.spyOn(proto, 'duration', 'get').mockReturnValue(10)
})
afterEach(() => {
	vi.restoreAllMocks()
	document.body.replaceChildren()
})

const eases = new EaseRegistry()
const screen = { width: 1600, height: 900 }
const wide = { width: 1920, height: 1080 }
/** Where a point of the screen lands on the box, in shares of it from its top left, as the pass takes it */
function onBox(frame: VideoPlaneFrame, x: number, y: number): [number, number] {
	const [a, b, c, d, e, f] = frame.inverse
	const p = [x - frame.middle[0], y - frame.middle[1]]
	return [(a * p[0] + c * p[1] + e) / frame.size[0] + 0.5, (b * p[0] + d * p[1] + f) / frame.size[1] + 0.5]
}

describe('what the renderer is handed of a video (cinematicVideoPicture.dom.test.ts)', () => {
	it('fills the screen with a file of its shape, and lays one of another as `fit` says', () => {
		const whole = videoPlaneAt({}, 0, 4, eases, screen, wide)
		expect([whole.middle, whole.size, whole.opacity, whole.source]).toEqual([[800, 450], [1600, 900], 1, [0, 0, 1, 1]])
		const square = { width: 500, height: 500 }
		const contain = videoPlaneAt({}, 0, 4, eases, screen, square)
		expect(contain.picture[2]).toBeCloseTo(900 / 1600)
		const cover = videoPlaneAt({ fit: 'cover' }, 0, 4, eases, screen, square)
		expect(cover.source[3]).toBeCloseTo(900 / 1600)
		const fill = videoPlaneAt({ fit: 'fill' }, 0, 4, eases, screen, square)
		expect([fill.picture, fill.source]).toEqual([
			[0, 0, 1, 1],
			[0, 0, 1, 1]
		])
	})

	it('moves its box, fades, turns, wipes, opens an iris, slides and zooms', () => {
		const clip = { for: 2, x: 0, width: 0.5, to: { x: 0.5 }, in: 0.5, out: 0.5 }
		expect(videoPlaneAt(clip, 0.25, 2, eases, screen, wide).opacity).toBeCloseTo(0.5)
		const turned = videoPlaneAt({ width: 0.5, height: 0.5, x: 0.25, y: 0.25, rotate: 90 }, 0, 4, eases, screen, wide)
		const [x, y] = onBox(turned, 900, 450)
		expect([x, y]).toEqual([expect.closeTo(0.5), expect.closeTo(0.5 - 100 / 450)])
		expect(videoPlaneAt({ in: { kind: 'wipe', seconds: 1, from: 'left', ease: 'linear' } }, 0.25, 4, eases, screen, wide).inset).toEqual([
			0, 0.75, 0, 0
		])
		expect(videoPlaneAt({ in: { kind: 'iris', seconds: 1, ease: 'linear' } }, 0.5, 4, eases, screen, wide).iris[2]).toBeGreaterThan(0)
		const slide = videoPlaneAt({ width: 0.5, x: 0.25, in: { kind: 'slide', seconds: 1, ease: 'linear' } }, 0, 4, eases, screen, wide)
		expect(onBox(slide, 0, 450)[0]).toBeCloseTo(1)
		const zoom = videoPlaneAt({ in: { kind: 'zoom', seconds: 1, ease: 'linear' } }, 0.5, 4, eases, screen, wide)
		expect(onBox(zoom, 1200, 450)[0]).toBeCloseTo(1)
	})

	it('has the colour filters as one matrix, a border inside its box, and a colour keyed out', () => {
		expect(videoPlaneAt({}, 0, 4, eases, screen, wide).color).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0])
		const grey = videoPlaneAt({ grayscale: 1 }, 0, 4, eases, screen, wide).color
		expect([grey[0], grey[4], grey[8]].map((n) => +n.toFixed(4))).toEqual([0.2126, 0.2126, 0.2126])
		const framed = videoPlaneAt({ border: 10, borderColor: '#ff0000', fit: 'fill' }, 0, 4, eases, screen, wide)
		expect([framed.border, framed.borderColor]).toEqual([10, [1, 0, 0]])
		expect(videoPlaneAt({ chroma: '#00ff00', chromaThreshold: 0.2 }, 0, 4, eases, screen, wide).chroma).toEqual({
			color: [0, 1, 0],
			threshold: 0.2,
			soft: 0.1
		})
	})
})

/** A cut on a stage whose videos are the lite screen pass's, as the lite bridge wires them */
function staged() {
	const stages = createScreenStages()
	const pass = new LiteScreenPass(
		{ stages, size: () => ({ width: 1600, height: 900, clientWidth: 1600, clientHeight: 900 }), picture: async () => ({}) as never },
		new ViewTimers()
	)
	const mounted: HTMLElement[] = []
	const stage = fake<Stage>({
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: () => undefined,
		playClip: () => false,
		videoUrl: (path: string) => `/videos/${path}`,
		ui: { mount: (element: HTMLElement) => (mounted.push(element), () => mounted.splice(mounted.indexOf(element), 1)), pin: () => () => {} },
		videos: { show: (element, options) => pass.video(element, options) }
	})
	const cut = new Cut(stage)
	const warned: string[] = []
	vi.spyOn(cut.log, 'warn').mockImplementation((_, message) => void warned.push(message))
	const frames = (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			pass.frame()
		}
	}
	return { cut, stages, mounted, warned, frames }
}

const film = (items: Record<string, unknown>[], length = 10) =>
	readCinematic({ id: 'film', lanes: [{ id: 'video', kind: 'video', items: items.map((item) => ({ at: 1, ...item })) }], length })

describe('a video played into the picture on lite (cinematicVideoPicture.dom.test.ts)', () => {
	it('is handed to the renderer’s stages with what to draw, on no page, and taken away at its end and at a skip', () => {
		const { cut, stages, mounted, frames } = staged()
		void cut.play(film([{ for: 1, video: 'intro.mp4', in: 0.5, chroma: '#00ff00' }])).catch(() => {})
		frames(1.25)
		expect(mounted).toEqual([])
		expect(stages.videos).toHaveLength(1)
		const [video] = stages.videos
		expect(video.element.isConnected).toBe(false)
		expect(video.element.crossOrigin).toBe('anonymous')
		const drawn = video.box(video.screen(), wide)!
		expect(drawn.opacity).toBeCloseTo(0.5, 1)
		expect(drawn.chroma?.color).toEqual([0, 1, 0])
		frames(1)
		expect(stages.videos).toEqual([])
		cut.seek(1.5)
		frames(1 / 60)
		expect(stages.videos).toHaveLength(1)
		cut.skip()
		frames(1 / 60)
		expect(stages.videos).toEqual([])
	})

	it('goes on the page where it says so, and says what of its look is the other’s', () => {
		const { cut, stages, mounted, warned, frames } = staged()
		void cut
			.play(
				film([
					{ for: 2, video: 'a.mp4', layer: 'screen', chroma: '#00ff00' },
					{ at: 1, for: 2, video: 'b.mp4', blend: 'screen', shadow: 4 }
				])
			)
			.catch(() => {})
		frames(1.25)
		expect(mounted).toHaveLength(1)
		expect(stages.videos).toHaveLength(1)
		expect(warned.some((line) => /a\.mp4.*chroma/.test(line))).toBe(true)
		expect(warned.some((line) => /b\.mp4.*blend, shadow/.test(line))).toBe(true)
	})

	it('has the Inspector’s fields of a key where it is in the picture, and of the page’s look where it is on the page', () => {
		const field = (key: string) => videoLane.editor!.fields!.find((each) => each.key === key)!
		const when = (key: string, item: Record<string, unknown>) => field(key).when?.({ at: 0, video: 'a.mp4', ...item }) ?? true
		expect(field('layer').options).toEqual(['picture', 'screen', 'hud'])
		expect([when('chroma', {}), when('chroma', { layer: 'hud' }), when('blend', {}), when('blend', { layer: 'screen' })]).toEqual([
			true,
			false,
			false,
			true
		])
	})
})
