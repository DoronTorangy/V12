/**
 * The ground's buffers (`lite/ground/buffers.ts`): positions, colours, normals and triangles for a whole map and for a
 * patch of it, the walls of cliffs left out of the triangles where they are drawn shaped. Pinned (snapshots of their
 * sums) where they were checked equal to the old client's, whose normals were `VertexData.ComputeNormals`; a patch
 * rebuilt is what a whole map built afresh is; the normals are of unit length and up is up
 */
import { createMap, mapTerrain, Rng, type Terrain } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { GroundBuffers, groundTriangles } from '#client/lite/ground/buffers'
const SIZE = 48
const COLORS: [number, number, number][] = [
	[0.3, 0.5, 0.2],
	[0.6, 0.5, 0.4],
	[0.8, 0.8, 0.85]
]

/** A map of hills with a terrace two levels up, a pond and some paint */
function hills(): Terrain {
	const map = createMap({ width: SIZE, depth: SIZE, tileset: ['a', 'b'] })
	const terrain = mapTerrain(map)
	const rng = new Rng(11)
	for (let i = 0; i < terrain.heights.length; i++) {
		const x = i % terrain.vertsX
		const z = Math.floor(i / terrain.vertsX)
		terrain.heights[i] = Math.sin(x * 0.4) * 1.5 + Math.cos(z * 0.3) * 2 + rng.next() * 0.3
	}
	for (let z = 10; z < 20; z++)
		for (let x = 12; x < 26; x++) {
			terrain.levels[z * SIZE + x] = 2
			for (const [dx, dz] of [
				[0, 0],
				[1, 0],
				[0, 1],
				[1, 1]
			])
				terrain.heights[(z + dz) * terrain.vertsX + x + dx] = 6
		}
	for (let z = 30; z < 36; z++)
		for (let x = 30; x < 40; x++) {
			terrain.water[z * SIZE + x] = 1
			for (const [dx, dz] of [
				[0, 0],
				[1, 0],
				[0, 1],
				[1, 1]
			])
				terrain.waterHeights[(z + dz) * terrain.vertsX + x + dx] = 1.5
		}
	for (let c = 0; c < terrain.tiles.length; c++) terrain.tiles[c] = c % 7 === 0 ? 1 : c % 11 === 0 ? 2 : 0
	return terrain
}

/** The buffers of a terrain, with shades and jitter of their own */
function built(terrain: Terrain, shaped: boolean): GroundBuffers {
	const count = terrain.heights.length
	const rng = new Rng(3)
	const shades = new Float32Array(count)
	const jitter = new Float32Array(count)
	for (let i = 0; i < count; i++) {
		jitter[i] = (rng.next() - 0.5) * 0.25
		shades[i] = 0.94 + rng.next() * 0.12
	}
	const own = new GroundBuffers(terrain, groundTriangles(terrain), shades, jitter)
	own.paintInVertices = false
	own.shaped = shaped
	own.update(COLORS)
	return own
}

/** What pins buffers: their lengths, sums and a few of them, rounded */
function digest(own: GroundBuffers) {
	const sum = (values: ArrayLike<number>, weight = false) => {
		let total = 0
		for (let i = 0; i < values.length; i++) total += values[i] * (weight ? (i % 97) + 1 : 1)
		return Math.round(total * 1e3) / 1e3
	}
	return {
		lengths: [own.indices.length, own.positions.length, own.colors.length, own.normals.length, own.walls.length],
		indices: [sum(own.indices), sum(own.indices, true)],
		positions: [sum(own.positions), sum(own.positions, true)],
		colors: [sum(own.colors), sum(own.colors, true)],
		normals: [sum(own.normals), sum(own.normals, true)],
		walls: sum(own.walls),
		first: [...own.indices.slice(0, 12), ...Array.from(own.normals.slice(0, 6), (value) => Math.round(value * 1e5) / 1e5)]
	}
}

function expectSame(own: GroundBuffers, other: GroundBuffers): void {
	expect([...own.indices]).toEqual([...other.indices])
	expect([...own.positions]).toEqual([...other.positions])
	expect([...own.walls]).toEqual([...other.walls])
	for (const [mine, theirs] of [
		[own.colors, other.colors],
		[own.normals, other.normals]
	]) {
		let worst = 0
		for (let i = 0; i < mine.length; i++) worst = Math.max(worst, Math.abs(mine[i] - theirs[i]))
		expect(worst).toBeLessThan(1e-6)
	}
}

function expectUnitNormals(own: GroundBuffers): void {
	for (let i = 0; i < own.normals.length; i += 3) expect(Math.hypot(own.normals[i], own.normals[i + 1], own.normals[i + 2])).toBeCloseTo(1, 4)
}

describe("the ground's buffers", () => {
	it('over a whole map: positions, colours, normals, triangles', () => {
		const own = built(hills(), false)
		expect(own.walls.some((wall) => wall > 0)).toBe(true)
		// up is up
		expect(own.normals[1]).toBeGreaterThan(0)
		expectUnitNormals(own)
		expect(digest(own)).toMatchSnapshot()
	})

	it('leave the walls of cliffs out of the triangles where they are drawn shaped', () => {
		const whole = built(hills(), false)
		const own = built(hills(), true)
		expect([...own.indices]).not.toEqual([...whole.indices])
		expect(digest(own)).toMatchSnapshot()
	})

	it('after a patch changed are what the changed map built afresh is, with the rows to hand the card', () => {
		const terrain = hills()
		const own = built(terrain, true)
		for (let z = 16; z <= 24; z++) for (let x = 20; x <= 30; x++) terrain.heights[z * terrain.vertsX + x] += 1.25
		for (let z = 16; z < 24; z++) for (let x = 20; x < 30; x++) terrain.levels[z * SIZE + x] = 1
		const patch = { x: 20, z: 16, width: 10, depth: 8 }
		expect(own.update(COLORS, patch)).toBe(false)
		expectSame(own, built(terrain, true))
		expect({ rows: own.rows, indexRows: own.indexRows }).toMatchSnapshot()
	})
})
