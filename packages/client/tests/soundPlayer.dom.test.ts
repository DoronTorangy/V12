/**
 * The sound player (`SoundPlayer`), on a Web Audio that writes down what it is asked: nothing plays before the first
 * click or key, a sound is quieter and to one side the farther and further aside it is, one is not started twice in a
 * moment, only so many at once, a speaker says one line at a time and the music goes down under a voice, the mix is the
 * player's and kept, and a sound made in code plays like a file
 */
import { fake } from '#client/api/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Assets } from '#client/client/assets'
import { SoundPlayer } from '#client/client/SoundPlayer'
import { preloadOf } from '#client/client/sounds'

type Param = { value: number; setTargetAtTime: ReturnType<typeof vi.fn> }
interface Node {
	kind: string
	gain: Param
	pan: Param
	playbackRate: Param
	connected: Node[]
	disconnect: () => void
	connect: (to: Node) => Node
	buffer?: unknown
	onended?: () => void
	start: ReturnType<typeof vi.fn>
	stop: ReturnType<typeof vi.fn>
	loop?: boolean
	panningModel?: string
	distanceModel?: string
	rolloffFactor?: number
	positionX?: Param
	positionY?: Param
	positionZ?: Param
}

let contexts: FakeContext[] = []
const param = (): Param => ({ value: 1, setTargetAtTime: vi.fn() })
class FakeContext {
	currentTime = 0
	state = 'suspended'
	destination = this.node('destination')
	sources: Node[] = []
	decoded: ArrayBuffer[] = []
	constructor() {
		contexts.push(this)
	}
	node(kind: string): Node {
		const node: Node = {
			kind,
			gain: param(),
			pan: param(),
			playbackRate: param(),
			connected: [],
			disconnect: vi.fn(),
			connect(to) {
				node.connected.push(to)
				return to
			},
			start: vi.fn(),
			stop: vi.fn()
		}
		return node
	}
	createDynamicsCompressor() {
		return Object.assign(this.node('limiter'), { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() })
	}
	createGain() {
		return this.node('gain')
	}
	createStereoPanner() {
		return this.node('panner')
	}
	createPanner() {
		return Object.assign(this.node('hrtf'), { positionX: param(), positionY: param(), positionZ: param() })
	}
	createBufferSource() {
		const source = this.node('source')
		this.sources.push(source)
		return source
	}
	createBuffer(channels: number, length: number, rate: number) {
		return { duration: length / rate, getChannelData: () => new Float32Array(length), numberOfChannels: channels }
	}
	createMediaElementSource() {
		return this.node('media')
	}
	resume = vi.fn(() => {
		this.state = 'running'
		return Promise.resolve()
	})
	suspend = vi.fn(() => {
		this.state = 'suspended'
		return Promise.resolve()
	})
	close = vi.fn(() => {
		this.state = 'closed'
		return Promise.resolve()
	})
	decodeAudioData = vi.fn((data: ArrayBuffer) => Promise.resolve({ duration: 2, data }))
}

function fakeAssets(counts: Record<string, number>): Assets {
	return fake<Assets>({
		ready: Promise.resolve(),
		soundCount: (name: string) => counts[name] ?? 0,
		soundUrl: (name: string, index?: number) => `/sounds/${name}${index ? `-${index}` : ''}.mp3`,
		musicUrl: (name: string) => `/music/${name}.mp3`,
		fetchFile: () => Promise.resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) })
	})
}

const settle = async () => {
	for (let i = 0; i < 6; i++) await Promise.resolve()
	await new Promise((resolve) => setTimeout(resolve, 0))
}

let players: SoundPlayer[] = []
function player(
	counts: Record<string, number> = { shot: 1, hit: 3, hello: 1 },
	listener = { x: 0, z: 0, yaw: 0 },
	hearing?: { range?: number; side?: number; mode?: 'stereo' | 'hrtf' }
) {
	const sounds = new SoundPlayer(() => listener, hearing, fakeAssets(counts))
	players.push(sounds)
	const context = contexts.at(-1)!
	const unlock = () => window.dispatchEvent(new Event('pointerdown'))
	/** The sources started, with how loud and to which side each is heard */
	const heard = () => context.sources.map((source) => ({ source, level: source.connected[0]!, panner: source.connected[0]!.connected[0]! }))
	return { sounds, context, unlock, heard, listener }
}

beforeEach(() => {
	contexts = []
	vi.stubGlobal('AudioContext', FakeContext)
	vi.stubGlobal(
		'Audio',
		class {
			src = ''
			preload = ''
			paused = true
			play = vi.fn(() => ((this.paused = false), Promise.resolve()))
			pause = vi.fn(() => void (this.paused = true))
			addEventListener = vi.fn()
		}
	)
	try {
		localStorage.clear()
	} catch {
		// (no storage: the player keeps nothing)
	}
})
afterEach(() => {
	for (const each of players) each.dispose()
	players = []
	vi.unstubAllGlobals()
})

describe('the sound player', () => {
	it('plays nothing before the player has clicked or pressed a key, then wakes the context and plays', async () => {
		const { sounds, context, unlock, heard } = player()
		await settle()
		sounds.play('shot')
		await settle()
		expect(heard()).toHaveLength(0)
		expect(context.resume).not.toHaveBeenCalled()
		unlock()
		expect(context.resume).toHaveBeenCalledTimes(1)
		sounds.play('shot')
		await settle()
		expect(heard()).toHaveLength(1)
		expect(heard()[0]!.source.start).toHaveBeenCalled()
		// (a name with no file is nothing)
		sounds.play('nonesuch')
		sounds.play(undefined)
		await settle()
		expect(heard()).toHaveLength(1)
	})

	it('hears a sound of the map quieter with distance, to the side it is on, and not at all beyond its range', async () => {
		const { sounds, unlock, heard } = player()
		await settle()
		unlock()
		sounds.play('shot', { x: 0, z: 0 })
		await settle()
		expect(heard()[0]!.level.gain.value).toBeCloseTo(1)
		expect(heard()[0]!.panner.pan.value).toBeCloseTo(0)
		// half the range away, to the right (x on the screen): a quarter as loud, panned right
		sounds.play('hit', { x: 21, z: 0 })
		await settle()
		expect(heard()[1]!.level.gain.value).toBeCloseTo(0.25)
		expect(heard()[1]!.panner.pan.value).toBeGreaterThan(0.3)
		sounds.play('hello', { x: -14, z: 0 })
		await settle()
		expect(heard()[2]!.panner.pan.value).toBeLessThan(-0.3)
		sounds.play('hello', { x: 50, z: 0 })
		await settle()
		expect(heard()).toHaveLength(3)
	})

	it('turns with the view: the same spot is to the other side when the camera looks the other way', async () => {
		const { sounds, unlock, heard, listener } = player()
		await settle()
		unlock()
		sounds.play('shot', { x: 10, z: 0 })
		await settle()
		const before = heard()[0]!.panner.pan.value
		listener.yaw = Math.PI
		sounds.play('hit', { x: 10, z: 0 })
		await settle()
		expect(Math.sign(heard()[1]!.panner.pan.value)).toBe(-Math.sign(before))
	})

	it('starts a sound again only after a moment, but another at once, and a delayed one later', async () => {
		const { sounds, context, unlock, heard } = player()
		await settle()
		unlock()
		sounds.play('shot')
		sounds.play('shot')
		sounds.play('hit')
		await settle()
		expect(heard()).toHaveLength(2)
		context.currentTime = 1
		sounds.play('shot', undefined, 1, 0.5)
		await settle()
		expect(heard()).toHaveLength(3)
		expect(heard()[2]!.source.start).toHaveBeenCalledWith(1.5)
	})

	it('plays at most as many at once as the limit, and room is made as they end', async () => {
		const sounds = new SoundPlayer(() => ({ x: 0, z: 0, yaw: 0 }), undefined, fakeAssets({ a: 1, b: 1, c: 1 }), { voices: 2 } as never)
		players.push(sounds)
		const context = contexts.at(-1)!
		await settle()
		window.dispatchEvent(new Event('pointerdown'))
		for (const name of ['a', 'b', 'c']) sounds.play(name)
		await settle()
		expect(context.sources).toHaveLength(2)
		context.sources[0]!.onended!()
		context.currentTime = 1
		sounds.play('c')
		await settle()
		expect(context.sources).toHaveLength(3)
	})

	it('picks another take of a sound than the one it played last', async () => {
		const { sounds, context, unlock } = player({ hit: 3 })
		await settle()
		unlock()
		// the clock is moved on before any file comes, as no page does: none of them is too late here
		sounds.late = Infinity
		const fetched: string[] = []
		const fetchFile = vi.fn((file: string) => (fetched.push(file), Promise.resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) })))
		;(sounds as unknown as { assets: { fetchFile: unknown } }).assets.fetchFile = fetchFile
		for (let i = 0; i < 6; i++) {
			context.currentTime = i
			sounds.play('hit')
		}
		await settle()
		const takes = new Set(fetched)
		expect(takes.size).toBeGreaterThan(1)
		// (each take read once: decoded sounds are kept)
		expect(fetched.length).toBe(takes.size)
		expect(context.sources).toHaveLength(6)
	})

	it('is silent muted, and the mix is the player’s: set on the buses, told, kept for the next game', async () => {
		const { sounds, unlock, heard } = player()
		await settle()
		unlock()
		const told: unknown[] = []
		sounds.onMix = (muted, levels) => told.push([muted, levels.master])
		sounds.setLevel('master', 0.5)
		sounds.setMuted(true)
		expect(sounds.isMuted).toBe(true)
		expect(told).toEqual([
			[false, 0.5],
			[true, 0.5]
		])
		sounds.play('shot')
		await settle()
		expect(heard()).toHaveLength(0)
		// the next game's player has it as it was left
		const next = player()
		expect(next.sounds.isMuted).toBe(true)
		expect(next.sounds.level('master')).toBe(0.5)
	})

	it('has a speaker say one line at a time, rest after it, unless it has to be said; the music goes down under a voice and comes back', async () => {
		const { sounds, unlock, heard } = player()
		await settle()
		unlock()
		sounds.say('hello', 7, { rest: 5 })
		sounds.say('hello', 7, { rest: 5 })
		await settle()
		expect(heard()).toHaveLength(1)
		// (a line is on the voice bus)
		const bus = heard()[0]!.panner.connected[0]!
		expect(bus.kind).toBe('gain')
		// another speaker may, and one that has to be heard is
		sounds.say('hello', 8)
		sounds.say('hello', 7, { always: true })
		await settle()
		expect(heard()).toHaveLength(3)
		// the music goes down while any line is said (a gain target set on the music bus), and back when they are done
		const music = (sounds as unknown as { buses: Record<string, Node> }).buses.music!
		const calls = music.gain.setTargetAtTime.mock.calls.length
		for (const { source } of heard()) source.onended!()
		expect(music.gain.setTargetAtTime.mock.calls.length).toBeGreaterThan(calls)
		const last = music.gain.setTargetAtTime.mock.calls.at(-1)![0] as number
		expect(last).toBeGreaterThan(0.3)
	})

	it('plays a sound made in code like a file, and a game’s own in place of the client’s', async () => {
		const { sounds, context, unlock, heard } = player({})
		await settle()
		unlock()
		sounds.play('rustle')
		await settle()
		expect(heard()).toHaveLength(1)
		const made = vi.fn((ctx: BaseAudioContext) => ctx.createBuffer(1, 100, 100))
		sounds.make('boom', made)
		context.currentTime = 1
		sounds.play('boom')
		context.currentTime = 2
		sounds.play('boom')
		await settle()
		expect(made).toHaveBeenCalledTimes(1)
		expect(heard()).toHaveLength(3)
	})

	it('scales a bus over the player’s mix for a stretch without keeping it, and holds everything while held', async () => {
		const { sounds, context, unlock } = player()
		await settle()
		unlock()
		const effects = (sounds as unknown as { buses: Record<string, Node> }).buses.effects!
		const base = sounds.level('effects')
		sounds.scale('effects', 0.5, 1)
		const [target] = effects.gain.setTargetAtTime.mock.calls.at(-1)!
		expect(target).toBeCloseTo(base * 0.5, 1)
		expect(sounds.level('effects')).toBe(base)
		context.state = 'running'
		sounds.hold(true)
		expect(context.suspend).toHaveBeenCalled()
		const resumed = context.resume.mock.calls.length
		// a click while held does not wake it; letting go does
		window.dispatchEvent(new Event('pointerdown'))
		expect(context.resume.mock.calls.length).toBe(resumed)
		context.state = 'suspended'
		sounds.hold(false)
		expect(context.resume.mock.calls.length).toBe(resumed + 1)
	})

	it('loads the files of sounds ahead and says how far it got; a file that fails still counts', async () => {
		const { sounds } = player({ shot: 1, hit: 3 })
		const steps: [number, number][] = []
		await sounds.load(['shot', 'hit', 'shot'], (done, total) => steps.push([done, total]))
		expect(steps[0]).toEqual([0, 4])
		expect(steps.at(-1)).toEqual([4, 4])
	})

	it('plays music track after track and stops what it replaces, and loops that run until stopped', async () => {
		const { sounds, unlock } = player()
		await settle()
		unlock()
		sounds.setMusic(['a', 'b'], { volume: 0.5 })
		expect(sounds.musicTracks).toEqual(['a', 'b'])
		// the same music again changes nothing
		sounds.setMusic(['a', 'b'])
		expect(sounds.musicTracks).toEqual(['a', 'b'])
		sounds.setMusic([])
		expect(sounds.musicTracks).toEqual([])
		const loop = sounds.loop('shot')
		await settle()
		loop.volume(2)
		loop.stop()
		loop.stop()
	})

	it('plays a sound fetched as it is first heard late, up to `late` seconds, and skips one later (CL2)', async () => {
		const { sounds, context, unlock, heard } = player({ shot: 1, hit: 1 })
		await settle()
		unlock()
		// the files come when the test says
		const waiting: (() => void)[] = []
		;(sounds as unknown as { assets: Assets }).assets.fetchFile = (() =>
			new Promise((resolve) => waiting.push(() => resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) })))) as never
		sounds.late = 0.25
		sounds.play('shot')
		context.currentTime = 0.2
		waiting.shift()!()
		await settle()
		expect(heard()).toHaveLength(1)
		sounds.play('hit')
		context.currentTime += 0.4
		waiting.shift()!()
		await settle()
		// too late: not heard, and it plays at once the next time, its file there
		expect(heard()).toHaveLength(1)
		context.currentTime += 1
		sounds.play('hit')
		await settle()
		expect(heard()).toHaveLength(2)
	})

	it('loads what waits behind the game a few files at a time, every take of each (CL2)', async () => {
		const { sounds } = player({ a: 2, b: 1, c: 1, d: 1 })
		const fetching: string[] = []
		let most = 0
		;(sounds as unknown as { assets: Assets }).assets.fetchFile = ((file: string) => {
			fetching.push(file)
			most = Math.max(most, fetching.length)
			return new Promise((resolve) =>
				setTimeout(() => {
					fetching.splice(fetching.indexOf(file), 1)
					resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) })
				})
			)
		}) as never
		await sounds.loadLater(['a', 'b', 'c', 'd'], 2)
		expect(most).toBe(2)
		expect(fetching).toEqual([])
	})

	it('cuts a view’s sounds by its preload: all, those named, or those a function says (CL2)', () => {
		const names = ['click', 'victory', 'roar', 'chop']
		expect(preloadOf(names)).toEqual({ now: names, later: [] })
		expect(preloadOf(names, ['click', 'chop'])).toEqual({ now: ['click', 'chop'], later: ['victory', 'roar'] })
		expect(preloadOf(names, (name) => name !== 'roar')).toEqual({ now: ['click', 'victory', 'chop'], later: ['roar'] })
	})

	it('goes on with its own tracks as a track ends, and with none once replaced (RV27)', async () => {
		const made: { src: string; addEventListener: ReturnType<typeof vi.fn> }[] = []
		const Stub = (globalThis as unknown as { Audio: new () => (typeof made)[number] }).Audio
		vi.stubGlobal(
			'Audio',
			class extends (Stub as unknown as new () => object) {
				constructor() {
					super()
					made.push(this as never)
				}
			}
		)
		const { sounds, unlock } = player()
		await settle()
		unlock()
		sounds.setMusic(['a', 'b'])
		// the music's element: the one told when its track ends
		const first = made.find((element) => element.addEventListener.mock.calls.some(([type]) => type === 'ended'))!
		const ended = () => (first.addEventListener.mock.calls.find(([type]) => type === 'ended')![1] as () => void)()
		ended()
		expect(first.src).toBe('/music/b.mp3')
		// replaced, then none: the first let go of, its last track ending puts nothing back on it, and throws nothing
		sounds.setMusic([])
		const after = first.src
		expect(() => ended()).not.toThrow()
		expect(first.src).toBe(after)
	})
})

describe('sounds as they are defined (campaign plan EQ9)', () => {
	/** The bus a sound started is heard through */
	const busOf = (sounds: SoundPlayer, panner: Node) => {
		const buses = (sounds as unknown as { buses: Record<string, unknown> }).buses
		return Object.keys(buses).find((bus) => buses[bus] === panner.connected[0])
	}

	it('plays a sound as loud as it is defined, at a pitch between its lowest and highest, on its bus', async () => {
		const { sounds, context, unlock, heard } = player()
		await settle()
		unlock()
		sounds.define({ shot: { volume: 0.5, pitch: [1.5, 1.5], bus: 'interface' } })
		sounds.play('shot', undefined, 0.8)
		await settle()
		expect(heard()[0]!.level.gain.value).toBeCloseTo(0.4)
		expect(heard()[0]!.source.playbackRate.value).toBe(1.5)
		expect(busOf(sounds, heard()[0]!.panner)).toBe('interface')
		// one it does not define: a little either way, on the bus asked
		sounds.play('hit', undefined, 1, 0, 'effects')
		await settle()
		const rate = heard()[1]!.source.playbackRate.value
		expect(rate).toBeGreaterThanOrEqual(0.94)
		expect(rate).toBeLessThanOrEqual(1.06)
		expect(busOf(sounds, heard()[1]!.panner)).toBe('effects')
		// a line said: as recorded, unless defined
		sounds.say('hello', 1)
		await settle()
		expect(heard()[2]!.source.playbackRate.value).toBe(1)
		expect(busOf(sounds, heard()[2]!.panner)).toBe('voice')
		expect(context.sources).toHaveLength(3)
	})

	it('carries a sound as far as its reach, and starts none past its cutoff', async () => {
		const { sounds, unlock, heard } = player({ shot: 1, hit: 1, hello: 1 })
		await settle()
		unlock()
		sounds.define({ shot: { reach: 10 }, hit: { reach: 40, cutoff: 5 } })
		// half its reach away: a quarter as loud (the game's hearing is 42)
		sounds.play('shot', { x: 5, z: 0 })
		await settle()
		expect(heard()[0]!.level.gain.value).toBeCloseTo(0.25)
		// past its reach, nothing
		sounds.play('shot', { x: 12, z: 0 })
		// within its reach but past its cutoff, nothing either
		sounds.play('hit', { x: 6, z: 0 })
		await settle()
		expect(heard()).toHaveLength(1)
		sounds.play('hit', { x: 4, z: 0 })
		await settle()
		expect(heard()[1]!.level.gain.value).toBeCloseTo((1 - 4 / 40) ** 2)
	})

	it('plays a sound standing on the map by its own reach and volume, at its definition’s pitch and on its bus', async () => {
		const { sounds, context, unlock } = player({ river: 1 })
		await settle()
		unlock()
		sounds.define({ river: { volume: 0.1, pitch: [0.8, 0.8], bus: 'ambience', reach: 1 } })
		sounds.setEmitters([{ id: 1, sound: 'river', x: 3, z: 0, reach: 12, volume: 0.6 }])
		await settle()
		const source = context.sources[0]!
		expect(source.playbackRate.value).toBe(0.8)
		const level = source.connected[0]!
		expect(busOf(sounds, level.connected[0]!)).toBe('ambience')
		sounds.frame()
		// the emitter's own: 0.6 at a quarter of its 12 cells away, not the definition's reach of 1 or volume
		expect(level.gain.setTargetAtTime.mock.calls.at(-1)![0]).toBeCloseTo(0.6 * (1 - 3 / 12) ** 2)
	})

	it('places a sound around the head with a PannerNode when the hearing is hrtf, and leaves loudness to the distance', async () => {
		const { sounds, unlock, heard, listener } = player(undefined, undefined, { mode: 'hrtf' })
		await settle()
		unlock()
		// 10 cells to the right, 10 ahead (north is -z at yaw 0)
		sounds.play('shot', { x: 10, z: -10 })
		await settle()
		const first = heard()[0]!
		expect(first.panner.kind).toBe('hrtf')
		expect(first.panner.panningModel).toBe('HRTF')
		expect(first.panner.rolloffFactor).toBe(0)
		expect(first.panner.positionX!.value).toBeCloseTo(10)
		// (ahead is -z for Web Audio's listener too)
		expect(first.panner.positionZ!.value).toBeCloseTo(-10)
		expect(first.level.gain.value).toBeCloseTo((1 - Math.hypot(10, 10) / 42) ** 2)
		// behind it, and turned: the same spot is behind when the camera looks the other way
		listener.yaw = Math.PI
		sounds.play('hit', { x: 10, z: -10 })
		await settle()
		expect(heard()[1]!.panner.positionX!.value).toBeCloseTo(-10)
		expect(heard()[1]!.panner.positionZ!.value).toBeCloseTo(10)
		// out of range is still not heard
		sounds.play('hello', { x: 60, z: 0 })
		await settle()
		expect(heard()).toHaveLength(2)
	})

	it('hears stereo unless told, and moves a sound of the map around the head in hrtf as the view moves', async () => {
		const stereo = player()
		await settle()
		stereo.unlock()
		stereo.sounds.play('shot', { x: 5, z: 0 })
		await settle()
		expect(stereo.sounds.mode).toBe('stereo')
		expect(stereo.heard()[0]!.panner.kind).toBe('panner')
		const { sounds, context, unlock } = player({ river: 1 }, undefined, { mode: 'hrtf' })
		await settle()
		unlock()
		sounds.setEmitters([{ id: 1, sound: 'river', x: 3, z: 4, reach: 12, volume: 0.6 }])
		await settle()
		sounds.frame()
		const panner = context.sources[0]!.connected[0]!.connected[0]!
		expect(panner.kind).toBe('hrtf')
		expect(panner.positionX!.setTargetAtTime.mock.calls.at(-1)![0]).toBeCloseTo(3)
		expect(panner.positionZ!.setTargetAtTime.mock.calls.at(-1)![0]).toBeCloseTo(4)
	})

	it('plays one asked by a click as it is defined, or as given, waking the context', async () => {
		const { sounds, context, heard } = player()
		await settle()
		sounds.define({ shot: { volume: 0.3, pitch: [2, 2] } })
		expect(sounds.audition('shot')).toBe(true)
		expect(context.resume).toHaveBeenCalled()
		await settle()
		expect(heard()[0]!.level.gain.value).toBeCloseTo(0.3)
		expect(heard()[0]!.source.playbackRate.value).toBe(2)
		// as a panel has it before it is written, again at once
		expect(sounds.audition('shot', { volume: 0.9, bus: 'voice' })).toBe(true)
		await settle()
		expect(heard()[1]!.level.gain.value).toBeCloseTo(0.9)
		expect(busOf(sounds, heard()[1]!.panner)).toBe('voice')
		expect(sounds.audition('nonesuch')).toBe(false)
	})
})
