/**
 * A sound played with a handle (`SoundPlayer.sound`, `PlayedSound`: CN50), on a Web Audio that writes down what it is
 * asked: its chain (filters, reverb, echo, fades, volume, side, to its bus), stopped faded out and over as its source
 * ends, paused and played on from where it was, seeked, faster, a node of code's put in its chain and taken out, a
 * voice ducking the music while it lasts, nothing before the first click, heard while muted, and stopped as the player
 * goes. Heard from where it is on the map as that moves, a source let go of faded out and the next in (no click), and
 * a page's video heard through a bus, its node made once (CN52)
 */
import { fake } from '#client/api/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Assets } from '#client/client/assets'
import { SoundPlayer } from '#client/client/SoundPlayer'

class Param {
	value: number
	events: string[] = []
	constructor(value = 1) {
		this.value = value
	}
	cancelScheduledValues() {
		this.events.length = 0
	}
	setTargetAtTime(to: number) {
		this.events.push(`target ${to}`)
		this.value = to
	}
	setValueAtTime(to: number) {
		this.value = to
	}
	linearRampToValueAtTime(to: number, at: number) {
		this.events.push(`ramp ${to} by ${at}`)
		this.value = to
	}
	setValueCurveAtTime(curve: Float32Array, _at: number, seconds: number) {
		this.events.push(`curve to ${curve[curve.length - 1]!.toFixed(2)} over ${seconds}`)
		this.value = curve[curve.length - 1]!
	}
}

class Node {
	connected: Node[] = []
	gain = new Param()
	pan = new Param(0)
	playbackRate = new Param()
	frequency = new Param()
	delayTime = new Param(0)
	positionX?: Param
	positionY?: Param
	positionZ?: Param
	panningModel?: string
	type = ''
	buffer: unknown
	loop = false
	onended: (() => void) | null = null
	started?: { at: number; offset: number }
	stoppedAt?: number
	constructor(readonly kind: string) {}
	connect(to: Node) {
		this.connected.push(to)
		return to
	}
	disconnect() {
		this.connected = []
	}
	start(at: number, offset = 0) {
		this.started = { at, offset }
	}
	stop(at = 0) {
		this.stoppedAt = at
	}
}

let contexts: FakeContext[] = []
class FakeContext {
	currentTime = 0
	sampleRate = 48000
	state = 'suspended'
	destination = new Node('destination')
	made: Node[] = []
	constructor() {
		contexts.push(this)
	}
	private node(kind: string) {
		const node = new Node(kind)
		this.made.push(node)
		return node
	}
	createDynamicsCompressor() {
		return Object.assign(this.node('limiter'), {
			threshold: new Param(0),
			knee: new Param(0),
			ratio: new Param(0),
			attack: new Param(0),
			release: new Param(0)
		})
	}
	createGain() {
		return this.node('gain')
	}
	createStereoPanner() {
		return this.node('panner')
	}
	createPanner() {
		return Object.assign(this.node('hrtf'), { positionX: new Param(0), positionY: new Param(0), positionZ: new Param(0) })
	}
	createBiquadFilter() {
		return this.node('filter')
	}
	createConvolver() {
		return this.node('convolver')
	}
	createDelay() {
		return this.node('delay')
	}
	createBufferSource() {
		return this.node('source')
	}
	createMediaElementSource = vi.fn(() => this.node('media'))
	createBuffer(channels: number, length: number, rate: number) {
		return { duration: length / rate, getChannelData: () => new Float32Array(length), numberOfChannels: channels }
	}
	sources() {
		return this.made.filter((node) => node.kind === 'source')
	}
	resume = vi.fn(() => {
		this.state = 'running'
		return Promise.resolve()
	})
	suspend = vi.fn(() => Promise.resolve())
	close = vi.fn(() => {
		this.state = 'closed'
		return Promise.resolve()
	})
	decodeAudioData = vi.fn(() => Promise.resolve({ duration: 4 }))
}

const assets = fake<Assets>({
	ready: Promise.resolve(),
	soundCount: (name: string) => (name === 'none' ? 0 : 1),
	soundUrl: (name: string) => `/sounds/${name}.mp3`,
	musicUrl: (name: string) => `/music/${name}.mp3`,
	fetchFile: () => Promise.resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) })
})

const settle = async () => {
	for (let i = 0; i < 6; i++) await Promise.resolve()
	await new Promise((resolve) => setTimeout(resolve, 0))
}

let players: SoundPlayer[] = []
async function player(mode?: 'hrtf') {
	const sounds = new SoundPlayer(() => ({ x: 0, z: 0, yaw: 0 }), { mode }, assets)
	players.push(sounds)
	const context = contexts.at(-1)!
	await settle()
	window.dispatchEvent(new Event('pointerdown'))
	return { sounds, context }
}

beforeEach(() => {
	contexts = []
	vi.stubGlobal('AudioContext', FakeContext)
	try {
		localStorage.clear()
	} catch {
		// (no storage)
	}
})
afterEach(() => {
	for (const each of players) each.dispose()
	players = []
	vi.unstubAllGlobals()
})

/** The kinds of the nodes from one to the end of its chain, along the first of each one's connections */
function chain(from: Node): string[] {
	const kinds: string[] = []
	for (let at: Node | undefined = from; at; at = at.connected[0]) kinds.push(at.kind === 'filter' ? `${at.type}` : at.kind)
	return kinds
}

describe('a sound played with a handle', () => {
	it('goes through its filters, its fades, its volume and its side to its bus; a reverb and an echo beside', async () => {
		const { sounds, context } = await player()
		const sound = sounds.sound('boom', { volume: 0.5, pan: -0.4, lowpass: 600, highpass: 200, reverb: 0.3, echo: 0.25, rate: 1.5, start: 1 })!
		expect(await sound.started).toBe(true)
		const source = sound.source as unknown as Node
		expect(source.started).toEqual({ at: 0, offset: 1 })
		expect(source.playbackRate.value).toBe(1.5)
		// source → fader → input → highpass → lowpass → post → envelope → gain → near → side → panner → the effects bus → everything → its limiter
		expect(chain(source)).toEqual([
			'source',
			'gain',
			'gain',
			'highpass',
			'lowpass',
			'gain',
			'gain',
			'gain',
			'gain',
			'panner',
			'panner',
			'gain',
			'gain',
			'limiter',
			'gain',
			'destination'
		])
		expect(sound.nodes.lowpass.frequency.value).toBe(600)
		expect(sound.nodes.highpass.frequency.value).toBe(200)
		expect(sound.gain.gain.value).toBe(0.5)
		expect(sound.output.pan.value).toBeCloseTo(-0.4)
		expect(sound.nodes.reverb).toBeDefined()
		expect(sound.nodes.echo?.delayTime.value).toBe(0.25)
		expect((sound.nodes.post as unknown as Node).connected.map((node) => node.kind)).toEqual(['gain', 'convolver', 'delay'])
		expect(sound.duration).toBe(4)
		context.currentTime = 1
		expect(sound.currentTime).toBeCloseTo(2.5)
	})

	it('stops faded out, and is over as its source ends', async () => {
		const { sounds, context } = await player()
		const sound = sounds.sound('boom')!
		await sound.started
		let over = false
		void sound.ended.then(() => (over = true))
		context.currentTime = 2
		sound.stop(0.5)
		const source = sound.source as unknown as Node
		expect(source.stoppedAt).toBe(2.5)
		expect((sound.nodes.envelope.gain as unknown as Param).events).toEqual(['ramp 0 by 2.5'])
		await settle()
		expect(over).toBe(false)
		source.onended?.()
		await settle()
		expect(over).toBe(true)
		expect(sound.playing).toBe(false)
	})

	it('pauses where it is and plays on from there with a new source; seeks; goes faster', async () => {
		const { sounds, context } = await player()
		const sound = sounds.sound('boom')!
		await sound.started
		context.currentTime = 1
		sound.pause()
		expect(sound.playing).toBe(false)
		expect(sound.source).toBeUndefined()
		context.currentTime = 5
		expect(sound.currentTime).toBeCloseTo(1)
		sound.resume()
		expect((sound.source as unknown as Node).started).toEqual({ at: 5, offset: 1 })
		sound.seek(3)
		expect((sound.source as unknown as Node).started).toEqual({ at: 5, offset: 3 })
		sound.rate(2)
		context.currentTime = 5.25
		expect(sound.currentTime).toBeCloseTo(3.5)
		// seeked past its end: over
		sound.seek(10)
		await settle()
		expect(sound.playing).toBe(false)
		await expect(sound.ended).resolves.toBeUndefined()
	})

	it('takes a node of code’s into its chain, after the filters, and out again', async () => {
		const { sounds, context } = await player()
		const sound = sounds.sound('boom')!
		const mine = context.createGain()
		const remove = sound.insert(mine as unknown as AudioNode)
		const lowpass = sound.nodes.lowpass as unknown as Node
		expect(lowpass.connected).toEqual([mine])
		expect(mine.connected).toEqual([sound.nodes.post])
		remove()
		expect(lowpass.connected).toEqual([sound.nodes.post])
		expect(mine.connected).toEqual([])
	})

	it('eases its volume, its side and its filters; along a curve when given one', async () => {
		const { sounds } = await player()
		const sound = sounds.sound('boom')!
		sound.volume(0.2, 2, (k) => k * k)
		expect((sound.gain.gain as unknown as Param).events).toEqual(['curve to 0.20 over 2'])
		sound.pan(3)
		expect(sound.output.pan.value).toBe(1)
		sound.lowpass(800, 1)
		expect((sound.nodes.lowpass.frequency as unknown as Param).events).toEqual(['ramp 800 by 1'])
	})

	it('ducks the music while a voice lasts', async () => {
		const { sounds } = await player()
		const music = (sounds as unknown as { buses: Record<string, Node> }).buses.music!
		const level = music.gain.value
		const voice = sounds.sound('line', { bus: 'voice' })!
		await voice.started
		expect(music.gain.value).toBeLessThan(level)
		;(voice.source as unknown as Node).onended?.()
		await settle()
		expect(music.gain.value).toBe(level)
	})

	it('is nothing before the first click, nor of a sound with no file; heard while muted; stopped as the player goes', async () => {
		const quiet = new SoundPlayer(() => ({ x: 0, z: 0, yaw: 0 }), {}, assets)
		players.push(quiet)
		await settle()
		expect(quiet.sound('boom')).toBeUndefined()
		const { sounds } = await player()
		expect(sounds.sound('none')).toBeUndefined()
		sounds.setMuted(true)
		const sound = sounds.sound('boom')!
		expect(await sound.started).toBe(true)
		sounds.dispose()
		await expect(sound.ended).resolves.toBeUndefined()
	})

	it('waits for its file while paused, and begins as it is played on', async () => {
		const { sounds } = await player()
		const sound = sounds.sound('boom', { in: 2 })!
		sound.pause()
		await settle()
		expect(sound.source).toBeUndefined()
		sound.resume()
		expect(sound.source).toBeDefined()
		// faded in over its `in`
		expect((sound.nodes.envelope.gain as unknown as Param).events).toEqual(['ramp 1 by 2'])
	})

	it('is heard from where it is on the map, apart from its own volume and side, and from where it is moved to', async () => {
		const { sounds } = await player()
		const sound = sounds.sound('steps', { at: { x: 0, z: 0 }, volume: 0.5, pan: 0.1 })!
		expect(sound.nodes.near.gain.value).toBe(1)
		expect(sound.gain.gain.value).toBe(0.5)
		expect(sound.output.pan.value).toBeCloseTo(0.1)
		// half way to where nothing is heard (42), to the right: a quarter as loud, to the right of the middle
		sound.at({ x: 21, z: 0 })
		expect(sound.nodes.near.gain.value).toBeCloseTo(0.25)
		expect((sound.nodes.side as StereoPannerNode).pan.value).toBeCloseTo(0.6)
		// code's volume leaves where it is heard from as it is
		sound.volume(1)
		expect(sound.nodes.near.gain.value).toBeCloseTo(0.25)
		sound.at({ x: 100, z: 0 })
		expect(sound.nodes.near.gain.value).toBe(0)
		expect(await sound.started).toBe(true)
	})

	it('is placed around the head, not to a side, where the hearing is hrtf', async () => {
		const { sounds } = await player('hrtf')
		const sound = sounds.sound('steps', { at: { x: 6, z: -8 } })!
		const side = sound.nodes.side as unknown as Node
		expect(side.kind).toBe('hrtf')
		expect(side.positionX!.value).toBeCloseTo(6)
		expect(side.positionZ!.value).toBeCloseTo(-8)
		sound.at({ x: -4, z: 3 })
		expect(side.positionX!.value).toBeCloseTo(-4)
		expect(side.positionZ!.value).toBeCloseTo(3)
		expect(await sound.started).toBe(true)
	})

	it('fades the source it lets go of out, and the next in, over a few milliseconds: a pause and a seek with no click', async () => {
		const { sounds, context } = await player()
		const sound = sounds.sound('boom')!
		await sound.started
		const first = sound.source as unknown as Node
		// the first as it is
		expect((first.connected[0]!.gain as Param).events).toEqual([])
		context.currentTime = 1
		sound.pause()
		expect(first.stoppedAt).toBeCloseTo(1.005)
		expect((first.connected[0]!.gain as Param).events).toEqual(['ramp 0 by 1.005'])
		sound.resume()
		const next = sound.source as unknown as Node
		expect((next.connected[0]!.gain as Param).events).toEqual(['ramp 1 by 1.005'])
		sound.seek(2)
		expect(next.stoppedAt).toBeCloseTo(1.005)
		expect(((sound.source as unknown as Node).connected[0]!.gain as Param).events).toEqual(['ramp 1 by 1.005'])
		// the one let go of goes as it ends
		next.onended?.()
		expect(next.connected).toEqual([])
		expect(sound.playing).toBe(true)
	})
})

describe('a video heard through the game’s sound', () => {
	it('is on its bus at full volume, its node made once for its element; put on another bus, nothing of code’s left in it', async () => {
		const { sounds, context } = await player()
		const buses = (sounds as unknown as { buses: Record<string, Node> }).buses
		const element = document.createElement('video')
		const sound = sounds.routeMedia(element)!
		expect(sound.bus).toBe('effects')
		const source = sound.source as unknown as Node
		expect(source.connected).toEqual([sound.gain])
		expect((sound.gain as unknown as Node).connected).toEqual([buses.effects])
		sound.volume(0.5, 1)
		expect((sound.gain.gain as unknown as Param).events).toEqual(['ramp 0.5 by 1'])
		const mine = context.createGain()
		sound.insert(mine as unknown as AudioNode)
		expect(source.connected).toEqual([mine])
		expect(mine.connected).toEqual([sound.gain])
		// asked again (the element kept for the next clip of its file): the same, on the voice bus, as it was made
		const again = sounds.routeMedia(element, 'voice')!
		expect(again).toBe(sound)
		expect(context.createMediaElementSource).toHaveBeenCalledTimes(1)
		expect((sound.gain as unknown as Node).connected).toEqual([buses.voice])
		expect(source.connected).toEqual([sound.gain])
		expect(sound.gain.gain.value).toBe(1)
	})

	it('is none where the page will not (the element heard through another context), and the page’s own then', async () => {
		const { sounds, context } = await player()
		context.createMediaElementSource.mockImplementationOnce(() => {
			throw new Error('InvalidStateError')
		})
		expect(sounds.routeMedia(document.createElement('video'))).toBeUndefined()
	})
})
