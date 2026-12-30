/**
 * A model's file read whole: fetched, unpacked, and the pictures it names in files beside it (an image's `uri`) put into
 * it, so that whatever reads it finds them where a file's own pictures are. Such a picture is fetched once for all the
 * models that name it: a hundred things with the same leaves hold them once on the disk, and load them once
 */
import { unpacked } from './gltf'

/** What is read here of what a file says */
interface SaidImages {
	buffers?: { byteLength: number }[]
	bufferViews?: { buffer: number; byteOffset?: number; byteLength: number }[]
	images?: { bufferView?: number; mimeType?: string; uri?: string }[]
}

const JSON_CHUNK = 0x4e4f534a
const BINARY_CHUNK = 0x004e4942
const MIMES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }

/** The pictures beside models, by their addresses: kept, as they are few and small, and many models name them */
const pictures = new Map<string, Promise<Uint8Array>>()

/** Reads the model at an address. `named`: what it is called where it cannot be read (its address, left out) */
export async function readModelFile(url: string, named = url): Promise<ArrayBuffer> {
	const response = await fetch(url)
	if (!response.ok) throw new Error(`${named}: ${response.status}`)
	return withPicturesBeside(await unpacked(await response.arrayBuffer()), named, (uri) => pictureAt(uri, response.url || url, named))
}

/** The file with the pictures it names beside it put in: the same one where it names none */
export async function withPicturesBeside(file: ArrayBuffer, named: string, read: (uri: string) => Promise<Uint8Array>): Promise<ArrayBuffer> {
	const view = new DataView(file)
	// (what is no binary glTF is told by what opens it)
	if (view.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(16, true) !== JSON_CHUNK) return file
	const length = view.getUint32(12, true)
	const words = new TextDecoder().decode(new Uint8Array(file, 20, length))
	if (!words.includes('"uri"')) return file
	const said = JSON.parse(words) as SaidImages
	const outside = (said.images ?? []).filter((image) => image.uri !== undefined && image.bufferView === undefined)
	if (!outside.length) return file

	for (const { uri } of outside)
		if (/^([a-z][a-z\d+.-]*:|[/\\])/i.test(uri!))
			throw new Error(`${named}: its picture ${uri!.slice(0, 60)} is not in a file beside it, by its name from there`)
	const found = await Promise.all(outside.map((image) => read(image.uri!)))

	const at = 20 + length
	const hasBinary = at + 8 <= view.byteLength && view.getUint32(at + 4, true) === BINARY_CHUNK
	const binary = hasBinary ? new Uint8Array(file, at + 8, view.getUint32(at, true)) : new Uint8Array(0)
	let size = padded(binary.byteLength)
	const starts = found.map((picture) => {
		const start = size
		size += padded(picture.byteLength)
		return start
	})
	const views = (said.bufferViews ??= [])
	outside.forEach((image, k) => {
		image.mimeType ??= MIMES[image.uri!.split('.').pop()!.toLowerCase()] ?? 'image/png'
		image.bufferView = views.push({ buffer: 0, byteOffset: starts[k], byteLength: found[k].byteLength }) - 1
		delete image.uri
	})
	const buffers = (said.buffers ??= [])
	buffers[0] = { ...buffers[0], byteLength: size }

	const json = new TextEncoder().encode(JSON.stringify(said))
	const whole = new Uint8Array(28 + padded(json.byteLength) + size)
	const head = new DataView(whole.buffer)
	head.setUint32(0, 0x46546c67, true)
	head.setUint32(4, 2, true)
	head.setUint32(8, whole.byteLength, true)
	head.setUint32(12, padded(json.byteLength), true)
	head.setUint32(16, JSON_CHUNK, true)
	whole.fill(0x20, 20, 20 + padded(json.byteLength))
	whole.set(json, 20)
	const body = 28 + padded(json.byteLength)
	head.setUint32(body - 8, size, true)
	head.setUint32(body - 4, BINARY_CHUNK, true)
	whole.set(binary, body)
	found.forEach((picture, k) => whole.set(picture, body + starts[k]))
	return whole.buffer
}

const padded = (bytes: number) => Math.ceil(bytes / 4) * 4

/** A picture by its name from the model's own address */
function pictureAt(uri: string, model: string, named: string): Promise<Uint8Array> {
	let address: string
	try {
		address = new URL(uri, new URL(model, globalThis.location?.href)).href
	} catch {
		return Promise.reject(new Error(`${named}: its picture ${uri} is in a file beside it, and the model was not read from a folder`))
	}
	let picture = pictures.get(address)
	if (!picture) {
		picture = fetch(address).then(async (response) => {
			// (a dev server answers a path it does not know with the page itself)
			const page = response.headers?.get('content-type')?.startsWith('text/html')
			if (!response.ok || page) throw new Error(`the picture ${address} is not there${page ? '' : ` (${response.status})`}`)
			return new Uint8Array(await response.arrayBuffer())
		})
		picture.catch(() => pictures.delete(address))
		pictures.set(address, picture)
	}
	return picture.catch((error: Error) => {
		throw new Error(`${named}: its picture ${uri} is in a file beside it, which could not be read: ${error.message}`)
	})
}
