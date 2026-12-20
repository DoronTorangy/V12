/**
 * A video's sound through the game's (CN52): the video lane's element heard through the stage's sound on its bus, its
 * volume the node's (the element's own at 1), the same element asked for again for the next clip of its file, heard no
 * more once let go of; on a stage with no sound, the element's own volume
 */
import { fake } from '#client/api/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Cut, nullCinematicStage, type Stage } from '#client/client/cinematic'
import { readCinematic } from '#client/client/cinematics/def'
import type { CutVideo } from '#client/client/cinematics/lanes/video'
import type { CutMediaSound } from '#client/client/playedSound'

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

/** A sound of an element, written down */
function mediaSound(bus: string) {
	return fake<CutMediaSound>({ bus: bus as CutMediaSound['bus'], volume: vi.fn(), gain: fake<GainNode>({ disconnect: vi.fn() }) })
}

/** A stage whose interface puts the elements on the page, with sound (`media`) or none */
function staged(heard: boolean) {
	const sounds = new Map<HTMLMediaElement, CutMediaSound>()
	const media = vi.fn((element: HTMLMediaElement, bus: string) => {
		const sound = sounds.get(element) ?? mediaSound(bus)
		sounds.set(element, sound)
		return sound
	})
	const stage = fake<Stage>({
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: () => undefined,
		playClip: () => false,
		videoUrl: (path: string) => `/videos/${path}`,
		ui: {
			mount: (element: HTMLElement) => {
				document.body.append(element)
				return () => element.remove()
			},
			pin: () => () => {}
		},
		audio: heard ? { music: () => {}, musicNow: () => [], musicVolume: () => {}, play: () => undefined, scale: () => {}, media } : null
	})
	const cut = new Cut(stage)
	const frames = (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) cut.frame(1 / 60)
	}
	return { cut, media, frames }
}

const film = (items: Record<string, unknown>[], length = 10) =>
	readCinematic({ id: 'film', lanes: [{ id: 'video', kind: 'video', items: items.map((item) => ({ at: 1, ...item })) }], length })

describe('a video’s sound', () => {
	it('goes through the game’s, on its bus at its volume, the element’s own at 1; asked for again for the next clip of its file', () => {
		const { cut, media, frames } = staged(true)
		void cut.play(film([{ for: 1, video: 'intro.mp4', volume: 0.4, bus: 'voice', id: 'a' }])).catch(() => {})
		frames(1.2)
		const video = cut.runningOf('a')!.handle as CutVideo
		expect(media).toHaveBeenCalledWith(video.element, 'voice')
		expect(video.sound).toBe(media.mock.results[0]!.value)
		expect(video.sound!.volume).toHaveBeenCalledWith(0.4)
		expect(video.element.volume).toBe(1)
		expect(video.element.muted).toBe(false)
		// played again (a scrub out of it and back): the same element, asked for again
		cut.seek(5)
		cut.seek(1.5)
		const again = cut.runningOf('a')!.handle as CutVideo
		expect(again).not.toBe(video)
		expect(again.element).toBe(video.element)
		expect(media).toHaveBeenCalledTimes(2)
		expect(media).toHaveBeenLastCalledWith(video.element, 'voice')
		expect(again.sound).toBe(video.sound)
	})

	it('is heard no more once its element is let go of (more of a file than are kept)', () => {
		const { cut, media, frames } = staged(true)
		void cut.play(film([0, 1, 2].map((i) => ({ for: 1, video: 'intro.mp4', id: `v${i}` })))).catch(() => {})
		frames(1.2)
		expect(media).toHaveBeenCalledTimes(3)
		frames(1)
		const disconnected = media.mock.results.map((result) => vi.mocked((result.value as CutMediaSound).gain.disconnect).mock.calls.length)
		expect(disconnected.sort()).toEqual([0, 0, 1])
	})

	it('is the element’s own where the stage has no sound', () => {
		const { cut, frames } = staged(false)
		void cut.play(film([{ for: 1, video: 'intro.mp4', volume: 0.4, id: 'a' }])).catch(() => {})
		frames(1.2)
		const video = cut.runningOf('a')!.handle as CutVideo
		expect(video.sound).toBeUndefined()
		expect(video.element.volume).toBeCloseTo(0.4)
	})

	it('reads its bus', () => {
		expect(film([{ video: 'a.mp4', bus: 'music' }]).lanes[0].items[0]).toMatchObject({ bus: 'music' })
		expect(() => film([{ video: 'a.mp4', bus: 'loud' }])).toThrow(/bus/)
	})
})
