/**
 * A picture of a map with no engine running and no browser: its ground, what stands on it, what changed between two,
 * and a PNG of it that any program reads
 */
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, MAP_NEUTRAL } from '@v12-engine/engine'
import { encodePng, mapDiffPicture, mapPicture, type MapPixels } from '#client/client/mapPicture'
import { fixtureGame } from '@v12-engine/engine/testing'

const registry = createRegistry(fixtureGame())
/** The pixel at a place of the map, in pixels: the picture has z = 0 at its bottom, as the game's minimap does */
const pixel = (picture: MapPixels, x: number, z: number) => {
	const y = picture.height - 1 - z
	return [...picture.pixels.subarray((y * picture.width + x) * 4, (y * picture.width + x) * 4 + 4)]
}

/** The pixels of a PNG back, as the format says to read them */
function readPng(png: Uint8Array): MapPixels {
	const view = new DataView(png.buffer, png.byteOffset)
	expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
	let at = 8
	let width = 0
	let height = 0
	const data: Uint8Array[] = []
	while (at < png.length) {
		const length = view.getUint32(at)
		const type = String.fromCharCode(...png.subarray(at + 4, at + 8))
		const body = png.subarray(at + 8, at + 8 + length)
		if (type === 'IHDR') ({ 0: width, 1: height } = [view.getUint32(at + 8), view.getUint32(at + 12)])
		if (type === 'IDAT') data.push(body)
		at += 12 + length
	}
	const raw = inflateSync(Buffer.concat(data))
	const pixels = new Uint8Array(width * height * 4)
	for (let y = 0; y < height; y++) {
		expect(raw[y * (width * 4 + 1)]).toBe(0)
		pixels.set(raw.subarray(y * (width * 4 + 1) + 1, (y + 1) * (width * 4 + 1)), y * width * 4)
	}
	return { width, height, pixels }
}

describe('a picture of a map', () => {
	it('is its ground, a pixel or more a cell, with what stands on it over it', () => {
		const map = createMap({ width: 16, depth: 12, tileset: registry.tileIds })
		map.water[5 * 16 + 5] = 2
		map.players[0].start = { x: 12, z: 8 }
		map.objects.push({ id: 1, type: 'mine', owner: MAP_NEUTRAL, x: 4, z: 9, facing: 0, scale: 1 })
		const picture = mapPicture(map, registry, { scale: 3 })
		expect([picture.width, picture.height]).toEqual([48, 36])
		// deep water is blue
		const [r, g, b] = pixel(picture, 5 * 3 + 1, 5 * 3 + 1)
		expect(b).toBeGreaterThan(r)
		expect(b).toBeGreaterThan(g)
		// the start in its player's colour, blue for the first
		const start = pixel(picture, 12 * 3, 8 * 3)
		expect(start[2]).toBeGreaterThan(start[0])
		// the mine, gold
		const mine = pixel(picture, 4 * 3, 9 * 3)
		expect(mine[0]).toBeGreaterThan(mine[2])
	})

	it('marks what changed between two maps', () => {
		const before = createMap({ width: 16, depth: 16 })
		const after = createMap({ width: 16, depth: 16 })
		after.tiles[3 * 16 + 3] = 2
		const plain = mapPicture(after, registry)
		const marked = mapDiffPicture(before, after, registry)
		expect(pixel(marked, 3, 3)).not.toEqual(pixel(plain, 3, 3))
		expect(pixel(marked, 10, 10)).toEqual(pixel(plain, 10, 10))
		// the top row of the picture is the map's far side
		expect(pixel(plain, 3, 3)).toEqual([
			...plain.pixels.subarray(((plain.height - 4) * plain.width + 3) * 4, ((plain.height - 4) * plain.width + 3) * 4 + 4)
		])
		expect(() => mapDiffPicture(before, createMap({ width: 8, depth: 8 }), registry)).toThrow(/sizes/)
	})

	it('is a PNG any program reads, made by our own code or compressed', () => {
		const picture = mapPicture(createMap({ width: 20, depth: 10 }), registry, { scale: 2 })
		for (const png of [encodePng(picture), encodePng(picture, (data) => new Uint8Array(require('node:zlib').deflateSync(data)))]) {
			const back = readPng(png)
			expect([back.width, back.height]).toEqual([40, 20])
			expect([...back.pixels]).toEqual([...picture.pixels])
		}
	})
})
