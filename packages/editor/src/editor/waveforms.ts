import { createSignal } from 'solid-js'

/*
 * The waveforms of the files the cinematic's clips play (CN38), for the timeline: a file fetched and decoded once
 * (WebAudio), its loudness kept as a few peaks a second, drawn as one path that the timeline stretches to the clip's
 * pixels (a zoom draws nothing again), and its length, so that a clip that does not say how long it lasts is drawn as
 * long as its file (a video's length alone, from its file's head). Kept by address for as long as the page is open; a file that does not decode (none there, not
 * sound) is kept as none, and not fetched again
 */

/**
 * A file's waveform: how long it is, and its peaks as a path of `buckets` steps across and from -1 to 1 down, to be
 * drawn in a box `0 -1 buckets 2` stretched to the pixels it takes
 *
 * @internal
 */
export interface Waveform {
	duration: number
	buckets: number
	path: string
}

/** How many peaks a second of a file is kept as, and how many at most of a long one (a track of minutes) */
const PER_SECOND = 60
const MOST = 4000

/**
 * The loudest of each of `buckets` stretches of the samples, of any channel (0 to 1)
 *
 * @internal
 */
export function peaksOf(channels: readonly Float32Array[], buckets: number): Float32Array {
	const out = new Float32Array(buckets)
	const length = channels[0]?.length ?? 0
	if (!length || buckets <= 0) return out
	const step = length / buckets
	for (let b = 0; b < buckets; b++) {
		const from = Math.floor(b * step)
		const to = Math.min(length, Math.max(from + 1, Math.floor((b + 1) * step)))
		let most = 0
		for (const samples of channels)
			for (let i = from; i < to; i++) {
				const v = samples[i] < 0 ? -samples[i] : samples[i]
				if (v > most) most = v
			}
		out[b] = Math.min(most, 1)
	}
	return out
}

/**
 * The peaks as a closed path, mirrored about the middle: along the top from the start, back along the bottom
 *
 * @internal
 */
export function waveformPath(peaks: Float32Array): string {
	if (!peaks.length) return ''
	const round = (v: number) => Math.round(v * 1000) / 1000
	const top: string[] = []
	const bottom: string[] = []
	for (let i = 0; i < peaks.length; i++) {
		// a little of each stretch shows, though it be silent
		const p = round(Math.max(peaks[i], 0.02))
		top.push(`${i} ${-p}`, `${i + 1} ${-p}`)
		bottom.push(`${i} ${p}`, `${i + 1} ${p}`)
	}
	return `M${top.join('L')}L${bottom.reverse().join('L')}Z`
}

/**
 * What reads a file's samples: fetched, and decoded by the page's WebAudio. Nothing where the page has none (a test's)
 *
 * @internal
 */
export type WaveformDecoder = (url: string) => Promise<{ duration: number; channels: Float32Array[] } | undefined>

const decodeInPage: WaveformDecoder = async (url) => {
	const Offline = (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext
	if (!Offline) return undefined
	const response = await fetch(url)
	if (!response.ok) return undefined
	// a context of its own to decode with: no sound made, nothing the page must allow first
	const buffer = await new Offline(1, 1, 44100).decodeAudioData(await response.arrayBuffer())
	return { duration: buffer.duration, channels: Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)) }
}

/**
 * What says how long a video is, from its file's head alone (a video may be large: its sound is not decoded)
 *
 * @internal
 */
export type LengthProbe = (url: string) => Promise<number | undefined>

const probeInPage: LengthProbe = (url) =>
	new Promise((resolve) => {
		if (typeof document === 'undefined') return resolve(undefined)
		const video = document.createElement('video')
		video.preload = 'metadata'
		const done = (length: number | undefined) => {
			video.removeAttribute('src')
			video.load()
			resolve(length)
		}
		video.onloadedmetadata = () => done(Number.isFinite(video.duration) ? video.duration : undefined)
		video.onerror = () => done(undefined)
		video.src = url
	})

/**
 * The waveforms known, by address: one decoding at a time for each, read in Solid (`waveform`) as they come
 *
 * @internal
 */
export class Waveforms {
	private readonly known = new Map<string, Waveform | null>()
	private readonly asked = new Set<string>()
	private readonly version = createSignal(0)

	constructor(
		private readonly decode: WaveformDecoder = decodeInPage,
		private readonly probe: LengthProbe = probeInPage
	) {}

	/**
	 * A file's waveform, once decoded: asked for the first time, it is decoded (read again in Solid as it comes). A
	 * video's is its length alone (no peaks, nothing drawn)
	 */
	waveform(url: string, video = false): Waveform | undefined {
		this.version[0]()
		const known = this.known.get(url)
		if (known !== undefined) return known ?? undefined
		if (!this.asked.has(url)) {
			this.asked.add(url)
			void this.read(url, video)
		}
		return undefined
	}

	/** A file's waveform, decoded first where it is not yet: nothing for one that does not decode */
	async read(url: string, video = false): Promise<Waveform | undefined> {
		if (this.known.has(url)) return this.known.get(url) ?? undefined
		this.asked.add(url)
		let made: Waveform | null = null
		try {
			const length = video ? await this.probe(url) : undefined
			if (length) made = { duration: length, buckets: 0, path: '' }
			const decoded = video ? undefined : await this.decode(url)
			if (decoded && decoded.duration > 0) {
				const buckets = Math.max(1, Math.min(MOST, Math.ceil(decoded.duration * PER_SECOND)))
				made = { duration: decoded.duration, buckets, path: waveformPath(peaksOf(decoded.channels, buckets)) }
			}
		} catch {
			// not sound, or not there: drawn with none
		}
		this.known.set(url, made)
		this.version[1]((v) => v + 1)
		return made ?? undefined
	}
}

/**
 * The page's waveforms: one for every timeline
 *
 * @internal
 */
export const waveforms = new Waveforms()
