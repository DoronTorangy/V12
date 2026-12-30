/*
 * The sound of a whole app (CA4): one Web Audio context, the player's volumes and the buses, and the music, for as long
 * as the app stands. A scene's `SoundPlayer` attaches to it: what it plays goes under the buses and ends with it, while
 * the music is handed from scene to scene with a crossfade, so that going to another scene cuts nothing. A module fetched
 * as the first sound of an app asks for it (`ClientRuntime.mixer`): a menu with no music fetches none of it.
 */
import { AudioMix, type Bus, BUSES } from './mix'
import { type KeptStorage, pageStorage } from './storage'
import type { CutMusic } from './playedSound'
import type { SoundLevels } from './ui'

const MIX_KEY = 'mix'
/** Where only muting was kept, before the buses */
const MUTED_KEY = 'muted'
/** How fast a volume settles where it goes, as Web Audio's time constant: music ducks under a voice smoothly, not at once */
const FADE = 0.12
/** Seconds music goes over to other music, where nothing says (`MixerOptions.crossfade`) */
const CROSSFADE = 2
/** Hz at which a low-pass lets everything through: the highest anyone hears, and more */
const OPEN = 22050

/**
 * A bus of a game's own (`AppMixer.bus`): how it is called in the mixer, how loud until the player sets it (0.8), which
 * bus it goes into (that one's volume over its own; none for everything), whether it goes down while someone speaks
 * (`ducks`) and whether what plays on it is someone speaking (`speaks`)
 *
 * @beta
 */
export interface BusOptions {
	/** The bus's name in the player's volume settings */
	label?: string
	/** The bus's volume until the player sets it, 0..1; 0.8 when left out */
	level?: number
	/** The bus this one goes into, whose volume applies over its own; the master when left out */
	into?: Bus
	/** Whether the bus goes down while someone speaks */
	ducks?: boolean
	/** Whether what plays on the bus is someone speaking, which ducks the buses that duck */
	speaks?: boolean
}

/**
 * How far the buses that duck go down while someone speaks, of their volume (0.35), and in how many seconds (0.36)
 *
 * @beta
 */
export interface DuckOptions {
	/** How far the ducked buses go down, as a fraction of their volume; 0.35 when left out */
	to?: number
	/** Seconds the volume takes to go down, and to come back; 0.36 when left out */
	over?: number
}

/**
 * What a pause does to the sound: everything heard through a low-pass at `lowpass` Hz, reached in `over` seconds (0.3).
 * Nothing when left out
 *
 * @beta
 */
export interface MixerPause {
	/** The low-pass filter's cutoff in Hz that everything is heard through while paused */
	lowpass?: number
	/** Seconds the filter takes to reach its cutoff; 0.3 when left out */
	over?: number
}

/**
 * A state of the mix to go to by name: each bus at a level of the player's volume for it (1 as they set it), and all of
 * it through a low-pass at so many Hz. Never kept with the player's settings
 *
 * @beta
 */
export interface MixerSnapshot {
	/** Each bus's level as a fraction of the player's volume for it, by bus id; 1 for a bus left out */
	buses?: Readonly<Record<string, number>>
	/** A low-pass filter's cutoff in Hz that everything is heard through; open when left out */
	lowpass?: number
}

/**
 * How an app's mix is, as it is declared (`RuntimeOptions.mixer`, `SoundSet.mix`): a game's own buses, the duck under a
 * voice, a low-pass on pause, its snapshots by name, and how many seconds music takes to go over to other music (2)
 *
 * @beta
 */
export interface MixerOptions {
	/** The game's own buses by id, beside the built-in ones */
	buses?: Readonly<Record<string, BusOptions>>
	/** How far buses that duck go down under a voice, and how fast */
	duck?: DuckOptions
	/** What a pause does to the sound; nothing when left out */
	onPause?: MixerPause
	/** States of the mix to go to by name */
	snapshots?: Readonly<Record<string, MixerSnapshot>>
	/** Seconds music takes to go over to other music; 2 when left out */
	crossfade?: number
}

/**
 * What code reaches of a bus (`AppMixer.bus`): its volume as the player sets it, and its Web Audio node to play into
 *
 * @beta
 */
export interface MixerBus {
	/** The bus's id, the name the mixer and the settings know it by */
	readonly id: Bus
	/** The bus's Web Audio gain node, for sounds played into the bus */
	readonly node: GainNode
	/** The volume the player has set for the bus, 0..1 */
	level(): number
	/** Sets the player's volume for the bus, 0..1 */
	setLevel(level: number): void
}

/**
 * How music is played (`AppMixer.setMusic`): over how many seconds it comes in as the one before goes (none: at once), at
 * which volume, who it belongs to (`letGoMusic`), and where each track's file is (the track is its address when left out)
 *
 * @beta
 */
export interface MusicOptions {
	/** Seconds the music takes to come in as the one before goes out; at once when left out */
	crossfade?: number
	/** The music's volume, 0..1 */
	volume?: number
	/** Who the music belongs to, for `letGoMusic`, which stops only the music its owner set */
	owner?: object
	/** Maps a track's name to its file's address; the track is its own address when left out */
	url?: (track: string) => string
}

/**
 * A file played through the mixer (`AppMixer.playFile`): ended with `stop`; `ended` settles as it has
 *
 * @beta
 */
export interface MixerFile {
	/** Stops the file playing and settles `ended` */
	stop(): void
	/** Settles once the file has finished, stopped or failed */
	readonly ended: Promise<void>
}

interface Music {
	element: HTMLAudioElement
	/** In a film (`playInto`): what plays the track in the element's place */
	source?: AudioBufferSourceNode
	options: MusicOptions
	tracks: string[]
	/** The address of each track, whole: music is the same music by these, whoever names it */
	urls: string[]
	index: number
	gain: GainNode
	owner?: object
}

const whole = (url: string) => {
	try {
		return new URL(url, location.href).href
	} catch {
		return url
	}
}

/** From how loud on the whole mix is held (dB under full), and how hard: a big fight's sounds add up to more than a speaker takes, and would crackle */
const LIMIT = -3
const LIMIT_RATIO = 20
/** What a browser's compressor makes everything louder by (the Web Audio spec's make-up gain), taken off again after it: below the limit nothing changes */
const MADE_UP = 10 ** ((0.6 * LIMIT * (1 - 1 / LIMIT_RATIO)) / 20)

/** The last of the mix, before the speakers: it lets through what is under the limit as it is, and holds down what is over it */
function limiter(context: BaseAudioContext, into: AudioNode = context.destination): AudioNode {
	const hold = context.createDynamicsCompressor()
	hold.threshold.value = LIMIT
	hold.knee.value = 0
	hold.ratio.value = LIMIT_RATIO
	hold.attack.value = 0.002
	hold.release.value = 0.15
	const level = context.createGain()
	level.gain.value = MADE_UP
	hold.connect(level)
	level.connect(into)
	return hold
}

/**
 * The sound of a whole app: see the top of this file. Made once for an app (`ClientRuntime.mixer`), or by a `SoundPlayer`
 * given none, for itself alone
 *
 *     const mixer = await app.runtime.mixer()
 *     mixer.bus('radio', { label: 'Radio', level: 0.6, speaks: true })
 *     mixer.snapshot('inside', { buses: { ambience: 0.3 }, lowpass: 900 })
 *     mixer.recall('inside', 0.5)
 *
 * @beta
 */
export class AppMixer {
	private made?: { context: AudioContext; master: GainNode; out: AudioNode }
	private readonly nodes = new Map<Bus, GainNode>()
	private readonly mix: AudioMix
	private readonly labels = new Map<Bus, string>()
	private readonly parents = new Map<Bus, Bus>()
	private readonly speakers = new Set<Bus>(['voice'])
	/** Seconds the buses that duck take to go down and come back */
	private duckOver = FADE * 3
	private pauseSays: MixerPause = {}
	private readonly snapshots = new Map<string, MixerSnapshot>()
	/** The snapshot gone to: nothing for the mix as the player set it */
	private current?: MixerSnapshot
	/** Who went to it (`recall`): as they go, it goes (`leave`) */
	private recalledBy?: object
	/** A cinematic's scale of each bus (D1), over the player's mix: 1 as it is, never kept with the player's settings */
	private readonly scales = new Map<Bus, number>()
	private filter?: BiquadFilterNode
	private readonly pausedBy = new Set<object>()
	private music?: Music
	/** Music fading out under another, and what ends each: done at once when the mixer goes, so no timer touches a closed context */
	private readonly fades = new Set<() => void>()
	private readonly listeners = new Set<() => void>()
	private readonly unlock = () => this.resume()
	private held = false
	/** Playing into a film and not into the speakers (`playInto`) */
	private filmed = false
	private gone = false
	/** Told when what the sound plays into is another context: everything made in the one before is left there (`onContext`) */
	private readonly contextListeners = new Set<(filmed: boolean) => void>()
	private readonly storage: KeptStorage
	/** Whether the player has clicked or pressed a key yet. Until then nothing may play */
	unlocked: boolean
	/** Seconds music takes to go over to other music, where nothing says (`MixerOptions.crossfade`) */
	crossfade = CROSSFADE

	constructor(options: MixerOptions & { storage?: KeptStorage } = {}) {
		this.storage = options.storage ?? pageStorage
		this.mix = readMix(this.storage)
		// (fetched after the first click, it is a mixer allowed to play already)
		this.unlocked = (navigator as { userActivation?: { hasBeenActive?: boolean } }).userActivation?.hasBeenActive === true
		for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, this.unlock, { capture: true })
		this.configure(options)
	}

	/** The context, made as the first sound needs it: a browser complains of one made before a click */
	get context(): AudioContext {
		return this.graph().context
	}

	private graph(): { context: AudioContext; master: GainNode; out: AudioNode } {
		if (this.made) return this.made
		const context = new AudioContext()
		const master = context.createGain()
		master.gain.value = this.mix.masterGain()
		const out = limiter(context)
		master.connect(out)
		this.made = { context, master, out }
		if (this.unlocked && !this.held && context.state === 'suspended') void context.resume()
		return this.made
	}

	/** What is declared of the mix (`MixerOptions`), over what was: what it does not say stays */
	configure(options: MixerOptions = {}): void {
		for (const [id, bus] of Object.entries(options.buses ?? {})) this.bus(id, bus)
		if (options.duck) this.duck(options.duck)
		if (options.onPause) this.onPause(options.onPause)
		for (const [name, state] of Object.entries(options.snapshots ?? {})) this.snapshot(name, state)
		if (options.crossfade !== undefined) this.crossfade = Math.max(options.crossfade, 0)
	}

	/**
	 * A bus: one of the client's, or a game's own, made as it is first named (`BusOptions`). Its volume is the player's
	 * like any other, kept for the next game, and in the HUD's mixer
	 */
	bus(id: Bus, options: BusOptions = {}): MixerBus {
		if (options.label !== undefined) this.labels.set(id, options.label)
		if (options.speaks === true) this.speakers.add(id)
		if (options.speaks === false) this.speakers.delete(id)
		const known = this.mix.buses.includes(id)
		if (!known || options.ducks !== undefined) this.mix.declare(id, options.level ?? 0.8, options.ducks ?? this.mix.ducksUnderVoice(id))
		if (options.into !== undefined && options.into !== this.parents.get(id)) {
			this.parents.set(id, options.into)
			const node = this.nodes.get(id)
			if (node) {
				node.disconnect()
				node.connect(this.node(options.into))
			}
		}
		if (!known) this.told()
		const node = () => this.node(id)
		return {
			id,
			get node() {
				return node()
			},
			level: () => this.mix.level(id),
			setLevel: (level) => this.setLevel(id, level)
		}
	}

	/** The Web Audio node of a bus, which what is heard on it goes into */
	node(id: Bus): GainNode {
		let node = this.nodes.get(id)
		if (node) return node
		if (!this.mix.buses.includes(id)) this.mix.declare(id, 0.8, false)
		const { context, master } = this.graph()
		node = context.createGain()
		node.gain.value = this.busGain(id)
		const into = this.parents.get(id)
		node.connect(into ? this.node(into) : master)
		this.nodes.set(id, node)
		return node
	}

	/** What a bus is called in the mixer: the words a game's own says, none for the client's five */
	label(id: Bus): string | undefined {
		return this.labels.get(id) ?? (BUSES.includes(id) ? undefined : id)
	}

	/** Whether what plays on this bus is someone speaking: the buses that duck go down for it */
	speaks(id: Bus): boolean {
		return this.speakers.has(id)
	}

	/** How far and how fast the buses that duck go down while someone speaks */
	duck(options: DuckOptions): void {
		if (options.to !== undefined) this.mix.duckTo(options.to)
		if (options.over !== undefined) this.duckOver = Math.max(options.over, 0)
	}

	/** What a pause does to the sound (`MixerPause`) */
	onPause(options: MixerPause): void {
		this.pauseSays = options
		this.filtered(this.pauseSays.over ?? 0.3)
	}

	/**
	 * The game paused or going on, for `who` (the sound is paused while anyone holds it): what `onPause` says then. The
	 * client says it itself, of its pause menu and a server's pause
	 */
	pause(on: boolean, who: object = this): void {
		if (on) this.pausedBy.add(who)
		else this.pausedBy.delete(who)
		this.filtered(this.pauseSays.over ?? 0.3)
	}

	/** Whether anyone holds the sound paused */
	get paused(): boolean {
		return this.pausedBy.size > 0
	}

	/**
	 * A state of the mix to go to by name (`recall`): as `state` says, or as the mix stands now, the player's own volumes
	 * apart. Gives back what it keeps
	 */
	snapshot(name: string, state?: MixerSnapshot): MixerSnapshot {
		const kept: MixerSnapshot = state ?? {
			buses: { ...this.current?.buses, ...Object.fromEntries(this.scales) },
			...(this.current?.lowpass !== undefined && { lowpass: this.current.lowpass })
		}
		this.snapshots.set(name, kept)
		return kept
	}

	/**
	 * Goes to a state of the mix by its name over `seconds`, or back to the mix as the player set it with no name. `who`:
	 * as they go, the mix goes back with them (a game ended on the inside of a cave leaves no cave over the menu). A name
	 * there is none of says so
	 */
	recall(name?: string, seconds = 0.5, who?: object): void {
		const state = name === undefined ? undefined : this.snapshots.get(name)
		if (name !== undefined && !state) throw new Error(`The mixer has no snapshot "${name}"`)
		this.current = state
		this.recalledBy = who
		this.apply(seconds / 3)
		this.filtered(seconds)
	}

	/** A bus at `level` of the player's volume for it (1 as they set it), eased over `seconds`: a cinematic's say over the mix (D1) */
	scale(bus: Bus, level: number, seconds = 0): void {
		this.scales.set(bus, Math.max(level, 0))
		this.node(bus).gain.setTargetAtTime(this.busGain(bus), this.context.currentTime, Math.max(seconds / 3, FADE / 3))
	}

	/** How loud a bus is now: the player's, the duck, a cinematic's scale, the snapshot */
	private busGain(bus: Bus): number {
		return this.mix.gain(bus) * (this.scales.get(bus) ?? 1) * (this.current?.buses?.[bus] ?? 1)
	}

	/** The low-pass as the pause and the snapshot say, the lower where both do; made as it is first needed */
	private filtered(seconds: number): void {
		const pause = this.paused ? this.pauseSays.lowpass : undefined
		const frequency = Math.min(pause ?? OPEN, this.current?.lowpass ?? OPEN)
		if (frequency >= OPEN && !this.filter) return
		const { context, master, out } = this.graph()
		if (!this.filter) {
			this.filter = context.createBiquadFilter()
			this.filter.type = 'lowpass'
			this.filter.frequency.value = OPEN
			master.disconnect()
			master.connect(this.filter)
			this.filter.connect(out)
		}
		this.filter.frequency.setTargetAtTime(frequency, context.currentTime, Math.max(seconds / 3, 0.01))
	}

	/** Told each time the player's mix is set or a bus is added. Gives back what stops it */
	listen(told: () => void): () => void {
		this.listeners.add(told)
		return () => this.listeners.delete(told)
	}

	private told(): void {
		for (const told of this.listeners) told()
	}

	/** Whether the player has muted all sound */
	get isMuted(): boolean {
		return this.mix.muted
	}

	/** The volumes the player set, of everything and of each bus */
	levels(): SoundLevels {
		return Object.fromEntries([['master', this.mix.master], ...this.mix.buses.map((bus) => [bus, this.mix.level(bus)])]) as SoundLevels
	}

	/** Turns all sound off or on again. Remembered for the next game */
	setMuted(muted: boolean): void {
		this.mix.setMuted(muted)
		this.changed()
	}

	/** The volume of a bus, or of everything, 0..1 */
	level(bus: Bus | 'master'): number {
		return bus === 'master' ? this.mix.master : this.mix.level(bus)
	}

	/** Sets the volume of a bus, or of everything. Remembered for the next game */
	setLevel(bus: Bus | 'master', level: number): void {
		if (bus === 'master') this.mix.setMaster(level)
		else this.mix.setLevel(bus, level)
		this.changed()
	}

	/** Puts the mix on the gains, and keeps what the player set */
	private changed(): void {
		this.apply()
		this.storage.keep(MIX_KEY, this.mix.serialize())
		this.told()
	}

	/** Someone started saying a line, or finished one: the buses that duck go down, or back */
	speak(started: boolean): void {
		this.mix.speak(started)
		this.apply()
	}

	private apply(constant = FADE): void {
		if (!this.made) return
		const now = this.made.context.currentTime
		this.made.master.gain.setTargetAtTime(this.mix.masterGain(), now, FADE / 3)
		for (const [bus, node] of this.nodes) {
			const duck = constant === FADE && this.mix.ducksUnderVoice(bus) ? this.duckOver / 3 : constant
			node.gain.setTargetAtTime(this.busGain(bus), now, Math.max(duck, 0.001))
		}
	}

	/**
	 * Holds every sound, music too, where it is, or lets them go on: an editor's own while a game is played over it,
	 * whose keys and clicks would otherwise wake them
	 */
	hold(held: boolean): void {
		if (this.held === held) return
		this.held = held
		// (a film's sound is the film's to hold)
		if (this.filmed) return
		if (held) {
			void this.context.suspend()
			this.music?.element.pause()
		} else if (this.unlocked) this.resume()
	}

	/** Wakes the sound, as a click or a key has: what is started while the context wakes up plays once it has */
	resume(): void {
		if (this.held || this.filmed) return
		this.unlocked = true
		if (this.made?.context.state === 'suspended') void this.made.context.resume()
		if (this.music?.element.paused) void this.music.element.play().catch(() => undefined)
	}

	/** The music playing now: its tracks, none for none */
	get musicTracks(): string[] {
		return this.music ? [...this.music.tracks] : []
	}

	/** The music playing now, as code reaches it (`CutMusic`): its element, its volume's node. None for none */
	playingMusic(): CutMusic | undefined {
		const music = this.music
		if (!music) return undefined
		return {
			tracks: [...music.tracks],
			element: music.element,
			gain: music.gain,
			context: this.context,
			volume: (level, seconds = 0) => music.gain.gain.setTargetAtTime(Math.max(level, 0), this.context.currentTime, Math.max(seconds / 3, 0.01))
		}
	}

	/** The music's own volume (0 to 1), eased over `seconds` */
	musicVolume(level: number, seconds = 0): void {
		this.music?.gain.gain.setTargetAtTime(Math.max(level, 0), this.context.currentTime, Math.max(seconds / 3, 0.01))
	}

	/**
	 * Plays other music, or none: the tracks one after the other, over and over. Music already playing the same files goes
	 * on as it is, under its new `owner`: what carries from a menu into a mission
	 */
	setMusic(tracks: readonly string[], options: MusicOptions = {}): void {
		const urls = tracks.map((track) => whole(options.url ? options.url(track) : track))
		const old = this.music
		if (old && old.urls.join('\n') === urls.join('\n')) {
			old.owner = options.owner
			return
		}
		const crossfade = Math.max(options.crossfade ?? 0, 0)
		this.music = undefined
		if (old) this.fadeOut(old, crossfade)
		this.startMusic(tracks, urls, options, crossfade)
	}

	/**
	 * Music comes to an end with who it belongs to, faded over `seconds`, unless someone took it over: what a game's
	 * music does as nothing after it says otherwise. A menu's stays until a scene says
	 */
	letGoMusic(owner: object, seconds = this.crossfade): void {
		const music = this.music
		if (!music || music.owner !== owner) return
		this.music = undefined
		this.fadeOut(music, seconds)
	}

	private startMusic(tracks: readonly string[], urls: string[], options: MusicOptions, fadeIn: number, at = { index: 0, seconds: 0 }): void {
		if (!tracks.length) return
		const volume = options.volume ?? 1
		const element = new Audio()
		element.preload = 'auto'
		const gain = this.context.createGain()
		gain.gain.value = fadeIn > 0 ? 0 : volume
		if (fadeIn > 0) gain.gain.setTargetAtTime(volume, this.context.currentTime, fadeIn / 3)
		gain.connect(this.node('music'))
		if (!this.filmed) this.context.createMediaElementSource(element).connect(gain)
		const music: Music = { element, tracks: [...tracks], urls, index: at.index, gain, options, ...(options.owner && { owner: options.owner }) }
		this.music = music
		if (this.filmed) return this.playFilmed(music, at.seconds)
		element.src = options.url ? options.url(tracks[0]!) : tracks[0]!
		const urlOf = options.url
		// its own playlist: music that ends after it was replaced (fading out under the next, or none) goes by its own tracks
		element.addEventListener('ended', () => {
			if (this.music !== music) return
			music.index = (music.index + 1) % music.tracks.length
			const track = music.tracks[music.index]!
			element.src = urlOf ? urlOf(track) : track
			void element.play().catch(() => undefined)
		})
		if (this.unlocked && !this.held) void element.play().catch(() => undefined)
	}

	/** The music fades out under the next, and goes once it has; at once over no time */
	private fadeOut(music: Music, seconds: number): void {
		if (!(seconds > 0)) return letGo(music)
		music.gain.gain.setTargetAtTime(0, this.context.currentTime, seconds / 3)
		const finish = () => {
			this.fades.delete(finish)
			clearTimeout(timer)
			letGo(music)
		}
		const timer = setTimeout(finish, seconds * 1000)
		this.fades.add(finish)
	}

	/**
	 * A file heard through the mix, once, on a bus (a voice by default: the buses that duck go down while it lasts): what a
	 * screen of the app plays that is not a sound of a game's folder (a mission's briefing)
	 */
	playFile(url: string, options: { bus?: Bus; volume?: number } = {}): MixerFile {
		const bus = options.bus ?? 'voice'
		if (this.filmed) return this.playFileFilmed(url, bus, options.volume ?? 1)
		const element = new Audio(url)
		const gain = this.context.createGain()
		gain.gain.value = options.volume ?? 1
		const source = this.context.createMediaElementSource(element)
		source.connect(gain).connect(this.node(bus))
		const spoken = this.speaks(bus)
		let end!: () => void
		const ended = new Promise<void>((resolve) => (end = resolve))
		let over = false
		const finish = () => {
			if (over) return
			over = true
			element.pause()
			source.disconnect()
			gain.disconnect()
			if (spoken) this.speak(false)
			end()
		}
		if (spoken) this.speak(true)
		element.addEventListener('ended', finish)
		element.addEventListener('error', finish)
		// (a page not clicked yet refuses, and what it was for is over)
		void element.play().catch(finish)
		return { stop: finish, ended }
	}

	/**
	 * Plays into another context instead of the speakers, for a film of the app (`film/filmSound.ts`): the same buses, volumes, duck,
	 * filter and limiter, made there, ending in `into`. The music goes on in it from where it is, and those attached make their
	 * own again (`onContext`). What it gives back has it play into the speakers again, everything of theirs as it was left
	 *
	 * @internal
	 */
	playInto(context: BaseAudioContext, into: AudioNode): () => void {
		if (this.filmed) throw new Error('A film of this app is being made already')
		for (const finish of [...this.fades]) finish()
		const { made, filter, unlocked, music } = this
		const nodes = new Map(this.nodes)
		const speaking = this.mix.spoken()
		const change = (filmed: boolean, next: typeof this.made, from: Map<Bus, GainNode>) => {
			this.filmed = filmed
			this.made = next
			this.nodes.clear()
			for (const [bus, node] of from) this.nodes.set(bus, node)
			this.mix.spoken(filmed ? 0 : speaking)
		}
		void made?.context.suspend()
		music?.element.pause()
		this.music = undefined
		this.unlocked = true
		this.filter = undefined
		const master = context.createGain()
		master.gain.value = this.mix.masterGain()
		const out = limiter(context, into)
		master.connect(out)
		change(true, { context: context as AudioContext, master, out }, new Map())
		this.filtered(0)
		if (music) {
			this.startMusic(music.tracks, music.urls, { ...music.options, owner: music.owner }, 0, {
				index: music.index,
				seconds: music.element.currentTime
			})
			// (as loud as it was: a cinematic may have turned it down)
			this.music!.gain.gain.value = music.gain.gain.value
		}
		for (const told of [...this.contextListeners]) told(true)
		return () => {
			if (!this.filmed) return
			for (const finish of [...this.fades]) finish()
			const played = this.music
			if (played) letGo(played)
			this.unlocked = unlocked
			this.filter = filter
			change(false, made, nodes)
			// the music the film ended with: the one from before where that is it, and then where it was left
			this.music = undefined
			const same = music && played?.urls.join('\n') === music.urls.join('\n')
			if (same) this.music = Object.assign(music, { owner: played?.owner })
			else {
				if (music) letGo(music)
				if (played && !this.gone) this.startMusic(played.tracks, played.urls, { ...played.options, owner: played.owner }, 1)
			}
			if (this.gone) return void made?.context.close().catch(() => undefined)
			this.apply()
			for (const told of [...this.contextListeners]) told(false)
			if (this.unlocked && !this.held) this.resume()
		}
	}

	/**
	 * Told each time the sound plays into another context (`playInto`), and whether it is a film's: what was made in the one
	 * before is not heard in it. Gives back what stops it
	 *
	 * @internal
	 */
	onContext(told: (filmed: boolean) => void): () => void {
		this.contextListeners.add(told)
		return () => this.contextListeners.delete(told)
	}

	/** Music in a film: its file whole, as a context that is not the speakers' takes no `<audio>`; the next track as it ends */
	private playFilmed(music: Music, from: number): void {
		const { context } = this
		music.source?.stop()
		music.source = undefined
		const url = music.urls[music.index]!
		void this.wholeFile(url).then((buffer) => {
			if (!buffer || this.music !== music || this.context !== context) return
			const source = context.createBufferSource()
			source.buffer = buffer
			source.connect(music.gain)
			source.onended = () => {
				if (this.music !== music || music.source !== source) return
				music.index = (music.index + 1) % music.tracks.length
				this.playFilmed(music, 0)
			}
			source.start(context.currentTime, from % buffer.duration)
			music.source = source
		})
	}

	private playFileFilmed(url: string, bus: Bus, volume: number): MixerFile {
		const { context } = this
		const gain = context.createGain()
		gain.gain.value = volume
		gain.connect(this.node(bus))
		const spoken = this.speaks(bus)
		let source: AudioBufferSourceNode | undefined
		let end!: () => void
		const ended = new Promise<void>((resolve) => (end = resolve))
		let over = false
		const finish = () => {
			if (over) return
			over = true
			source?.stop()
			gain.disconnect()
			if (spoken) this.speak(false)
			end()
		}
		if (spoken) this.speak(true)
		void this.wholeFile(url).then((buffer) => {
			if (over) return
			if (!buffer) return finish()
			source = context.createBufferSource()
			source.buffer = buffer
			source.onended = finish
			source.connect(gain)
			source.start(context.currentTime)
		})
		return { stop: finish, ended }
	}

	private wholeFile(url: string): Promise<AudioBuffer | undefined> {
		return fetch(url)
			.then((response) => response.arrayBuffer())
			.then((data) => this.context.decodeAudioData(data))
			.catch(() => undefined)
	}

	/** Stops the music and any fades, removes the unlock listeners and closes the audio context */
	dispose(): void {
		for (const finish of [...this.fades]) finish()
		for (const type of ['pointerdown', 'keydown']) window.removeEventListener(type, this.unlock, { capture: true })
		if (this.music) letGo(this.music)
		this.music = undefined
		this.listeners.clear()
		// closing a context that is closed already rejects: nothing to say of it
		this.gone = true
		// (a film's is let go of by the film, and the speakers' after it)
		if (!this.filmed) void this.made?.context.close().catch(() => undefined)
	}

	/** What a scene set on the mix goes as it goes: its pause, its cinematic's scales, the snapshot it went to, its music */
	leave(who: object, scaled: Iterable<Bus>): void {
		if (this.pausedBy.has(who)) this.pause(false, who)
		for (const bus of scaled) this.scale(bus, 1, 0.3)
		if (this.recalledBy === who) this.recall(undefined, 0.3)
		this.letGoMusic(who)
	}
}

/** A music that has played out: stopped and let go of */
function letGo(music: Pick<Music, 'element' | 'gain' | 'source'>): void {
	music.source?.stop()
	music.source = undefined
	music.element.pause()
	music.element.src = ''
	music.gain.disconnect()
}

/** The mix the player set the last time, or the default one. Muting alone was all that was kept before the buses */
function readMix(storage: KeptStorage): AudioMix {
	try {
		const mix = new AudioMix(storage.read(MIX_KEY))
		if (storage.read(MIX_KEY) === null && storage.read(MUTED_KEY) === '1') mix.setMuted(true)
		return mix
	} catch {
		return new AudioMix()
	}
}
