/**
 * The sound of a film (`film/filmSound.ts`, `AppMixer.playInto`), on a stand-in for the browser's offline context that
 * renders 128 samples at a time and stops where it is told: a sound started in a frame is heard in it, every sample is
 * handed on once, and the speakers have their own again after
 */
import { fake } from '#client/api/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppMixer } from '#client/client/AppMixer'
import type { Assets } from '#client/client/assets'
import { FILM_RATE, FilmSound } from '#client/client/film/filmSound'
import { SoundPlayer } from '#client/client/SoundPlayer'
import { KeptStorage } from '#client/client/storage'

const BLOCK = 128
const param = () => ({
	value: 1,
	setTargetAtTime: vi.fn(),
	setValueAtTime: vi.fn(),
	linearRampToValueAtTime: vi.fn(),
	cancelScheduledValues: vi.fn()
})
interface Source {
	at?: number
	offset?: number
	loop?: boolean
	stopped?: boolean
	context: Context
}

class Context {
	currentTime = 0
	state = 'suspended'
	sources: Source[] = []
	destination = this.node()
	node(more: object = {}) {
		return {
			gain: param(),
			pan: param(),
			playbackRate: param(),
			frequency: param(),
			connect: vi.fn((to: unknown) => to),
			disconnect: vi.fn(),
			...more
		}
	}
	createGain = () => this.node()
	createStereoPanner = () => this.node()
	createBiquadFilter = () => this.node()
	createMediaElementSource = () => this.node()
	createDynamicsCompressor = () => this.node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() })
	createBufferSource = () => {
		const source: Source = this.node({
			context: this,
			start: (at = this.currentTime, offset = 0) => Object.assign(source, { at, offset }),
			stop: () => (source.stopped = true)
		}) as unknown as Source
		this.sources.push(source)
		return source
	}
	decodeAudioData = async () => ({ duration: 10 })
	resume = vi.fn(async (): Promise<void> => void (this.state = 'running'))
	suspend = vi.fn(async (_at?: number): Promise<void> => void (this.state = 'suspended'))
	close = vi.fn(async () => {})
}

/** Renders on from one stop to the next; what a source gives is a 1 where it starts */
class Offline extends Context {
	private stop?: { at: number; there: () => void }
	private going?: () => void
	audioWorklet = { addModule: async () => {} }
	port?: { onmessage?: (event: unknown) => void }
	constructor(
		readonly channels: number,
		readonly length: number,
		readonly rate: number
	) {
		super()
		offlines.push(this)
	}
	suspend = vi.fn((at = 0) => new Promise<void>((there) => (this.stop = { at: Math.ceil((at * this.rate) / BLOCK), there })))
	resume = vi.fn(async () => this.going?.())
	startRendering = async () => {
		for (let block = 0; block * BLOCK < this.length; block++) {
			this.currentTime = (block * BLOCK) / this.rate
			if (this.stop && block >= this.stop.at) {
				const { there } = this.stop
				this.stop = undefined
				const going = new Promise<void>((go) => (this.going = go))
				there()
				await going
			}
			const heard = new Float32Array(BLOCK)
			for (const { at } of this.sources) {
				const sample = Math.round((at ?? -1) * this.rate) - block * BLOCK
				if (sample >= 0 && sample < BLOCK) heard[sample] = 1
			}
			// (a message comes a turn later than it was sent)
			setTimeout(() => tap.port.onmessage?.({ data: [heard, heard.slice()] }))
		}
	}
}

let offlines: Offline[] = []
let lives: Context[] = []
const tap = { port: { onmessage: undefined as ((event: unknown) => void) | undefined }, connect: vi.fn() }
class FakeAudio {
	currentTime = 0
	paused = true
	preload = ''
	play = vi.fn(async () => void (this.paused = false))
	pause = vi.fn(() => void (this.paused = true))
	addEventListener() {}
	constructor(readonly src = '') {
		audios.push(this)
	}
}
let audios: FakeAudio[] = []

const assets = fake<Assets>({
	ready: Promise.resolve(),
	soundCount: () => 1,
	soundUrl: (name: string) => `/sounds/${name}.mp3`,
	musicUrl: (track: string) => `/music/${track}.mp3`,
	fetchFile: async () => ({ arrayBuffer: async () => new ArrayBuffer(1) }) as Response
})
const settled = () => new Promise((resolve) => setTimeout(resolve, 5))

beforeEach(() => {
	offlines = []
	lives = []
	audios = []
	vi.stubGlobal(
		'AudioContext',
		class extends Context {
			constructor() {
				super()
				lives.push(this)
			}
		}
	)
	vi.stubGlobal('OfflineAudioContext', Offline)
	vi.stubGlobal(
		'AudioWorkletNode',
		class {
			port = tap.port
			connect = tap.connect
		}
	)
	vi.stubGlobal('Audio', FakeAudio)
	vi.stubGlobal('fetch', async () => ({ arrayBuffer: async () => new ArrayBuffer(1) }))
	URL.createObjectURL = () => 'blob:tap'
	URL.revokeObjectURL = () => {}
})
afterEach(() => vi.unstubAllGlobals())

const memory = () => new KeptStorage(`film-${Math.random()}`)
const mixerOf = () => new AppMixer({ storage: memory() })

describe('FilmSound', () => {
	it('stands at each frame’s time, so what a frame starts is heard in it, to 128 samples', async () => {
		const mixer = mixerOf()
		const sound = await FilmSound.take(mixer, 5)
		const [offline] = offlines
		const heard: number[] = []
		let next = 0
		sound.onSamples = (left, right, at) => {
			expect(at).toBe(next)
			next += left.length
			expect(right.length).toBe(left.length)
			left.forEach((value, i) => value && heard.push(at + i))
		}
		for (let frame = 1; frame <= 90; frame++) {
			await sound.to(frame / 60)
			if (frame % 30) continue
			const source = mixer.context.createBufferSource()
			source.start(mixer.context.currentTime)
		}
		await sound.to(2)
		await sound.all()
		expect(heard).toHaveLength(3)
		heard.forEach((sample, i) => {
			const frame = ((i + 1) * FILM_RATE) / 2
			expect(sample).toBeGreaterThanOrEqual(frame)
			expect(sample - frame).toBeLessThan(BLOCK)
		})
		// all of it, and nothing twice
		expect(next).toBe(Math.round(offline.currentTime * FILM_RATE))
		sound.end()
		mixer.dispose()
	})

	it('plays the music on from where it is, and gives the speakers theirs back', async () => {
		const mixer = mixerOf()
		window.dispatchEvent(new Event('pointerdown'))
		const player = new SoundPlayer(() => ({ x: 0, z: 0, yaw: 0 }), {}, assets, undefined, memory(), mixer)
		player.setMusic(['march'])
		player.playAmbience(['wind'])
		await settled()
		const [live] = lives
		const [element] = audios
		element.currentTime = 4
		const sound = await FilmSound.take(mixer, 5)
		const [offline] = offlines
		await settled()
		expect(mixer.context).toBe(offline)
		expect(element.paused).toBe(true)
		expect(live.suspend).toHaveBeenCalled()
		// the track from its fourth second, and the ambience, which goes around
		expect(offline.sources.map(({ offset, loop }) => [!!loop, offset])).toEqual(expect.arrayContaining([[false, 4]]))
		expect(offline.sources.some(({ loop }) => loop)).toBe(true)
		const before = live.sources.length
		player.play('blow')
		await settled()
		expect(live.sources).toHaveLength(before)
		sound.end()
		await settled()
		expect(mixer.context).toBe(live)
		expect(element.paused).toBe(false)
		// the ambience in the speakers again
		expect(live.sources.length).toBe(before + 1)
		player.dispose()
		mixer.dispose()
	})
})
