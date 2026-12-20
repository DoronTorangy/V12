/**
 * A map with the files it brings, as one `.vgmap` file: zips written and read, deflated ones as other programs write
 * them too, and what a map's own files are looked up as before the game's
 */
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { createMap } from '@v12-engine/engine'
import { Assets } from '@v12-engine/client'
import { isPackPath } from '@v12-engine/client'
import { isArchive, mapArchive, readMapArchive } from '#editor/editor/archive'
import { crc32, unzip, zip } from '#editor/editor/zip'

const bytes = (text: string) => new TextEncoder().encode(text)
const text = (data: Uint8Array) => new TextDecoder().decode(data)

describe('zips', () => {
	it('keep files as they were, names in UTF-8', async () => {
		const files = [
			{ path: 'a.txt', data: bytes('one') },
			{ path: 'deep/b é.bin', data: new Uint8Array([0, 255, 7, 9]) },
			{ path: 'empty', data: new Uint8Array() }
		]
		const back = await unzip(zip(files))
		expect(back.map((file) => file.path)).toEqual(files.map((file) => file.path))
		expect(back.map((file) => [...file.data])).toEqual(files.map((file) => [...file.data]))
	})

	it('check what they hold', () => {
		expect(crc32(bytes('The quick brown fox jumps over the lazy dog'))).toBe(0x414fa339)
	})

	it('are read deflated, as other programs write them', async () => {
		const data = bytes('a sound, a sound, a sound, a sound')
		const packed = deflateRawSync(data)
		// a stored zip of one file, made into a deflated one
		const stored = zip([{ path: 'x.txt', data }])
		const name = 5
		const out = new Uint8Array(30 + name + packed.length + 46 + name + 22)
		const view = new DataView(out.buffer)
		view.setUint32(0, 0x04034b50, true)
		view.setUint16(8, 8, true)
		view.setUint32(14, crc32(data), true)
		view.setUint32(18, packed.length, true)
		view.setUint32(22, data.length, true)
		view.setUint16(26, name, true)
		out.set(bytes('x.txt'), 30)
		out.set(packed, 30 + name)
		const central = 30 + name + packed.length
		view.setUint32(central, 0x02014b50, true)
		view.setUint16(central + 10, 8, true)
		view.setUint32(central + 16, crc32(data), true)
		view.setUint32(central + 20, packed.length, true)
		view.setUint32(central + 24, data.length, true)
		view.setUint16(central + 28, name, true)
		out.set(bytes('x.txt'), central + 46)
		const end = central + 46 + name
		view.setUint32(end, 0x06054b50, true)
		view.setUint16(end + 8, 1, true)
		view.setUint16(end + 10, 1, true)
		view.setUint32(end + 12, 46 + name, true)
		view.setUint32(end + 16, central, true)
		expect(stored.length).toBeGreaterThan(0)
		const [file] = await unzip(out)
		expect(text(file.data)).toBe(text(data))
	})

	it('are refused when they are not zips, or broken', async () => {
		await expect(unzip(bytes('not a zip at all, not one bit'))).rejects.toThrow()
		const broken = zip([{ path: 'a', data: bytes('one') }])
		broken[30 + 1] ^= 0xff
		await expect(unzip(broken)).rejects.toThrow(/broken/)
	})
})

describe('a map with its files', () => {
	it('goes into a .vgmap and comes back the same, with only the files a map brings', async () => {
		const map = createMap({ name: 'Falls', width: 16, depth: 16 })
		map.environment = { sounds: [{ id: 1, sound: 'falls', x: 4, z: 4, reach: 6, volume: 1 }] }
		const pack = { 'sounds/falls.mp3': bytes('splash'), 'models/rock.glb': bytes('glb'), 'notes.txt': bytes('left out') }
		const archive = mapArchive(map, pack)
		expect(isArchive(archive)).toBe(true)
		expect(isArchive(bytes('{"format":2}'))).toBe(false)
		const back = await readMapArchive(archive)
		expect(back.map.name).toBe('Falls')
		expect(back.map.environment).toEqual(map.environment)
		expect(Object.keys(back.pack).sort()).toEqual(['models/rock.glb', 'sounds/falls.mp3'])
		expect(text(back.pack['sounds/falls.mp3'])).toBe('splash')
	})

	it('holds files of the kinds a game reads, where they go, and nothing that leads out', () => {
		for (const path of ['sounds/a.mp3', 'sounds/a_2.mp3', 'sounds/music/theme.mp3', 'models/rocks/big.glb', 'textures/moss.png', 'icons/x.svg'])
			expect(isPackPath(path), path).toBe(true)
		for (const path of ['a.mp3', 'sounds/deep/a.mp3', 'models/a.fbx', 'models/../../a.glb', 'textures/.hidden.png', 'scripts/x.js'])
			expect(isPackPath(path), path).toBe(false)
	})

	it('comes first, before the game and the shared files', async () => {
		const assets = new Assets('games/test', '/', async (url) => ({
			ok: true,
			json: async () => (url.endsWith('sounds.json') ? { wind: 2, falls: 1 } : { sounds: { falls: 1 } })
		}))
		await assets.ready
		expect(assets.soundCount('falls')).toBe(1)
		expect(assets.soundUrl('falls')).toBe('/games/test/sounds/falls.mp3')
		assets.setPack({ 'sounds/falls_1.mp3': bytes('1'), 'sounds/falls_2.mp3': bytes('2'), 'models/rock.glb': bytes('glb') })
		expect(assets.soundCount('falls')).toBe(2)
		expect(assets.soundUrl('falls', 2)).toMatch(/^blob:/)
		expect(assets.modelUrl('rock.glb')).toMatch(/^blob:/)
		expect(assets.soundNames()).toEqual(['falls', 'wind'])
		// another map, without
		assets.setPack(undefined)
		expect(assets.soundUrl('falls')).toBe('/games/test/sounds/falls.mp3')
	})
})
