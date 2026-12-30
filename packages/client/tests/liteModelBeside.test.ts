import { afterEach, describe, expect, it, vi } from 'vitest'
import { readModelFile, withPicturesBeside } from '#client/lite/scenery/beside'
import { openGlb } from '#client/lite/scenery/gltf'

/** A binary glTF that says `said`, with `binary` in it */
function glb(said: object, binary = new Uint8Array(0)): ArrayBuffer {
	let words = JSON.stringify(said)
	while (words.length % 4) words += ' '
	const json = new TextEncoder().encode(words)
	const file = new Uint8Array(20 + json.length + (binary.length ? 8 + binary.length : 0))
	const view = new DataView(file.buffer)
	view.setUint32(0, 0x46546c67, true)
	view.setUint32(4, 2, true)
	view.setUint32(8, file.length, true)
	view.setUint32(12, json.length, true)
	view.setUint32(16, 0x4e4f534a, true)
	file.set(json, 20)
	if (binary.length) {
		view.setUint32(20 + json.length, binary.length, true)
		view.setUint32(24 + json.length, 0x004e4942, true)
		file.set(binary, 28 + json.length)
	}
	return file.buffer
}

const LEAVES = new Uint8Array([9, 8, 7, 6, 5])
const TREE = {
	asset: { version: '2.0' },
	buffers: [{ byteLength: 4 }],
	bufferViews: [{ buffer: 0, byteLength: 4 }],
	images: [{ bufferView: 0, mimeType: 'image/png' }, { uri: 'leaves.webp' }]
}

/** The files there are, by address; how often each was asked for */
function files(there: Record<string, ArrayBuffer | Uint8Array>) {
	const asked: string[] = []
	vi.stubGlobal('fetch', async (url: string) => {
		asked.push(url)
		return there[url] ? new Response(there[url] as BodyInit) : new Response('', { status: 404 })
	})
	return asked
}

afterEach(() => vi.unstubAllGlobals())

describe('a model whose picture is in a file beside it', () => {
	it('is read as if the picture were in it, with its own pictures as they were', async () => {
		files({ 'http://a.test/models/tree.glb': glb(TREE, new Uint8Array([1, 2, 3, 4])), 'http://a.test/models/leaves.webp': LEAVES })
		const { images } = openGlb(await readModelFile('http://a.test/models/tree.glb'))
		expect(images.map((image) => [image.mime, [...image.bytes]])).toEqual([
			['image/png', [1, 2, 3, 4]],
			['image/webp', [9, 8, 7, 6, 5]]
		])
	})

	it('is read where it has nothing else in it', async () => {
		const whole = await withPicturesBeside(glb({ asset: { version: '2.0' }, images: [{ uri: 'leaves.webp' }] }), 'tree.glb', async () => LEAVES)
		expect([...openGlb(whole).images[0].bytes]).toEqual([...LEAVES])
	})

	it('has the picture fetched once for all the models that name it', async () => {
		const model = glb(TREE, new Uint8Array([1, 2, 3, 4]))
		const asked = files({ 'http://b.test/one.glb': model, 'http://b.test/two.glb': model, 'http://b.test/leaves.webp': LEAVES })
		await Promise.all([readModelFile('http://b.test/one.glb'), readModelFile('http://b.test/two.glb')])
		expect(asked.filter((url) => url.endsWith('leaves.webp'))).toHaveLength(1)
	})

	it('says which model and which picture where that is missing, and asks again the next time', async () => {
		const there: Record<string, ArrayBuffer | Uint8Array> = { 'http://c.test/tree.glb': glb(TREE, new Uint8Array([1, 2, 3, 4])) }
		files(there)
		await expect(readModelFile('http://c.test/tree.glb', 'nature/tree.glb')).rejects.toThrow(
			'nature/tree.glb: its picture leaves.webp is in a file beside it, which could not be read: the picture http://c.test/leaves.webp is not there (404)'
		)
		there['http://c.test/leaves.webp'] = LEAVES
		expect(openGlb(await readModelFile('http://c.test/tree.glb')).images).toHaveLength(2)
	})

	it('is refused a picture that is somewhere else', async () => {
		for (const uri of ['https://elsewhere.test/leaves.webp', '//elsewhere.test/leaves.webp', '/leaves.webp', 'data:image/png;base64,AAAA'])
			await expect(withPicturesBeside(glb({ images: [{ uri }] }), 'tree.glb', async () => LEAVES)).rejects.toThrow('is not in a file beside it')
	})
})

it('gives a file that names no picture beside it back as it is', async () => {
	const file = glb({ asset: { version: '2.0' } })
	expect(await withPicturesBeside(file, 'tree.glb', async () => LEAVES)).toBe(file)
})
