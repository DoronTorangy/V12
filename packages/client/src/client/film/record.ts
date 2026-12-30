/**
 * A cinematic made into a video, frame by frame (`CinematicPlayer.record`, the command `v12 film`): not the screen
 * recorded, but the page drawn as fast or as slowly as it can be, with its time held still in between.
 *
 * For each picture: everything still loading is waited for (`loads.ts`), the sound plays on to the picture's time and
 * stands there (`filmSound.ts`), the page's clock goes on by one picture's worth and its frame runs (`pageClock.ts`), and
 * in the same task the canvas is taken, with what of the page lies over it (`filmPicture.ts`, `pageLayer.ts`). From there
 * it goes through the browser's encoders (WebCodecs) into the file (`mp4.ts`), a few pictures behind the one being drawn.
 *
 * The second 0 of the film is where the cinematic began to play, or where it says that it begins (`Cut.begins`); its
 * first picture is drawn one step later, and stands for both. So a sound started in a picture is heard as it is seen.
 */
import type { Cinematic } from '#client/client/cinematic'
import { type CinematicDef, isCinematicDef } from '#client/client/cinematics/def'
import type { CinematicPlayer, Playing } from '#client/client/cinematics/player'
import { clientLog } from '#client/client/log'
import type { FilmedStage, FilmMade, FilmOptions, FilmQuality, FilmSink } from './film'
import { filming } from './filming'
import { FilmPicture } from './filmPicture'
import { FILM_RATE, FilmSound } from './filmSound'
import { Loads } from './loads'
import { type Mp4Audio, Mp4Writer } from './mp4'
import { PageClock } from './pageClock'
import { PageLayer } from './pageLayer'

/** How coarse the encoder may be for each quality, and the megabits a second for 1080p at 60 where it takes no such word */
const QUALITIES = { best: { quantizer: 12, megabits: 120 }, high: { quantizer: 16, megabits: 70 }, small: { quantizer: 27, megabits: 16 } }
/** Seconds between the pictures that stand by themselves: where a player may jump to */
const KEY_EVERY = 2
/** Pictures the encoder may be behind before the next is drawn */
const BEHIND = 8
/** Samples handed to the sound's encoder at once */
const SAMPLES = 4096
/** Bits a second of the sound */
const SOUND_BITS = 256_000
/** The page's own frames a canvas of a new size is given: the renderer makes its targets again only once the size has held */
const SETTLING = 12
/** Seconds a cinematic may take to get ready before it begins (`Cut.begins`) */
const READY = 180

/** Plays a cinematic and makes a video of it */
export async function recordCinematic(
	player: CinematicPlayer,
	stage: FilmedStage,
	what: Cinematic | CinematicDef | string,
	sink: FilmSink,
	options: FilmOptions
): Promise<FilmMade> {
	const camera = await Camera.ready(stage, sink, options)
	return camera.film(async () => {
		await camera.sized()
		await camera.stand()
		const seconds = isCinematicDef(what) ? what.length : undefined
		return { playing: player.play(what, { ...options.play, skippable: false }), seconds }
	})
}

/**
 * Makes a video of the next cinematic that plays, whoever plays it: a page whose scene is a film. Settles once all is
 * ready for it (its sounds are the film's from then on), with the video as it will be made
 */
export async function recordNext(
	player: CinematicPlayer,
	stage: FilmedStage,
	sink: FilmSink,
	options: FilmOptions
): Promise<{ made: Promise<FilmMade> }> {
	const camera = await Camera.ready(stage, sink, options)
	let frames = 0
	let told!: (playing: Playing) => void
	const first = new Promise<Playing>((resolve) => (told = resolve))
	let rolling = false
	// held back from its first frame until the game is on and the canvas has its size: nothing of it has moved, however long it was begun
	player.beforeFrame = (playing) => {
		if (rolling) return true
		if (stage.started() && camera.fits() && ++frames >= SETTLING) told(playing)
		return false
	}
	const made = camera
		.film(async () => {
			const playing = await first
			await camera.stand()
			rolling = true
			return { playing }
		})
		.finally(() => (player.beforeFrame = undefined))
	return { made }
}

class Camera {
	private readonly clock = new PageClock()
	private readonly loads = new Loads(() => this.clock.realNow())
	private readonly layer: PageLayer
	private readonly before: { style: string | null; ratio?: PropertyDescriptor }

	private constructor(
		private readonly stage: FilmedStage,
		private readonly sink: FilmSink,
		private readonly options: FilmOptions,
		private readonly fps: number,
		private readonly config: Encoding,
		private readonly picture: FilmPicture,
		private readonly sound: FilmSound | undefined
	) {
		const { root } = stage
		const { width, height } = picture
		this.before = { style: root.getAttribute('style'), ratio: Object.getOwnPropertyDescriptor(globalThis, 'devicePixelRatio') }
		// the game's element as large as the film, a pixel of the page a pixel of it, and shown as large as the window has room
		Object.defineProperty(globalThis, 'devicePixelRatio', { configurable: true, get: () => 1 })
		const room = Math.min(innerWidth / width, innerHeight / height)
		Object.assign(root.style, {
			position: 'fixed',
			inset: '0 auto auto 0',
			width: `${width}px`,
			height: `${height}px`,
			maxWidth: 'none',
			maxHeight: 'none',
			...(room !== 1 && { transform: `scale(${room})`, transformOrigin: '0 0' })
		})
		this.layer = new PageLayer(root, width, height, new Set(stage.beneath), options.captions !== false)
		this.loads.watch()
		filming.now = this.loads
	}

	/** Everything a film is made with, made ready: refused where the browser has not got it */
	static async ready(stage: FilmedStage, sink: FilmSink, options: FilmOptions): Promise<Camera> {
		const { width = 1920, height = 1080, fps = 60, sound = true } = options
		if (filming.now) throw new Error('A video is being made already')
		if (!(width > 0 && height > 0) || width % 2 || height % 2)
			throw new Error(`A video's width and height are even numbers: ${width} by ${height} are not`)
		if (!(fps >= 10 && fps <= 240)) throw new Error(`A video has 10 to 240 pictures a second, not ${fps}`)
		if (typeof VideoEncoder === 'undefined') throw new Error('This browser makes no videos (WebCodecs): Chrome does, on a page of https or localhost')
		const config = await encoding(width, height, fps, options.quality ?? 'high', sound)
		const picture = await FilmPicture.create(width, height)
		try {
			const heard = sound ? await FilmSound.take(stage.mixer, limitOf(options) + READY) : undefined
			return new Camera(stage, sink, options, fps, config, picture, heard)
		} catch (error) {
			picture.dispose()
			throw error
		}
	}

	/** Whether the canvas has the film's size */
	fits(): boolean {
		const { canvas } = this.stage
		return canvas.width === this.picture.width && canvas.height === this.picture.height
	}

	/** Settles once the canvas has the film's size and has been drawn at it */
	async sized(): Promise<void> {
		for (let frames = 0, tried = 0; frames < SETTLING; tried++) {
			await this.clock.realFrame()
			this.options.signal?.throwIfAborted()
			if (this.fits()) frames++
			else if (tried > 300) {
				const { width, height } = this.stage.canvas
				throw new Error(
					`The game's canvas stays ${width} by ${height} pixels, and the video is ${this.picture.width} by ${this.picture.height}: is the game being drawn?`
				)
			}
		}
	}

	/** The page's time stands still from here on, and all that asked for its next frame before is through */
	async stand(): Promise<void> {
		this.clock.install()
		await this.clock.realFrame()
		await this.clock.realFrame()
	}

	/** Makes the film of what `begin` plays, and gives the page back as it was, whatever came of it */
	async film(begin: () => Promise<{ playing: Playing; seconds?: number }>): Promise<FilmMade> {
		const began = this.clock.realNow()
		let playing: Playing | undefined
		try {
			const begun = await begin()
			playing = begun.playing
			const made = await this.roll(playing, begun.seconds)
			return { ...made, took: (this.clock.realNow() - began) / 1000 }
		} finally {
			playing?.stop()
			this.layer.dispose()
			this.picture.dispose()
			this.loads.unwatch()
			filming.now = null
			this.sound?.end()
			this.clock.uninstall()
			const { root } = this.stage
			const { style, ratio } = this.before
			if (style === null) root.removeAttribute('style')
			else root.setAttribute('style', style)
			if (ratio) Object.defineProperty(globalThis, 'devicePixelRatio', ratio)
			else delete (globalThis as { devicePixelRatio?: number }).devicePixelRatio
		}
	}

	private async roll(playing: Playing, known?: number): Promise<Omit<FilmMade, 'took'>> {
		const { fps, clock, loads, sound, picture, options, stage } = this
		const { cut } = playing
		const first = Math.round((options.from ?? 0) * fps)
		const last = Math.min(options.until !== undefined ? Math.round(options.until * fps) : Infinity, Math.round(limitOf(options) * fps))
		if (last <= first) throw new Error(`Nothing is between the seconds ${options.from ?? 0} and ${options.until} of a film`)
		let over = false
		void playing.done.then(() => (over = true))
		let begun = cut.begun.times
		let start = 0
		let reel = new Reel(this.config, this.sink, first / fps)
		if (sound) sound.onSamples = (left, right, at) => reel.heard(left, right, at)
		try {
			for (let step = 1; !over; step++) {
				options.signal?.throwIfAborted()
				const late = await loads.settled()
				if (late) clientLog.warn('cinematic', `${late} loads did not end, and the video goes on without them`)
				await sound?.to(step / fps)
				await clock.step((step * 1000) / fps)
				// (over in this frame: what is drawn is the game after it)
				if (over) break
				const begins = cut.begun.times !== begun
				const kept = begins ? !first : step - start - first >= 0
				if (kept) picture.take(stage.canvas)
				const layer = kept ? this.layer.take() : undefined
				if (begins) {
					// it begins only now: what was made of it so far was its getting ready
					begun = cut.begun.times
					start = step
					await sound?.all()
					await reel.drop()
					reel = new Reel(this.config, this.sink, (start + first) / fps)
				}
				const laid = await layer
				if (laid !== undefined) picture.lay(laid)
				const at = step - start - first
				if (at > 0 || (at === 0 && first > 0)) {
					// (the film's second 0 has no picture of its own: the first stands for it)
					if (at === 1 && !reel.frames) await reel.add(picture, 0)
					await reel.add(picture, at)
				}
				const until = options.until ?? cut.begun.seconds ?? known
				options.onProgress?.({
					seconds: reel.frames / fps,
					...(until !== undefined && { of: Math.max(until - first / fps, 0) }),
					frames: reel.frames,
					bytes: reel.bytes
				})
				if (step - start + 1 >= last) break
			}
			options.signal?.throwIfAborted()
			if (!reel.frames) throw new Error(over ? 'The cinematic was over before the video began' : 'No picture was made')
			await sound?.to((start + first + reel.frames) / fps)
			await sound?.all()
			return await reel.finish()
		} catch (error) {
			await reel.drop().catch(() => undefined)
			throw error
		}
	}
}

/** Seconds a film may last at most */
const limitOf = ({ limit = 15, from = 0 }: FilmOptions) => limit * 60 + from

/** What the encoders are told */
interface Encoding {
	video: VideoEncoderConfig
	/** How coarse each picture may be, where the encoder takes that; else it goes by its bits a second */
	quantizer?: number
	audio?: AudioEncoderConfig
	/** Samples the sound's encoder puts before the first it was given */
	priming: number
}

async function encoding(width: number, height: number, fps: number, quality: FilmQuality, sound: boolean): Promise<Encoding> {
	const asked: { quantizer?: number; megabits?: number } = typeof quality === 'string' ? QUALITIES[quality] : quality
	// (as many bits as 1080p at 60 is given, by the pixels: twice the pictures a second do not take twice the bits)
	const scale = ((width * height) / (1920 * 1080)) * (fps / 60) ** 0.6
	const megabits = typeof quality === 'string' ? QUALITIES[quality].megabits * scale : (asked.megabits ?? QUALITIES.high.megabits * scale)
	const base = {
		codec: avcCodec(width, height, fps, megabits),
		width,
		height,
		framerate: fps,
		latencyMode: 'quality',
		avc: { format: 'avc' }
	} as const
	const audio = sound ? await soundEncoding() : undefined
	const rest = { ...(audio && { audio }), priming: audio ? await primingOf(audio) : 0 }
	const takes = async (video: VideoEncoderConfig) => (await VideoEncoder.isConfigSupported(video).catch(() => undefined))?.supported
	if (asked.quantizer !== undefined) {
		const video = { ...base, bitrateMode: 'quantizer' } as const
		if (await takes(video)) return { video, quantizer: Math.round(Math.min(Math.max(asked.quantizer, 0), 51)), ...rest }
	}
	const video = { ...base, bitrate: Math.round(megabits * 1e6), bitrateMode: 'variable' } as const
	if (await takes(video)) return { video, ...rest }
	throw new Error(`This browser makes no H.264 video of ${width} by ${height} at ${fps} pictures a second (${base.codec})`)
}

/** The levels of H.264: each its number, the blocks of 16 by 16 pixels a second and a picture, and the megabits a second of the High profile */
const LEVELS = [
	[31, 108000, 3600, 17.5],
	[40, 245760, 8192, 25],
	[41, 245760, 8192, 62.5],
	[42, 522240, 8704, 62.5],
	[51, 983040, 36864, 300],
	[52, 2073600, 36864, 300],
	[62, 16711680, 139264, 800]
] as const

/**
 * H.264's High profile by its name, at the lowest level that holds such a video
 *
 * @internal
 */
export function avcCodec(width: number, height: number, fps: number, megabits: number): string {
	const blocks = Math.ceil(width / 16) * Math.ceil(height / 16)
	const level =
		LEVELS.find(([, second, picture, bits]) => blocks * fps <= second && blocks <= picture && megabits <= bits) ?? LEVELS[LEVELS.length - 1]
	return `avc1.6400${level[0].toString(16).padStart(2, '0')}`
}

/** AAC, or Opus where the browser makes none (Chromium without its owner's codecs, Firefox) */
async function soundEncoding(): Promise<AudioEncoderConfig> {
	for (const codec of ['mp4a.40.2', 'opus']) {
		const config = { codec, sampleRate: FILM_RATE, numberOfChannels: 2, bitrate: SOUND_BITS }
		const supported = typeof AudioEncoder !== 'undefined' && (await AudioEncoder.isConfigSupported(config).catch(() => undefined))?.supported
		if (supported) return config
	}
	throw new Error('This browser encodes neither AAC nor Opus: make the video without sound (`sound: false`), or in Chrome')
}

/**
 * How many samples an encoder puts before the first it is given: a codec looks ahead, each by its own measure (Apple's
 * AAC 2112, another's 1024), and none of them says. So one click is sent through it and back, and found again. It is what
 * a player is told to pass over (the file's edit list)
 */
async function primingOf(config: AudioEncoderConfig): Promise<number> {
	const at = 9600
	const length = 24000
	const click = new Float32Array(length * 2)
	// (a soft one: a single sample is smeared by the codec's own filters)
	for (let i = -24; i <= 24; i++) click[at + i] = click[length + at + i] = Math.cos((i / 24) * (Math.PI / 2)) * 0.8
	let loudest = 0
	let found = at
	let heard = 0
	try {
		await new Promise<void>((done, failed) => {
			const decoder = new AudioDecoder({
				error: failed,
				output(data) {
					const plane = new Float32Array(data.numberOfFrames)
					data.copyTo(plane, { planeIndex: 0, format: 'f32-planar' })
					plane.forEach((value, i) => {
						if (Math.abs(value) > loudest) {
							loudest = Math.abs(value)
							found = heard + i
						}
					})
					heard += data.numberOfFrames
					data.close()
				}
			})
			const encoder = new AudioEncoder({
				error: failed,
				output(chunk, metadata) {
					if (metadata?.decoderConfig) decoder.configure(metadata.decoderConfig)
					decoder.decode(chunk)
				}
			})
			encoder.configure(config)
			const data = new AudioData({
				format: 'f32-planar',
				sampleRate: FILM_RATE,
				numberOfFrames: length,
				numberOfChannels: 2,
				timestamp: 0,
				data: click
			})
			encoder.encode(data)
			data.close()
			encoder
				.flush()
				.then(() => decoder.flush())
				.then(() => (encoder.close(), decoder.close(), done()))
				.catch(failed)
		})
	} catch {
		return 0
	}
	return Math.max(found - at, 0)
}

/** One take of the film: its encoders, and the file they fill */
class Reel {
	frames = 0
	private readonly writer: Mp4Writer
	private readonly video: VideoEncoder
	private readonly audio?: AudioEncoder
	private description?: Uint8Array
	private soundDescription?: Uint8Array
	private readonly firstSample: number
	private block = new Float32Array(SAMPLES * 2)
	private filled = 0
	private samples = 0
	private last: Promise<unknown> = Promise.resolve()
	private failure?: unknown
	private over = false

	constructor(
		private readonly config: Encoding,
		sink: FilmSink,
		/** The second of the sound's context the film begins at */
		from: number
	) {
		this.firstSample = Math.round(from * FILM_RATE)
		this.writer = new Mp4Writer(sink)
		const error = (failure: unknown) => (this.failure ??= failure)
		this.video = new VideoEncoder({
			error,
			output: (chunk, metadata) => {
				if (this.over) return
				if (metadata?.decoderConfig?.description) this.description ??= bytesOf(metadata.decoderConfig.description)
				const data = new Uint8Array(chunk.byteLength)
				chunk.copyTo(data)
				this.writer.picture(data, Math.round((chunk.timestamp * this.fps) / 1e6), chunk.type === 'key')
			}
		})
		this.video.configure(config.video)
		if (!config.audio) return
		this.audio = new AudioEncoder({
			error,
			output: (chunk, metadata) => {
				if (this.over) return
				if (metadata?.decoderConfig?.description) this.soundDescription ??= bytesOf(metadata.decoderConfig.description)
				const data = new Uint8Array(chunk.byteLength)
				chunk.copyTo(data)
				this.writer.samples(data, Math.round(((chunk.duration ?? 0) * FILM_RATE) / 1e6) || 1024)
			}
		})
		this.audio.configure(config.audio)
	}

	private get fps(): number {
		return this.config.video.framerate!
	}

	get bytes(): number {
		return this.writer.size
	}

	/** The picture taken last, as the film's picture `at` */
	async add(picture: FilmPicture, at: number): Promise<void> {
		this.check()
		const { video, fps, config } = this
		this.frames++
		const { width, height } = picture
		const { done } = await picture.read((planes, layout) => {
			if (this.over || video.state !== 'configured') return
			const frame = new VideoFrame(planes, {
				format: 'NV12',
				codedWidth: width,
				codedHeight: height,
				layout,
				timestamp: Math.round((at * 1e6) / fps),
				duration: Math.round(1e6 / fps),
				colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false }
			})
			video.encode(frame, {
				keyFrame: at % Math.round(KEY_EVERY * fps) === 0,
				...(config.quantizer !== undefined && { avc: { quantizer: config.quantizer } })
			})
			frame.close()
		})
		this.last = done.catch((error) => (this.failure ??= error))
		while (video.state === 'configured' && video.encodeQueueSize > BEHIND)
			await new Promise((next) => video.addEventListener('dequeue', next, { once: true }))
		// (a disk slower than the film: caught up with now and then)
		if (this.frames % 60 === 0) await this.writer.written()
	}

	/** What was heard, from the film's first sample on */
	heard(left: Float32Array, right: Float32Array, at: number): void {
		if (!this.audio || this.over) return
		for (let i = Math.max(this.firstSample - at, 0); i < left.length; i++) {
			this.block[this.filled] = left[i]
			this.block[SAMPLES + this.filled] = right[i]
			if (++this.filled === SAMPLES) this.say()
		}
	}

	private say(): void {
		const { audio, block, filled } = this
		if (!filled || audio?.state !== 'configured') return
		const data = filled === SAMPLES ? block : new Float32Array([...block.subarray(0, filled), ...block.subarray(SAMPLES, SAMPLES + filled)])
		const heard = new AudioData({
			format: 'f32-planar',
			sampleRate: FILM_RATE,
			numberOfFrames: filled,
			numberOfChannels: 2,
			timestamp: Math.round((this.samples * 1e6) / FILM_RATE),
			data: data as Float32Array<ArrayBuffer>
		})
		audio.encode(heard)
		heard.close()
		this.samples += filled
		this.filled = 0
	}

	private check(): void {
		if (this.failure) throw this.failure instanceof Error ? this.failure : new Error(String(this.failure))
	}

	/** Its last picture and sample encoded, and the file ended */
	async finish(): Promise<Omit<FilmMade, 'took'>> {
		const { writer, video, audio, config, frames, fps } = this
		await this.last
		this.check()
		this.say()
		await Promise.all([video.flush(), audio?.flush()])
		this.check()
		if (!this.description) throw new Error('The encoder gave no pictures')
		const kind = config.audio?.codec === 'opus' ? 'opus' : 'aac'
		const sound: Mp4Audio | undefined = config.audio && {
			codec: kind,
			rate: FILM_RATE,
			channels: 2,
			priming: config.priming,
			bitrate: SOUND_BITS,
			description: this.soundDescription ?? new Uint8Array([0x11, 0x90])
		}
		await writer.finish({ width: config.video.width, height: config.video.height, fps, description: this.description }, sound)
		this.over = true
		video.close()
		audio?.close()
		return { seconds: frames / fps, frames, bytes: writer.size, ...(sound && { sound: kind }) }
	}

	/** Thrown away: another take begins, or none */
	async drop(): Promise<void> {
		if (this.over) return
		this.over = true
		await this.last
		for (const encoder of [this.video, this.audio]) if (encoder && encoder.state !== 'closed') encoder.close()
		await this.writer.written()
	}
}

function bytesOf(source: AllowSharedBufferSource): Uint8Array {
	return ArrayBuffer.isView(source)
		? new Uint8Array(source.buffer as ArrayBuffer, source.byteOffset, source.byteLength).slice()
		: new Uint8Array(source as ArrayBuffer).slice()
}
