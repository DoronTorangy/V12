#!/usr/bin/env node
/**
 * The scenery's placeholder models (`assets.md` §4, `book-two.md` §4 "Detail"): each doodad of the Lowmarch built of a
 * few flat-shaded shapes in the palette's colours (a tree a trunk and a crown, a rock a squashed ball, reeds a sheaf of
 * thin stems), written as glTF binaries to `public/models/doodads/<id>.glb`, which a map's doodad names
 * (`doodads/seaThorn.glb`) until painted models come. `node scripts/doodads.mjs`
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const project = join(dirname(fileURLToPath(import.meta.url)), '..')
const folder = join(project, 'public/models/doodads')

// ---- shapes: triangles in a part's own space, a point each corner, turned and moved into the model's

/** A ring of `sides` points at a height, of a radius */
const ring = (sides, radius, y, turn = 0) =>
	Array.from({ length: sides }, (_, i) => {
		const a = turn + (i / sides) * Math.PI * 2
		return [Math.cos(a) * radius, y, Math.sin(a) * radius]
	})

/** A prism, a cone or a frustum: `bottom` and `top` radii over a height, standing on y 0 */
function cylinder({ bottom = 0.5, top = bottom, height = 1, sides = 7 }) {
	const tris = []
	const low = ring(sides, bottom, 0)
	const high = ring(sides, top, height)
	for (let i = 0; i < sides; i++) {
		const j = (i + 1) % sides
		if (top > 0) tris.push([low[i], high[j], low[j]], [low[i], high[i], high[j]])
		else tris.push([low[i], [0, height, 0], low[j]])
		tris.push([[0, 0, 0], low[j], low[i]])
		if (top > 0) tris.push([[0, height, 0], high[i], high[j]])
	}
	return tris
}

/** A ball of rings, standing on y 0 */
function sphere({ radius = 0.5, rings = 5, sides = 8 }) {
	const tris = []
	const at = (r, s) => {
		const phi = (r / rings) * Math.PI
		const theta = (s / sides) * Math.PI * 2
		return [Math.sin(phi) * Math.cos(theta) * radius, radius - Math.cos(phi) * radius, Math.sin(phi) * Math.sin(theta) * radius]
	}
	for (let r = 0; r < rings; r++)
		for (let s = 0; s < sides; s++) {
			const [a, b, c, d] = [at(r, s), at(r + 1, s), at(r + 1, s + 1), at(r, s + 1)]
			if (r > 0) tris.push([a, d, c])
			if (r < rings - 1) tris.push([a, c, b])
			else tris.push([a, c, b])
		}
	return tris
}

/** A box, standing on y 0 */
function box({ width = 1, height = 1, depth = 1 }) {
	const [x, z] = [width / 2, depth / 2]
	const c = (i) => [i & 1 ? x : -x, i & 2 ? height : 0, i & 4 ? z : -z]
	const quad = (a, b, d, e) => [
		[c(a), c(b), c(d)],
		[c(a), c(d), c(e)]
	]
	return [...quad(0, 2, 3, 1), ...quad(4, 5, 7, 6), ...quad(0, 4, 6, 2), ...quad(1, 3, 7, 5), ...quad(2, 6, 7, 3), ...quad(0, 1, 5, 4)]
}

/** A part placed: scaled, leant over (`tilt` about x, then `roll` about z), turned (`yaw`), moved to `at` */
function place(tris, { at = [0, 0, 0], scale = [1, 1, 1], tilt = 0, roll = 0, yaw = 0 } = {}) {
	const move = ([x, y, z]) => {
		;[x, y, z] = [x * scale[0], y * scale[1], z * scale[2]]
		;[y, z] = [y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)]
		;[x, y] = [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll)]
		;[x, z] = [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)]
		return [x + at[0], y + at[1], z + at[2]]
	}
	return tris.map((tri) => tri.map(move))
}

// ---- the palette (`src/look/palette.ts`, `assets.md` §2) and the scenery's own greens and greys

const C = {
	bark: [0.36, 0.32, 0.28],
	barkGrey: [0.5, 0.47, 0.42],
	barkOrange: [0.55, 0.42, 0.32],
	birch: [0.9, 0.88, 0.82],
	black: [0.12, 0.11, 0.1],
	thorn: [0.22, 0.3, 0.18],
	pine: [0.2, 0.32, 0.24],
	birchLeaf: [0.6, 0.66, 0.3],
	reed: [0.68, 0.6, 0.4],
	seed: [0.4, 0.28, 0.18],
	heather: [0.45, 0.3, 0.42],
	heatherDark: [0.3, 0.22, 0.26],
	driftwood: [0.78, 0.76, 0.7],
	stone: [0.52, 0.52, 0.5],
	granite: [0.58, 0.57, 0.54],
	moss: [0.32, 0.4, 0.22],
	salt: [0.93, 0.93, 0.9],
	wet: [0.27, 0.29, 0.29],
	weed: [0.25, 0.3, 0.16],
	torStone: [0.2, 0.18, 0.17],
	fire: [1, 0.62, 0.22]
}

/** A part: its shape placed, and its colour (and whether it glows) */
const part = (tris, color, options) => ({ tris: place(tris, options), color, glow: options?.glow })

/** The models, by id: each a list of parts */
const MODELS = {
	seaThorn: () => [
		part(cylinder({ bottom: 0.14, top: 0.08, height: 1.7, sides: 5 }), C.barkGrey, { tilt: 0.38 }),
		part(sphere({ radius: 0.8 }), C.thorn, { at: [0, 1.3, 0.75], scale: [1.4, 0.7, 1.1] }),
		part(sphere({ radius: 0.55 }), C.thorn, { at: [0.3, 1.7, 1.1], scale: [1.2, 0.6, 1] })
	],
	saltPine: () => [
		part(cylinder({ bottom: 0.18, top: 0.1, height: 3.4, sides: 6 }), C.barkOrange, { tilt: 0.12 }),
		part(cylinder({ bottom: 1.5, top: 0.3, height: 1.2, sides: 7 }), C.pine, { at: [0, 3.1, 0.4] }),
		part(cylinder({ bottom: 1.1, top: 0.1, height: 0.9, sides: 7 }), C.pine, { at: [0, 3.9, 0.45] })
	],
	hillBirch: () => [
		part(cylinder({ bottom: 0.12, top: 0.07, height: 4.4, sides: 6 }), C.birch, {}),
		part(box({ width: 0.26, height: 0.12, depth: 0.26 }), C.black, { at: [0, 1.2, 0] }),
		part(box({ width: 0.24, height: 0.1, depth: 0.24 }), C.black, { at: [0, 2.6, 0] }),
		part(sphere({ radius: 1.1 }), C.birchLeaf, { at: [0, 3.6, 0], scale: [0.9, 1.5, 0.9] })
	],
	bogOak: () => [
		part(cylinder({ bottom: 0.32, top: 0.18, height: 2.6, sides: 6 }), C.black, { at: [0, -0.4, 0], tilt: 0.15 }),
		part(cylinder({ bottom: 0.1, top: 0.03, height: 1.4, sides: 4 }), C.black, { at: [0, 1.6, 0.2], roll: 0.9 }),
		part(cylinder({ bottom: 0.09, top: 0.03, height: 1.2, sides: 4 }), C.black, { at: [0, 1.9, 0.3], roll: -0.8, tilt: 0.3 })
	],
	reedClump: () =>
		Array.from({ length: 9 }, (_, i) => {
			const a = i * 2.4
			const r = 0.15 + (i % 3) * 0.12
			const h = 1.5 + ((i * 7) % 5) * 0.12
			return [
				part(cylinder({ bottom: 0.035, top: 0.02, height: h, sides: 3 }), C.reed, {
					at: [Math.cos(a) * r, 0, Math.sin(a) * r],
					tilt: 0.08 * (i % 3)
				}),
				part(cylinder({ bottom: 0.05, top: 0.05, height: 0.22, sides: 4 }), C.seed, { at: [Math.cos(a) * r, h - 0.1, Math.sin(a) * r] })
			]
		}).flat(),
	heatherClump: () => [
		part(sphere({ radius: 0.4, rings: 4, sides: 6 }), C.heather, { scale: [1.2, 0.6, 1] }),
		part(sphere({ radius: 0.3, rings: 4, sides: 6 }), C.heatherDark, { at: [0.35, 0, 0.2], scale: [1, 0.6, 1] }),
		part(sphere({ radius: 0.28, rings: 4, sides: 6 }), C.heather, { at: [-0.3, 0, -0.25], scale: [1, 0.7, 1] })
	],
	driftwood: () => [
		part(cylinder({ bottom: 0.16, top: 0.1, height: 3, sides: 6 }), C.driftwood, { at: [-1.4, 0.15, 0], roll: -Math.PI / 2 }),
		part(cylinder({ bottom: 0.08, top: 0.02, height: 0.7, sides: 4 }), C.driftwood, { at: [-1.4, 0.15, 0], roll: 0.6 }),
		part(cylinder({ bottom: 0.07, top: 0.02, height: 0.6, sides: 4 }), C.driftwood, { at: [-1.4, 0.15, 0], roll: 0.4, tilt: 0.9 })
	],
	rockSalt: () => [
		part(cylinder({ bottom: 0.9, top: 0.85, height: 0.08, sides: 8 }), C.salt, {}),
		part(sphere({ radius: 0.75, rings: 4, sides: 7 }), C.stone, { scale: [1.1, 0.6, 0.9] })
	],
	rockHill: () => [
		part(sphere({ radius: 0.9, rings: 4, sides: 7 }), C.granite, { scale: [1.1, 0.85, 1] }),
		part(sphere({ radius: 0.45, rings: 3, sides: 6 }), C.moss, { at: [0, 0.75, 0.45], scale: [1.4, 0.4, 0.8] })
	],
	standingStone: () => [part(box({ width: 0.7, height: 3.5, depth: 0.45 }), C.stone, { tilt: 0.07, roll: 0.04 })],
	drownedWall: () => [
		part(box({ width: 1.2, height: 0.9, depth: 0.8 }), C.wet, { at: [-1.2, 0, 0] }),
		part(box({ width: 1.2, height: 1.3, depth: 0.8 }), C.wet, { at: [0, 0, 0.05] }),
		part(box({ width: 1.1, height: 0.7, depth: 0.8 }), C.wet, { at: [1.15, 0, -0.05], roll: 0.1 }),
		part(box({ width: 3.6, height: 0.25, depth: 1 }), C.weed, {})
	],
	drownedPillar: () => [
		part(cylinder({ bottom: 0.48, top: 0.44, height: 2.1, sides: 8 }), C.wet, {}),
		part(cylinder({ bottom: 0.52, top: 0.52, height: 0.16, sides: 8 }), C.stone, { at: [0, 0.6, 0] }),
		part(cylinder({ bottom: 0.5, top: 0.5, height: 0.16, sides: 8 }), C.stone, { at: [0, 1.4, 0] }),
		part(cylinder({ bottom: 0.56, top: 0.5, height: 0.3, sides: 8 }), C.weed, {})
	],
	// what is left where a building came down (`look/units.ts`, its death's remains): stone and beams, or charred beams and ash
	rubbleHeap: () => [
		part(sphere({ radius: 1.2, rings: 3, sides: 7 }), C.stone, { scale: [1.4, 0.4, 1.2] }),
		part(box({ width: 0.8, height: 0.5, depth: 0.6 }), C.granite, { at: [0.6, 0.2, 0.3], yaw: 0.5, roll: 0.3 }),
		part(box({ width: 0.7, height: 0.4, depth: 0.5 }), C.salt, { at: [-0.7, 0.15, -0.2], yaw: -0.4 }),
		part(cylinder({ bottom: 0.1, top: 0.1, height: 2.4, sides: 5 }), C.bark, { at: [-1, 0.3, 0.5], roll: -1.2, yaw: 0.3 }),
		part(cylinder({ bottom: 0.09, top: 0.09, height: 2, sides: 5 }), C.bark, { at: [0.2, 0.25, -0.8], roll: -1.3, yaw: 1.4 })
	],
	charredBeams: () => [
		part(cylinder({ bottom: 1.4, top: 1.2, height: 0.12, sides: 9 }), [0.15, 0.14, 0.13], {}),
		part(cylinder({ bottom: 0.11, top: 0.1, height: 2.6, sides: 5 }), C.black, { at: [-1, 0.2, 0.3], roll: -1.1, yaw: 0.6 }),
		part(cylinder({ bottom: 0.1, top: 0.08, height: 2.2, sides: 5 }), C.black, { at: [0.8, 0.1, -0.4], roll: 1.25, yaw: -0.4 }),
		part(cylinder({ bottom: 0.12, top: 0.06, height: 1.6, sides: 5 }), C.black, { at: [0.2, 0, 0.8], tilt: 0.5 }),
		part(sphere({ radius: 0.5, rings: 3, sides: 6 }), [0.32, 0.3, 0.28], { at: [0.1, 0, 0], scale: [1.6, 0.3, 1.2] })
	],
	// the life of a place (`book-two.md` §4 "Detail"): what stands about where people live and work
	whitePost: () => [
		part(box({ width: 0.22, height: 1.3, depth: 0.22 }), [0.93, 0.92, 0.88], {}),
		part(box({ width: 0.26, height: 0.12, depth: 0.26 }), [0.36, 0.45, 0.58], { at: [0, 1.15, 0] })
	],
	haystack: () => [
		part(cylinder({ bottom: 0.9, top: 0.75, height: 0.9, sides: 8 }), [0.82, 0.68, 0.36], {}),
		part(cylinder({ bottom: 0.78, top: 0, height: 0.9, sides: 8 }), [0.76, 0.62, 0.32], { at: [0, 0.9, 0] })
	],
	barrels: () => [
		part(cylinder({ bottom: 0.32, top: 0.32, height: 0.8, sides: 8 }), [0.48, 0.34, 0.2], { at: [-0.35, 0, 0] }),
		part(cylinder({ bottom: 0.32, top: 0.32, height: 0.8, sides: 8 }), [0.44, 0.31, 0.18], { at: [0.35, 0, 0.1] }),
		part(cylinder({ bottom: 0.32, top: 0.32, height: 0.8, sides: 8 }), [0.46, 0.33, 0.19], { at: [0, 0, -0.5] }),
		part(cylinder({ bottom: 0.34, top: 0.34, height: 0.06, sides: 8 }), [0.25, 0.25, 0.26], { at: [-0.35, 0.55, 0] })
	],
	sacks: () => [
		part(sphere({ radius: 0.32, rings: 4, sides: 6 }), [0.82, 0.76, 0.62], { scale: [1, 1.3, 0.9] }),
		part(sphere({ radius: 0.3, rings: 4, sides: 6 }), [0.78, 0.72, 0.58], { at: [0.45, 0, 0.1], scale: [1, 1.2, 0.9] }),
		part(sphere({ radius: 0.28, rings: 4, sides: 6 }), [0.8, 0.74, 0.6], { at: [0.2, 0.55, 0], scale: [1, 1.1, 0.9] })
	],
	washingLine: () => [
		part(cylinder({ bottom: 0.05, top: 0.05, height: 1.8, sides: 4 }), C.bark, { at: [-1.6, 0, 0] }),
		part(cylinder({ bottom: 0.05, top: 0.05, height: 1.8, sides: 4 }), C.bark, { at: [1.6, 0, 0] }),
		part(box({ width: 3.2, height: 0.02, depth: 0.02 }), [0.3, 0.28, 0.25], { at: [0, 1.7, 0] }),
		part(box({ width: 0.6, height: 0.7, depth: 0.03 }), [0.92, 0.9, 0.84], { at: [-0.8, 1, 0] }),
		part(box({ width: 0.5, height: 0.6, depth: 0.03 }), [0.36, 0.45, 0.58], { at: [0.1, 1.1, 0] }),
		part(box({ width: 0.55, height: 0.75, depth: 0.03 }), [0.78, 0.74, 0.66], { at: [0.9, 0.95, 0] })
	],
	boatAshore: () => [
		part(box({ width: 1.3, height: 0.5, depth: 3.6 }), C.driftwood, { roll: 0.25 }),
		part(box({ width: 1.1, height: 0.08, depth: 0.3 }), [0.45, 0.4, 0.35], { at: [0, 0.45, 0.5], roll: 0.25 }),
		part(cylinder({ bottom: 0.04, top: 0.04, height: 2.4, sides: 4 }), C.bark, { at: [0.9, 0.1, 0], tilt: 1.45 })
	],
	hurdles: () => [-1.2, 0, 1.2].map((x) => part(box({ width: 1.1, height: 0.9, depth: 0.08 }), [0.52, 0.42, 0.28], { at: [x, 0, 0], yaw: x * 0.1 })),
	lanternPost: () => [
		part(cylinder({ bottom: 0.07, top: 0.06, height: 2.2, sides: 5 }), C.bark, {}),
		part(box({ width: 0.6, height: 0.06, depth: 0.06 }), C.bark, { at: [0.25, 2.1, 0] }),
		part(box({ width: 0.24, height: 0.3, depth: 0.24 }), [1, 0.76, 0.36], { at: [0.5, 1.75, 0], glow: true })
	],
	grave: () => [
		part(box({ width: 0.8, height: 0.25, depth: 1.8 }), [0.36, 0.32, 0.26], {}),
		part(box({ width: 0.6, height: 0.9, depth: 0.14 }), [0.82, 0.8, 0.74], { at: [0, 0, -0.85] })
	],
	oathStone: () => [part(box({ width: 0.5, height: 1.8, depth: 0.4 }), [0.24, 0.22, 0.2], { tilt: 0.05, roll: -0.06 })],
	weedRock: () => [
		part(sphere({ radius: 0.6, rings: 3, sides: 6 }), C.wet, { scale: [1.2, 0.6, 1] }),
		part(sphere({ radius: 0.5, rings: 3, sides: 6 }), C.weed, { at: [0.1, 0.25, 0.1], scale: [1.3, 0.3, 1.1] })
	],
	// the Tor on the skyline: a black hill with the fire on its top, seen across a map from its margin
	torBeacon: () => [
		part(cylinder({ bottom: 9, top: 2, height: 7, sides: 9 }), C.torStone, {}),
		part(cylinder({ bottom: 1.6, top: 0, height: 2.6, sides: 6 }), C.fire, { at: [0, 7, 0], glow: true }),
		part(cylinder({ bottom: 0.9, top: 0, height: 3.4, sides: 5 }), [1, 0.85, 0.4], { at: [0.3, 7, 0.2], glow: true })
	]
}

// ---- glTF binary

/** A model's parts as one glTF binary: a mesh of a primitive a colour, flat-shaded (a normal per face) */
function glb(parts) {
	const colors = []
	const groups = new Map()
	for (const each of parts) {
		const key = `${each.color.join(',')}${each.glow ? '!' : ''}`
		if (!groups.has(key)) {
			groups.set(key, [])
			colors.push(each)
		}
		groups.get(key).push(...each.tris)
	}
	const chunks = []
	const accessors = []
	const bufferViews = []
	const primitives = []
	let offset = 0
	const add = (array, target) => {
		const bytes = Buffer.from(array.buffer)
		bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target })
		chunks.push(bytes)
		offset += bytes.length
		return bufferViews.length - 1
	}
	;[...groups.values()].forEach((tris, material) => {
		const positions = new Float32Array(tris.length * 9)
		const normals = new Float32Array(tris.length * 9)
		const min = [Infinity, Infinity, Infinity]
		const max = [-Infinity, -Infinity, -Infinity]
		tris.forEach(([a, b, c], t) => {
			const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
			const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
			let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
			const length = Math.hypot(...n) || 1
			n = n.map((each) => each / length)
			;[a, b, c].forEach((p, k) => {
				positions.set(p, t * 9 + k * 3)
				normals.set(n, t * 9 + k * 3)
				for (let i = 0; i < 3; i++) {
					min[i] = Math.min(min[i], p[i])
					max[i] = Math.max(max[i], p[i])
				}
			})
		})
		const count = tris.length * 3
		accessors.push({ bufferView: add(positions, 34962), componentType: 5126, count, type: 'VEC3', min, max })
		accessors.push({ bufferView: add(normals, 34962), componentType: 5126, count, type: 'VEC3' })
		// indexed, every corner its own: the renderer's instanced scenery draws by its indices
		const indices = count < 65536 ? new Uint16Array(count) : new Uint32Array(count)
		for (let i = 0; i < count; i++) indices[i] = i
		// (a buffer view's length a multiple of four: one index more where there is an odd count of 16-bit ones)
		const padded = indices instanceof Uint16Array && count % 2 ? new Uint16Array([...indices, 0]) : indices
		accessors.push({ bufferView: add(padded, 34963), componentType: indices instanceof Uint16Array ? 5123 : 5125, count, type: 'SCALAR' })
		primitives.push({ attributes: { POSITION: accessors.length - 3, NORMAL: accessors.length - 2 }, indices: accessors.length - 1, material })
	})
	const json = {
		asset: { version: '2.0', generator: 'warden scripts/doodads.mjs' },
		scene: 0,
		scenes: [{ nodes: [0] }],
		nodes: [{ mesh: 0 }],
		meshes: [{ primitives }],
		materials: colors.map((each) => ({
			pbrMetallicRoughness: { baseColorFactor: [...each.color, 1], metallicFactor: 0, roughnessFactor: 0.95 },
			// lit from both sides: the shapes are not wound one way
			doubleSided: true,
			...(each.glow && { emissiveFactor: each.color })
		})),
		accessors,
		bufferViews,
		buffers: [{ byteLength: offset }]
	}
	const pad = (buffer, byte) => Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4, byte)])
	const jsonChunk = pad(Buffer.from(JSON.stringify(json)), 0x20)
	const binChunk = pad(Buffer.concat(chunks), 0)
	const header = Buffer.alloc(12)
	header.writeUInt32LE(0x46546c67, 0)
	header.writeUInt32LE(2, 4)
	header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8)
	const chunkHead = (length, type) => {
		const head = Buffer.alloc(8)
		head.writeUInt32LE(length, 0)
		head.writeUInt32LE(type, 4)
		return head
	}
	return Buffer.concat([header, chunkHead(jsonChunk.length, 0x4e4f534a), jsonChunk, chunkHead(binChunk.length, 0x004e4942), binChunk])
}

mkdirSync(folder, { recursive: true })
for (const [id, make] of Object.entries(MODELS)) writeFileSync(join(folder, `${id}.glb`), glb(make()))
console.log(`${Object.keys(MODELS).length} doodads written to public/models/doodads`)

export { MODELS }
