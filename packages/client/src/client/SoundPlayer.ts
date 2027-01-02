import { errorFields, type Logger, type Vec2 } from '@v12-engine/engine'
import { clientLog } from './log'
import { type KeptStorage, pageStorage } from './storage'
import { type Assets, shared } from './assets'
import { AppMixer } from './AppMixer'
import { type Bus, BUSES } from './mix'
import { DEFAULT_LIMITS, type Limits } from './limits'
import type { SoundLevels } from './ui'
import type { MapEmitter } from '#client/client/maps/looks'
import { type CutMediaSound, type CutMusic, MediaSound, PlayedSound, type SoundPlay } from './playedSound'
import type { SoundDef } from './soundDefs'
import { type Heard, type HearingMode, type Placing, placing, put } from './placing'
import { fireCatchSound, fireCrackleSound } from './fireSounds'

/** Where the player hears from: the point the camera looks at, and which way it looks */
export interface Listener {
	x: number
	z: number
	/** Rotation around the vertical axis. 0 looks north */
	yaw: number
}

/**
 * How far sounds carry: beyond `range` from the listener nothing is heard, at `side` to one side it is all the way there
 *
 * @beta
 */
export interface Hearing {
	/** How far a sound carries, in cells: `HEARING` when left out */
	range?: number
	/** How far to a side a sound is all the way left or right of the listener, in cells: `SIDE` when left out */
	side?: number
	/**
	 * How a sound's direction is heard: `stereo` to the left or right (cheap, the default), or `hrtf` around the head,
	 * in front and behind too, a `PannerNode` each sound (best over headphones; it costs CPU for every sound playing,
	 * see docs/sound.md)
	 */
	mode?: HearingMode
}

const HEARING = 42
const SIDE = 28
/** A sound is not started again within this many seconds, so a volley is not a wall of noise */
const REPEAT = 0.06
/** Seconds what a scene plays takes to fade as it goes, where the app's sound goes on (`mixer`) */
const LEAVING = 0.3
/** Seconds a sound whose file is not there yet may start late (`SoundSet.late`) */
const LATE = 0.25
/** Files fetched at once by `loadLater`: the game's own fetches go on beside them */
const LATER_AT_ONCE = 3
/** How much higher or lower a sound plays each time, where its definition does not say: a little either way */
const PITCH: readonly [number, number] = [0.94, 1.06]
/** A line said is heard as it was recorded, where its definition does not say */
const SAID: readonly [number, number] = [1, 1]

/**
 * Plays sounds with Web Audio: louder near the middle of the view, to the left or right of it, music and ambience in
 * the background. Each kind of sound goes through a bus of its own, with a volume the player sets (see `AudioMix`),
 * and music and ambience go quieter while someone speaks. The buses, the volumes and the music are its mixer's
 * (`AppMixer`): the app's, which it attaches to as a scene of it and which goes on after it, or one of its own. Browsers
 * only let a page make sound once the player has clicked or pressed a key in it, so everything waits for that.
 */
/**
 * A sound that loops (`SoundPlayer.loop`): how loud, and stopping it
 *
 * @beta
 */
export interface SoundLoop {
	/** Sets the loop's volume to `level`, 0 to 1 and over */
	volume(level: number): void
	/** Stops the loop; it cannot be started again */
	stop(): void
}

/** A sound of the map's playing at its place: its level, which side it is heard from, and whose it is (`setEmitters`) */
interface Emitting {
	emitter: MapEmitter
	level: GainNode
	panner: Placing
	source?: AudioBufferSourceNode
	group: string
}

/**
 * How one play of a sound differs from the others of its name (`SoundSet.mixFor`, `SoundPlayer.play`)
 *
 * @beta
 */
export interface SoundTweak {
	/** The least share of its loudness distance leaves it, 0 to 1. With any, it is heard however far the view is */
	floor?: number
	/** How much faster, and so higher, over what its definition says (1) */
	rate?: number
	/** Not crowded out: others of its name begun just before do not silence it, nor does a full set of voices */
	first?: boolean
}

/** Voices there are above the limit for what is not to be crowded out */
const SPARE = 8

/**
 * Plays sounds of the game for a listener: the mix, the buses, the music and where each sound is on the map
 *
 * @beta
 */
export class SoundPlayer {
	/** The app's sound, or its own (`attached` says): the context, the volumes, the buses and the music */
	readonly mixer: AppMixer
	private readonly attached: boolean
	/** Where what it plays goes, by bus: the mixer's own, or a level of this scene's over each, to fade as it goes */
	private readonly buses = {} as Record<Bus, GainNode>
	private readonly range: number
	private readonly side: number
	/** How a sound's direction is heard (`Hearing.mode`) */
	readonly mode: HearingMode
	private readonly ambience: AudioBufferSourceNode[] = []
	/** The ambience playing, by name: begun again where the sound plays into another context (`moved`) */
	private ambient: string[] = []
	private readonly buffers = new Map<string, Promise<AudioBuffer | undefined>>()
	/** How long each file loaded is, in seconds, by its address: known once it is decoded */
	private readonly lengths = new Map<string, number>()
	/** Sounds made in code rather than read from a file, by name (`make`) */
	private readonly made = new Map<string, (context: BaseAudioContext) => AudioBuffer>([
		['rustle', rustleSound],
		['foliage-fire', fireCrackleSound],
		['foliage-catch', fireCatchSound]
	])
	private readonly started = new Map<string, number>()
	/** The file each sound played the last time, not to play it twice in a row */
	private readonly last = new Map<string, number>()
	/** Until when each speaker talks */
	private readonly speaking = new Map<number, number>()
	/** Settles once it is known how many files each sound has */
	private readonly listed: Promise<void>
	private known = false
	private voices = 0
	/** The buses a cinematic scaled (`scale`): as they were again as the scene goes */
	private readonly scaled = new Set<Bus>()
	/** Its sounds started and not over: stopped as it goes */
	private readonly live = new Set<AudioBufferSourceNode>()
	private gone = false
	private readonly unlisten: () => void
	private readonly unmoved: () => void
	/** Sounds that keep playing at places of the map, each as loud as it is heard from where the player listens */
	private emitters: Emitting[] = []
	/** How each sound is played, by its name (`define`) */
	private defs: Readonly<Record<string, SoundDef>> = {}

	/** Where it says what went wrong: the log of the game it is part of, once that has taken it (`GameClient.log`) */
	log: Logger = clientLog
	/**
	 * Seconds a sound may start late where its file is not there yet (fetched as it is first heard): one later than that
	 * is skipped, as a blow heard after the fight is worse than none (`SoundSet.late`)
	 */
	late = LATE

	constructor(
		private readonly listener: () => Listener,
		hearing: Hearing = {},
		/** Where the files are: the game's own folder, then the shared one */
		private readonly assets: Assets = shared(),
		/** The client's caps: how many sounds play at once */
		private readonly limits: Limits = DEFAULT_LIMITS,
		/** Where the player's mix is kept: the app's (`ClientRuntime.storage`) */
		storage: KeptStorage = pageStorage,
		/** The app's sound this is a scene of (`ClientRuntime.mixer`): one of its own when left out */
		mixer?: AppMixer
	) {
		this.range = hearing.range ?? HEARING
		this.side = hearing.side ?? SIDE
		this.mode = hearing.mode ?? 'stereo'
		this.attached = !!mixer
		this.mixer = mixer ?? new AppMixer({ storage })
		this.unlisten = this.mixer.listen(() => this.onMix?.(this.mixer.isMuted, this.levels()))
		this.unmoved = this.mixer.onContext((filmed) => this.moved(filmed))
		for (const bus of BUSES) this.out(bus)
		this.listed = assets.ready.then(() => {
			this.known = true
		})
	}

	/** What it plays in: the mixer's, the speakers' or a film's (`AppMixer.playInto`) */
	private get context(): AudioContext {
		return this.mixer.context
	}

	/**
	 * The sound plays into another context, a film's or the speakers' again: its buses there, and what plays all the time
	 * (the ambience, the sounds of the map's places, the loops) begun again in it. What was playing once stays where it was
	 */
	private moved(filmed: boolean): void {
		if (this.gone) return
		// (times of the context before mean nothing in this one)
		this.started.clear()
		this.speaking.clear()
		if (filmed) this.voicesBefore = this.voices
		else for (const sound of [...this.handled]) if (sound.context !== this.context) sound.stop()
		this.voices = filmed ? 0 : this.voicesBefore
		for (const bus of Object.keys(this.buses)) delete this.buses[bus]
		for (const bus of BUSES) this.out(bus)
		for (const source of this.ambience.splice(0)) source.stop()
		const names = this.ambient
		this.ambient = []
		this.playAmbience(names)
		for (const group of new Set(this.emitters.map((entry) => entry.group)))
			this.setEmitters(
				this.emitters.filter((entry) => entry.group === group).map((entry) => entry.emitter),
				group
			)
		for (const loop of this.loops) loop.begin()
	}
	private voicesBefore = 0

	/** Where what it plays on a bus goes */
	private out(bus: Bus): GainNode {
		let node = this.buses[bus]
		if (node) return node
		node = this.mixer.node(bus)
		if (this.attached) {
			const own = this.context.createGain()
			own.connect(node)
			node = own
		}
		this.buses[bus] = node
		return node
	}

	/**
	 * How each sound is played from now on, by its name (`GameView.sounds.defs`, with the game's `sounds.json` laid over them):
	 * its volume, how much higher or lower each time, how far it carries and where it is cut off, its bus. Those before
	 * go; none for every sound as what plays it asks. A sound standing on the map takes it as it is put there again
	 */
	define(defs: Readonly<Record<string, SoundDef>> = {}): void {
		this.defs = defs
	}

	/** How a sound is played, as it is defined (`define`): nothing said for one it does not say */
	defOf(name: string): SoundDef {
		return this.defs[name] ?? {}
	}

	/** Whether all sound is off, as the mixer has it */
	get isMuted(): boolean {
		return this.mixer.isMuted
	}

	/** Told of the player's mix each time it is set (`setMuted`, `setLevel`): what the HUD shows of it (`ui.muted`, `ui.levels`) */
	onMix?: (muted: boolean, levels: SoundLevels) => void

	/** The volumes the player set, of everything and of each bus */
	levels(): SoundLevels {
		return this.mixer.levels()
	}

	/** Turns all sound off or on again. Remembered for the next game */
	setMuted(muted: boolean): void {
		this.mixer.setMuted(muted)
	}

	/** The volume of a bus, or of everything, 0..1 */
	level(bus: Bus | 'master'): number {
		return this.mixer.level(bus)
	}

	/** Sets the volume of a bus, or of everything. Remembered for the next game */
	setLevel(bus: Bus | 'master', level: number): void {
		this.mixer.setLevel(bus, level)
	}

	/**
	 * A bus at `level` of the player's volume for it (1 as they set it), eased over `seconds`: a cinematic's say over the
	 * mix (D1), never kept with the player's settings, and as it was once this is gone
	 */
	scale(bus: Bus, level: number, seconds = 0): void {
		this.scaled.add(bus)
		this.mixer.scale(bus, level, seconds)
	}

	/** Whether this game is paused, for what the mix does then (`AppMixer.onPause`): over as it goes */
	paused(on: boolean): void {
		this.mixer.pause(on, this)
	}

	/** The music playing now: its tracks, none for none */
	get musicTracks(): string[] {
		return this.mixer.musicTracks
	}

	/** The music playing now, as code reaches it (`CutMusic`): its element, its volume's node. None for none */
	playingMusic(): CutMusic | undefined {
		return this.mixer.playingMusic()
	}

	/** The music's own volume (0 to 1), eased over `seconds` */
	musicVolume(level: number, seconds = 0): void {
		this.mixer.musicVolume(level, seconds)
	}

	/**
	 * Holds every sound, music too, where it is, or lets them go on: the map editor's own while a game is played over it,
	 * whose keys and clicks would otherwise wake them
	 */
	hold(held: boolean): void {
		this.mixer.hold(held)
	}

	/**
	 * Quiets this scene's sounds alone, or lets them be heard again, while the app's go on (`GameClient.rest`): the game
	 * behind a menu, asleep under what plays over it. All of them, where it has a mixer of its own
	 */
	quiet(on: boolean): void {
		if (!this.attached) return this.mixer.hold(on)
		for (const gain of Object.values(this.buses)) gain.gain.setTargetAtTime(on ? 0 : 1, this.context.currentTime, LEAVING / 3)
	}

	private get over(): boolean {
		return this.gone || this.context.state === 'closed'
	}

	/**
	 * Plays one of the files of a sound. `at` is where it comes from on the map, left out for what is not in the
	 * world, like a click. `delay` is in seconds from now. Effects unless another bus is said
	 */
	play(name: string | undefined, at?: Vec2, volume = 1, delay = 0, bus: Bus = 'effects', tweak?: SoundTweak): void {
		this.schedule(name, at, volume, delay, bus, tweak)
	}

	/**
	 * `play`, giving back a function that calls the sound off, before it starts or while it plays (a blow's sound whose
	 * swing was cut short), or nothing when there was nothing to play
	 */
	schedule(name: string | undefined, at?: Vec2, volume = 1, delay = 0, bus: Bus = 'effects', tweak: SoundTweak = {}): (() => void) | undefined {
		const count = this.countOf(name)
		const def = name ? this.defOf(name) : {}
		const heard = count ? this.heardAt(at, volume * (def.volume ?? 1), def, tweak.floor) : undefined
		if (!name || !heard) return undefined
		const when = this.context.currentTime + delay
		// (what is not to be crowded out is counted apart from the others of its name)
		const key = tweak.first ? `first:${name}` : name
		if (when - (this.started.get(key) ?? -Infinity) < REPEAT || this.voices >= this.limits.voices + (tweak.first ? SPARE : 0)) return undefined
		this.started.set(key, when)
		// a little higher or lower each time, as its definition says
		return this.start(this.pick(name, count), heard, when, rateOf(def, PITCH) * (tweak.rate ?? 1), def.bus ?? bus)
	}

	/**
	 * Plays a sound as it is defined (`define`), or as `def` says, at once and from nowhere on the map: what a click on
	 * a Play button asks (the editor's Sounds panel), so it wakes the player as that click would. Heard through the
	 * player's mix as any other; not kept from playing again so soon. Whether there was a file of it to play
	 */
	audition(name: string, def: SoundDef = this.defOf(name)): boolean {
		this.mixer.resume()
		if (this.over) return false
		const count = this.made.has(name) ? 1 : this.known ? this.assets.soundCount(name) : 0
		if (!count) return false
		this.start(
			this.pick(name, count),
			{ gain: def.volume ?? 1, pan: 0, right: 0, behind: 0 },
			this.context.currentTime,
			rateOf(def, PITCH),
			def.bus ?? 'effects'
		)
		return true
	}

	/**
	 * Plays one of the files of a sound, held (CN50): what a cinematic plays, reached by code while it plays
	 * (`CutSound`: stopped, faded, filtered, paused, its nodes). Shaped as `play` says (`SoundPlay`): its volume, rate, side,
	 * where in the file, looped, faded in, filtered, with a reverb or an echo. Heard while the player muted the game (as
	 * nothing: the mix is silent), so that it lasts as long as its file all the same; nothing before the first click or
	 * key, of a sound there is no file of, or too far to hear
	 */
	sound(name: string, play: SoundPlay = {}): PlayedSound | undefined {
		if (!this.mixer.unlocked || this.over) return undefined
		const count = this.made.has(name) ? 1 : this.known ? this.assets.soundCount(name) : 0
		// as it is defined, under what the cinematic says of it
		const def = this.defOf(name)
		// where it is heard from, apart from its own volume and side: moved there again as it moves (`CutSound.at`)
		const heard = count ? this.heardAt(play.at, 1, def) : undefined
		if (!heard) return undefined
		const bus = play.bus ?? def.bus ?? 'effects'
		if (def.volume !== undefined) play = { ...play, volume: (play.volume ?? 1) * def.volume }
		this.voices++
		let spoken = false
		const sound = new PlayedSound(
			this.context,
			name,
			bus,
			this.out(bus),
			play,
			{
				begin: () => {
					// a line said turns the music and the ambience down while it lasts
					if (!this.mixer.speaks(bus)) return
					spoken = true
					this.mixer.speak(true)
				},
				end: () => {
					this.voices--
					this.handled.delete(sound)
					if (spoken) this.mixer.speak(false)
				},
				hear: (at) => this.heardAt(at, 1, def)
			},
			heard,
			this.mode
		)
		this.handled.add(sound)
		sound.load(this.buffer(this.pick(name, count)), this.context.currentTime, play.late ? this.late : undefined)
		return sound
	}

	/** The sounds played with a handle, playing (`sound`): stopped as the player goes */
	private readonly handled = new Set<PlayedSound>()

	/** The page's elements heard through the sound (`media`), each made once: an element is heard through one only */
	private readonly media = new WeakMap<HTMLMediaElement, MediaSound>()

	/**
	 * A `<video>` or `<audio>` of the page heard through the sound (CN52): on `bus`, so that the player's volumes and
	 * mute are its, at full volume (the element's own left at 1 by who plays it), nothing of code's in it. The same each
	 * time for an element; none where the page will not (the element heard through another context already)
	 */
	routeMedia(element: HTMLMediaElement, bus: Bus = 'effects'): CutMediaSound | undefined {
		if (this.over) return undefined
		let sound = this.media.get(element)
		if (!sound) {
			try {
				sound = new MediaSound(this.context, element)
			} catch (error) {
				this.log.warn('sound', 'a video is heard as the page plays it, not through the game’s sound', { error: errorFields(error) })
				return undefined
			}
			this.media.set(element, sound)
		}
		sound.route(bus, this.out(bus))
		return sound
	}

	/**
	 * Lets someone say one of the lines of a sound, the way it was recorded. A speaker says one line at a time, and keeps
	 * quiet for `rest` seconds after it: what it is asked to say in the meantime is left unsaid, unless it has to be (`always`)
	 */
	say(name: string | undefined, speaker: number, options: { at?: Vec2; volume?: number; rest?: number; always?: boolean } = {}): void {
		const count = this.countOf(name)
		const def = name ? this.defOf(name) : {}
		const heard = count ? this.heardAt(options.at, (options.volume ?? 1) * (def.volume ?? 1), def) : undefined
		if (!name || !heard || this.voices >= this.limits.voices) return
		const now = this.context.currentTime
		if (!options.always && now < (this.speaking.get(speaker) ?? -Infinity) + (options.rest ?? 0)) return
		// how long the line is shows once the file is there
		this.speaking.set(speaker, now + 1.5)
		// who is done speaking is forgotten, now and then: units come and go for as long as a game lasts
		if (this.speaking.size > 256) for (const [who, until] of this.speaking) if (until < now) this.speaking.delete(who)
		this.start(this.pick(name, count), heard, now, rateOf(def, SAID), def.bus ?? 'voice', (seconds) =>
			this.speaking.set(speaker, this.context.currentTime + seconds)
		)
	}

	/**
	 * A sound made in code, by its name, in place of a file of that name: played as any other (`play`, `loop`). The
	 * client's own are `rustle`, of moving through tall grass (`FoliageLook.sound`), and `foliage-fire` and
	 * `foliage-catch`, of grass burning and catching (`FoliageFireLook`)
	 */
	make(name: string, build: (context: BaseAudioContext) => AudioBuffer): void {
		this.made.set(name, build)
		this.buffers.delete(`made:${name}`)
	}

	/** How many files a sound has. None while nothing may play */
	private countOf(name: string | undefined): number {
		if (!name || this.mixer.isMuted || !this.mixer.unlocked || this.over) return 0
		if (this.made.has(name)) return 1
		return this.known ? this.assets.soundCount(name) : 0
	}

	/**
	 * How loud something is where the player listens from, and how far to one side: as far as its definition says it
	 * carries (the game's hearing where it does not). Nothing when it is too far to hear, or past its cutoff
	 */
	private heardAt(at: Vec2 | undefined, volume: number, def: SoundDef = {}, floor = 0): Heard | undefined {
		if (!at) return { gain: volume, pan: 0, right: 0, behind: 0 }
		const { x, z, yaw } = this.listener()
		const dx = at.x - x
		const dz = at.z - z
		const distance = Math.hypot(dx, dz)
		const range = def.reach ?? this.range
		if (!floor && distance >= Math.min(def.cutoff ?? range, range)) return undefined
		// how far to the right of the middle of the view
		const side = dx * Math.cos(yaw) - dz * Math.sin(yaw)
		const behind = dx * Math.sin(yaw) + dz * Math.cos(yaw)
		return { gain: volume * Math.max(floor, Math.max(0, 1 - distance / range) ** 2), pan: Math.max(-1, Math.min(1, side / this.side)) * 0.8, right: side, behind }
	}

	/** The file of one of the takes of a sound, and not the one it was the last time */
	private pick(name: string, count: number): string {
		if (this.made.has(name)) return `made:${name}`
		if (count <= 1) return this.assets.soundUrl(name)
		let index = 1 + Math.floor(Math.random() * count)
		if (index === this.last.get(name)) index = 1 + (index % count)
		this.last.set(name, index)
		return this.assets.soundUrl(name, index)
	}

	private start(file: string, heard: Heard, when: number, rate: number, bus: Bus, onStart?: (seconds: number) => void): () => void {
		this.voices++
		// a file not fetched yet may come too late to be worth hearing; one made in code is there at once
		const fetched = !file.startsWith('made:')
		let stopSource: (() => void) | undefined
		let off = false
		void this.buffer(file).then((buffer) => {
			// not there in time (fetched as it was first heard), or not at all, or called off meanwhile
			if (!buffer || off || this.gone || (fetched && this.context.currentTime > when + this.late)) {
				this.voices--
				return
			}
			const source = this.context.createBufferSource()
			source.buffer = buffer
			source.playbackRate.value = rate
			const level = this.context.createGain()
			level.gain.value = heard.gain
			const panner = placing(this.context, this.mode, heard)
			source.connect(level).connect(panner).connect(this.out(bus))
			// a line said turns the music and the ambience down while it lasts
			const spoken = this.mixer.speaks(bus)
			if (spoken) this.mixer.speak(true)
			this.live.add(source)
			source.onended = () => {
				this.voices--
				this.live.delete(source)
				source.disconnect()
				panner.disconnect()
				if (spoken) this.mixer.speak(false)
			}
			source.start(Math.max(when, this.context.currentTime))
			stopSource = () => source.stop()
			onStart?.(buffer.duration / rate)
		})
		return () => {
			off = true
			stopSource?.()
		}
	}

	/** The sound in a file, by its address: fetched and decoded once */
	private buffer(file: string): Promise<AudioBuffer | undefined> {
		let buffer = this.buffers.get(file)
		const make = file.startsWith('made:') ? this.made.get(file.slice(5)) : undefined
		if (!buffer && make) {
			buffer = Promise.resolve(make(this.context))
			this.buffers.set(file, buffer)
		}
		if (!buffer) {
			// from what the browser kept between visits, when the game keeps its files
			buffer = this.assets
				.fetchFile(file)
				.then((response) => response.arrayBuffer())
				.then((data) => this.context.decodeAudioData(data))
				.then((decoded) => (this.lengths.set(file, decoded.duration), decoded))
				.catch((error) => {
					this.log.error('assets', `sound ${file} did not load`, { sound: file, error: errorFields(error) })
					return undefined
				})
			this.buffers.set(file, buffer)
		}
		return buffer
	}

	/**
	 * Loads sounds ahead, every take of each, and settles once they are there: before a game starts. Tells `progress`
	 * how many of how many files are. Those that do not load are said in the console, and counted all the same
	 */
	async load(names: Iterable<string>, progress?: (done: number, total: number) => void): Promise<void> {
		await this.listed
		const files = [...new Set(names)].flatMap((name) => {
			const count = this.assets.soundCount(name)
			return Array.from({ length: count }, (_, i) => this.assets.soundUrl(name, count > 1 ? i + 1 : undefined))
		})
		let done = 0
		progress?.(done, files.length)
		await Promise.all(files.map((file) => this.buffer(file).then(() => progress?.(++done, files.length))))
	}

	/**
	 * Loads sounds behind the game, a few files at a time (`LATER_AT_ONCE`), every take of each: what was not loaded
	 * before it started (`SoundSet.preload`). One heard before its turn is fetched then, and not again
	 */
	async loadLater(names: Iterable<string>, atOnce = LATER_AT_ONCE): Promise<void> {
		await this.listed
		const files = [...new Set(names)].flatMap((name) => {
			const count = this.assets.soundCount(name)
			return Array.from({ length: count }, (_, i) => this.assets.soundUrl(name, count > 1 ? i + 1 : undefined))
		})
		let next = 0
		const fetcher = async () => {
			while (next < files.length && !this.over) await this.buffer(files[next++])
		}
		await Promise.all(Array.from({ length: Math.max(1, atOnce) }, fetcher))
	}

	/**
	 * How long a sound is, in seconds, as far as it is loaded: the longest of its takes there. Nothing for one not
	 * loaded yet (`load`, `preload`), or one the game has not
	 */
	secondsOf(name: string): number | undefined {
		if (!this.known) return undefined
		const count = this.assets.soundCount(name)
		let longest: number | undefined
		for (let i = 1; i <= count; i++) {
			const seconds = this.lengths.get(this.assets.soundUrl(name, count > 1 ? i : undefined))
			if (seconds !== undefined) longest = Math.max(longest ?? 0, seconds)
		}
		return longest
	}

	/** Loads sounds ahead, so the first time they are heard is not late */
	preload(names: Iterable<string>): void {
		void this.listed.then(() => {
			for (const name of names) {
				const count = this.assets.soundCount(name)
				for (let i = 1; i <= count; i++) void this.buffer(this.assets.soundUrl(name, count > 1 ? i : undefined))
			}
		})
	}

	/**
	 * Sounds that keep playing at places of the map (`MapEnvironment.sounds`), in place of those there were: each heard
	 * as loud as where the player listens is near it (`frame`), by its own reach and volume. Each is one file, made to
	 * loop, at a pitch its definition says (one rate between its lowest and highest, for as long as it plays) on its
	 * definition's bus (effects where it says none). `group`: whose they are, those of other groups left playing (the
	 * map's own, `'map'`, when left out; the waterfalls', `'waterfalls'`)
	 */
	setEmitters(emitters: readonly MapEmitter[] = [], group = 'map'): void {
		for (const { source, panner, group: of } of this.emitters) {
			if (of !== group) continue
			source?.stop()
			panner.disconnect()
		}
		const made = emitters.map((emitter) => {
			const level = this.context.createGain()
			level.gain.value = 0
			const panner = placing(this.context, this.mode)
			level.connect(panner).connect(this.out(this.defOf(emitter.sound).bus ?? 'effects'))
			return { emitter: { ...emitter }, level, panner, group } as Emitting
		})
		this.emitters = [...this.emitters.filter((entry) => entry.group !== group), ...made]
		const playing = made
		void this.listed.then(() => {
			for (const entry of playing) {
				void this.buffer(this.assets.soundUrl(entry.emitter.sound)).then((buffer) => {
					// gone by then, or nothing to play
					if (!buffer || this.over || !this.emitters.includes(entry)) return
					const source = this.context.createBufferSource()
					source.buffer = buffer
					source.loop = true
					source.loopStart = Math.min(0.05, buffer.duration / 4)
					source.loopEnd = buffer.duration - Math.min(0.05, buffer.duration / 4)
					source.playbackRate.value = rateOf(this.defOf(entry.emitter.sound), SAID)
					source.connect(entry.level)
					// each from a point of its own, so that two of the same do not sound as one
					source.start(this.context.currentTime, source.loopStart + Math.random() * (source.loopEnd - source.loopStart))
					entry.source = source
				})
			}
		})
		this.frame()
	}

	/** Every frame: how loud each sound of the map is, and to which side, from where the player listens */
	frame(): void {
		if (!this.emitters.length) return
		const { x, z, yaw } = this.listener()
		const now = this.context.currentTime
		for (const { emitter, level, panner } of this.emitters) {
			const dx = emitter.x - x
			const dz = emitter.z - z
			const near = Math.max(0, 1 - Math.hypot(dx, dz) / Math.max(emitter.reach, 0.1))
			level.gain.setTargetAtTime(emitter.volume * near * near, now, 0.1)
			const side = dx * Math.cos(yaw) - dz * Math.sin(yaw)
			put(
				panner,
				{ gain: 0, pan: Math.max(-1, Math.min(1, side / this.side)) * 0.8, right: side, behind: dx * Math.sin(yaw) + dz * Math.cos(yaw) },
				now,
				0.1
			)
		}
	}

	/**
	 * Plays other music, or none: the tracks one after the other, over and over. Nothing changes when they are the ones
	 * playing, whoever began them (a menu's that carries into a game). Its own from then: faded out as this goes, unless
	 * a scene after it took it over
	 */
	setMusic(tracks: string[], options: { crossfade?: number; volume?: number } = {}): void {
		this.mixer.setMusic(tracks, { ...options, owner: this, url: (track) => this.assets.musicUrl(track) })
	}

	/**
	 * Plays sounds over and over in the background, all together: wind, birds, a river. Each is one file, made to
	 * loop. On the ambience bus
	 */
	playAmbience(names: string[]): void {
		const { context } = this
		this.ambient.push(...names)
		void this.listed.then(() => {
			for (const name of names) {
				void this.buffer(this.assets.soundUrl(name)).then((buffer) => {
					if (!buffer || this.over || context !== this.context) return
					const source = context.createBufferSource()
					source.buffer = buffer
					source.loop = true
					// mp3 has a little silence at each end: the loop goes around it
					source.loopStart = Math.min(0.05, buffer.duration / 4)
					source.loopEnd = buffer.duration - Math.min(0.05, buffer.duration / 4)
					source.connect(this.out('ambience'))
					source.start(this.context.currentTime, source.loopStart)
					this.ambience.push(source)
				})
			}
		})
	}

	/**
	 * A sound that loops until it is stopped, as loud as it is told (0 to 1, eased): the rain's, a fire's. One file, made
	 * to loop, or one made in code (`make`). On the ambience bus unless told
	 *
	 * @beta
	 */
	loop(name: string, bus: Bus = 'ambience'): SoundLoop {
		let level!: GainNode
		let source: AudioBufferSourceNode | undefined
		let volume = 0
		let stopped = false
		const begin = () => {
			source?.stop()
			source = undefined
			const { context } = this
			const own = (level = context.createGain())
			own.gain.value = volume
			own.connect(this.out(bus))
			void this.listed.then(() =>
				this.buffer(this.made.has(name) ? `made:${name}` : this.assets.soundUrl(name)).then((buffer) => {
					if (!buffer || stopped || this.over || own !== level) return
					source = context.createBufferSource()
					source.buffer = buffer
					source.loop = true
					// (one made in code loops whole: an mp3 has a little silence at each end, which the loop goes around)
					const edge = this.made.has(name) ? 0 : Math.min(0.05, buffer.duration / 4)
					source.loopStart = edge
					source.loopEnd = buffer.duration - edge
					source.connect(own)
					source.start(context.currentTime, source.loopStart)
				})
			)
		}
		begin()
		const loop = { begin, stop: () => source?.stop() }
		this.loops.add(loop)
		return {
			volume: (to) => {
				volume = Math.min(Math.max(to, 0), 1)
				level.gain.setTargetAtTime(volume, this.context.currentTime, 0.4)
			},
			stop: () => {
				stopped = true
				this.loops.delete(loop)
				// (a player closed already has stopped it)
				if (!this.over) source?.stop()
				level.disconnect()
			}
		}
	}

	/** The loops playing (`loop`): stopped as the player goes, begun again in another context (`moved`) */
	private readonly loops = new Set<{ begin(): void; stop(): void }>()

	/**
	 * It goes: what it plays ends. Attached to the app's sound, faded, and what it set on the mix put back, the music
	 * going on where a scene after it took it over; on a mixer of its own, all of it at once
	 */
	dispose(): void {
		if (this.gone) return
		this.gone = true
		this.unlisten()
		this.unmoved()
		const stop = () => {
			if (this.context.state === 'closed') return
			for (const source of [...this.live, ...this.loops, ...this.ambience]) source.stop()
			for (const { source } of this.emitters) source?.stop()
		}
		if (!this.attached) {
			for (const sound of [...this.handled]) sound.stop()
			stop()
			this.mixer.dispose()
			return
		}
		for (const sound of [...this.handled]) sound.stop(LEAVING)
		this.mixer.leave(this, this.scaled)
		const gains = Object.values(this.buses)
		for (const gain of gains) gain.gain.setTargetAtTime(0, this.context.currentTime, LEAVING / 3)
		setTimeout(() => {
			stop()
			for (const gain of gains) gain.disconnect()
		}, LEAVING * 1000)
	}
}

/** A rate of playing between the lowest and highest its definition says, or as `otherwise` says where it does not */
function rateOf(def: SoundDef, otherwise: readonly [number, number]): number {
	const [low, high] = def.pitch ?? otherwise
	return low + Math.random() * (high - low)
}

/**
 * The rustle of moving through tall grass, made in code: noise, kept to the middle of what is heard, in a few quick
 * brushes of blades that die away. A different one every time it is made
 *
 * @internal
 */
export function rustleSound(context: BaseAudioContext): AudioBuffer {
	const rate = context.sampleRate
	const length = Math.floor(rate * 0.42)
	const buffer = context.createBuffer(1, length, rate)
	const out = buffer.getChannelData(0)
	// a few brushes of blades, each a quick swell and fall
	const brushes = Array.from({ length: 4 }, (_, i) => ({ at: 0.02 + i * 0.07 + Math.random() * 0.04, loud: 0.5 + Math.random() * 0.5 }))
	let low = 0
	let high = 0
	let previous = 0
	for (let i = 0; i < length; i++) {
		const t = i / rate
		const noise = Math.random() * 2 - 1
		// a low-pass then a high-pass: the hiss of leaves, not the roar of noise
		low += (noise - low) * 0.35
		high = 0.92 * (high + low - previous)
		previous = low
		let envelope = 0
		for (const brush of brushes) {
			const since = t - brush.at
			if (since > 0) envelope += brush.loud * Math.min(1, since / 0.012) * Math.exp(-since / 0.05)
		}
		out[i] = high * envelope * 0.9
	}
	return buffer
}
