/**
 * The picture water is made of, up close: small waves as their slopes, and foam. All of it is worked out once, repeats
 * at its edges, and is read at several sizes and turns at once, so that neither its repeat nor its grid is seen.
 *
 * Red and green: how steep the small waves are along the picture's x and y (0.5 is level; `RIPPLE_STEEP` at the ends),
 * the wind blowing along its x. Blue: foam's lace, 1 at its threads and 0 in the holes between them, so that a threshold
 * going up lets it dissolve into threads. Alpha: bubbles, finer than that
 */

/** How many texels across the picture is, and down @internal */
export const RIPPLE_SIZE = 256
/** The slope the picture's red and green stand for at their ends */
export const RIPPLE_STEEP = 0.6

/** A repeatable chance, 0 to 1 */
function chance(seed: number): () => number {
	let state = seed >>> 0
	return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
}

/** A row or a column of complex numbers turned from waves into places, in place (Cooley and Tukey's) */
function transform(re: Float64Array, im: Float64Array): void {
	const count = re.length
	for (let i = 1, j = 0; i < count; i++) {
		let bit = count >> 1
		for (; j & bit; bit >>= 1) j ^= bit
		j ^= bit
		if (i < j) {
			;[re[i], re[j]] = [re[j], re[i]]
			;[im[i], im[j]] = [im[j], im[i]]
		}
	}
	for (let long = 2; long <= count; long <<= 1) {
		const angle = (2 * Math.PI) / long
		for (let k = 0; k < long / 2; k++) {
			const [cos, sin] = [Math.cos(angle * k), Math.sin(angle * k)]
			for (let start = k; start < count; start += long) {
				const other = start + long / 2
				const x = re[other] * cos - im[other] * sin
				const y = re[other] * sin + im[other] * cos
				re[other] = re[start] - x
				im[other] = im[start] - y
				re[start] += x
				im[start] += y
			}
		}
	}
}

/** The slopes of a sea of small waves of every length and way, most of them with the wind: along x, then along y */
function slopes(size: number): { along: Float64Array; across: Float64Array } {
	const random = chance(20261)
	const re = new Float64Array(size * size)
	const im = new Float64Array(size * size)
	// each wave's slope along x in the real part of what comes out and along y in the imaginary one: one transform for both
	for (let v = -size / 2 + 1; v < size / 2; v++) {
		for (let u = 0; u < size / 2; u++) {
			if (u === 0 && v <= 0) continue
			const k = Math.hypot(u, v)
			if (k > size / 5) continue
			// (long waves are the swell's; the shortest are gone in the picture's texels)
			const energy = Math.exp(-((3.2 / k) ** 2) - (k / 52) ** 2) / k ** 1.55
			const way = 0.45 + 0.55 * (u / k) ** 2
			const [amount, phase] = [energy * way * Math.sqrt(-Math.log(1 - random() * 0.999)), random() * 2 * Math.PI]
			const [c, s] = [amount * Math.cos(phase), amount * Math.sin(phase)]
			// the slope of a cosine is a sine: i·k times it, for the wave and its mirror
			const put = (pu: number, pv: number, hc: number, hs: number) => {
				const at = ((pv + size) % size) * size + ((pu + size) % size)
				// (i·pu)·(hc + i·hs) + i·(i·pv)·(hc + i·hs)
				re[at] += -pu * hs - pv * hc
				im[at] += pu * hc - pv * hs
			}
			put(u, v, c, s)
			put(-u, -v, c, -s)
		}
	}
	const [row, other] = [new Float64Array(size), new Float64Array(size)]
	for (const [step, next] of [
		[1, size],
		[size, 1]
	]) {
		for (let line = 0; line < size; line++) {
			for (let i = 0; i < size; i++) [row[i], other[i]] = [re[line * next + i * step], im[line * next + i * step]]
			transform(row, other)
			for (let i = 0; i < size; i++) [re[line * next + i * step], im[line * next + i * step]] = [row[i], other[i]]
		}
	}
	return { along: re, across: im }
}

/** A repeating pattern of cells: how near a place is to the border between two of them, 1 on it, and to a cell's middle */
interface Cells {
	border(u: number, v: number): number
	middle(u: number, v: number): number
}
function cells(count: number, seed: number): Cells {
	const random = chance(seed)
	// (its rows and columns again round its edges: none of them is looked for on the other side)
	const wide = count + 2
	const [alongs, acrosses] = [new Float64Array(wide * wide), new Float64Array(wide * wide)]
	const points = Array.from({ length: count * count * 2 }, () => random())
	for (let y = -1; y <= count; y++) {
		for (let x = -1; x <= count; x++) {
			const from = (((y + count) % count) * count + ((x + count) % count)) * 2
			alongs[(y + 1) * wide + x + 1] = x + points[from]
			acrosses[(y + 1) * wide + x + 1] = y + points[from + 1]
		}
	}
	let first = 0
	let second = 0
	const look = (u: number, v: number) => {
		const x = (u - Math.floor(u)) * count
		const y = (v - Math.floor(v)) * count
		const corner = Math.floor(y) * wide + Math.floor(x)
		first = 81
		second = 81
		for (let j = 0; j < 3; j++) {
			for (let i = corner + j * wide; i < corner + j * wide + 3; i++) {
				const dx = alongs[i] - x
				const dy = acrosses[i] - y
				const far = dx * dx + dy * dy
				if (far < first) {
					second = first
					first = far
				} else if (far < second) second = far
			}
		}
	}
	return {
		border(u, v) {
			look(u, v)
			return Math.max(1 - (Math.sqrt(second) - Math.sqrt(first)) * 1.9, 0)
		},
		middle(u, v) {
			look(u, v)
			return Math.max(1 - Math.sqrt(first) * 1.5, 0)
		}
	}
}

/** The picture as it was made, by its size: made once */
const made = new Map<number, Uint8Array>()

/** The picture's bytes, four a texel, row by row: the same ones each time, to be read and not changed @internal */
export function ripplePicture(size = RIPPLE_SIZE): Uint8Array {
	let pixels = made.get(size)
	if (!pixels) made.set(size, (pixels = draw(size)))
	return pixels
}

function draw(size: number): Uint8Array {
	const { along, across } = slopes(size)
	// spread so that the steepest few in a hundred reach the ends
	let sum = 0
	for (let i = 0; i < along.length; i++) sum += along[i] ** 2 + across[i] ** 2
	const by = 1 / (2.6 * Math.sqrt(sum / along.length / 2))
	const [wide, middling, fine, bubble] = [cells(7, 71), cells(17, 72), cells(37, 73), cells(52, 74)]
	const pixels = new Uint8Array(size * size * 4)
	const byte = (value: number) => Math.round(Math.min(Math.max(value, 0), 1) * 255)
	const turn = 2 * Math.PI
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const i = y * size + x
			// (bent by whole waves of the picture: its cells are no honeycomb)
			const [u, v] = [x / size, y / size]
			const bentU = u + 0.02 * Math.sin(turn * (v * 3 + 0.2 * Math.sin(turn * u * 2)))
			const bentV = v + 0.02 * Math.sin(turn * (u * 4 + 0.2 * Math.sin(turn * v * 3)))
			pixels[i * 4] = byte(0.5 + along[i] * by * 0.5)
			pixels[i * 4 + 1] = byte(0.5 + across[i] * by * 0.5)
			pixels[i * 4 + 2] = byte(0.5 * wide.border(bentU, bentV) + 0.34 * middling.border(bentU, bentV) + 0.24 * fine.border(bentU, bentV))
			pixels[i * 4 + 3] = byte(0.55 * bubble.middle(bentU, bentV) + 0.45 * fine.border(bentV + 0.37, bentU))
		}
	}
	return pixels
}

/**
 * WGSL: `ripplesAt(picture, at, size, turn, level)`: the picture laid over a place at a size (cells a repeat) and turned
 * by an angle's cosine and sine; its slopes turned back into the map's own x and z. Wants a `repeatSampler` (the frame's)
 *
 * @internal
 */
export const RIPPLES_WGSL = /* wgsl */ `
fn ripplesAt(picture: texture_2d<f32>, at: vec2f, size: f32, turn: vec2f, level: f32) -> vec4f {
	let uv = vec2f(at.x * turn.x + at.y * turn.y, at.y * turn.x - at.x * turn.y) / size;
	let read = textureSampleLevel(picture, repeatSampler, uv, level);
	let slope = (read.rg * 2.0 - 1.0) * ${RIPPLE_STEEP};
	return vec4f(slope.x * turn.x - slope.y * turn.y, slope.x * turn.y + slope.y * turn.x, read.ba);
}
`
