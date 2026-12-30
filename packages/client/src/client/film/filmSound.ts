/**
 * The sound of a film: the app's whole mix (`AppMixer`: its buses, the ducking, the limiter, every sound where it is
 * heard from) played into a context that renders as fast as it can and stops where it is told, instead of into the
 * speakers. It stands at a frame's time while the frame is drawn, so what the frame starts begins there to the sample
 * (to 128 of them, 2.7 ms: what Web Audio works in), however long the drawing took
 */
import type { AppMixer } from '#client/client/AppMixer'

/** Samples a second of a film's sound */
export const FILM_RATE = 48000

/** Hands on what comes through it, 128 samples at a time: an offline context gives its own only once it is over */
const TAP = `registerProcessor('v12-film-tap', class extends AudioWorkletProcessor {
	process([heard]) {
		const left = heard[0] ? heard[0].slice() : new Float32Array(128)
		const right = heard[1] ? heard[1].slice() : left.slice()
		this.port.postMessage([left, right], [left.buffer, right.buffer])
		return true
	}
})`

export class FilmSound {
	private heard = 0
	private waiting?: () => void
	/** What the samples go to, two channels at a time, and where they are in the sound */
	onSamples?: (left: Float32Array, right: Float32Array, at: number) => void

	private constructor(
		private readonly context: OfflineAudioContext,
		private readonly giveBack: () => void
	) {}

	/** Takes the mixer's sound, for `seconds` at most. Everything that plays goes on in it, from where it was */
	static async take(mixer: AppMixer, seconds: number): Promise<FilmSound> {
		const context = new OfflineAudioContext(2, Math.ceil(seconds * FILM_RATE), FILM_RATE)
		const url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }))
		await context.audioWorklet.addModule(url)
		URL.revokeObjectURL(url)
		const tap = new AudioWorkletNode(context, 'v12-film-tap', { channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2] })
		tap.connect(context.destination)
		const sound: FilmSound = new FilmSound(context, mixer.playInto(context, tap))
		tap.port.onmessage = ({ data: [left, right] }: MessageEvent<[Float32Array, Float32Array]>) => {
			sound.onSamples?.(left, right, sound.heard)
			sound.heard += left.length
			sound.waiting?.()
		}
		// it stands at its very start until the first frame
		const standing = context.suspend(0)
		void context.startRendering().catch(() => undefined)
		await standing
		return sound
	}

	/** Plays on to `seconds`, and stands there */
	async to(seconds: number): Promise<void> {
		const { context } = this
		// (a stop rounds up to the 128 samples it falls in: one that is there already is not asked for again)
		if (Math.ceil((seconds * FILM_RATE) / 128) * 128 <= Math.round(context.currentTime * FILM_RATE)) return
		const there = context.suspend(seconds)
		void context.resume()
		await there
	}

	/** Settles once all that was played has been handed on (`onSamples`) */
	async all(): Promise<void> {
		const played = Math.round(this.context.currentTime * FILM_RATE)
		while (this.heard < played) await new Promise<void>((done) => (this.waiting = done))
	}

	/** The mixer plays into the speakers again */
	end(): void {
		this.onSamples = undefined
		this.giveBack()
	}
}
