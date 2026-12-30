/**
 * The scenery on the renderer (`lite/scenery`), where its logic is pure: the choice of a level and of its shadow's,
 * the files of the levels, the state of a fade as the shader reads it, a pass's culling of copies and of the parts of
 * a merged geometry with the shadows' sweep, the places of doodads and cards, the merging, and a model's file read
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { addPlane, createCull, type GeometryParts, partRuns, sphereOut, sweepLength } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { parseGlb } from '#client/lite/scenery/gltf'
import { ditherAt, fadeIn, fadeKeeps, fadeOut, levelFiles, PICTURE, pickLevel, resolveLevels, shadowLevel } from '#client/lite/scenery/levels'
import { cardView, compose, lookOf, mergeSources, partOf, pickedOf, placeCard, placeDoodad } from '#client/lite/scenery/place'

const TREE = [{}, { ratio: 0.4, from: 60 }, { ratio: 0.15, from: 90 }, { draw: 'impostor' as const, from: 130 }]
const GRASS = [{}, { draw: 'none' as const, from: 110 }]

describe('the levels of scenery', () => {
	it('picks the last level whose distance is reached, and holds it until a fifth nearer', () => {
		expect(pickLevel(TREE, 0, 59)).toBe(0)
		expect(pickLevel(TREE, 0, 60)).toBe(1)
		expect(pickLevel(TREE, 0, 200)).toBe(3)
		// at level 1, it stays there down to 48, then goes back
		expect(pickLevel(TREE, 1, 50)).toBe(1)
		expect(pickLevel(TREE, 1, 47)).toBe(0)
		// held at 3 from 104 on, though 2 is asked from 90
		expect(pickLevel(TREE, 3, 105)).toBe(3)
		expect(pickLevel(TREE, 3, 100)).toBe(2)
		// every distance scaled
		expect(pickLevel(TREE, 0, 100, 2)).toBe(0)
		expect(pickLevel(TREE, 0, 120, 2)).toBe(1)
	})

	it("draws a shadow as many levels coarser as the bias, never nothing nor a picture by it; a picture casts its card's", () => {
		expect(shadowLevel(TREE, 0, 1)).toBe(1)
		expect(shadowLevel(TREE, 1, 1)).toBe(2)
		expect(shadowLevel(TREE, 2, 1)).toBe(2)
		expect(shadowLevel(TREE, 3, 1)).toBe(3)
		expect(shadowLevel(GRASS, 0, 1)).toBe(0)
		expect(shadowLevel(GRASS, 1, 1)).toBe(-1)
		expect(shadowLevel([{}, { from: 10, shadow: 0 }], 1, 0)).toBe(0)
	})

	it('finds the file of each level: the nearest made in what it keeps, the n-th beside the model where none is said', () => {
		const one = [{ src: 'fir.lod1.glb' }]
		expect(levelFiles('fir.glb', TREE, one)).toEqual(['', 'fir.lod1.glb', 'fir.lod1.glb', PICTURE])
		expect(levelFiles('fir.glb', TREE, [{ src: 'fir.lod1.glb' }, { src: 'fir.lod2.glb' }])).toEqual(['', 'fir.lod1.glb', 'fir.lod2.glb', PICTURE])
		expect(levelFiles('fir.glb', TREE, undefined)).toEqual(['', 'fir.lod1.glb', 'fir.lod2.glb', PICTURE])
		expect(levelFiles('fir.glb', TREE, [])).toEqual(['', '', '', PICTURE])
		expect(levelFiles('grass.glb', GRASS, [])).toEqual(['', null])
	})

	it("takes a model's levels from the map before the game, and adds nothing past the cull", () => {
		expect(resolveLevels({ mapModel: TREE, game: GRASS })).toEqual(TREE)
		expect(resolveLevels({ game: GRASS })).toEqual(GRASS)
		expect(resolveLevels({})).toEqual([{}])
		expect(resolveLevels({ mapModel: TREE }, 200)).toEqual([...TREE, { draw: 'none', from: 200 }])
		// (nothing nearer already)
		expect(resolveLevels({ mapModel: GRASS }, 200)).toEqual(GRASS)
	})
})

describe('a fade between two levels', () => {
	it('draws every pixel by the one or by the other, never both, more of the new one as it goes', () => {
		for (const done of [0, 0.1, 0.37, 0.5, 0.9, 0.99]) {
			let coming = 0
			for (let y = 0; y < 8; y++)
				for (let x = 0; x < 8; x++) {
					const here = ditherAt(x, y)
					const out = fadeKeeps(fadeOut(done), here)
					const into = fadeKeeps(fadeIn(done), here)
					expect(out !== into).toBe(true)
					if (into) coming++
				}
			expect(coming).toBe(Math.round(done * 64))
		}
	})

	it('draws all of a whole copy, and has every value of the pattern once', () => {
		const seen = new Set<number>()
		for (let y = 0; y < 8; y++)
			for (let x = 0; x < 8; x++) {
				seen.add(ditherAt(x, y))
				expect(fadeKeeps(1, ditherAt(x, y))).toBe(true)
			}
		expect(seen.size).toBe(64)
	})
})

/** A pass looking down -y at the square of x and z from -10 to 10 */
function square(sweep?: { x: number; y: number; z: number; floor: number; longest: number }) {
	const cull = createCull()
	cull.sweep = sweep
	addPlane(cull, 1, 0, 0, 10, sweep)
	addPlane(cull, -1, 0, 0, 10, sweep)
	addPlane(cull, 0, 0, 1, 10, sweep)
	addPlane(cull, 0, 0, -1, 10, sweep)
	return cull
}

describe("a pass's culling", () => {
	it('leaves out a sphere past a plane, and keeps one whose shadow falls back in', () => {
		expect(sphereOut(square(), 0, 0, 0, 1)).toBe(false)
		expect(sphereOut(square(), -12, 0, 0, 1)).toBe(true)
		expect(sphereOut(square(), -10.5, 0, 0, 1)).toBe(false)
		// the sun going towards +x and down at 45 degrees: what stands 4 high, 3 past the left edge, shades the square
		const way = Math.SQRT1_2
		const sweep = { x: way, y: -way, z: 0, floor: 0, longest: 100 }
		expect(sweepLength(sweep, 4)).toBeCloseTo(4 / way)
		expect(sphereOut(square(sweep), -13, 3, 0, 1)).toBe(false)
		// past the right edge its shadow falls away from the square
		expect(sphereOut(square(sweep), 13, 3, 0, 1)).toBe(true)
		// and too far to the left for its height
		expect(sphereOut(square(sweep), -20, 3, 0, 1)).toBe(true)
		// a shadow reaches no farther than the longest
		expect(sweepLength({ ...sweep, longest: 2 }, 4)).toBe(2)
	})

	it('draws the runs of the parts of a merged geometry it sees, neighbours as one', () => {
		// five parts in a row along x, four cells each, 6 indices each; the third has nothing in it
		const parts: GeometryParts = {
			starts: Uint32Array.from([0, 6, 12, 12, 18, 24]),
			boxes: Float32Array.from([-20, 0, 0, -16, 1, 1, -8, 0, 0, -4, 1, 1, 0, 0, 0, 0, 0, 0, 4, 0, 0, 8, 1, 1, 30, 0, 0, 34, 1, 1])
		}
		const out = new Uint32Array(10)
		expect(partRuns(parts, undefined, out)).toBe(1)
		expect([...out.subarray(0, 2)]).toEqual([0, 24])
		// the first and the last out of the square: the second and the fourth are side by side in the indices
		expect(partRuns(parts, square(), out)).toBe(1)
		expect([...out.subarray(0, 2)]).toEqual([6, 12])
		const narrow = createCull()
		addPlane(narrow, 1, 0, 0, 2)
		expect(partRuns(parts, narrow, out)).toBe(1)
		expect([...out.subarray(0, 2)]).toEqual([12, 12])
		const ends = createCull()
		addPlane(ends, -1, 0, 0, -10)
		expect(partRuns(parts, ends, out)).toBe(1)
		expect([...out.subarray(0, 2)]).toEqual([0, 6])
		// small things far from the eye cast nothing: each part by its own distance
		const near = square()
		near.eye.set([-6, 0, 0])
		expect(partRuns(parts, near, out, { near: 5, fade: 0 })).toBe(1)
		expect([...out.subarray(0, 2)]).toEqual([6, 6])
	})
})

describe('where scenery stands', () => {
	it('turns a doodad about y, as the client does: +z towards +x by a quarter turn', () => {
		const m = new Float32Array(16)
		compose(2, 3, 4, Math.PI / 2, 0, 0, 5, 6, 7, m)
		// the rows: the model's x, y and z axes in the world, stretched
		expect([m[0], m[1], m[2]].map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([0, 0, -2])
		expect([m[4], m[5], m[6]].map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([0, 3, 0])
		expect([m[8], m[9], m[10]].map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([4, 0, 0])
		expect([m[12], m[13], m[14], m[15]]).toEqual([5, 6, 7, 1])
		placeDoodad({ x: 1, z: 2, y: 0.5, yaw: 0, scale: [1, 2, 1], gate: true, open: true }, 10, 4, m)
		// an open gate is down in the ground by 0.95 of its height
		expect(m[13]).toBeCloseTo(10.5 - 4 * 2 * 0.95)
	})

	it('faces a card to the camera, tipped as its views were taken, and flat to the sun where it casts', () => {
		const m = new Float32Array(16)
		// the camera looking along -z and down: it stands on the +z side
		const look = lookOf([0, -1, -1])
		expect(look.yaw).toBeCloseTo(0)
		expect(look.pitch).toBeCloseTo(Math.PI / 4)
		// (as steep as a game is played: a lower camera's cards are in `litePictureCards.test.ts`)
		look.pitch = 0.95
		placeCard({ x: 3, z: 4, yaw: 1, scale: [2, 2, 2] }, 1, 5, 1.5, look, undefined, m)
		// as big as the model's sphere times its scale, its middle above its foot; its face (+z) towards the camera and up
		expect(Math.hypot(m[0], m[1], m[2])).toBeCloseTo(10)
		expect([m[12], m[13], m[14]]).toEqual([3, 1 + 1.5 * 2, 4])
		expect(m[9]).toBeGreaterThan(0)
		expect(m[10]).toBeGreaterThan(0)
		// the sun going along +x and down: the card's face towards where it comes from
		placeCard({ x: 0, z: 0, yaw: 0, scale: [1, 1, 1] }, 0, 1, 0, look, [1, -1, 0], m)
		expect(m[8]).toBeCloseTo(-Math.SQRT1_2)
		expect(m[9]).toBeCloseTo(Math.SQRT1_2)
		// a copy's view: the way its thing faces, and more where seen from above
		expect(cardView(0.8, -Math.PI / 2)).toBeCloseTo(Math.PI * 1.5)
		expect(cardView(1.4, 1)).toBeCloseTo(65)
	})

	it('merges things into one geometry by the parts of the map, and knows which thing a triangle is', () => {
		const triangle = { positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 0, 1]), normals: Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0]), indices: Uint32Array.from([0, 2, 1]) }
		const at = (x: number, z: number, sx = 1) => {
			const place = new Float32Array(16)
			compose(sx, 1, 1, 0, 0, 0, x, 2, z, place)
			return place
		}
		const merged = mergeSources([
			{ id: 7, place: at(20, 1), part: partOf(20, 1), ...triangle },
			{ id: 5, place: at(1, 1), part: partOf(1, 1), ...triangle },
			// (mirrored: its face wound the other way round, its normal still up)
			{ id: 6, place: at(3, 1, -1), part: partOf(3, 1), ...triangle }
		])
		expect([...merged.ranges]).toEqual([0, 5, 1, 6, 2, 7])
		expect([...merged.parts.starts]).toEqual([0, 6, 9])
		expect([...merged.indices]).toEqual([0, 2, 1, 3, 4, 5, 6, 8, 7])
		expect([...merged.positions.subarray(0, 9)]).toEqual([1, 2, 1, 2, 2, 1, 1, 2, 2])
		expect([...merged.positions.subarray(9, 12)]).toEqual([3, 2, 1])
		expect([...merged.positions.subarray(12, 15)]).toEqual([2, 2, 1])
		expect([...merged.normals.subarray(9, 12)].map((v) => v + 0)).toEqual([0, 1, 0])
		expect([...merged.parts.boxes.subarray(0, 6)]).toEqual([1, 2, 1, 3, 2, 2])
		expect(pickedOf(merged.ranges, 0)).toBe(5)
		expect(pickedOf(merged.ranges, 1)).toBe(6)
		expect(pickedOf(merged.ranges, 2)).toBe(7)
	})
})

describe("a model's file", () => {
	const read = (path: string) => {
		const bytes = readFileSync(fileURLToPath(new URL(`../../../apps/my-game/public/models/${path}`, import.meta.url)))
		return parseGlb(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
	}

	it('is read into triangles by material, standing upright, its faces wound as its normals face', () => {
		const fir = read('nature/fir_medium_1.glb')
		expect(fir.triangles).toBe(3856)
		expect(fir.pieces).toHaveLength(1)
		expect(fir.images).toHaveLength(1)
		expect(fir.images[0].mime).toBe('image/webp')
		const [piece] = fir.pieces
		expect(piece.material).toMatchObject({ name: 'fir_medium_1', alpha: 'cutout', alphaCutOff: 0.5, doubleSided: true, image: 0, colour: [1, 1, 1] })
		expect(piece.uvs).toHaveLength((piece.positions.length / 3) * 2)
		// a tree: taller than wide, its foot near the ground
		expect(fir.max[1] - fir.min[1]).toBeGreaterThan(fir.max[0] - fir.min[0])
		expect(Math.abs(fir.min[1])).toBeLessThan(0.5)
		for (let i = 0; i < piece.normals.length; i += 3) expect(Math.hypot(piece.normals[i], piece.normals[i + 1], piece.normals[i + 2])).toBeCloseTo(1, 2)
	})

	it("reads the colour a file multiplies its picture by, apart from a plain material's, and none where it is white", () => {
		const bytes = readFileSync(fileURLToPath(new URL('../../assets/groups/wilds/models/wilds/oak_1.glb', import.meta.url)))
		const oak = parseGlb(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
		const leaves = oak.pieces.find((piece) => piece.material.name === 'leaves')!.material
		expect(leaves).toMatchObject({ alpha: 'cutout', colour: [1, 1, 1] })
		// a green: more of it than of red and blue
		expect(leaves.pictureColour![1]).toBeGreaterThan(Math.max(leaves.pictureColour![0], leaves.pictureColour![2]))
		expect(read('nature/fir_medium_1.glb').pieces[0].material.pictureColour).toBeUndefined()
	})

	it("reads a lighter level's UVs though it comes without its picture, and plain colours as they are written", () => {
		const level = read('nature/fir_medium_1.lod1.glb')
		expect(level.images).toHaveLength(0)
		expect(level.pieces[0].material.name).toBe('fir_medium_1')
		expect(level.pieces[0].uvs).toHaveLength((level.pieces[0].positions.length / 3) * 2)
		expect(level.triangles).toBeLessThan(3856 * 0.6)
		const beacon = read('doodads/torBeacon.glb')
		expect(beacon.pieces.map((piece) => piece.material.colour)).toEqual([
			[0.2, 0.18, 0.17],
			[1, 0.62, 0.22],
			[1, 0.85, 0.4]
		])
		// a rock's triangles are wound for the renderer's front face (counter-clockwise seen from outside, the mirror
		// of glTF's baked into the points): measured from its middle, most of them turn their right-hand normal inwards
		const rock = read('nature/boulder.glb')
		const { positions, indices } = rock.pieces[0]
		const middle = [0, 1, 2].map((axis) => (rock.min[axis] + rock.max[axis]) / 2)
		let out = 0
		for (let t = 0; t < indices.length; t += 3) {
			const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3]
			const e1 = [0, 1, 2].map((k) => positions[b + k] - positions[a + k])
			const e2 = [0, 1, 2].map((k) => positions[c + k] - positions[a + k])
			const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
			out += Math.sign(n[0] * (positions[a] - middle[0]) + n[1] * (positions[a + 1] - middle[1]) + n[2] * (positions[a + 2] - middle[2]))
		}
		expect(-out).toBeGreaterThan(indices.length / 3 / 2)
	})

	it('refuses what is no model, by saying so', () => {
		expect(() => parseGlb(new ArrayBuffer(40))).toThrow('not a binary glTF file')
	})
})
