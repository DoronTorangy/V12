/**
 * Audio across the app (CA4), on a Web Audio that writes down what it is asked: one context for the app, the music alive
 * across a `goTo` and handed over with a crossfade, a scene's sounds ended with it and nothing else, a game's own buses,
 * the duck's depth and speed, a low-pass on pause, snapshots, the credits and a briefing through the buses
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fake } from '#client/api/testing'
import { createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import { creditsScene, menuScene, type GameScene, type Scene, type SceneContext, type StartedApp, startApp } from '@v12-engine/client/app'
import { AppContext } from '#client/app/appContext'
import { BriefingScreen } from '#client/app/MissionScreens.tsx'
import { AppMixer } from '#client/client/AppMixer'
import type { Assets } from '#client/client/assets'
import { ClientRuntime } from '#client/client/runtime'
import { SoundPlayer } from '#client/client/SoundPlayer'
import { KeptStorage } from '#client/client/storage'

type Param = { value: number; setTargetAtTime: ReturnType<typeof vi.fn> }
interface Node {
	kind: string
	gain: Param
	frequency: Param
	type?: string
	connected: Node[]
	disconnect: ReturnType<typeof vi.fn>
	connect: (to: Node) => Node
	start: ReturnType<typeof vi.fn>
	stop: ReturnType<typeof vi.fn>
}

let contexts: FakeContext[] = []
let audios: FakeAudio[] = []
const param = (): Param => ({ value: 1, setTargetAtTime: vi.fn() })
class FakeContext {
	currentTime = 0
	state = 'suspended'
	closed = false
	destination = this.node('destination')
	constructor() {
		contexts.push(this)
	}
	node(kind: string): Node {
		const node: Node = {
			kind,
			gain: param(),
			frequency: param(),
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
	createGain = () => this.node('gain')
	createStereoPanner = () => this.node('panner')
	createBufferSource = () => this.node('source')
	createBiquadFilter = () => this.node('filter')
	createDynamicsCompressor = () =>
		Object.assign(this.node('limiter'), { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() })
	createMediaElementSource = () => this.node('media')
	resume = vi.fn(() => ((this.state = 'running'), Promise.resolve()))
	suspend = vi.fn(() => Promise.resolve())
	close = vi.fn(() => ((this.state = 'closed'), Promise.resolve()))
}
class FakeAudio {
	preload = ''
	paused = true
	src: string
	listeners = new Map<string, () => void>()
	play = vi.fn(() => ((this.paused = false), Promise.resolve()))
	pause = vi.fn(() => void (this.paused = true))
	addEventListener = (type: string, listener: () => void) => void this.listeners.set(type, listener)
	constructor(src = '') {
		this.src = src
		audios.push(this)
	}
}

const assets = fake<Assets>({
	ready: Promise.resolve(),
	soundCount: () => 1,
	soundUrl: (name: string) => `/sounds/${name}.mp3`,
	musicUrl: (track: string) => `/music/${track}.mp3`,
	fetchFile: async () => ({ arrayBuffer: async () => new ArrayBuffer(1) }) as Response
})
const listener = () => ({ x: 0, z: 0, yaw: 0 })
const settled = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))
const click = () => window.dispatchEvent(new Event('pointerdown'))
/** The last value a param was sent to */
const target = (param: Param) => param.setTargetAtTime.mock.lastCall?.[0] as number | undefined
const memory = () => new KeptStorage(`mix-test-${Math.random()}`)

beforeEach(() => {
	contexts = []
	audios = []
	vi.stubGlobal('AudioContext', FakeContext)
	vi.stubGlobal('Audio', FakeAudio)
})
const apps: StartedApp[] = []
const mixers: AppMixer[] = []
const made = (mixer: AppMixer) => (mixers.push(mixer), mixer)
afterEach(() => {
	for (const app of apps.splice(0)) app.dispose()
	for (const mixer of mixers.splice(0)) mixer.dispose()
	document.body.replaceChildren()
	vi.unstubAllGlobals()
})

/** An app of scenes, cut from one to the next with nothing to wait on */
function app(scenes: Scene[], start: string) {
	const element = document.createElement('div')
	document.body.append(element)
	const started = startApp({ target: element, scenes, start, transition: 'cut', guards: false, storagePrefix: `app-${Math.random()}` })
	apps.push(started)
	return started
}
/** A scene that hands the test its way to the others */
const screen = (id: string, told?: (goTo: (to: string) => void) => void): Scene => ({
	id,
	name: id,
	open(element, context) {
		element.textContent = id
		told?.((to) => context.goTo(to))
		return () => {}
	}
})

describe('the music across a goTo', () => {
	it('keeps a menu’s music alive across the app’s scenes, on one context, and crossfades to other music', async () => {
		let go!: (to: string) => void
		const menu = menuScene({ id: 'home', name: 'Home', title: 'Home', buttons: [], music: '/theme.mp3' })
		const started = app([menu, screen('plain', (given) => (go = given)), screen('other')], 'plain')
		await settled()
		// nothing fetched, no context made, for a scene with nothing to say of sound
		expect(contexts).toHaveLength(0)
		go('home')
		await vi.waitFor(() => expect(contexts).toHaveLength(1), { timeout: 3000 })
		const mixer = await started.runtime.mixer()
		const theme = audios[0]!
		expect(theme.src).toBe('/theme.mp3')
		click()
		expect(theme.play).toHaveBeenCalled()
		const gain = mixer.playingMusic()!.gain as unknown as Node
		// a scene with nothing to say of music: what plays goes on, the same element and node, on the same context
		go('other')
		await settled(60)
		expect(document.body.textContent).toContain('other')
		expect(mixer.playingMusic()!.element).toBe(theme as unknown as HTMLAudioElement)
		expect(gain.disconnect).not.toHaveBeenCalled()
		expect(theme.pause).not.toHaveBeenCalled()
		expect(contexts).toHaveLength(1)
		// other music: this one fades under it, the next comes in, and nothing is cut before the fade is over
		mixer.setMusic(['/battle.mp3'], { crossfade: 0.01 })
		expect(target(gain.gain)).toBe(0)
		expect(theme.pause).not.toHaveBeenCalled()
		const next = mixer.playingMusic()!.gain as unknown as Node
		expect(next.gain.value).toBe(0)
		expect(target(next.gain)).toBe(1)
		await settled(30)
		expect(theme.pause).toHaveBeenCalled()
		expect(gain.disconnect).toHaveBeenCalled()
	})

	it('carries the music on where a game plays the same files, and fades a game’s out as it ends with none after it', () => {
		const mixer = made(new AppMixer({ storage: memory() }))
		mixer.setMusic(['/music/theme.mp3'])
		const playing = mixer.playingMusic()!.element
		const game = new SoundPlayer(listener, {}, assets, undefined, memory(), mixer)
		// the menu's named by its address, the game's by its name: the same file
		game.setMusic(['theme'], { crossfade: 2 })
		expect(mixer.playingMusic()!.element).toBe(playing)
		expect(audios).toHaveLength(1)
		// the next game plays it too: the first one going does not take it along
		const next = new SoundPlayer(listener, {}, assets, undefined, memory(), mixer)
		next.setMusic(['theme'])
		game.dispose()
		expect(mixer.playingMusic()?.element).toBe(playing)
		const gain = mixer.playingMusic()!.gain as unknown as Node
		next.dispose()
		expect(target(gain.gain)).toBe(0)
		expect(mixer.musicTracks).toEqual([])
		expect(contexts[0]!.close).not.toHaveBeenCalled()
	})

	it('a player with no mixer given has one of its own, closed with it', () => {
		const sounds = new SoundPlayer(listener, {}, assets, undefined, memory())
		sounds.setMusic(['a'])
		sounds.dispose()
		expect(contexts[0]!.close).toHaveBeenCalled()
		expect(audios[0]!.pause).toHaveBeenCalled()
	})

	it('a menu’s game behind it starts no music of its own under the menu’s', async () => {
		let given: SceneContext['client'] | undefined
		const behind = fake<GameScene>({
			id: 'behind',
			name: 'behind',
			load: (context: SceneContext) => {
				given = context.client
				return new Promise(() => {})
			}
		})
		const { playScene } = await import('@v12-engine/client/app')
		behind.open = (element, context) => playScene(behind, element, context, { keepsMusic: true })
		const runtime = new ClientRuntime()
		const element = document.body.appendChild(document.createElement('div'))
		const stop = behind.open(element, {
			args: {},
			goTo: (() => {}) as never,
			scenes: fake({}),
			runtime,
			hold: () => () => {},
			render: (place, component) => render(() => <AppContext.Provider value={{ runtime }}>{component()}</AppContext.Provider>, place)
		})
		await vi.waitFor(() => expect(given).toBeDefined(), { timeout: 8000 })
		expect(given!.keepsMusic).toBe(true)
		stop()
	}, 15000)
})

describe('a scene’s sound under the app’s', () => {
	it('fades what it plays and leaves the buses, the context and the player’s mix standing', async () => {
		vi.useFakeTimers()
		try {
			const mixer = made(new AppMixer({ storage: memory() }))
			const sounds = new SoundPlayer(listener, {}, assets, undefined, memory(), mixer)
			const own = (sounds as unknown as { buses: Record<string, Node> }).buses.effects!
			expect(own).not.toBe(mixer.node('effects'))
			expect(own.connected).toEqual([mixer.node('effects')])
			sounds.dispose()
			expect(target(own.gain)).toBe(0)
			vi.advanceTimersByTime(400)
			expect(own.disconnect).toHaveBeenCalled()
			expect(contexts[0]!.close).not.toHaveBeenCalled()
			// the next scene's on the same context
			const after = new SoundPlayer(listener, {}, assets, undefined, memory(), mixer)
			expect(contexts).toHaveLength(1)
			after.dispose()
		} finally {
			vi.useRealTimers()
		}
	})

	it('puts back what it set on the mix as it goes: a cinematic’s scale, its pause, its snapshot', () => {
		const mixer = made(new AppMixer({ storage: memory(), onPause: { lowpass: 700 }, snapshots: { inside: { buses: { ambience: 0.5 } } } }))
		const sounds = new SoundPlayer(listener, {}, assets, undefined, memory(), mixer)
		const music = mixer.node('music') as unknown as Node
		sounds.scale('music', 0.5)
		expect(target(music.gain)).toBeCloseTo(mixer.level('music') * 0.5)
		sounds.paused(true)
		expect(mixer.paused).toBe(true)
		mixer.recall('inside', 0.5, sounds)
		const ambience = mixer.node('ambience') as unknown as Node
		expect(target(ambience.gain)).toBeCloseTo(mixer.level('ambience') * 0.5)
		sounds.dispose()
		expect(target(music.gain)).toBeCloseTo(mixer.level('music'))
		expect(mixer.paused).toBe(false)
		expect(target(ambience.gain)).toBeCloseTo(mixer.level('ambience'))
	})
})

describe('the mixer', () => {
	it('makes no context until a sound needs one, and starts allowed where the page was clicked before it was fetched', () => {
		const mixer = made(new AppMixer({ storage: memory() }))
		expect(contexts).toHaveLength(0)
		expect(mixer.unlocked).toBe(false)
		click()
		expect(mixer.unlocked).toBe(true)
		void mixer.context
		expect(contexts).toHaveLength(1)
		expect(contexts[0]!.resume).toHaveBeenCalled()
	})

	it('has buses of a game’s own: a volume of the player’s, kept, into another bus, ducking as it says', () => {
		const storage = memory()
		const mixer = made(new AppMixer({ storage, buses: { radio: { label: 'Radio', level: 0.6, into: 'voice', ducks: true } } }))
		expect(mixer.levels().radio).toBeCloseTo(0.6)
		expect(mixer.label('radio')).toBe('Radio')
		expect(mixer.label('music')).toBeUndefined()
		const radio = mixer.node('radio') as unknown as Node
		expect(radio.gain.value).toBeCloseTo(0.6)
		expect(radio.connected).toEqual([mixer.node('voice')])
		const told = vi.fn()
		mixer.listen(told)
		mixer.bus('radio').setLevel(0.2)
		expect(told).toHaveBeenCalled()
		expect(target(radio.gain)).toBeCloseTo(0.2)
		// what the player set stands in the next game, over what is declared
		expect(made(new AppMixer({ storage, buses: { radio: { level: 0.6 } } })).level('radio')).toBeCloseTo(0.2)
		mixer.speak(true)
		expect(target(radio.gain)).toBeCloseTo(0.2 * 0.35)
		// a sound played on it goes there
		const sounds = new SoundPlayer(listener, {}, assets, undefined, memory(), mixer)
		sounds.scale('radio', 1)
		sounds.dispose()
	})

	it('adds a bus to what the HUD is told as it is declared after a game began', () => {
		const mixer = made(new AppMixer({ storage: memory() }))
		const told = vi.fn()
		mixer.listen(told)
		mixer.bus('radio')
		expect(told).toHaveBeenCalledTimes(1)
		expect(Object.keys(mixer.levels())).toEqual(['master', 'music', 'effects', 'voice', 'ambience', 'interface', 'radio'])
	})

	it('ducks as deep and as fast as it is told, under whichever bus speaks', () => {
		const mixer = made(new AppMixer({ storage: memory(), duck: { to: 0.1, over: 1.5 }, buses: { radio: { speaks: true } } }))
		const music = mixer.node('music') as unknown as Node
		mixer.speak(true)
		expect(music.gain.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(mixer.level('music') * 0.1)
		expect(music.gain.setTargetAtTime.mock.lastCall?.[2]).toBeCloseTo(0.5)
		expect(mixer.speaks('radio')).toBe(true)
		expect(mixer.speaks('effects')).toBe(false)
		mixer.speak(false)
		expect(target(music.gain)).toBeCloseTo(mixer.level('music'))
	})

	it('holds the whole mix under what a speaker takes, and leaves what is quieter as loud as it was', () => {
		const mixer = made(new AppMixer({ storage: memory() }))
		const context = mixer.context as unknown as FakeContext
		const { master } = (mixer as unknown as { made: { master: Node } }).made
		const [limiter] = master.connected as (Node & Record<'threshold' | 'knee' | 'ratio', { value: number }>)[]
		expect(limiter.kind).toBe('limiter')
		const [level] = limiter.connected as Node[]
		expect(level.connected).toEqual([context.destination])
		// what a browser's compressor gives out for so many dB in (Web Audio, 1.19: a straight knee, then its make-up gain)
		const over = (dB: number) => Math.max(dB - limiter.threshold.value, 0) * (1 - 1 / limiter.ratio.value)
		const heard = (dB: number) => dB - over(dB) + 0.6 * over(0) + 20 * Math.log10(level.gain.value)
		expect(limiter.knee.value).toBe(0)
		expect(heard(-20)).toBeCloseTo(-20)
		expect(heard(-4)).toBeCloseTo(-4)
		expect(heard(12)).toBeLessThan(0)
	})

	it('hears everything through a low-pass on pause, only where the game says one, held by everyone who paused', () => {
		const plain = made(new AppMixer({ storage: memory() }))
		void plain.context
		plain.pause(true)
		expect((plain as unknown as { filter?: unknown }).filter).toBeUndefined()

		const mixer = made(new AppMixer({ storage: memory(), onPause: { lowpass: 600, over: 0.9 } }))
		const context = mixer.context as unknown as FakeContext
		const a = {}
		const b = {}
		mixer.pause(true, a)
		mixer.pause(true, b)
		const filter = (mixer as unknown as { filter: Node }).filter
		expect(filter.type).toBe('lowpass')
		// (into the limiter, as the mix without it: it is the last thing before the speakers)
		const [limiter] = filter.connected as Node[]
		expect(limiter.kind).toBe('limiter')
		expect((limiter.connected[0] as Node).connected).toEqual([context.destination])
		expect(filter.frequency.setTargetAtTime.mock.lastCall?.[0]).toBe(600)
		expect(filter.frequency.setTargetAtTime.mock.lastCall?.[2]).toBeCloseTo(0.3)
		mixer.pause(false, a)
		expect(target(filter.frequency)).toBe(600)
		mixer.pause(false, b)
		expect(target(filter.frequency)).toBe(22050)
	})

	it('goes to a snapshot by its name and back: over the player’s volumes, which it does not keep', () => {
		const storage = memory()
		const mixer = made(new AppMixer({ storage }))
		const ambience = mixer.node('ambience') as unknown as Node
		mixer.snapshot('inside', { buses: { ambience: 0.3 }, lowpass: 900 })
		mixer.recall('inside', 0.6)
		expect(target(ambience.gain)).toBeCloseTo(mixer.level('ambience') * 0.3)
		expect(ambience.gain.setTargetAtTime.mock.lastCall?.[2]).toBeCloseTo(0.2)
		const filter = (mixer as unknown as { filter: Node }).filter
		expect(target(filter.frequency)).toBe(900)
		// the mix as it stands, kept under a name
		expect(mixer.snapshot('now')).toEqual({ buses: { ambience: 0.3 }, lowpass: 900 })
		mixer.recall()
		expect(target(ambience.gain)).toBeCloseTo(mixer.level('ambience'))
		expect(target(filter.frequency)).toBe(22050)
		mixer.recall('now')
		expect(target(ambience.gain)).toBeCloseTo(mixer.level('ambience') * 0.3)
		expect(() => mixer.recall('nowhere')).toThrow('nowhere')
		expect(storage.read('mix')).toBeNull()
	})

	it('holds everything where it is, music too, until let go', () => {
		const mixer = made(new AppMixer({ storage: memory() }))
		click()
		mixer.setMusic(['/a.mp3'])
		mixer.hold(true)
		expect(audios[0]!.paused).toBe(true)
		audios[0]!.play.mockClear()
		click()
		expect(audios[0]!.play).not.toHaveBeenCalled()
		mixer.hold(false)
		expect(audios[0]!.play).toHaveBeenCalled()
	})

	it('goes as the runtime does: asked again, the same one', async () => {
		const runtime = new ClientRuntime({ storagePrefix: 'mixer-runtime', mixer: { crossfade: 5 } })
		const mixer = await runtime.mixer()
		expect(await runtime.mixer()).toBe(mixer)
		expect(mixer.crossfade).toBe(5)
		void mixer.context
		runtime.dispose()
		await settled()
		expect(contexts[0]!.close).toHaveBeenCalled()
	})
})

describe('the app’s screens through the buses', () => {
	it('plays the credits’ music as the mixer’s, faded in and let go of as they end', async () => {
		let go!: (to: string) => void
		const credits = creditsScene({ sections: [], music: '/credits.mp3' })
		const started = app([credits, screen('plain', (given) => (go = given))], 'plain')
		await settled()
		go('credits')
		await vi.waitFor(async () => expect((await started.runtime.mixer()).musicTracks).toEqual(['/credits.mp3']), { timeout: 3000 })
		const mixer = await started.runtime.mixer()
		const gain = mixer.playingMusic()!.gain as unknown as Node
		go('plain')
		await vi.waitFor(() => expect(mixer.musicTracks).toEqual([]), { timeout: 3000 })
		expect(target(gain.gain)).toBe(0)
	})

	it('says a briefing’s voice on the voice bus, the music going down under it, and stops it as the screen goes', async () => {
		const runtime = new ClientRuntime({ storagePrefix: 'mixer-briefing' })
		const mixer = await runtime.mixer()
		const music = mixer.node('music') as unknown as Node
		const [shown, setShown] = createSignal(true)
		const element = document.body.appendChild(document.createElement('div'))
		const undo = render(
			() => (
				<AppContext.Provider value={{ runtime }}>
					{shown() ? <BriefingScreen campaign='c' mission='m' text='t' voice='/brief.mp3' begin={() => {}} back={() => {}} /> : null}
				</AppContext.Provider>
			),
			element
		)
		await settled()
		const voice = audios.find((audio) => audio.src === '/brief.mp3')!
		expect(voice.play).toHaveBeenCalled()
		expect(target(music.gain)).toBeCloseTo(mixer.level('music') * 0.35)
		setShown(false)
		expect(voice.pause).toHaveBeenCalled()
		expect(target(music.gain)).toBeCloseTo(mixer.level('music'))
		undo()
		runtime.dispose()
	})

	it('ends a file played once it is over, with the duck', async () => {
		const mixer = made(new AppMixer({ storage: memory() }))
		const music = mixer.node('music') as unknown as Node
		const file = mixer.playFile('/line.mp3')
		expect(target(music.gain)).toBeCloseTo(mixer.level('music') * 0.35)
		audios[0]!.listeners.get('ended')!()
		await file.ended
		expect(target(music.gain)).toBeCloseTo(mixer.level('music'))
		// on a bus that does not speak: nothing goes down
		music.gain.setTargetAtTime.mockClear()
		mixer.playFile('/tick.mp3', { bus: 'interface' })
		expect(music.gain.setTargetAtTime).not.toHaveBeenCalled()
	})
})
