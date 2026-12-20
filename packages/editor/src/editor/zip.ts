/**
 * Zip files, as much of them as a map with its files needs: written stored, without compressing (what goes in, GLB,
 * MP3, PNG, is compressed already), and read stored or deflated, as other programs write them
 */

const CRC_TABLE = (() => {
	const table = new Uint32Array(256)
	for (let n = 0; n < 256; n++) {
		let c = n
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
		table[n] = c >>> 0
	}
	return table
})()

/** The check of bytes a zip file keeps with each file in it */
export function crc32(data: Uint8Array): number {
	let crc = 0xffffffff
	for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8)
	return (crc ^ 0xffffffff) >>> 0
}

/** A file in a zip: its path inside it, with `/` between folders, and what is in it */
export interface ZipEntry {
	path: string
	data: Uint8Array
}

/** The files as one zip, each stored as it is */
export function zip(entries: readonly ZipEntry[]): Uint8Array {
	const encoder = new TextEncoder()
	const locals: Uint8Array[] = []
	const centrals: Uint8Array[] = []
	let offset = 0
	for (const { path, data } of entries) {
		const name = encoder.encode(path)
		const crc = crc32(data)
		const local = new Uint8Array(30 + name.length)
		const view = new DataView(local.buffer)
		view.setUint32(0, 0x04034b50, true)
		view.setUint16(4, 20, true)
		// bit 11: the name is UTF-8
		view.setUint16(6, 0x0800, true)
		view.setUint16(8, 0, true)
		view.setUint32(14, crc, true)
		view.setUint32(18, data.length, true)
		view.setUint32(22, data.length, true)
		view.setUint16(26, name.length, true)
		local.set(name, 30)
		const central = new Uint8Array(46 + name.length)
		const at = new DataView(central.buffer)
		at.setUint32(0, 0x02014b50, true)
		at.setUint16(4, 20, true)
		at.setUint16(6, 20, true)
		at.setUint16(8, 0x0800, true)
		at.setUint16(10, 0, true)
		at.setUint32(16, crc, true)
		at.setUint32(20, data.length, true)
		at.setUint32(24, data.length, true)
		at.setUint16(28, name.length, true)
		at.setUint32(42, offset, true)
		central.set(name, 46)
		locals.push(local, data)
		centrals.push(central)
		offset += local.length + data.length
	}
	const size = centrals.reduce((sum, central) => sum + central.length, 0)
	const end = new Uint8Array(22)
	const view = new DataView(end.buffer)
	view.setUint32(0, 0x06054b50, true)
	view.setUint16(8, entries.length, true)
	view.setUint16(10, entries.length, true)
	view.setUint32(12, size, true)
	view.setUint32(16, offset, true)
	const out = new Uint8Array(offset + size + end.length)
	let at = 0
	for (const part of [...locals, ...centrals, end]) {
		out.set(part, at)
		at += part.length
	}
	return out
}

/** Bytes inflated, as a zip deflates them */
async function inflate(data: Uint8Array): Promise<Uint8Array> {
	const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
	return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** The files of a zip. Rejects with what is wrong with it */
export async function unzip(bytes: Uint8Array): Promise<ZipEntry[]> {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	// the end of the directory is at the end, before a comment of up to 64 kB
	let end = -1
	for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
		if (view.getUint32(i, true) === 0x06054b50) {
			end = i
			break
		}
	}
	if (end < 0) throw new Error('That is not a zip')
	const count = view.getUint16(end + 10, true)
	let at = view.getUint32(end + 16, true)
	const decoder = new TextDecoder()
	const entries: ZipEntry[] = []
	for (let i = 0; i < count; i++) {
		if (view.getUint32(at, true) !== 0x02014b50) throw new Error('The zip is broken')
		const method = view.getUint16(at + 10, true)
		const crc = view.getUint32(at + 16, true)
		const packed = view.getUint32(at + 20, true)
		const nameLength = view.getUint16(at + 28, true)
		const extra = view.getUint16(at + 30, true)
		const comment = view.getUint16(at + 32, true)
		const local = view.getUint32(at + 42, true)
		const path = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength))
		at += 46 + nameLength + extra + comment
		// a folder is no file
		if (path.endsWith('/')) continue
		const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
		const raw = bytes.subarray(start, start + packed)
		let data: Uint8Array
		if (method === 0) data = raw.slice()
		else if (method === 8) data = await inflate(raw)
		else throw new Error(`${path} is packed in a way that cannot be read here`)
		if (crc32(data) !== crc) throw new Error(`${path} in the zip is broken`)
		entries.push({ path, data })
	}
	return entries
}
