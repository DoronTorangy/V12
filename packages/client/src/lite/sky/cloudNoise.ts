/**
 * The noise the clouds with sides and tops are a volume of, and their picture from straight above: the client's
 * `client/cloudVolume.ts` less Babylon (its file draws with it), every number as it is there. One texture that tiles
 * in three directions, made once for the page; the flat layer's picture and the shadows of a volumetric layer come
 * from the same noise (`cloudVolumePicture`), so a map has the same clouds flat or not.
 */
import { lerp, smoothstep } from '@v12-engine/engine'

/**
 * The volume's defaults: how tall the clouds are, in cells
 *
 * @beta
 */
export const CLOUD_VOLUME = { thickness: 5 }
/** The noise's side, in voxels: one tile of it is a picture of the flat layer across, and a cloud's size up */
export const NOISE_SIZE = 64
/** How many clouds across one tile of the noise goes: the flat layer's picture's */
const ACROSS = 4
/** Steps along the view ray through the box at most, one every so many cells (and one towards the sun at each): the whole cost */
export const STEPS = 24
export const STEP_CELLS = 0.6
/** How far towards the sun the shade of the cloud above a step is read, in cells, and how dark it makes it */
export const SUN_REACH = 1.5
export const SUN_SHADE = 2.5
/** How much a cell of cloud at its thickest hides, at opacity 1: a cloud a third of the layer's thickness hides nearly all */
export const EXTINCTION = 2.5
/** The part of the screen's size the clouds are drawn at */
export const SCALE = 0.5
/** Where the two octaves of the noise meet: the shape of a cloud, and the detail on it (the flat picture's parts) */
export const BIG = 0.78
export const FINE = 0.22

/** A number of its own for a whole number and a seed, 0..1: a hash, the same everywhere (the ground's) */
function hash01(index: number, seed: number): number {
	let h = (Math.imul(index | 0, 0x9e3779b1) ^ Math.imul(seed | 0, 0x85ebca77)) >>> 0
	h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0
	h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** A value noise over a cube that wraps in every direction: `period` lattice points a side, between 0 and 1 */
function cubeNoise(period: number, seed: number): (u: number, v: number, w: number) => number {
	const wrap = (i: number) => ((i % period) + period) % period
	const value = (i: number, j: number, k: number) => hash01((wrap(k) * period + wrap(j)) * period + wrap(i), seed)
	return (u, v, w) => {
		const x = u * period
		const y = v * period
		const z = w * period
		const x0 = Math.floor(x)
		const y0 = Math.floor(y)
		const z0 = Math.floor(z)
		const fx = x - x0
		const fy = y - y0
		const fz = z - z0
		const sx = fx * fx * (3 - 2 * fx)
		const sy = fy * fy * (3 - 2 * fy)
		const sz = fz * fz * (3 - 2 * fz)
		const plane = (k: number) => lerp(lerp(value(x0, y0, k), value(x0 + 1, y0, k), sx), lerp(value(x0, y0 + 1, k), value(x0 + 1, y0 + 1, k), sx), sy)
		return lerp(plane(z0), plane(z0 + 1), sz)
	}
}

/** Several cube noises, each half as strong as the one before: between 0 and 1 */
function layeredCube(seed: number, periods: number[]): (u: number, v: number, w: number) => number {
	const noises = periods.map((period, i) => cubeNoise(period, seed + i * 101))
	const total = periods.reduce((sum, _, i) => sum + 0.5 ** i, 0)
	return (u, v, w) => noises.reduce((sum, noise, i) => sum + noise(u, v, w) * 0.5 ** i, 0) / total
}

let keptNoise: { size: number; pixels: Uint8Array } | undefined

/**
 * The noise the clouds are a volume of: a cube that tiles, red the shape of a cloud (three octaves, `ACROSS` clouds
 * across), green the detail on it (two finer ones), each stretched over the whole of 0 to 255 (a noise between eight
 * corners is flatter than one between four, and the cover's threshold is the flat picture's). Made once for the page and kept */
export function cloudNoise(size = NOISE_SIZE): Uint8Array {
	if (keptNoise?.size === size) return keptNoise.pixels
	const big = layeredCube(41, [ACROSS, ACROSS * 2, ACROSS * 4])
	const fine = layeredCube(48, [ACROSS * 8, ACROSS * 16])
	const count = size * size * size
	const values = new Float32Array(count * 2)
	const least = [1, 1]
	const most = [0, 0]
	for (let z = 0; z < size; z++)
		for (let y = 0; y < size; y++)
			for (let x = 0; x < size; x++) {
				const at = (z * size + y) * size + x
				const r = big(x / size, y / size, z / size)
				const g = fine(x / size, y / size, z / size)
				values[at * 2] = r
				values[at * 2 + 1] = g
				least[0] = Math.min(least[0], r)
				least[1] = Math.min(least[1], g)
				most[0] = Math.max(most[0], r)
				most[1] = Math.max(most[1], g)
			}
	const pixels = new Uint8Array(count * 4)
	for (let at = 0; at < count; at++) {
		pixels[at * 4] = Math.round(((values[at * 2] - least[0]) / (most[0] - least[0] || 1)) * 255)
		pixels[at * 4 + 1] = Math.round(((values[at * 2 + 1] - least[1]) / (most[1] - least[1] || 1)) * 255)
		pixels[at * 4 + 2] = 0
		pixels[at * 4 + 3] = 255
	}
	keptNoise = { size, pixels }
	return pixels
}

/** The noise at a point of its tile (0..1 each way, wrapping), both channels between 0 and 1, as the GPU reads it */
function noiseAt(pixels: Uint8Array, size: number, u: number, v: number, w: number): [number, number] {
	const x = (((u % 1) + 1) % 1) * size - 0.5
	const y = (((v % 1) + 1) % 1) * size - 0.5
	const z = (((w % 1) + 1) % 1) * size - 0.5
	const x0 = Math.floor(x)
	const y0 = Math.floor(y)
	const z0 = Math.floor(z)
	const fx = x - x0
	const fy = y - y0
	const fz = z - z0
	const wrap = (i: number) => ((i % size) + size) % size
	let r = 0
	let g = 0
	for (let dz = 0; dz < 2; dz++)
		for (let dy = 0; dy < 2; dy++)
			for (let dx = 0; dx < 2; dx++) {
				const weight = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * (dz ? fz : 1 - fz)
				const at = ((wrap(z0 + dz) * size + wrap(y0 + dy)) * size + wrap(x0 + dx)) * 4
				r += pixels[at] * weight
				g += pixels[at + 1] * weight
			}
	return [r / 255, g / 255]
}

/** Where cloud begins in the noise, for a cover: the flat picture's threshold */
export const cloudEdge = (cover: number) => 0.92 - Math.min(Math.max(cover, 0), 1) * 0.7

/** How much of a cloud there is at a height through the layer, 0 at its base to 1 at its top: full low down, tapering to its top */
const profileAt = (h: number) => smoothstep(0, 0.12, h) * (1 - smoothstep(0.5, 1, h))
/** How much the shape is lowered where the profile is less: the cloud's base and top are where the noise is highest */
export const TAPER = 0.25

/** How dense the cloud is where the noise reads so (its shape and the detail on it), at a height through the layer: 0 to 1 (the shader's `cloudVolumeAt`) */
function densityOf(noise: readonly [number, number], h: number, edge: number): number {
	return smoothstep(edge - 0.04, edge + 0.08, noise[0] * BIG + noise[1] * FINE - (1 - profileAt(h)) * TAPER)
}

/**
 * The picture of a volumetric layer seen from straight above, for the flat layer and the shadows: alpha how much each
 * column of it hides, the same clouds the volume draws, repeating as the noise does. `thickness` and `scale` in cells;
 * `opacity` how thick the clouds are, as the volume takes it */
export function cloudVolumePicture(cover: number, thickness = CLOUD_VOLUME.thickness, scale = 24, size = 256, opacity = 1, slices = 12): Uint8Array {
	const pixels = new Uint8Array(size * size * 4)
	const noise = cloudNoise()
	const edge = cloudEdge(cover)
	const step = (thickness / slices) * Math.min(Math.max(opacity, 0), 1)
	for (let y = 0; y < size; y++)
		for (let x = 0; x < size; x++) {
			const u = x / size
			const v = y / size
			let hidden = 0
			for (let s = 0; s < slices; s++) {
				const h = (s + 0.5) / slices
				hidden += densityOf(noiseAt(noise, NOISE_SIZE, u, (h * thickness) / scale, v), h, edge) * step * EXTINCTION
			}
			const at = (y * size + x) * 4
			pixels[at] = pixels[at + 1] = pixels[at + 2] = 255
			pixels[at + 3] = Math.round((1 - Math.exp(-hidden)) * 255)
		}
	return pixels
}
