import type { Vec2 } from '@v12-engine/engine'
import type { Bus } from './mix'
import { type Heard, type HearingMode, type Placing, placing, put } from './placing'

/*
 * A sound played with a handle (CN50): what a cinematic plays of the game's sounds, held while it plays so that code
 * may reach it. Its chain, from the file to its bus:
 *
 *     source → fader → input → highpass → lowpass → (`insert`) → post ┬→ envelope → gain → near → side → output → bus
 *                                                                    ├→ reverb → wet ┘
 *                                                                    └→ echo ⟲ → wet ┘
 *
 * `input` is where the file plays into (a new source each time it is paused and played again, or seeked, each through
 * a fader of its own: the one let go of faded out and the new one in over a few milliseconds, CN52, so that the wave
 * does not jump: no click), the filters open (no change) unless told, `envelope` its fades (in, out, a stop's), `gain`
 * its volume, `near` and `side` how loud and to which side where it is on the map is heard from (`at`, kept as a unit
 * it is on moves), `output` its own side. Every node is a plain Web Audio one, reached as it is (`CutSound.nodes`)
 */

/**
 * How a sound is played, besides which: how loud, how fast (and so how high), to which side, from where in the file,
 * over and over or not, faded in over so many seconds, and what it goes through. Each left out changes nothing
 *
 * @beta
 */
export interface SoundShape {
	/** How loud, 0 to 1 and over (1) */
	volume?: number
	/** How fast it plays, and so how high (1; 2 an octave up) */
	rate?: number
	/** To which side, -1 (left) to 1 (right), over where it is heard from */
	pan?: number
	/** Seconds into the file it begins at */
	start?: number
	/** Whether the sound repeats until it is stopped */
	loop?: boolean
	/** Seconds it fades in over */
	in?: number
	/** Hz above which it is cut: muffled (a wall, a helmet) at 600, a radio's top at 3500 */
	lowpass?: number
	/** Hz below which it is cut: thin (a radio, a phone) at 400 */
	highpass?: number
	/** How much of a room's echo is heard with it, 0 to 1: a hall at 0.4 */
	reverb?: number
	/** Seconds between it and its echo, each quieter: a canyon at 0.3 */
	echo?: number
}

/**
 * How a sound is played by the stage (`StageAudio.play`): its shape, where it comes from on the map, its bus, and
 * whether it is not played at all when its file comes later than the player lets a sound be late (`SoundPlayer.late`),
 * as a sound of the game's is; else it begins once its file is there
 *
 * @beta
 */
export interface SoundPlay extends SoundShape {
	/** Where on the map the sound is played from, in cells; none for a sound with no place */
	at?: Vec2
	/** The bus the sound plays through; its usual bus when left out */
	bus?: Bus
	/** Whether the sound is dropped when its file arrives later than the player allows (`SoundPlayer.late`), as the game's sounds are */
	late?: boolean
}

/**
 * The nodes of a sound's chain, by what each does (see the top of `playedSound.ts`)
 *
 * @beta
 */
export interface SoundNodes {
	/** The filter that cuts frequencies below a cutoff (`SoundShape.highpass`) */
	highpass: BiquadFilterNode
	/** The filter that cuts frequencies above a cutoff (`SoundShape.lowpass`) */
	lowpass: BiquadFilterNode
	/** Where the filters and what code put in end, before the fades: what the reverb and the echo take from */
	post: GainNode
	/** The gain that fades the sound in and out and stops it */
	envelope: GainNode
	/** How loud where it is on the map is heard (1 where it is not on the map): `at` */
	near: GainNode
	/** To which side where it is on the map is heard (0 where it is not on the map): `at` */
	side: Placing
	/** The reverb node of the sound, once `reverb` was asked for; none otherwise */
	reverb?: ConvolverNode
	/** The delay node of its echo, once `echo` was asked for; none otherwise */
	echo?: DelayNode
}

/**
 * A sound as code holds it while it plays (CN50): `cut.audio.sound(...)`, `voice`, `stinger`, and the audio lane's
 * clips (`RunningClip.handle`). Stopped, faded, made louder, faster, to a side, muffled, over so many seconds; paused
 * and played on, seeked; and every Web Audio node of it there to reach, with a way to put nodes of one's own in its
 * chain (`insert`)
 *
 * @beta
 */
export interface CutSound {
	/** The sound's name, as it was asked for */
	readonly name: string
	/** The bus the sound plays through, which sets its volume and mute */
	readonly bus: Bus
	/** Seconds the file lasts (at rate 1); 0 until it is there */
	readonly duration: number
	/** Seconds into the file it is now */
	readonly currentTime: number
	/** Whether it is playing now: begun, and not paused, stopped or over */
	readonly playing: boolean
	/** Settles once it began (true), or once it is known it never will (false: no file, too late, stopped first) */
	readonly started: Promise<boolean>
	/** Settles once it is over: played to its end, stopped, or never begun */
	readonly ended: Promise<void>
	/** Stops it, faded out over `fade` seconds (at once when left out) */
	stop(fade?: number): void
	/** Pauses it where it is; `resume` plays it on */
	pause(): void
	/** Plays it on from where it was paused */
	resume(): void
	/** Seconds into the file it plays from now */
	seek(seconds: number): void
	/** Its volume, eased there over `seconds` along `ease` (straight when left out) */
	volume(level: number, seconds?: number, ease?: (k: number) => number): void
	/** Its fade, over its volume (0 to 1): what a clip's `in` and `out` move, and a stop's fade */
	fade(level: number, seconds?: number, ease?: (k: number) => number): void
	/** How fast it plays, and so how high */
	rate(rate: number, seconds?: number): void
	/** To which side, -1 to 1, over where it is heard from */
	pan(pan: number, seconds?: number): void
	/**
	 * Where on the map it is heard from now: as loud, and to the side, as a sound of the game's there (nothing beyond
	 * what is heard, until it comes near again). A sound on a unit (`cut.audio.sound(name, { at: unit })`, an audio
	 * clip's `on`) is put where it is every frame (CN52)
	 */
	at(spot: Vec2): void
	/** The filters' cut, in Hz */
	lowpass(hz: number, seconds?: number): void
	/** Cuts frequencies below `hz`, glided over `seconds` (at once when left out) */
	highpass(hz: number, seconds?: number): void
	/**
	 * Puts nodes of one's own in its chain, after the filters and before its fades (one node, or a chain of them from
	 * `input` to `output`: the output is the sound's to connect, and disconnected as it is taken out). What it gives back
	 * takes them out again
	 */
	insert(input: AudioNode, output?: AudioNode): () => void
	/** The Web Audio context the sound is made in */
	readonly context: BaseAudioContext
	/** The file's buffer, once it is there */
	readonly buffer: AudioBuffer | undefined
	/**
	 * The source playing now: a new one each time it is played on or seeked (through a gain of its own into `input`,
	 * that fades it in and out over a few milliseconds). None while paused or over
	 */
	readonly source: AudioBufferSourceNode | undefined
	/** Where the source plays into */
	readonly input: GainNode
	/** Its volume (`volume`) */
	readonly gain: GainNode
	/** Its side (`pan`): what goes to the bus */
	readonly output: StereoPannerNode
	/** The nodes of its chain, by what each does */
	readonly nodes: SoundNodes
}

/**
 * The music playing, as code holds it (`cut.audio.musicNow()`, a music clip's `RunningClip.handle`): its tracks, the
 * `<audio>` element that plays them, its own volume's node, and the context
 *
 * @beta
 */
export interface CutMusic {
	/** The tracks it plays, by name, one after the other */
	readonly tracks: readonly string[]
	/** The `<audio>` element that plays the tracks */
	readonly element: HTMLAudioElement
	/** Its own volume's node, between the element and the output */
	readonly gain: GainNode
	/** The Web Audio context the music is made in */
	readonly context: BaseAudioContext
	/** Its own volume, eased over `seconds` */
	volume(level: number, seconds?: number): void
}

/**
 * What a sound tells its player, and asks it: begun (a voice ducks the music), over (one less playing), how a spot of
 * the map is heard (none: too far)
 */
interface Told {
	begin(): void
	end(): void
	hear?(at: Vec2): Heard | undefined
}

/** The room a reverb is heard in, made once for each context: noise dying away over two seconds, two channels apart */
const rooms = new WeakMap<BaseAudioContext, AudioBuffer>()
function roomOf(context: BaseAudioContext): AudioBuffer {
	let room = rooms.get(context)
	if (room) return room
	const rate = context.sampleRate
	const length = Math.floor(rate * 2)
	room = context.createBuffer(2, length, rate)
	for (let channel = 0; channel < 2; channel++) {
		const out = room.getChannelData(channel)
		for (let i = 0; i < length; i++) out[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
	}
	rooms.set(context, room)
	return room
}

/** An echo's each time, of the one before */
const FEEDBACK = 0.35
/** How loud the echo is, of the sound */
const ECHO = 0.5
/** Seconds a change "at once" takes: no click */
const AT_ONCE = 0.01
/** Seconds a source let go of fades out over, and the one after it in: a pause, a seek with no click (CN52) */
const DECLICK = 0.005
/** Seconds of the glide to where a sound on the move is heard from: a frame's step smoothed */
const MOVE = 0.03

/** Moves a value of a node to `to` over `seconds` (a hundredth of one at once: no click), straight or along `ease` */
function glide(context: BaseAudioContext, param: AudioParam, to: number, seconds = 0, ease?: (k: number) => number): void {
	const now = context.currentTime
	param.cancelScheduledValues(now)
	if (!(seconds > 0)) return void param.setTargetAtTime(to, now, AT_ONCE)
	const from = param.value
	if (!ease) {
		param.setValueAtTime(from, now)
		param.linearRampToValueAtTime(to, now + seconds)
		return
	}
	const curve = new Float32Array(33)
	for (let i = 0; i < curve.length; i++) curve[i] = from + (to - from) * ease(i / (curve.length - 1))
	param.setValueCurveAtTime(curve, now, seconds)
}

/**
 * A sound played with a handle: see the top of this file. Made by the player (`SoundPlayer.sound`), which hands it its
 * file
 *
 * @beta
 */
export class PlayedSound implements CutSound {
	/** Where the sound enters its chain: the source plays into it */
	readonly input: GainNode
	/** Its volume's node, set by `volume` */
	readonly gain: GainNode
	/** Its side's node, set by `pan`: what goes on to the bus */
	readonly output: StereoPannerNode
	/** The nodes of its chain, by what each does */
	readonly nodes: SoundNodes
	/** Settles with true once it begun, or false once it is known it never will */
	readonly started: Promise<boolean>
	/** Settles once it is over: played to its end, stopped, or never begun */
	readonly ended: Promise<void>
	/** The file's buffer, once it is loaded; undefined before */
	buffer: AudioBuffer | undefined
	/** The source playing now: a new one each time it is played on or seeked, none while paused or over */
	source: AudioBufferSourceNode | undefined
	/** Seconds into the file it was at `since` (context time), going at `speed` */
	private offset: number
	private since = 0
	private speed: number
	private readonly loop: boolean
	private state: 'loading' | 'playing' | 'paused' | 'over' = 'loading'
	/** Asked to stop: what is left is its fade */
	private stopping = false
	private begun = false
	private fadeIn: number
	/** The gain of the source playing now, its fade in and out */
	private fader: GainNode | undefined
	private inserted: [AudioNode, AudioNode][] = []
	private didStart!: (started: boolean) => void
	private didEnd!: () => void

	constructor(
		/** The Web Audio context the sound is made in */
		readonly context: BaseAudioContext,
		/** The sound's name, as it was asked for */
		readonly name: string,
		/** The bus the sound plays through */
		readonly bus: Bus,
		destination: AudioNode,
		shape: SoundShape & { pan?: number },
		private readonly told: Told,
		/** How where it is on the map is heard at first (`at`) */
		heard?: Heard,
		/** How its direction is heard (`Hearing.mode`) */
		mode: HearingMode = 'stereo'
	) {
		this.started = new Promise((resolve) => (this.didStart = resolve))
		this.ended = new Promise((resolve) => (this.didEnd = resolve))
		this.offset = Math.max(shape.start ?? 0, 0)
		this.speed = shape.rate && shape.rate > 0 ? shape.rate : 1
		this.loop = !!shape.loop
		this.fadeIn = shape.in ?? 0
		this.input = context.createGain()
		const highpass = context.createBiquadFilter()
		highpass.type = 'highpass'
		highpass.frequency.value = shape.highpass ?? 10
		const lowpass = context.createBiquadFilter()
		lowpass.type = 'lowpass'
		lowpass.frequency.value = shape.lowpass ?? context.sampleRate / 2
		const post = context.createGain()
		const envelope = context.createGain()
		envelope.gain.value = this.fadeIn > 0 ? 0 : 1
		this.gain = context.createGain()
		this.gain.gain.value = Math.max(shape.volume ?? 1, 0)
		this.output = context.createStereoPanner()
		this.output.pan.value = Math.max(-1, Math.min(1, shape.pan ?? 0))
		const near = context.createGain()
		near.gain.value = heard?.gain ?? 1
		const side = placing(context, mode, heard)
		this.input
			.connect(highpass)
			.connect(lowpass)
			.connect(post)
			.connect(envelope)
			.connect(this.gain)
			.connect(near)
			.connect(side)
			.connect(this.output)
			.connect(destination)
		this.nodes = { highpass, lowpass, post, envelope, near, side }
		if (shape.reverb && shape.reverb > 0) {
			const reverb = context.createConvolver()
			reverb.buffer = roomOf(context)
			const wet = context.createGain()
			wet.gain.value = Math.min(shape.reverb, 1)
			post.connect(reverb).connect(wet).connect(envelope)
			this.nodes.reverb = reverb
		}
		if (shape.echo && shape.echo > 0) {
			const echo = context.createDelay(Math.max(shape.echo, 1))
			echo.delayTime.value = shape.echo
			const feedback = context.createGain()
			feedback.gain.value = FEEDBACK
			const wet = context.createGain()
			wet.gain.value = ECHO
			post.connect(echo).connect(wet).connect(envelope)
			echo.connect(feedback).connect(echo)
			this.nodes.echo = echo
		}
	}

	/** Seconds the file lasts at rate 1; 0 until it is loaded */
	get duration(): number {
		return this.buffer?.duration ?? 0
	}

	/** Seconds into the file it is now, wrapped to the file's length for a loop */
	get currentTime(): number {
		const at = this.state === 'playing' ? this.offset + Math.max(this.context.currentTime - this.since, 0) * this.speed : this.offset
		const length = this.duration
		if (!length) return at
		return this.loop ? at % length : Math.min(at, length)
	}

	/** Whether it is playing now: begun, and not paused, stopped or over */
	get playing(): boolean {
		return this.state === 'playing'
	}

	/**
	 * The file, as it comes: begun then, unless it came later than `late` seconds after `asked` (context time), or it
	 * was stopped first. Paused before it came, it waits to be played on
	 *
	 * @internal
	 */
	load(buffer: Promise<AudioBuffer | undefined>, asked: number, late?: number): void {
		void buffer.then((got) => {
			if (this.state === 'over') return
			if (!got || this.stopping || (late !== undefined && this.context.currentTime > asked + late)) return this.finish()
			this.buffer = got
			if (this.state === 'loading') this.play()
		})
	}

	/** A new source, from where it is */
	private play(): void {
		const buffer = this.buffer!
		const source = this.context.createBufferSource()
		source.buffer = buffer
		source.loop = this.loop
		source.playbackRate.value = this.speed
		// a source after one let go of fades in over a few milliseconds: the wave does not jump (the first as it is)
		const fader = this.context.createGain()
		if (this.begun) {
			fader.gain.setValueAtTime(0, this.context.currentTime)
			fader.gain.linearRampToValueAtTime(1, this.context.currentTime + DECLICK)
		}
		source.connect(fader).connect(this.input)
		source.onended = () => {
			if (this.source === source) this.finish()
		}
		this.fader = fader
		const length = buffer.duration
		const offset = this.loop && length > 0 ? this.offset % length : this.offset
		this.source = source
		this.since = this.context.currentTime
		this.offset = offset
		this.state = 'playing'
		// past its end (seeked there): over
		if (!this.loop && offset >= length) return this.finish()
		source.start(this.since, offset)
		if (this.begun) return
		this.begun = true
		this.told.begin()
		this.didStart(true)
		if (this.fadeIn > 0) glide(this.context, this.nodes.envelope.gain, 1, this.fadeIn)
	}

	/** The source let go of, faded out over a few milliseconds (no click) and gone then: where it was kept */
	private drop(): void {
		const source = this.source
		const fader = this.fader
		if (!source || !fader) return
		this.offset = this.currentTime
		this.source = undefined
		this.fader = undefined
		const now = this.context.currentTime
		fader.gain.cancelScheduledValues(now)
		fader.gain.setValueAtTime(fader.gain.value, now)
		fader.gain.linearRampToValueAtTime(0, now + DECLICK)
		source.onended = () => {
			source.disconnect()
			fader.disconnect()
		}
		try {
			source.stop(now + DECLICK)
		} catch {
			// (stopped already: its fade's)
			source.disconnect()
			fader.disconnect()
		}
	}

	/** Over, once: its nodes let go of, its player told */
	private finish(): void {
		if (this.state === 'over') return
		this.drop()
		this.state = 'over'
		this.output.disconnect()
		this.nodes.echo?.disconnect()
		this.told.end()
		if (!this.begun) this.didStart(false)
		this.didEnd()
	}

	/** Stops it, faded out over `fade` seconds (at once when 0) */
	stop(fade = 0): void {
		if (this.state === 'over' || this.stopping) return
		this.stopping = true
		if (this.state !== 'playing' || !(fade > 0)) return this.finish()
		glide(this.context, this.nodes.envelope.gain, 0, fade)
		// over as its source stops, at the fade's end
		this.source!.stop(this.context.currentTime + fade)
	}

	/** Pauses it where it is, or while its file loads; no effect once it is stopping or over */
	pause(): void {
		if (this.stopping) return
		if (this.state === 'playing') this.drop()
		if (this.state === 'playing' || this.state === 'loading') this.state = 'paused'
	}

	/** Plays it on from where it was paused */
	resume(): void {
		if (this.stopping || this.state !== 'paused') return
		if (this.buffer) this.play()
		else this.state = 'loading'
	}

	/** Moves its playing position to `seconds` into the file (not below 0), playing on if it was playing */
	seek(seconds: number): void {
		if (this.stopping || this.state === 'over') return
		const playing = this.state === 'playing'
		this.drop()
		this.offset = Math.max(seconds, 0)
		if (playing) this.play()
	}

	/** Sets its volume to `level` (not below 0), eased over `seconds` along `ease` */
	volume(level: number, seconds?: number, ease?: (k: number) => number): void {
		glide(this.context, this.gain.gain, Math.max(level, 0), seconds, ease)
	}

	/** Sets its fade, over its volume, to `level` (not below 0), eased over `seconds` along `ease`; ignored once it is stopping */
	fade(level: number, seconds?: number, ease?: (k: number) => number): void {
		if (this.stopping) return
		glide(this.context, this.nodes.envelope.gain, Math.max(level, 0), seconds, ease)
	}

	/** Sets how fast it plays to `rate` (above 0), the position kept, glided over `seconds` */
	rate(rate: number, seconds?: number): void {
		if (!(rate > 0) || rate === this.speed) return
		// where it is, kept as the speed changes (taken as changed at once, while it glides)
		this.offset = this.currentTime
		this.since = this.context.currentTime
		this.speed = rate
		if (this.source) glide(this.context, this.source.playbackRate, rate, seconds)
	}

	/** Sets its side to `pan` (clamped to -1..1), glided over `seconds` */
	pan(pan: number, seconds?: number): void {
		glide(this.context, this.output.pan, Math.max(-1, Math.min(1, pan)), seconds)
	}

	/** Puts it where `spot` is on the map: as loud and to the side as a sound of the game's there, silent beyond what is heard */
	at(spot: Vec2): void {
		if (this.state === 'over' || !this.told.hear) return
		const heard = this.told.hear(spot)
		const now = this.context.currentTime
		this.nodes.near.gain.setTargetAtTime(heard?.gain ?? 0, now, MOVE)
		if (heard) put(this.nodes.side, heard, now, MOVE)
	}

	/** Cuts frequencies above `hz`, glided over `seconds` */
	lowpass(hz: number, seconds?: number): void {
		glide(this.context, this.nodes.lowpass.frequency, hz, seconds)
	}

	/** Cuts frequencies below `hz`, glided over `seconds` */
	highpass(hz: number, seconds?: number): void {
		glide(this.context, this.nodes.highpass.frequency, hz, seconds)
	}

	/** Puts the nodes `input` to `output` (the same node when left out) in its chain, and gives back a function that takes them out */
	insert(input: AudioNode, output: AudioNode = input): () => void {
		const entry: [AudioNode, AudioNode] = [input, output]
		this.inserted.push(entry)
		this.wire()
		return () => {
			if (!this.inserted.includes(entry)) return
			this.inserted = this.inserted.filter((each) => each !== entry)
			output.disconnect()
			this.wire()
		}
	}

	/** The filters, what was put in, and the fades, joined again */
	private wire(): void {
		const { lowpass, post } = this.nodes
		lowpass.disconnect()
		for (const [, output] of this.inserted) output.disconnect()
		let at: AudioNode = lowpass
		for (const [input, output] of this.inserted) {
			at.connect(input)
			at = output
		}
		at.connect(post)
	}
}

/**
 * A page's `<video>` (or `<audio>`) heard through the game's sound (CN52): its element's sound, as Web Audio has it,
 * through nodes of code's own (`insert`) and its volume (`gain`) to a bus, so that the player's volumes and mute are
 * its. What a clip of the video lane is heard through (`CutVideo.sound`), where the stage has sound
 *
 *     element → source → (what code put in: `insert`) → gain → bus
 *
 * @beta
 */
export interface CutMediaSound {
	/** The bus the media is heard through */
	readonly bus: Bus
	/** The Web Audio context the media sound is made in */
	readonly context: BaseAudioContext
	/** The element's sound: made once for it and kept with it (an element is heard through one only) */
	readonly source: MediaElementAudioSourceNode
	/** Its volume (`volume`): what goes to the bus */
	readonly gain: GainNode
	/** Its volume, eased there over `seconds` along `ease` (straight when left out) */
	volume(level: number, seconds?: number, ease?: (k: number) => number): void
	/**
	 * Puts nodes of one's own in its chain, before its volume (one node, or a chain of them from `input` to `output`).
	 * What it gives back takes them out again; they are taken out as the element is heard for another clip
	 */
	insert(input: AudioNode, output?: AudioNode): () => void
}

/**
 * An element heard through the game's sound: see `CutMediaSound`. Made once for an element by the player
 * (`SoundPlayer.media`), put on a bus again each time it is asked for (`route`)
 *
 * @internal
 */
export class MediaSound implements CutMediaSound {
	readonly source: MediaElementAudioSourceNode
	readonly gain: GainNode
	bus: Bus = 'effects'
	private inserted: [AudioNode, AudioNode][] = []

	constructor(
		readonly context: AudioContext,
		element: HTMLMediaElement
	) {
		this.source = context.createMediaElementSource(element)
		this.gain = context.createGain()
	}

	/** On `bus` (its `destination`), as it was made: at full volume, nothing of code's in it */
	route(bus: Bus, destination: AudioNode): void {
		this.bus = bus
		for (const [, output] of this.inserted) output.disconnect()
		this.inserted = []
		this.gain.gain.cancelScheduledValues(this.context.currentTime)
		this.gain.gain.value = 1
		this.gain.disconnect()
		this.gain.connect(destination)
		this.wire()
	}

	/** Heard no more: from its bus, until it is put on one again */
	unroute(): void {
		this.gain.disconnect()
	}

	volume(level: number, seconds?: number, ease?: (k: number) => number): void {
		glide(this.context, this.gain.gain, Math.max(level, 0), seconds, ease)
	}

	insert(input: AudioNode, output: AudioNode = input): () => void {
		const entry: [AudioNode, AudioNode] = [input, output]
		this.inserted.push(entry)
		this.wire()
		return () => {
			if (!this.inserted.includes(entry)) return
			this.inserted = this.inserted.filter((each) => each !== entry)
			output.disconnect()
			this.wire()
		}
	}

	/** The source, what was put in, and the volume, joined again */
	private wire(): void {
		this.source.disconnect()
		for (const [, output] of this.inserted) output.disconnect()
		let at: AudioNode = this.source
		for (const [input, output] of this.inserted) {
			at.connect(input)
			at = output
		}
		at.connect(this.gain)
	}
}
