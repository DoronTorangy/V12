/**
 * The shape of the land past a map's edge: a ring of ground that begins at the map's own heights and goes on to the
 * horizon, each country rising or falling as it does (`FarLand`), with trees standing on what is near. Both are made in
 * steps (`inSteps`), so that nothing on the screen waits for them
 */
import { tileColours } from '../ground'
import { hashOf, noise, ridges, rough } from '../noise'
import type { FarLand, Horizon, Rgb } from './settings'

/** How far the land goes on, in cells from the map's edge: by then the air has taken it */
export const FAR = 1300
/** How many rings of points from the edge to there, closer together near the map */
const RINGS = 84
/** Points along each side of the map */
const ALONG = 190
/** How far out the map's own edge still shapes the ground */
const MELTS = 70

export interface FarShape {
	positions: Float32Array
	normals: Float32Array
	/** Each point's colour, and what it is: 0 bare to 1 wooded, 2 a tree itself */
	paints: Float32Array
	indices: Uint32Array
}

interface Country {
	/** The ground's height, by how far out it is */
	height(x: number, z: number, out: number): number
	/** Its colours: low ground, high ground, bare rock where it is steep */
	low: Rgb
	high: Rgb
	rock: Rgb
	/** How much of it is wood, 0..1, and what stands there */
	wood: number
	trees: { shape: 'fir' | 'round'; colour: Rgb }[]
	/** Above this it is white */
	snow?: number
}

const ease = (from: number, to: number, value: number) => {
	const t = Math.min(Math.max((value - from) / (to - from), 0), 1)
	return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

const swells = rough(301, 120, 4)
const downs = rough(307, 260, 4)
const crests = ridges(311, 330, 6)
const spurs = ridges(313, 150, 5)
const headlands = rough(317, 300, 4)
/** How high a stretch of a range stands: great peaks here, a saddle there */
const massifs = noise(347, 420)
const range = (x: number, z: number) => crests(x, z) ** 1.3 * (0.35 + 1.25 * massifs(x, z))

const COUNTRIES: Record<FarLand, Country> = {
	// nothing but water
	sea: { height: () => -9, low: [0.2, 0.22, 0.22], high: [0.2, 0.22, 0.22], rock: [0.3, 0.3, 0.3], wood: 0, trees: [] },
	// low dark land, rise behind rise, and no height anywhere that would end against the sky
	moor: {
		height: (x, z, out) => 3 + swells(x, z) * 9 * ease(0, 90, out) + downs(x, z) * ease(60, 420, out) * 22,
		low: [0.25, 0.24, 0.2],
		high: [0.3, 0.3, 0.25],
		rock: [0.27, 0.26, 0.25],
		wood: 0.3,
		trees: [{ shape: 'fir', colour: [0.13, 0.15, 0.14] }]
	},
	// open sea, and far off a headland or two and islands
	coast: {
		height: (x, z, out) => -4 + ease(0.52, 0.72, headlands(x, z)) * ease(90, 300, out) * (14 + 80 * spurs(x, z)),
		low: [0.52, 0.54, 0.34],
		high: [0.34, 0.44, 0.25],
		rock: [0.66, 0.64, 0.58],
		wood: 0.4,
		trees: [{ shape: 'fir', colour: [0.2, 0.36, 0.22] }]
	},
	// long downs one behind another, a range of hills at the end
	grassland: {
		height: (x, z, out) =>
			2 + swells(x, z) * 18 * ease(0, 90, out) + (downs(x, z) - 0.15) * ease(50, 330, out) * 70 + range(x, z) * ease(330, 800, out) * 230,
		low: [0.64, 0.49, 0.2],
		high: [0.5, 0.47, 0.22],
		rock: [0.52, 0.44, 0.36],
		wood: 0.34,
		trees: [
			{ shape: 'round', colour: [0.72, 0.36, 0.12] },
			{ shape: 'round', colour: [0.8, 0.52, 0.16] }
		]
	},
	wood: {
		height: (x, z, out) => 2 + swells(x, z) * 16 + spurs(x, z) * ease(30, 260, out) * 60 + range(x, z) * ease(260, 700, out) * 230,
		low: [0.2, 0.34, 0.17],
		high: [0.24, 0.38, 0.2],
		rock: [0.4, 0.4, 0.38],
		wood: 0.95,
		trees: [
			{ shape: 'fir', colour: [0.16, 0.36, 0.2] },
			{ shape: 'round', colour: [0.3, 0.5, 0.2] }
		]
	},
	mothwood: {
		height: (x, z, out) => swells(x, z) * 16 + spurs(x, z) * ease(30, 260, out) * 60 + range(x, z) * ease(260, 700, out) * 220,
		low: [0.16, 0.21, 0.27],
		high: [0.2, 0.19, 0.31],
		rock: [0.34, 0.33, 0.44],
		wood: 0.95,
		trees: [
			{ shape: 'round', colour: [0.17, 0.26, 0.3] },
			{ shape: 'round', colour: [0.25, 0.21, 0.33] }
		]
	},
	// range behind range, the last white to its feet
	mountains: {
		height: (x, z, out) => 14 + spurs(x, z) * ease(0, 160, out) * 62 + range(x, z) * ease(60, 520, out) * 330 + ease(100, 700, out) * 30,
		low: [0.33, 0.32, 0.34],
		high: [0.4, 0.38, 0.42],
		rock: [0.31, 0.29, 0.33],
		wood: 0.35,
		trees: [{ shape: 'fir', colour: [0.17, 0.3, 0.25] }],
		snow: 105
	}
}

/** What this needs of a map's ground (`Terrain`) */
export interface Edge {
	width: number
	depth: number
	/** What covers each cell: 0 for dry */
	water: Uint8Array
	/** What each cell is painted with */
	tiles: Uint8Array
	heightAt(x: number, z: number): number
}

/** The colour of the map's ground about its cell nearest to a place */
function edgeColour(edge: Edge, x: number, z: number): Rgb {
	const sum: [number, number, number] = [0, 0, 0]
	for (let i = 0; i < 9; i++) {
		const column = within(Math.floor(x) + ((i % 3) - 1) * 3, 0, edge.width - 1)
		const row = within(Math.floor(z) + (Math.floor(i / 3) - 1) * 3, 0, edge.depth - 1)
		const colour = tileColours[edge.tiles[row * edge.width + column]] ?? tileColours[0]
		for (let j = 0; j < 3; j++) sum[j] += colour[j] / 9
	}
	return sum
}

const within = (value: number, least: number, most: number) => Math.min(Math.max(value, least), most)

/** The ground at a place of the map, a sea's bed at its border as deep as it is a little further in (the engine lets it rise there) */
export function edgeHeight(edge: Edge, x: number, z: number): number {
	const [inX, inZ] = [within(x, 2, edge.width - 2), within(z, 2, edge.depth - 2)]
	const wet = edge.water[Math.floor(inZ) * edge.width + Math.floor(inX)]
	return wet ? edge.heightAt(inX, inZ) : edge.heightAt(x, z)
}

/** How much of each country lies a way from the middle of the map */
function sharesOf(land: Horizon['land']): (x: number, z: number) => [Country, number][] {
	if (typeof land === 'string') return () => [[COUNTRIES[land], 1]]
	// the borders between countries wander
	const wanders = noise(331, 160)
	const half = 180 / land.length
	return (x, z) => {
		const around = (Math.atan2(x, z) * 180) / Math.PI + (wanders(x, z) - 0.5) * 44
		const shares = land.map(({ is, lies }): [Country, number] => {
			const apart = Math.abs(((((around - lies) % 360) + 540) % 360) - 180)
			return [COUNTRIES[is], ease(half + 14, half - 14, apart)]
		})
		const all = shares.reduce((sum, [, share]) => sum + share, 0) || 1
		return shares.filter(([, share]) => share > 0).map(([country, share]) => [country, share / all])
	}
}

/** The points round the map's edge, one way round, each on its side */
function* rim(width: number, depth: number): Generator<[number, number]> {
	for (let i = 0; i < ALONG; i++) yield [(width * i) / ALONG, 0]
	for (let i = 0; i < ALONG; i++) yield [width, (depth * i) / ALONG]
	for (let i = 0; i < ALONG; i++) yield [width * (1 - i / ALONG), depth]
	for (let i = 0; i < ALONG; i++) yield [0, depth * (1 - i / ALONG)]
}

/** The ground's height and colour at a place past the edge */
function groundOf(edge: Edge, land: Horizon['land']) {
	const shares = sharesOf(land)
	const speckle = rough(337, 26, 3)
	const middle = { x: edge.width / 2, z: edge.depth / 2 }
	const height = (x: number, z: number): number => {
		const nearest: [number, number] = [within(x, 0, edge.width), within(z, 0, edge.depth)]
		const out = Math.hypot(x - nearest[0], z - nearest[1])
		let own = 0
		for (const [country, share] of shares(x - middle.x, z - middle.z)) own += country.height(x, z, out) * share
		return mix(edgeHeight(edge, ...nearest), own, ease(0, MELTS, out))
	}
	const paint = (x: number, z: number, y: number, up: number): [number, number, number, number] => {
		const patch = speckle(x, z)
		const colour: [number, number, number, number] = [0, 0, 0, 0]
		for (const [country, share] of shares(x - middle.x, z - middle.z)) {
			const steep = ease(0.86, 0.66, up)
			const white = country.snow === undefined ? 0 : ease(country.snow - 14, country.snow + 10, y + (patch - 0.5) * 40) * ease(0.6, 0.82, up)
			for (let i = 0; i < 3; i++) {
				const grown = mix(country.low[i], country.high[i], patch)
				colour[i] += share * mix(mix(grown, country.rock[i], steep), [0.9, 0.93, 1][i], white)
			}
			colour[3] += share * country.wood * (1 - steep) * (1 - white)
		}
		// the map's own ground goes on past its edge and only then becomes the country's
		const out = Math.hypot(x - within(x, 0, edge.width), z - within(z, 0, edge.depth))
		const own = edgeColour(edge, x, z)
		const stays = ease(20 + patch * 70, 0, out)
		for (let i = 0; i < 3; i++) colour[i] = mix(colour[i], own[i], stays)
		return colour
	}
	return { height, paint, shares: (x: number, z: number) => shares(x - middle.x, z - middle.z) }
}

export function* farShape(edge: Edge, land: Horizon['land']): Generator<void, FarShape> {
	const ground = groundOf(edge, land)
	const around = [...rim(edge.width, edge.depth)]
	const points: number[] = []
	for (let ring = 0; ring <= RINGS; ring++) {
		// the first lies a step inside the map and just under it: no gap between the two is ever seen
		const out = ring === 0 ? -1.5 : FAR * ((ring - 1) / (RINGS - 1)) ** 2.3
		for (const [x, z] of around) {
			const [dx, dz] = [x - edge.width / 2, z - edge.depth / 2]
			const by = 1 + out / Math.hypot(dx, dz)
			const [px, pz] = [edge.width / 2 + dx * by, edge.depth / 2 + dz * by]
			points.push(px, ground.height(px, pz) - (ring < 2 ? 0.12 : 0), pz)
		}
		yield
	}
	const indices: number[] = []
	const count = around.length
	for (let ring = 0; ring < RINGS; ring++) {
		for (let i = 0; i < count; i++) {
			const [a, b] = [ring * count + i, ring * count + ((i + 1) % count)]
			indices.push(a, b, a + count, b, b + count, a + count)
		}
	}
	const positions = new Float32Array(points)
	const normals = yield* normalsOf(positions, indices)
	const paints = new Float32Array((positions.length / 3) * 4)
	for (let i = 0; i < positions.length / 3; i++) {
		paints.set(ground.paint(positions[i * 3], positions[i * 3 + 2], positions[i * 3 + 1], normals[i * 3 + 1]), i * 4)
		if (i % 500 === 0) yield
	}
	return { positions, normals, paints, indices: new Uint32Array(indices) }
}

/** Each point's normal, up from the ground whichever way round its triangles are */
function* normalsOf(positions: Float32Array, indices: number[]): Generator<void, Float32Array> {
	const normals = new Float32Array(positions.length)
	for (let t = 0; t < indices.length; t += 3) {
		if (t % 30000 === 0) yield
		const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3]
		const u = [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]]
		const v = [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]]
		const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
		const way = n[1] < 0 ? -1 : 1
		for (const at of [a, b, c]) for (let i = 0; i < 3; i++) normals[at + i] += n[i] * way
	}
	for (let i = 0; i < normals.length; i += 3) {
		const long = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1
		for (let j = 0; j < 3; j++) normals[i + j] /= long
	}
	return normals
}

/** How far out trees stand one by one, and how many are tried: past that a wood is its hills' colour */
const TREES_TO = 260
const TREES = 26000

/** The trees standing on the near part of the far land, all in one shape */
export function* farTrees(edge: Edge, land: Horizon['land'], sea = -Infinity): Generator<void, FarShape> {
	const ground = groundOf(edge, land)
	const thickets = rough(341, 60, 3)
	const [positions, normals, paints, indices]: number[][] = [[], [], [], []]
	const ring = (x: number, y: number, z: number, wide: number, sides: number, turn: number, colour: Rgb, shade: number, rise: number) => {
		const first = positions.length / 3
		for (let i = 0; i < sides; i++) {
			const a = turn + (i / sides) * Math.PI * 2
			positions.push(x + Math.cos(a) * wide, y, z + Math.sin(a) * wide)
			normals.push(Math.cos(a) * 0.8, rise, Math.sin(a) * 0.8)
			paints.push(colour[0] * shade, colour[1] * shade, colour[2] * shade, 2)
		}
		return first
	}
	const join = (a: number, b: number, sides: number) => {
		for (let i = 0; i < sides; i++) {
			const next = (i + 1) % sides
			indices.push(a + i, a + next, b + i, a + next, b + next, b + i)
		}
	}
	const reach = Math.max(edge.width, edge.depth) / 2 + TREES_TO
	for (let i = 0; i < TREES; i++) {
		if (i % 400 === 0) yield
		const [x, z] = [edge.width / 2 + (hashOf(i, 1, 5) * 2 - 1) * reach, edge.depth / 2 + (hashOf(i, 2, 5) * 2 - 1) * reach]
		const out = Math.hypot(Math.max(-x, x - edge.width, 0), Math.max(-z, z - edge.depth, 0))
		if (out < 1.5 || out > TREES_TO) continue
		// one country's trees at each place, by how much of it is there
		let pick = hashOf(i, 3, 5)
		const country = ground.shares(x, z).find(([, share]) => (pick -= share) <= 0)?.[0]
		if (!country || hashOf(i, 4, 5) > country.wood * 1.15 - (1 - country.wood) * (1 - ease(0.55, 0.7, thickets(x, z)))) continue
		const y = ground.height(x, z)
		if (y < sea + 1.5 || (country.snow !== undefined && y > country.snow - 12)) continue
		const { shape, colour } = country.trees[Math.floor(hashOf(i, 5, 5) * country.trees.length)]
		const size = 0.8 + hashOf(i, 6, 5) * 0.7
		const light = 0.85 + hashOf(i, 7, 5) * 0.3
		const turn = hashOf(i, 8, 5) * 6
		const own: Rgb = [colour[0] * light, colour[1] * light, colour[2] * light]
		if (shape === 'fir') {
			for (const [low, high, wide] of [
				[0.8, 4.2, 2.1],
				[3, 6, 1.6],
				[5, 8, 1]
			]) {
				const foot = ring(x, y + low * size, z, wide * size, 6, turn + low, own, 0.62, 0.35)
				join(foot, ring(x, y + high * size, z, 0.05, 6, turn + low, own, 1.12, 0.6), 6)
			}
		} else {
			// a crown of three heads grown into each other, the largest highest
			for (const [head, aside, up, wide] of [
				[0, 0, 4.6, 1.9],
				[1, 1.5, 3.4, 1.5],
				[2, 1.4, 3, 1.3]
			]) {
				const around = turn + head * 2.6
				const [hx, hz] = [x + Math.cos(around) * aside * size, z + Math.sin(around) * aside * size]
				const rows = [
					[-0.75, 0.5, 0.5, -0.5],
					[-0.1, 1, 0.78, 0.1],
					[0.55, 0.8, 1.02, 0.7],
					[0.95, 0.15, 1.2, 1]
				].map(([lift, share, shade, rise]) => ring(hx, y + (up + lift * wide) * size, hz, wide * share * size, 6, around + lift, own, shade, rise))
				for (let row = 1; row < rows.length; row++) join(rows[row - 1], rows[row], 6)
			}
		}
	}
	return {
		positions: new Float32Array(positions),
		normals: new Float32Array(normals),
		paints: new Float32Array(paints),
		indices: new Uint32Array(indices)
	}
}
