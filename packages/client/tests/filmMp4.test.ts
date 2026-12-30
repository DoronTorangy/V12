/**
 * The MP4 a film is written as (`film/mp4.ts`), read back: what is in it, how long it lasts, and where each frame is
 */
import { describe, expect, it } from 'vitest'
import { type Mp4Audio, Mp4Memory, type Mp4Video, Mp4Writer } from '#client/client/film/mp4'

const video = (fps = 60): Mp4Video => ({ width: 1920, height: 1080, fps, description: new Uint8Array([1, 0x64, 0, 0x2a, 0xff]) })
const audio: Mp4Audio = { codec: 'aac', rate: 48000, channels: 2, priming: 2112, bitrate: 256000, description: new Uint8Array([0x11, 0x90]) }

interface Box {
	kind: string
	/** Its body: what comes after its size and name */
	data: DataView
	inside: (path: string) => DataView
}

/** The boxes in a stretch of a file */
function boxes(view: DataView): Box[] {
	const out: Box[] = []
	for (let at = 0; at < view.byteLength;) {
		let size = view.getUint32(at)
		let head = 8
		if (size === 1) {
			size = view.getUint32(at + 8) * 2 ** 32 + view.getUint32(at + 12)
			head = 16
		}
		const kind = String.fromCharCode(...[4, 5, 6, 7].map((i) => view.getUint8(at + i)))
		const data = new DataView(view.buffer, view.byteOffset + at + head, size - head)
		out.push({ kind, data, inside: (path) => find(data, path) })
		at += size
	}
	return out
}
function find(view: DataView, path: string): DataView {
	const [kind, ...rest] = path.split('/')
	const box = boxes(view).find((each) => each.kind === kind)
	if (!box) throw new Error(`no ${kind}`)
	return rest.length ? find(box.data, rest.join('/')) : box.data
}
const words = (view: DataView, from: number) =>
	Array.from({ length: Math.floor((view.byteLength - from) / 4) }, (_, i) => view.getUint32(from + i * 4))

/** Each frame of a track as the index says where it is */
function framesOf(file: DataView, stbl: DataView): Uint8Array[] {
	const sizes = words(find(stbl, 'stsz'), 12)
	const starts = words(find(stbl, 'stco'), 8)
	const [, ...runs] = words(find(stbl, 'stsc'), 4)
	const out: Uint8Array[] = []
	starts.forEach((start, i) => {
		let count = 0
		for (let r = 0; r < runs.length; r += 3) if (runs[r] <= i + 1) count = runs[r + 1]
		let at = start
		for (; count; count--) {
			const size = sizes[out.length]
			out.push(new Uint8Array(file.buffer, at, size))
			at += size
		}
	})
	return out
}

async function written(fill: (writer: Mp4Writer) => void, of: Mp4Video, sound?: Mp4Audio) {
	const memory = new Mp4Memory()
	const writer = new Mp4Writer(memory)
	fill(writer)
	await writer.finish(of, sound)
	const file = new DataView(await memory.file().arrayBuffer())
	expect(file.byteLength).toBe(writer.size)
	const tracks = boxes(find(file, 'moov'))
		.filter(({ kind }) => kind === 'trak')
		.map(({ data }) => data)
	return { file, tracks }
}

describe('Mp4Writer', () => {
	it('is read back as it was written: each picture and piece of sound, how long each is, and which stand by themselves', async () => {
		const pictures = Array.from({ length: 150 }, (_, i) => new Uint8Array(20 + (i % 7)).fill(i))
		const sound = Array.from({ length: 120 }, (_, i) => new Uint8Array(9 + (i % 3)).fill(200 - i))
		const { file, tracks } = await written(
			(writer) => {
				pictures.forEach((data, i) => {
					writer.picture(data, i, i % 120 === 0)
					if (i < sound.length) writer.samples(sound[i], 1024)
				})
			},
			video(),
			audio
		)
		expect(boxes(file).map(({ kind }) => kind)).toEqual(['ftyp', 'mdat', 'moov'])
		const [shown, heard] = tracks.map((track) => find(track, 'mdia/minf/stbl'))
		expect(framesOf(file, shown)).toEqual(pictures)
		expect(framesOf(file, heard)).toEqual(sound)
		// one length for all 150, 100 of 6000 to the second
		expect(words(find(shown, 'stts'), 4)).toEqual([1, 150, 100])
		expect(words(find(tracks[0], 'mdia/mdhd'), 12).slice(0, 2)).toEqual([6000, 15000])
		expect(words(find(shown, 'stss'), 8)).toEqual([1, 121])
		expect(words(find(heard, 'stts'), 4)).toEqual([1, 120, 1024])
		// two and a half seconds, in the film's own 48000 a second
		expect(words(find(file, 'moov/mvhd'), 12).slice(0, 2)).toEqual([48000, 120000])
	})

	it('has the sound begin at the first sample that is the film’s, and end with its pictures', async () => {
		const { tracks } = await written(
			(writer) => {
				for (let i = 0; i < 30; i++) writer.picture(new Uint8Array(4), i, i === 0)
				for (let i = 0; i < 100; i++) writer.samples(new Uint8Array(4), 1024)
			},
			video(30),
			audio
		)
		expect(words(find(tracks[1], 'edts/elst'), 4)).toEqual([1, 48000, 2112, 0x10000])
	})

	it('says its colours are BT.709 of a video’s range, and hands on what the decoder is told', async () => {
		const { tracks } = await written((writer) => writer.picture(new Uint8Array(4), 0, true), video())
		const entry = new Uint8Array(find(tracks[0], 'mdia/minf/stbl/stsd').buffer.slice(find(tracks[0], 'mdia/minf/stbl/stsd').byteOffset))
		const text = String.fromCharCode(...entry)
		const colr = text.indexOf('colrnclx') + 8
		expect([...entry.slice(colr, colr + 7)]).toEqual([0, 1, 0, 1, 0, 1, 0])
		const avcC = text.indexOf('avcC') + 4
		expect([...entry.slice(avcC, avcC + 5)]).toEqual([1, 0x64, 0, 0x2a, 0xff])
	})

	it('keeps pictures decoded in another order than shown', async () => {
		const { tracks } = await written((writer) => [0, 3, 1, 2].forEach((at, i) => writer.picture(new Uint8Array(4), at, i === 0)), video())
		const stbl = find(tracks[0], 'mdia/minf/stbl')
		// each so long after its decoding, and all of them one frame later so that none is shown before it
		expect(words(find(stbl, 'ctts'), 4)).toEqual([3, 1, 100, 1, 300, 2, 0])
		expect(words(find(tracks[0], 'edts/elst'), 4)[2]).toBe(100)
	})

	it('keeps a rate that is no whole number: 30000 pictures in 1001 seconds', async () => {
		const { tracks } = await written((writer) => writer.picture(new Uint8Array(4), 0, true), video(30000 / 1001))
		expect(words(find(tracks[0], 'mdia/mdhd'), 12).slice(0, 2)).toEqual([30000, 1001])
	})

	it('goes to its sink in pieces, in order, and from the start again for another take', async () => {
		const writes: { at: number; size: number }[] = []
		const memory = new Mp4Memory()
		const sink = {
			write: (bytes: Uint8Array, at: number) => {
				writes.push({ at, size: bytes.byteLength })
				memory.write(bytes, at)
			}
		}
		const first = new Mp4Writer(sink)
		for (let i = 0; i < 5; i++) first.picture(new Uint8Array(500_000), i, i === 0)
		await first.written()
		expect(writes.length).toBe(1)
		const second = new Mp4Writer(sink)
		for (let i = 0; i < 9; i++) second.picture(new Uint8Array(300_000).fill(i), i, i === 0)
		await second.finish(video())
		const again = writes.slice(1)
		expect(again[0].at).toBe(0)
		again.slice(1, -1).forEach(({ at }, i) => expect(at).toBe(again[i].at + again[i].size))
		// the length of the data, put where it was left open
		expect(again.at(-1)).toEqual({ at: expect.any(Number), size: 8 })
		const file = new DataView(await memory.file().arrayBuffer())
		expect(boxes(file).map(({ kind }) => kind)).toEqual(['ftyp', 'mdat', 'moov'])
		expect(file.byteLength).toBe(second.size)
	})
})
