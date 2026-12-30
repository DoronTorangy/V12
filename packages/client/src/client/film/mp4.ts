/**
 * An MP4 file written as its frames come (ISO 14496-12): H.264 pictures at a steady rate, and AAC (or Opus) sound beside
 * them. What is encoded goes straight on to where the file is kept (`Mp4Sink`), so a long film is never whole in memory;
 * the index of it (`moov`) comes last, once all of it is known.
 */

/**
 * Where a file is written: bytes, and where in the file they go. In order from its start, but for a few bytes put
 * back near it at the end (how long the film's data is)
 *
 * @beta
 */
export interface Mp4Sink {
	/** Writes `bytes` at `at` bytes from the file's start. What it returns is waited for, before much more is handed over */
	write(bytes: Uint8Array, at: number): void | Promise<void>
}

/** The pictures of a file: their size, how many a second, and what their decoder is told (the `avcC` record) */
export interface Mp4Video {
	width: number
	height: number
	fps: number
	description: Uint8Array
}

/** The sound of a file: its codec, its samples a second, how many of them come before the first that is heard (what the encoder put there), and what its decoder is told */
export interface Mp4Audio {
	codec: 'aac' | 'opus'
	rate: number
	channels: number
	priming: number
	bitrate: number
	description: Uint8Array
}

interface Track {
	sizes: number[]
	/** Where each run of its frames begins in the file, and how many are in it */
	chunks: { at: number; count: number }[]
}

/** The file's own clock, in ticks a second: a frame of every usual rate, and a sample of 48 kHz, is a whole number of them */
const TICKS = 48000
/** Bytes gathered before they are handed over */
const BLOCK = 1 << 20
/** The most frames in a run: a player reads the two tracks a little at a time, whichever comes */
const RUN = 60

export class Mp4Writer {
	private readonly pictures: Track & { keys: number[]; shown: number[] } = { sizes: [], chunks: [], keys: [], shown: [] }
	private readonly sound: Track & { lengths: number[] } = { sizes: [], chunks: [], lengths: [] }
	private last?: Track
	private block: Uint8Array[] = []
	private blockSize = 0
	/** Bytes of the file so far, those gathered included */
	private at = 0
	private readonly dataAt: number
	/** The last write to end, and what the first to fail said */
	private writing: Promise<void> = Promise.resolve()

	constructor(private readonly sink: Mp4Sink) {
		this.put(box('ftyp', text('isom'), u32(0x200), text('isomiso2avc1mp41')))
		this.dataAt = this.at
		// its length is known at the end: the long form of it, room for any
		this.put(concat([u32(1), text('mdat'), u64(0)]))
	}

	/** Pictures written so far */
	get frames(): number {
		return this.pictures.sizes.length
	}

	/** Bytes written so far */
	get size(): number {
		return this.at
	}

	/** A picture, in the order they are decoded in; `shown`: which of the film's it is, from 0 */
	picture(data: Uint8Array, shown: number, key: boolean): void {
		const { pictures } = this
		if (key) pictures.keys.push(pictures.sizes.length + 1)
		pictures.shown.push(shown)
		this.add(pictures, data)
	}

	/** A frame of the sound, `length` samples long */
	samples(data: Uint8Array, length: number): void {
		this.sound.lengths.push(length)
		this.add(this.sound, data)
	}

	private add(track: Track, data: Uint8Array): void {
		const run = track.chunks.at(-1)
		if (this.last === track && run && run.count < RUN) run.count++
		else track.chunks.push({ at: this.at, count: 1 })
		this.last = track
		track.sizes.push(data.byteLength)
		this.put(data)
	}

	private put(data: Uint8Array): void {
		this.block.push(data)
		this.blockSize += data.byteLength
		this.at += data.byteLength
		if (this.blockSize >= BLOCK) this.hand()
	}

	/** Hands what is gathered to the sink, after what was handed before */
	private hand(): void {
		if (!this.blockSize) return
		const bytes = concat(this.block)
		const at = this.at - this.blockSize
		this.block = []
		this.blockSize = 0
		this.writing = this.writing.then(() => this.sink.write(bytes, at))
		// (said to who waits for it: `written`, `finish`)
		this.writing.catch(() => {})
	}

	/** Settles once all that was handed over is written: what makes a film no faster than its disk */
	written(): Promise<void> {
		return this.writing
	}

	/** The end of the file: its index, and the length of its data. A film is as long as its pictures */
	async finish(video: Mp4Video, audio?: Mp4Audio): Promise<void> {
		const length = this.at - this.dataAt
		const frames = this.pictures.sizes.length
		const seconds = frames / video.fps
		const tracks = [this.videoTrack(video, seconds)]
		if (audio && this.sound.sizes.length) tracks.push(this.audioTrack(audio, seconds))
		this.put(
			box(
				'moov',
				full(
					'mvhd',
					0,
					0,
					u32(0),
					u32(0),
					u32(TICKS),
					u32(ticks(seconds)),
					u32(0x10000),
					u16(0x100),
					zeros(10),
					MATRIX,
					zeros(24),
					u32(tracks.length + 1)
				),
				...tracks
			)
		)
		this.hand()
		this.writing = this.writing.then(() => this.sink.write(u64(length), this.dataAt + 8))
		await this.writing
	}

	private videoTrack(video: Mp4Video, seconds: number): Uint8Array {
		const { sizes, keys, shown } = this.pictures
		// a second is as many units as makes a frame a whole number of them, for 29.97 as for 60
		const [scale, each] = Number.isInteger(video.fps) ? [video.fps * 100, 100] : [Math.round(video.fps * 1001), 1001]
		// pictures shown in another order than they are decoded in: how long after its decoding each is shown, and the
		// first of all of them shown at the start
		const late = shown.map((at, i) => at - i)
		const lead = -Math.min(0, ...late)
		const offsets = late.some((by) => by !== 0) ? [full('ctts', 0, 0, ...runs(late.map((by) => (by + lead) * each)))] : []
		const entry = box(
			'avc1',
			zeros(6),
			u16(1),
			zeros(16),
			u16(video.width),
			u16(video.height),
			u32(0x480000),
			u32(0x480000),
			u32(0),
			u16(1),
			zeros(32),
			u16(24),
			u16(0xffff),
			box('avcC', video.description),
			// the colours are BT.709's, of a video's range (16 to 235)
			box('colr', text('nclx'), u16(1), u16(1), u16(1), new Uint8Array([0])),
			box('pasp', u32(1), u32(1))
		)
		return box(
			'trak',
			full(
				'tkhd',
				0,
				3,
				u32(0),
				u32(0),
				u32(1),
				u32(0),
				u32(ticks(seconds)),
				zeros(8),
				u16(0),
				u16(0),
				u16(0),
				u16(0),
				MATRIX,
				u32(video.width * 0x10000),
				u32(video.height * 0x10000)
			),
			box('edts', full('elst', 0, 0, u32(1), u32(ticks(seconds)), u32(lead * each), u32(0x10000))),
			box(
				'mdia',
				full('mdhd', 0, 0, u32(0), u32(0), u32(scale), u32(sizes.length * each), u16(0x55c4), u16(0)),
				full('hdlr', 0, 0, u32(0), text('vide'), zeros(12), text('Video\0')),
				box(
					'minf',
					full('vmhd', 0, 1, zeros(8)),
					DATA_HERE,
					box(
						'stbl',
						full('stsd', 0, 0, u32(1), entry),
						full('stts', 0, 0, u32(1), u32(sizes.length), u32(each)),
						full('stss', 0, 0, u32(keys.length), u32s(keys)),
						...offsets,
						...this.where(this.pictures)
					)
				)
			)
		)
	}

	private audioTrack(audio: Mp4Audio, seconds: number): Uint8Array {
		const { lengths } = this.sound
		const total = lengths.reduce((sum, each) => sum + each, 0)
		const head = [zeros(6), u16(1), zeros(8), u16(audio.channels), u16(16), zeros(4), u32(audio.rate * 0x10000)]
		const entry = audio.codec === 'aac' ? box('mp4a', ...head, full('esds', 0, 0, esds(audio))) : box('Opus', ...head, box('dOps', opusHead(audio)))
		return box(
			'trak',
			full('tkhd', 0, 3, u32(0), u32(0), u32(2), u32(0), u32(ticks(seconds)), zeros(8), u16(0), u16(1), u16(0x100), u16(0), MATRIX, u32(0), u32(0)),
			// heard from the first sample that is the film's, for as long as its pictures
			box('edts', full('elst', 0, 0, u32(1), u32(ticks(seconds)), u32(audio.priming), u32(0x10000))),
			box(
				'mdia',
				full('mdhd', 0, 0, u32(0), u32(0), u32(audio.rate), u32(total), u16(0x55c4), u16(0)),
				full('hdlr', 0, 0, u32(0), text('soun'), zeros(12), text('Sound\0')),
				box(
					'minf',
					full('smhd', 0, 0, zeros(4)),
					DATA_HERE,
					box('stbl', full('stsd', 0, 0, u32(1), entry), full('stts', 0, 0, ...runs(lengths)), ...this.where(this.sound))
				)
			)
		)
	}

	/** Where a track's frames are in the file: how many in each run, how big each, where each run begins */
	private where({ sizes, chunks }: Track): Uint8Array[] {
		const changes = chunks.flatMap(({ count }, i) => (i && chunks[i - 1].count === count ? [] : [[i + 1, count, 1]]))
		const far = chunks.some(({ at }) => at > 0xffffffff)
		return [
			full('stsc', 0, 0, u32(changes.length), u32s(changes.flat())),
			full('stsz', 0, 0, u32(0), u32(sizes.length), u32s(sizes)),
			far
				? full('co64', 0, 0, u32(chunks.length), ...chunks.map(({ at }) => u64(at)))
				: full('stco', 0, 0, u32(chunks.length), u32s(chunks.map(({ at }) => at)))
		]
	}
}

// ---- the boxes a file is made of

const ticks = (seconds: number) => Math.round(seconds * TICKS)
const text = (letters: string) => Uint8Array.from(letters, (letter) => letter.charCodeAt(0))
const zeros = (count: number) => new Uint8Array(count)
const u16 = (value: number) => new Uint8Array([value >>> 8, value])
const u32s = (values: readonly number[]) => {
	const out = new DataView(new ArrayBuffer(values.length * 4))
	values.forEach((value, i) => out.setUint32(i * 4, value))
	return new Uint8Array(out.buffer)
}
const u32 = (value: number) => u32s([value])
const u64 = (value: number) => u32s([Math.floor(value / 2 ** 32), value % 2 ** 32])

function concat(parts: readonly Uint8Array[]): Uint8Array {
	const out = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0))
	let at = 0
	for (const part of parts) {
		out.set(part, at)
		at += part.byteLength
	}
	return out
}
function box(kind: string, ...parts: Uint8Array[]): Uint8Array {
	const size = parts.reduce((sum, part) => sum + part.byteLength, 8)
	return concat([u32(size), text(kind), ...parts])
}
const full = (kind: string, version: number, flags: number, ...parts: Uint8Array[]) => box(kind, u32(version * 2 ** 24 + flags), ...parts)

/** The same value many times over, as so many of it: `stts`, `ctts` */
function runs(values: readonly number[]): Uint8Array[] {
	const out: number[] = []
	for (const value of values) {
		if (out.length && out[out.length - 1] === value) out[out.length - 2]++
		else out.push(1, value)
	}
	return [u32(out.length / 2), u32s(out)]
}

/** The picture as it is, turned no way */
const MATRIX = u32s([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000])
/** The data is in this file */
const DATA_HERE = box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1)))

/** What an AAC decoder is told, in MPEG-4's own descriptors: what the stream is, then the encoder's own words */
function esds({ description, bitrate }: Mp4Audio): Uint8Array {
	const descriptor = (tag: number, ...parts: Uint8Array[]) => {
		const body = concat(parts)
		return concat([new Uint8Array([tag, 0x80, 0x80, 0x80, body.byteLength]), body])
	}
	const config = descriptor(4, new Uint8Array([0x40, 0x15, 0, 0, 0]), u32(bitrate), u32(bitrate), descriptor(5, description))
	return descriptor(3, u16(0), new Uint8Array([0]), config, descriptor(6, new Uint8Array([2])))
}

/** An `OpusHead` as an encoder gives it (little-endian, with its name before it), as an MP4 has it */
function opusHead({ description, channels, priming, rate }: Mp4Audio): Uint8Array {
	const given = description.byteLength >= 19 ? new DataView(description.buffer, description.byteOffset, description.byteLength) : undefined
	return concat([
		new Uint8Array([0, channels]),
		u16(given?.getUint16(10, true) ?? priming),
		u32(given?.getUint32(12, true) ?? rate),
		u16(0),
		zeros(1)
	])
}

/** A file kept in memory as it is written (`Mp4Sink`), and given whole at its end */
export class Mp4Memory implements Mp4Sink {
	private parts: Uint8Array[] = []
	private size = 0

	write(bytes: Uint8Array, at: number): void {
		if (at === 0) {
			// another beginning: what was written was not the film yet
			this.parts = [bytes.slice()]
			this.size = bytes.byteLength
			return
		}
		if (at === this.size) {
			this.parts.push(bytes)
			this.size += bytes.byteLength
			return
		}
		// (near its start, in what came first)
		this.parts[0].set(bytes, at)
	}

	file(): Blob {
		return new Blob(this.parts as Uint8Array<ArrayBuffer>[], { type: 'video/mp4' })
	}
}
