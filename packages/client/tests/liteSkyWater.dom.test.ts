/**
 * The sky's and the water's parts on the renderer that are numbers (`lite/sky`, `lite/water`): the waterfalls'
 * meshes for a ground (positions, normals, the vertices' alpha, uvs, triangles), their pictures, the clouds' noise and
 * their picture from above, the sky's colours over its height, each pinned (snapshots of their bits, a hash and a sum)
 * where it was checked equal, bit for bit, to the old client's `WaterfallView`, `cloudVolume.ts` and `SkyDome` on
 * Babylon; the decals, and the weather settled as the client's own `settleMask` still
 */
import { createMap, mapTerrain, WATER_DEEP } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { findWaterfalls, placedWaterfall } from '#client/client/waterfalls'
import { settleMask as clientSettle } from '#client/client/weather'
import { decalDrawn, decalSteps, laySquares, SQUARE_FLOATS } from '#client/lite/fx/mapDecals'
import { settleMask } from '#client/lite/fx/weather'
import { cloudNoise, cloudVolumePicture, skyColours } from '#client/lite/sky/index'
import { fallMeshes, foamPixels, streakPixels } from '#client/lite/water/index'

/** What pins numbers to their bits: how many, a hash of their bits (as 32-bit floats, or bytes) and their sum */
function bitsOf(values: ArrayLike<number>, bytes = false): [number, number, number] {
	const words = bytes ? Uint8Array.from(values as ArrayLike<number>) : new Uint32Array(new Float32Array(values).buffer)
	let hash = 2166136261
	let sum = 0
	for (let i = 0; i < words.length; i++) {
		hash = Math.imul(hash ^ words[i], 16777619) >>> 0
		sum += values[i]
	}
	return [values.length, hash, Math.round(sum * 1e3) / 1e3]
}

/** A map of 32 a level up west of x 14, a river across it from west to east, and a pond two levels up in a corner */
function river() {
	const map = createMap({ width: 32, depth: 32, tileset: [] })
	for (let z = 0; z < 32; z++)
		for (let x = 0; x < 32; x++) {
			if (x < 14) map.levels[z * 32 + x] = 1
			if (z >= 10 && z < 14) map.water[z * 32 + x] = WATER_DEEP
			if (z >= 22 && x < 8) map.levels[z * 32 + x] = 2
			if (z >= 24 && z < 27 && x < 12) map.water[z * 32 + x] = WATER_DEEP
		}
	return mapTerrain(map)
}

describe('the waterfalls on the renderer', () => {
	it('are the meshes the client made for the same ground: found and placed', () => {
		const terrain = river()
		const placed = [
			{ id: 7, x: 20, z: 20, facing: Math.PI / 2, width: 3, drop: 2 },
			{ id: 8, x: 6.5, z: 4, facing: 0.7 }
		]
		const falls = [...findWaterfalls(terrain), ...placed.map((each) => placedWaterfall(terrain, each))]
		expect(falls.length).toBeGreaterThan(2)
		const made = fallMeshes(terrain, falls)
		const pins: Record<string, unknown> = {}
		for (const [name, parts] of [
			['waterfalls', made.sheet],
			['waterfall foam', made.foam]
		] as const) {
			expect(parts.positions.length).toBeGreaterThan(0)
			expect(parts.normals.length).toBe(parts.positions.length)
			expect(parts.uvs.length * 3).toBe(parts.positions.length * 2)
			expect(parts.alphas.length * 3).toBe(parts.positions.length)
			// (as the card has them: floats)
			pins[name] = { positions: bitsOf(parts.positions), normals: bitsOf(parts.normals), uvs: bitsOf(parts.uvs), alphas: bitsOf(parts.alphas), indices: bitsOf(parts.indices) }
		}
		expect(pins).toMatchSnapshot()
	})

	it('have the pictures the client made', () => {
		expect({ streaks: bitsOf(streakPixels(), true), foam: bitsOf(foamPixels(), true) }).toMatchSnapshot()
	})
})

describe('the clouds on the renderer', () => {
	it('have the noise the client had, voxel for voxel', () => {
		const noise = cloudNoise()
		expect(noise.length).toBe(64 * 64 * 64 * 4)
		expect(bitsOf(noise, true)).toMatchSnapshot()
		// both channels over the whole of 0 to 255
		let least = 255
		let most = 0
		for (let at = 0; at < noise.length; at += 4) {
			least = Math.min(least, noise[at])
			most = Math.max(most, noise[at])
		}
		expect([least, most]).toEqual([0, 255])
	})

	it('have the picture from above the client had, for a cover, a thickness, a size of cloud and an opacity', () => {
		for (const [cover, thickness, scale, opacity] of [
			[0.5, 5, 24, 1],
			[0.8, 3, 16, 0.6],
			[0.2, 8, 40, 0.9]
		])
			expect(bitsOf(cloudVolumePicture(cover, thickness, scale, 64, opacity), true)).toMatchSnapshot()
	})
})

describe('the sky on the renderer', () => {
	it('has the colours the client had over its height', () => {
		for (const sky of [
			[0.46, 0.64, 0.86],
			[0.05, 0.07, 0.16],
			[0.98, 0.56, 0.36]
		] as const)
			expect(skyColours(sky)).toMatchSnapshot()
	})
})

describe('the map\'s decals on the renderer', () => {
	const heightAt = (x: number, z: number) => Math.sin(x * 0.7) + z * 0.1
	const decals = [
		{ id: 1, look: 'scorch', x: 10, z: 12, size: 3.4, facing: 0.6 },
		{ id: 2, look: 'rune', x: 20, z: 8 },
		{ id: 3, look: 'fx/own.png', x: 4, z: 4, size: 20, tint: [0.5, 1, 1] as [number, number, number], fade: 0.25 }
	]
	const looks = { scorch: { texture: 'stain', tint: [0.2, 0.1, 0.1] as [number, number, number], opacity: 0.8 }, rune: { texture: 'ring', size: 2.5, blend: 'add' as const } }

	it('are merged into one run of squares, a square a cell and eight at most each way, each on the ground as the client lays its mesh', () => {
		const layers: Record<string, number> = { stain: 3, ring: 5, 'fx/own.png': 9 }
		const { squares, count } = laySquares(
			decals,
			(decal) => decalDrawn(decal, looks),
			heightAt,
			(drawn) => layers[drawn.texture]
		)
		expect(count).toBe(4 * 4 + 3 * 3 + 8 * 8)
		expect(squares.length).toBe(count * SQUARE_FLOATS)
		let at = 0
		for (const decal of decals) {
			const drawn = decalDrawn(decal, looks)
			const steps = decalSteps(drawn.size)
			const cos = Math.cos(decal.facing ?? 0)
			const sin = Math.sin(decal.facing ?? 0)
			// a vertex of the client's mesh (`MapDecals.lay`)
			const vertex = (i: number, j: number) => {
				const across = (i / steps - 0.5) * drawn.size
				const along = (j / steps - 0.5) * drawn.size
				const x = decal.x + across * cos + along * sin
				const z = decal.z - across * sin + along * cos
				return [x, heightAt(x, z) + 0.03, z]
			}
			for (let j = 0; j < steps; j++)
				for (let i = 0; i < steps; i++) {
					const s = squares.subarray(at, at + SQUARE_FLOATS)
					at += SQUARE_FLOATS
					const corners = [
						[s[0], s[8], s[1]],
						[s[0] + s[2], s[9], s[1] + s[3]],
						[s[0] + s[2] + s[4], s[10], s[1] + s[3] + s[5]],
						[s[0] + s[4], s[11], s[1] + s[5]]
					]
					const wanted = [vertex(i, j), vertex(i + 1, j), vertex(i + 1, j + 1), vertex(i, j + 1)]
					for (let c = 0; c < 4; c++) for (let k = 0; k < 3; k++) expect(corners[c][k]).toBeCloseTo(wanted[c][k], 4)
					expect([s[6], s[7], s[20]]).toEqual([i / steps, j / steps, 1 / steps].map(Math.fround))
					expect(Array.from(s.subarray(12, 16))).toEqual([...drawn.color, drawn.alpha].map(Math.fround))
					expect(Math.hypot(s[16], s[17], s[18])).toBeCloseTo(1, 5)
					expect(s[17]).toBeGreaterThan(0)
					expect([s[19], s[21]]).toEqual([layers[drawn.texture], drawn.add ? 1 : 0])
				}
		}
	})

	it('take a look\'s tint, opacity and size with a decal\'s own over them', () => {
		expect(decalDrawn(decals[0], looks)).toMatchObject({ texture: 'stain', add: false, color: [0.2, 0.1, 0.1], alpha: 0.8, size: 3.4 })
		expect(decalDrawn(decals[1], looks)).toMatchObject({ texture: 'ring', add: true, alpha: 1, size: 2.5 })
		expect(decalDrawn(decals[2], looks)).toMatchObject({ texture: 'fx/own.png', color: [0.5, 1, 1], alpha: 0.75, size: 20 })
	})
})

describe('the weather on the renderer', () => {
	it('settles in its places as the client masks them: a byte a cell, soft at the edges, by their amounts', () => {
		const places = [
			{ shape: { kind: 'circle' as const, x: 8, z: 8, radius: 4 }, amount: 1 },
			{ shape: { kind: 'rect' as const, x: 20, z: 10, width: 6, depth: 4 }, amount: 0.5 }
		]
		const ours = settleMask(places, 32, 24)
		const theirs = clientSettle(places, 32, 24)
		expect(ours.length).toBe(32 * 24)
		for (let cell = 0; cell < ours.length; cell++) expect(ours[cell]).toBe(theirs[cell * 4 + 3])
		expect(ours[8 * 32 + 8]).toBe(255)
		expect(ours[10 * 32 + 20]).toBe(128)
		expect(ours[0]).toBe(0)
	})
})
