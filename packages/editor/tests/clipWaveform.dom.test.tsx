/**
 * The waveforms of the cinematic's sound clips on the timeline (CN38): a file decoded once for the page, its peaks a
 * path stretched to the clip's pixels at the zoom, from where the clip starts in the file; a clip that does not say
 * how long it lasts is as long as its file
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BUILT_IN_LANES, defineLane, type LaneDef } from '@v12-engine/client'
import { render } from '@v12-engine/client/kit'
import { peaksOf, Waveforms, waveformPath } from '#editor/editor/waveforms'
import { ClipWaveform, clipWaveform, heardLength } from '#editor/ui/ClipWaveform.tsx'

afterEach(() => {
	document.body.replaceChildren()
	vi.unstubAllGlobals()
})

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('a waveform', () => {
	it('of a video is its length alone, from its file’s head: nothing decoded, nothing drawn', async () => {
		const decode = vi.fn()
		const waves = new Waveforms(decode, async () => 12)
		expect(await waves.read('intro.mp4', true)).toEqual({ duration: 12, buckets: 0, path: '' })
		expect(decode).not.toHaveBeenCalled()
	})

	it('is the loudest of each stretch, of any channel', () => {
		const left = new Float32Array([0, 0.5, -0.25, 0, 0, 0, 0.1, -0.9])
		const right = new Float32Array([0, 0, 0, 0.75, 0, 0, 0, 0])
		expect([...peaksOf([left, right], 4)]).toEqual([0.5, 0.75, 0, 0.8999999761581421])
		expect([...peaksOf([], 3)]).toEqual([0, 0, 0])
	})

	it('is drawn as one closed path, mirrored about the middle, a little of a silence showing', () => {
		expect(waveformPath(new Float32Array([0.5, 0]))).toBe('M0 -0.5L1 -0.5L1 -0.02L2 -0.02L2 0.02L1 0.02L1 0.5L0 0.5Z')
		expect(waveformPath(new Float32Array())).toBe('')
	})

	it('is decoded once a file, kept, and kept as none for a file that does not decode', async () => {
		const decode = vi.fn(async (url: string) => (url === 'bad' ? undefined : { duration: 2, channels: [new Float32Array(100).fill(0.5)] }))
		const waves = new Waveforms(decode)
		expect(waves.waveform('a.mp3')).toBeUndefined()
		expect(waves.waveform('a.mp3')).toBeUndefined()
		await settle()
		expect(waves.waveform('a.mp3')).toMatchObject({ duration: 2, buckets: 120 })
		expect(await waves.read('bad')).toBeUndefined()
		expect(waves.waveform('bad')).toBeUndefined()
		expect(decode).toHaveBeenCalledTimes(2)
	})
})

/** The page's WebAudio and fetch, as a file of `seconds` of a half-loud sound */
function pageDecodes(seconds: number) {
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }))
	)
	vi.stubGlobal(
		'OfflineAudioContext',
		class {
			decodeAudioData = async () => ({ duration: seconds, numberOfChannels: 1, getChannelData: () => new Float32Array(441).fill(0.5) })
		}
	)
}

const editor = {
	assets: {
		soundCount: () => 1,
		soundUrl: (name: string) => `/sounds/${name}.mp3`,
		musicUrl: (track: string) => `/sounds/music/${track}.mp3`
	}
} as never
const audio = BUILT_IN_LANES.find((lane) => lane.kind === 'audio')!

describe('a clip of the audio lane', () => {
	it('draws its sound’s waveform as long as the file at the zoom, and is as long as its file where it says none', async () => {
		pageDecodes(3)
		const target = document.body.appendChild(document.createElement('div'))
		render(target, ClipWaveform, { editor, lane: audio, item: { at: 1, sound: 'drums' }, pps: 50 })
		expect(target.querySelector('[data-waveform]')).toBeNull()
		await settle()
		await settle()
		const svg = target.querySelector<SVGElement>('[data-waveform]')!
		expect(svg.style.width).toBe('150px')
		expect(svg.style.left).toBe('0px')
		expect(svg.getAttribute('viewBox')).toBe('0 -1 180 2')
		expect(heardLength(editor, audio, { at: 1, sound: 'drums' })).toBe(3)
		expect(clipWaveform(editor, audio, { at: 1, music: 'drums' })).toBeUndefined()
	})

	it('starts where the clip starts in its file', async () => {
		pageDecodes(4)
		const lane = defineLane({
			kind: 'x',
			name: 'X',
			editor: { color: '#fff', media: (item: { at: number; from?: number }) => ({ kind: 'sound', name: 'gong', from: item.from }) }
		}) as LaneDef
		const target = document.body.appendChild(document.createElement('div'))
		render(target, ClipWaveform, { editor, lane, item: { at: 0, from: 1 } as never, pps: 10 })
		await settle()
		await settle()
		const svg = target.querySelector<SVGElement>('[data-waveform]')!
		expect(svg.style.left).toBe('-10px')
		expect(heardLength(editor, lane, { at: 0, from: 1 } as never)).toBe(3)
	})

	it('draws none for a clip that plays nothing', () => {
		expect(clipWaveform(editor, audio, { at: 0, bus: 'music', level: 0.5 } as never)).toBeUndefined()
	})
})
