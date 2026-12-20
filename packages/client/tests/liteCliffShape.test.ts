/**
 * The lite twin of `groundCliffShape.test.ts` (LK11): the walls of cliffs shaped on the lite ground (`lite/ground/
 * GroundView.ts`, on the test renderer). Lite's ground lays its walls with the client's own pieces and rocks
 * (`groundCliffShape.ts` `cliffPieces`, `cliffRocks`, `cliffStyles.ts`, no Babylon in them): what they lay is asserted
 * here as the old file did, beside what the lite ground draws of them: the walls as batches of their own (the ground's
 * kind's `cliff` variant, its `groundCliff` numbers a vertex) with their cells left out of the ground's triangles, the
 * grid's triangles again where the looks stop shaping them, made again where the levels change, the ground made again
 * at a terrain's new size, rocks as copies of a few shapes (the kind's `rock` variant) and taken off, the looks painted
 * on the walls and the tiles' own shapes, a look's picture in a wall's cell's high bits.
 *
 * Where the old file held the walls' and the rocks' normals to Babylon's `VertexData.ComputeNormals` (they face where
 * Babylon takes their triangles to), this holds them to the renderer's front faces: wound as the lite ground winds
 * them (`GroundBuffers.flipped`), each triangle's first edge crossed with its second points away from its normals,
 * as the solids' and the ground's own do (`lite/units/solids.ts`).
 */
import { createMap, createRegistry, defineTile, mapTerrain, type Terrain, updateMapTerrain } from '@v12-engine/engine'
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { CLIFF_STYLES, cliffPush, defineCliffStyle, rockShape } from '#client/client/cliffStyles'
import { cliffCells } from '#client/client/groundCliffs'
import { CLIFF_LOOKS_LAYER, type CliffPieces, cliffPieces, cliffRocks, cliffShapeOf, cliffShapeOver } from '#client/client/groundCliffShape'
import { GroundWorks } from '#client/client/groundWorks'
import type { GroundLooks } from '#client/client/groundLooks'
import { GroundView } from '#client/lite/ground/GroundView'
import { groundLooks } from '#client/lite/ground/looks'

const SIZE = 12

/** A map with a block a level up, its terrain and its walls */
function plateau(x0 = 4, z0 = 4, x1 = 7, z1 = 7) {
	const map = createMap({ width: SIZE, depth: SIZE })
	for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) map.levels[z * SIZE + x] = 1
	const terrain = mapTerrain(map)
	return { terrain, walls: cliffCells(terrain) }
}

const colorsOf = (terrain: Terrain) => new Float32Array(terrain.heights.length * 4).fill(1)
const all = { x0: 0, z0: 0, x1: SIZE, z1: SIZE }
const key = (x: number, z: number) => `${x.toFixed(4)},${z.toFixed(4)}`
/** How the lite ground winds its triangles (`GroundBuffers.flipped`) */
const FLIPPED = true

/** The vertices of each cell's pieces on its edges, by where they were on the grid (before the noise) */
function placesOf(pieces: CliffPieces, n: number) {
	const per = (n + 1) * (n + 1)
	const cells = pieces.positions.length / 3 / per
	const out: { cell: [number, number]; i: number; j: number; at: [number, number, number]; normal: [number, number, number] }[] = []
	for (let c = 0; c < cells; c++) {
		const cx = pieces.cliff[c * per * 3 + 1] - 0.5
		const cz = pieces.cliff[c * per * 3 + 2] - 0.5
		for (let v = 0; v < per; v++) {
			const k = c * per + v
			out.push({
				cell: [cx, cz],
				i: v % (n + 1),
				j: Math.floor(v / (n + 1)),
				at: [pieces.positions[k * 3], pieces.positions[k * 3 + 1], pieces.positions[k * 3 + 2]],
				normal: [pieces.normals[k * 3], pieces.normals[k * 3 + 1], pieces.normals[k * 3 + 2]]
			})
		}
	}
	return out
}

/** The vertices of edges shared, by where on the grid they were */
function edgesOf(pieces: CliffPieces, n: number) {
	const byGrid = new Map<string, ReturnType<typeof placesOf>>()
	for (const place of placesOf(pieces, n)) {
		if (place.i > 0 && place.i < n && place.j > 0 && place.j < n) continue
		const at = key(place.cell[0] + place.i / n, place.cell[1] + place.j / n)
		byGrid.set(at, [...(byGrid.get(at) ?? []), place])
	}
	return byGrid
}

/**
 * Each vertex's normal against the triangles round it as the renderer takes them: the first edge crossed with the
 * second, summed. A share of the vertices whose normal points away from that sum (the renderer's front faces)
 */
function frontShare(positions: ArrayLike<number>, indices: ArrayLike<number>, normals: ArrayLike<number>): number {
	const sum = new Float32Array(normals.length)
	for (let t = 0; t + 2 < indices.length; t += 3) {
		const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3]
		const e1 = [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]]
		const e2 = [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]]
		const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
		for (const at of [a, b, c]) for (let k = 0; k < 3; k++) sum[at + k] += cross[k]
	}
	let away = 0
	for (let v = 0; v < sum.length; v += 3) if (sum[v] * normals[v] + sum[v + 1] * normals[v + 1] + sum[v + 2] * normals[v + 2] < 0) away++
	return away / (sum.length / 3)
}

describe('the walls of cliffs shaped, as the lite ground lays them (groundCliffShape.test.ts)', () => {
	it('are the cells of walls alone, each cut `detail` times each way', () => {
		const { terrain, walls } = plateau()
		const pieces = cliffPieces(terrain, walls, colorsOf(terrain), all, { detail: 4 }, FLIPPED)
		const count = walls.filter((bits) => bits > 0).length
		expect(count).toBe(20)
		expect(pieces.positions.length / 3).toBe(count * 25)
		expect(pieces.indices.length).toBe(count * 16 * 6)
		expect(pieces.positions.every(Number.isFinite)).toBe(true)
		expect(pieces.normals.every(Number.isFinite)).toBe(true)
		const flat = mapTerrain(createMap({ width: SIZE, depth: SIZE }))
		expect(cliffPieces(flat, cliffCells(flat), colorsOf(flat), all).positions.length).toBe(0)
	})

	it('meet the walls beside them where their edges are, at the same places, facing the same way', () => {
		for (const round of [true, false]) {
			const { terrain, walls } = plateau()
			let shared = 0
			for (const each of edgesOf(cliffPieces(terrain, walls, colorsOf(terrain), all, { detail: 4, round, roughness: 0.25 }, FLIPPED), 4).values()) {
				if (each.length < 2) continue
				shared++
				for (const other of each.slice(1))
					for (let k = 0; k < 3; k++) {
						expect(other.at[k]).toBeCloseTo(each[0].at[k], 5)
						expect(other.normal[k]).toBeCloseTo(each[0].normal[k], 5)
					}
			}
			expect(shared).toBeGreaterThan(20)
		}
	})

	it('stand on the grid at their corners, and on its straight line where they meet ground that is no wall', () => {
		const { terrain, walls } = plateau()
		const n = 4
		const isWall = (x: number, z: number) => x >= 0 && z >= 0 && x < SIZE && z < SIZE && walls[z * SIZE + x] > 0
		for (const { cell, i, j, at } of placesOf(cliffPieces(terrain, walls, colorsOf(terrain), all, { detail: n, roughness: 0.3 }, FLIPPED), n)) {
			const x = cell[0] + i / n
			const z = cell[1] + j / n
			const corner = (i === 0 || i === n) && (j === 0 || j === n)
			const across =
				j === 0
					? !isWall(cell[0], cell[1] - 1)
					: j === n
						? !isWall(cell[0], cell[1] + 1)
						: i === 0
							? !isWall(cell[0] - 1, cell[1])
							: i === n && !isWall(cell[0] + 1, cell[1])
			if (!corner && !across) continue
			expect(at[0]).toBeCloseTo(x, 5)
			expect(at[2]).toBeCloseTo(z, 5)
			expect(at[1]).toBeCloseTo(terrain.heightAt(x, z), 4)
		}
	})

	it('rise from the foot to the lip, a wall a level high', () => {
		const { terrain, walls } = plateau()
		const pieces = cliffPieces(terrain, walls, colorsOf(terrain), all, { roughness: 0 }, FLIPPED)
		let low = Infinity
		let high = -Infinity
		for (let v = 1; v < pieces.positions.length; v += 3) {
			low = Math.min(low, pieces.positions[v])
			high = Math.max(high, pieces.positions[v])
		}
		expect(low).toBeCloseTo(terrain.heightAt(0, 0), 5)
		expect(high).toBeCloseTo(terrain.heightAt(5, 5), 5)
		for (let v = 0; v < pieces.cliff.length; v += 3) {
			expect(pieces.cliff[v]).toBeGreaterThanOrEqual(-1e-6)
			expect(pieces.cliff[v]).toBeLessThanOrEqual(1 + 1e-6)
		}
	})

	it('of a part are as those of the whole there, the rim lit with the walls beyond it', () => {
		const { terrain, walls } = plateau()
		const whole = placesOf(cliffPieces(terrain, walls, colorsOf(terrain), all, {}, FLIPPED), 4)
		const part = placesOf(cliffPieces(terrain, walls, colorsOf(terrain), { x0: 0, z0: 0, x1: 6, z1: 6 }, {}, FLIPPED), 4)
		const wholeBy = new Map(whole.map((place) => [`${place.cell}:${place.i}:${place.j}`, place]))
		expect(part.length).toBeGreaterThan(0)
		for (const place of part) {
			const same = wholeBy.get(`${place.cell}:${place.i}:${place.j}`)!
			for (let k = 0; k < 3; k++) {
				expect(place.at[k]).toBeCloseTo(same.at[k], 6)
				expect(place.normal[k]).toBeCloseTo(same.normal[k], 6)
			}
		}
	})

	it('face where the renderer takes their triangles to, wound as the lite ground winds them', () => {
		const { terrain, walls } = plateau()
		for (const roughness of [0, 0.3]) {
			const pieces = cliffPieces(terrain, walls, colorsOf(terrain), all, { roughness }, FLIPPED)
			expect(frontShare(pieces.positions, pieces.indices, pieces.normals)).toBe(1)
		}
	})

	it('take a detail of 2 to 8, a whole number', () => {
		expect(cliffShapeOf({ detail: 1 }).detail).toBe(2)
		expect(cliffShapeOf({ detail: 30 }).detail).toBe(8)
		expect(cliffShapeOf({ detail: 3.4 }).detail).toBe(3)
		expect(cliffShapeOf({})).toEqual({ detail: 4, roughness: 0.18, round: true, seed: 1 })
	})
})

describe('the styles of the walls (groundCliffShape.test.ts)', () => {
	it('each keep the walls whole where two meet', () => {
		const { terrain, walls } = plateau()
		for (const style of Object.keys(CLIFF_STYLES))
			for (const each of edgesOf(cliffPieces(terrain, walls, colorsOf(terrain), all, { detail: 4, style, roughness: 0.4 }, FLIPPED), 4).values())
				for (const other of each.slice(1))
					for (let k = 0; k < 3; k++) {
						expect(other.at[k], style).toBeCloseTo(each[0].at[k], 5)
						expect(other.normal[k], style).toBeCloseTo(each[0].normal[k], 4)
					}
	})

	it('push the wall each its own way, a game’s own among them; a part is as the whole there', () => {
		const { terrain, walls } = plateau()
		const of = (style: string, styles?: Record<string, ReturnType<typeof defineCliffStyle>>) =>
			Array.from(cliffPieces(terrain, walls, colorsOf(terrain), all, { style, roughness: 0.5 }, FLIPPED, styles).positions)
		expect(of('strata')).not.toEqual(of('columns'))
		const flat = defineCliffStyle({ name: 'Flat', push: () => () => 0 })
		expect(of('flat', { flat })).toEqual(Array.from(cliffPieces(terrain, walls, colorsOf(terrain), all, { roughness: 0 }, FLIPPED).positions))
		const at = { x: 3, y: 2.3, z: 4, up: 0.5 }
		expect(cliffPush('strata', { thickness: 0.2 }, 1)(at)).not.toBe(cliffPush('strata', undefined, 1)(at))
		const part = placesOf(
			cliffPieces(terrain, walls, colorsOf(terrain), { x0: 0, z0: 0, x1: 6, z1: 6 }, { style: 'boulders', roughness: 0.4 }, FLIPPED),
			4
		)
		const whole = new Map(
			placesOf(cliffPieces(terrain, walls, colorsOf(terrain), all, { style: 'boulders', roughness: 0.4 }, FLIPPED), 4).map((p) => [
				`${p.cell}:${p.i}:${p.j}`,
				p
			])
		)
		for (const place of part) for (let k = 0; k < 3; k++) expect(place.at[k]).toBeCloseTo(whole.get(`${place.cell}:${place.i}:${place.j}`)!.at[k], 6)
	})

	it('stay whole where two looks meet, each its own where it is alone, and push no point out over the ground beside them', () => {
		const { terrain, walls } = plateau()
		const n = 4
		const shapes = [{ detail: n, roughness: 0.4 }, { detail: n, style: 'columns', roughness: 0.6 }, undefined]
		const slots = { shapes, of: (c: number) => (c % SIZE <= 4 ? 1 : Math.floor(c / SIZE) >= 7 ? 2 : 0) }
		const pieces = cliffPieces(terrain, walls, colorsOf(terrain), all, { detail: n }, FLIPPED, undefined, slots)
		for (const each of edgesOf(pieces, n).values())
			for (const other of each.slice(1)) for (let k = 0; k < 3; k++) expect(other.at[k]).toBeCloseTo(each[0].at[k], 5)
		const middle = (of: CliffPieces, cx: number, cz: number) => {
			const k = Array.from(of.cells).indexOf(cz * SIZE + cx)
			const at = (k * (n + 1) * (n + 1) + 12) * 3
			return [...of.positions.slice(at, at + 3)]
		}
		const columns = cliffPieces(terrain, walls, colorsOf(terrain), all, shapes[1]!, FLIPPED)
		middle(pieces, 3, 5).forEach((value, k) => expect(value).toBeCloseTo(middle(columns, 3, 5)[k], 5))
		const smooth = cliffPieces(terrain, walls, colorsOf(terrain), all, { detail: n, roughness: 0 }, FLIPPED)
		middle(pieces, 5, 8).forEach((value, k) => expect(value).toBeCloseTo(middle(smooth, 5, 8)[k], 5))
		// however deep, a point moved is over a cell of wall; rocks' middles too
		const isWall = (x: number, z: number) => {
			const cx = Math.floor(x)
			const cz = Math.floor(z)
			return cx >= 0 && cz >= 0 && cx < SIZE && cz < SIZE && walls[cz * SIZE + cx] > 0
		}
		for (const style of Object.keys(CLIFF_STYLES)) {
			const deep = cliffPieces(terrain, walls, colorsOf(terrain), all, { detail: 6, style, roughness: 1.5 }, FLIPPED)
			const plain = cliffPieces(terrain, walls, colorsOf(terrain), all, { detail: 6, roughness: 0 }, FLIPPED)
			for (let v = 0; v < deep.positions.length / 3; v++) {
				const x = deep.positions[v * 3]
				const z = deep.positions[v * 3 + 2]
				if (x !== plain.positions[v * 3] || z !== plain.positions[v * 3 + 2]) expect(isWall(x, z), `${style} ${x},${z}`).toBe(true)
			}
			for (const rock of cliffRocks(deep, 6, { density: 3, where: 'foot' }, 1, undefined, isWall)) expect(isWall(rock.x, rock.z)).toBe(true)
		}
	})
})

describe('the rocks of the walls (groundCliffShape.test.ts)', () => {
	it('are so many a cell of a wall, on its wall in the band asked, the same each time', () => {
		const { terrain, walls } = plateau()
		const pieces = cliffPieces(terrain, walls, colorsOf(terrain), all, { roughness: 0.2 }, FLIPPED)
		const rocks = cliffRocks(pieces, 4, { density: 2, where: 'foot', variants: 3 })
		expect(rocks).toHaveLength(pieces.cells.length * 2)
		expect(cliffRocks(pieces, 4, { density: 2, where: 'foot', variants: 3 })).toEqual(rocks)
		expect(cliffRocks(pieces, 4, { density: 2 }, 2)).not.toEqual(rocks)
		for (const rock of rocks) {
			expect(rock.variant).toBeLessThan(3)
			expect(rock.size).toBeGreaterThanOrEqual(0.25)
			expect(rock.size).toBeLessThanOrEqual(0.7)
			expect(rock.y).toBeLessThan(terrain.heightAt(0, 0) + 1.6)
		}
		const sparse = cliffRocks(pieces, 4, { density: 0.5 })
		expect(sparse.length).toBeGreaterThan(0)
		expect(sparse.length).toBeLessThan(pieces.cells.length)
	})

	it('are lumps of a sphere, facing out as the renderer draws them, flat underneath, each shape its own', () => {
		const rock = rockShape(3)
		expect(rock.indices.length / 3).toBe(320)
		let out = 0
		for (let v = 0; v < rock.positions.length; v += 3)
			if (rock.positions[v] * rock.normals[v] + rock.positions[v + 1] * rock.normals[v + 1] + rock.positions[v + 2] * rock.normals[v + 2] > 0) out++
		expect(out / (rock.positions.length / 3)).toBeGreaterThan(0.9)
		expect(Math.min(...Array.from(rock.positions).filter((_, i) => i % 3 === 1))).toBeCloseTo(-0.15, 5)
		expect(Array.from(rockShape(4).positions)).not.toEqual(Array.from(rock.positions))
		expect(frontShare(rock.positions, rock.indices, rock.normals)).toBe(1)
	})
})

describe('a map’s shape of its cliffs over the game’s (groundCliffShape.test.ts)', () => {
	it('is the game’s where it says none, none where it says false, and field by field over it', () => {
		const game = { style: 'strata', params: { thickness: 1 }, roughness: 0.3, rocks: { density: 2 } }
		expect(cliffShapeOver(game, undefined)).toBe(game)
		expect(cliffShapeOver(game, false)).toBeUndefined()
		expect(cliffShapeOver(undefined, { roughness: 0.5 })).toMatchObject({ roughness: 0.5 })
		expect(cliffShapeOver(game, { params: { jag: 0.5 } })).toMatchObject({ style: 'strata', params: { thickness: 1, jag: 0.5 }, roughness: 0.3 })
		expect(cliffShapeOver(game, { style: 'columns' })!.params).toBeUndefined()
		expect(cliffShapeOver(game, { rocks: false })!.rocks).toBe(false)
		expect(cliffShapeOver(game, { roughness: 1 })!.rocks).toEqual({ density: 2 })
	})

	it('are the map’s looks and its tiles’ over the game’s tiles’, by the tile on the top, as lite’s ground looks say', () => {
		const registry = createRegistry({ id: 'g', name: 'G', units: [], tiles: ['sand', 'basalt', 'snow'].map((id) => defineTile({ id, name: id })) })
		const tileset = [...registry.tileIds]
		const looks = groundLooks(registry, {
			looks: {
				[tileset[0]]: { color: [0.8, 0.7, 0.5], cliffShape: { style: 'strata' } },
				[tileset[1]]: { color: [0.2, 0.2, 0.2], cliffShape: { style: 'eroded' } }
			},
			cliffs: { [tileset[1]]: { shape: false } },
			cliffLooks: [{ id: 2, name: 'North face', shape: { style: 'boulders' } }]
		})
		expect(looks.cliffLooks?.tiles?.slice(0, 3)).toEqual([undefined, { style: 'strata' }, false])
		expect(looks.cliffLooks?.painted).toEqual({ 2: { style: 'boulders' } })
		expect(groundLooks(registry, {}).cliffLooks).toBeUndefined()
	})
})

/** A lite ground of the plateau's on the test renderer, as `looks` say, drawn once its steps are done */
async function view(looks: Partial<GroundLooks> = {}) {
	const map = createMap({ width: SIZE, depth: SIZE })
	for (let z = 4; z <= 7; z++) for (let x = 4; x <= 7; x++) map.levels[z * SIZE + x] = 1
	const terrain = mapTerrain(map)
	const renderer = createTestRenderer({ map: { width: SIZE, depth: SIZE } })
	const ground = new GroundView(renderer, terrain, { colors: [[0, 0, 0]], textures: [], ...looks }, new GroundWorks())
	await ground.texturesReady
	const settled = async (looks?: GroundLooks) => {
		if (looks) ground.setLooks(looks)
		await ground.texturesReady
	}
	const live = () => renderer.live() as TestBatch[]
	/** The batches of the walls and of their rocks, by the variant of the ground's kind they are drawn with */
	const of = (flags: string) => live().filter((batch) => (batch.material as unknown as { flags: string }).flags === flags)
	/** The ground's own: the batch of the one geometry a vertex a corner of the grid */
	const own = () =>
		of('').find((batch) => batch.geometry === live().find((each) => (each.material as unknown as { flags: string }).flags === '')?.geometry)!
	return { map, terrain, ground, renderer, settled, of, own, walls: () => cliffCells(terrain) }
}

/** Whether a cell's two triangles in the ground's geometry are none (all at one vertex) */
const noneAt = (indices: ArrayLike<number>, cell: number) =>
	Array.from({ length: 6 }, (_, k) => indices[cell * 6 + k]).every((v) => v === indices[cell * 6])
const indicesOf = (batch: TestBatch) => (batch.geometry as unknown as { data: { indices: Uint32Array } }).data.indices
const streamOf = (batch: TestBatch, name: string) =>
	(batch.geometry as unknown as { data: { streams?: Record<string, Float32Array> } }).data.streams?.[name]

describe('the lite ground with its walls shaped (groundCliffShape.test.ts)', () => {
	it('draws the walls by batches of their own, of the ground’s kind with the walls’ numbers, and leaves their cells out of its own', async () => {
		const { ground, of, own, walls } = await view({ cliffShape: {} })
		expect(ground.drawn.cliffs).toBe(1)
		const [cliffs] = of('cliff')
		expect(cliffs.material.kind).toBe(own().material.kind)
		expect(streamOf(cliffs, 'groundCliff')!.length).toBe(walls().filter((bits) => bits > 0).length * 25 * 3)
		const indices = indicesOf(own())
		walls().forEach((bits, cell) => expect(noneAt(indices, cell)).toBe(bits > 0))
	})

	it('draws them as the grid’s two triangles a cell where the looks say no shape, and put back as they stop saying it', async () => {
		const plain = await view()
		expect(plain.ground.drawn.cliffs).toBe(0)
		expect(plain.of('cliff')).toHaveLength(0)
		const indices = Array.from(indicesOf(plain.own()))
		const shaped = await view({ cliffShape: {} })
		await shaped.settled({ colors: [[0, 0, 0]], textures: [] })
		expect(shaped.ground.drawn.cliffs).toBe(0)
		expect(shaped.of('cliff')).toHaveLength(0)
		// the ground's triangles as written since: the walls' cells put back
		const written = Array.from(indicesOf(shaped.own()))
		const geometry = shaped.own().geometry as unknown as { writes: { what: string }[] }
		expect(geometry.writes.some((each) => each.what === 'indices')).toBe(true)
		expect(written).toEqual(indices)
	})

	it('makes them again where the levels changed, the walls left and come with them', async () => {
		const { map, terrain, ground, of, settled, walls } = await view({ cliffShape: {} })
		map.levels[1 * SIZE + 1] = 1
		ground.update(updateMapTerrain(map, terrain, { x: 1, z: 1, width: 1, depth: 1 }))
		await settled()
		const [cliffs] = of('cliff')
		expect(streamOf(cliffs, 'groundCliff')!.length).toBe(walls().filter((bits) => bits > 0).length * 25 * 3)
	})

	it('is made again at a terrain’s new size as its looks are laid (bug 29)', async () => {
		const { terrain, ground, settled, own } = await view()
		terrain.replace(mapTerrain(createMap({ width: SIZE + 6, depth: SIZE + 6 })))
		await settled({ colors: [[0, 0, 0]], textures: [] })
		ground.update()
		await settled()
		expect((own().geometry as unknown as { data: { positions: Float32Array } }).data.positions.length / 3).toBe((SIZE + 7) * (SIZE + 7))
	})

	it('draws rocks along its walls as copies of a few shapes of the ground’s kind, painted as the wall, and takes them off', async () => {
		const { of, own, settled, walls } = await view({ cliffShape: { rocks: { density: 2, variants: 2 } } })
		const rocks = of('rock')
		expect(rocks.length).toBeGreaterThan(0)
		expect(rocks.length).toBeLessThanOrEqual(2)
		expect(rocks.reduce((sum, batch) => sum + batch.count, 0)).toBe(walls().filter((bits) => bits > 0).length * 2)
		for (const batch of rocks) {
			expect(batch.material.kind).toBe(own().material.kind)
			// each copy painted as the wall it is on: half way up its cell's wall
			for (let i = 0; i < batch.count; i++) expect(batch.extra![i * 8]).toBe(0.5)
		}
		await settled({ colors: [[0, 0, 0]], textures: [], cliffShape: { rocks: false } })
		expect(of('rock')).toHaveLength(0)
		expect(of('cliff')).toHaveLength(1)
	})

	it('draws the walls by the looks painted on the map and the tiles on their tops, with the rocks of each', async () => {
		const { terrain, of, settled } = await view({ cliffShape: { roughness: 0.3 } })
		const before = Array.from((of('cliff')[0].geometry as unknown as { data: { positions: Float32Array } }).data.positions)
		const painted = terrain.cellLayer(CLIFF_LOOKS_LAYER)
		for (let z = 0; z < SIZE; z++) for (let x = 0; x <= 4; x++) painted[z * SIZE + x] = 3
		await settled({
			colors: [[0, 0, 0]],
			textures: [],
			cliffShape: { roughness: 0.3 },
			cliffLooks: { painted: { 3: { style: 'columns', rocks: { density: 2 } } } }
		})
		const rocks = of('rock')
		expect(rocks.length).toBeGreaterThan(0)
		// the rocks on the west wall alone
		for (const batch of rocks) for (let i = 0; i < batch.count; i++) expect(batch.matrices[i * 16 + 12]).toBeLessThan(5.6)
		expect(Array.from((of('cliff')[0].geometry as unknown as { data: { positions: Float32Array } }).data.positions)).not.toEqual(before)
		// a tile's own shape: the walls under tile 1 smooth, and none of the ground's rocks
		terrain.tiles.fill(1)
		await settled({
			colors: [
				[0, 0, 0],
				[1, 1, 1]
			],
			textures: [],
			cliffLooks: { tiles: [undefined, false] }
		})
		expect(of('cliff')).toHaveLength(1)
		expect(of('rock')).toHaveLength(0)
	})

	it('shapes the walls as deep as a painted look is where the game gives them none, the rest smooth', async () => {
		const { terrain, of, settled } = await view()
		const painted = terrain.cellLayer(CLIFF_LOOKS_LAYER)
		for (let z = 0; z < SIZE; z++) for (let x = 0; x <= 4; x++) painted[z * SIZE + x] = 1
		const wallsOf = () => Array.from((of('cliff')[0].geometry as unknown as { data: { positions: Float32Array } }).data.positions)
		await settled({ colors: [[0, 0, 0]], textures: [], cliffLooks: { painted: { 1: { roughness: 0 } } } })
		const smooth = wallsOf()
		await settled({ colors: [[0, 0, 0]], textures: [], cliffLooks: { painted: { 1: { style: 'strata' } } } })
		expect(wallsOf()).not.toEqual(smooth)
	})

	it('says a painted look’s picture in a wall’s cell’s high bits, and the walls as they are with none', async () => {
		const registry = createRegistry({ id: 'g', name: 'G', units: [], tiles: [defineTile({ id: 'sand', name: 'Sand' })] })
		const looks = groundLooks(registry, {
			cliffLooks: [
				{ id: 4, name: 'Red', shape: {}, rock: { pattern: 'rock', color: [0.6, 0.3, 0.2] } },
				{ id: 5, name: 'Shape alone', shape: { style: 'columns' } }
			]
		})
		expect(looks.lookWalls).toEqual([{ id: 4, texture: expect.objectContaining({ pattern: 'rock', color: [0.6, 0.3, 0.2] }) }])
		const { terrain, ground, settled, walls } = await view({ cliffShape: {} })
		terrain.cellLayer(CLIFF_LOOKS_LAYER).fill(4)
		await settled({ colors: [[0, 0, 0]], textures: [], cliffShape: {}, lookWalls: looks.lookWalls, cliffLooks: { painted: { 4: {} } } })
		const bytes = (ground as unknown as { wallBytes(): Uint8Array }).wallBytes()
		const cells = walls()
		for (let c = 0; c < cells.length; c++) expect(bytes[c]).toBe(cells[c] ? cells[c] | (1 << 4) : 0)
		await settled({ colors: [[0, 0, 0]], textures: [], cliffShape: {} })
		expect((ground as unknown as { wallBytes(): Uint8Array }).wallBytes()).toBe(
			(ground as unknown as { buffers: { walls: Uint8Array } }).buffers.walls
		)
	})
})
