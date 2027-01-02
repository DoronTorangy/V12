/**
 * Where nobody walks, shown: every shut cell lies in the shade, and along the line where the walked ground ends runs a lip of stone with a dark foot, as of a
 * step one cannot take. Read from the ground the ways themselves are found on (`Terrain.buildMesh(true)`), so that it never says another thing than the rules
 * do, whatever the map is. Worked out and sent to the card once, when the land is put up: a frame costs one more draw. The small map has it too
 */
import type { MinimapLayer } from '@v12-engine/client'
import type { Terrain } from '@v12-engine/engine'
import { type Batch, FRAME, type Geometry, type MaterialKind, type Renderer, textureBinding } from '@v12-engine/render'
import { MARGIN, RIVER_LEVEL, SIZE } from '../maps/tithefield'

/** How far over the ground it lies: over the yards' joints, and out of the way of the ground */
const OVER = 0.04
/** How many dots of its picture a cell is, each way */
const DOTS = 3
/** How round the line runs past the corners of the cells, in cells */
const ROUND = 0.7
/** How far into what is shut the shade goes on, in cells, and over how many it fades: the hills far out are dark enough by themselves */
const DEEP = { full: 5, none: 12 }

/** 1 for every cell nobody on foot may stand on, row by row */
export function shutCells(terrain: Terrain): Uint8Array {
	const { width, depth, vertsX } = terrain
	const shut = new Uint8Array(width * depth).fill(1)
	// (six numbers to a walked cell, the first its own corner)
	const { indices } = terrain.buildMesh(true)
	for (let i = 0; i < indices.length; i += 6) shut[Math.floor(indices[i] / vertsX) * width + (indices[i] % vertsX)] = 0
	return shut
}

/** How much of a bell of the width `ROUND` lies under `x` */
function under(x: number): number {
	const t = 1 / (1 + (0.3275911 * Math.abs(x)) / ROUND / Math.SQRT2)
	const rest = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-((x / ROUND) ** 2) / 2)
	return x < 0 ? rest / 2 : 1 - rest / 2
}
const REACH = 3
/** What each of the cells about a place weighs there, for a place so far (-0.5 to 0.5) from the middle of its own */
const weights = (off: number) => Array.from({ length: REACH * 2 + 1 }, (_, i) => under(i - REACH + 0.5 - off) - under(i - REACH - 0.5 - off))

/** A picture of cells made soft, so many dots to a cell. Past its edge it goes on as it is there */
function soften(cells: Float32Array, width: number, depth: number, dots: number): Float32Array {
	const bells = Array.from({ length: dots }, (_, i) => weights((i + 0.5) / dots - 0.5))
	const across = new Float32Array(width * dots * depth)
	for (let z = 0; z < depth; z++)
		for (let x = 0; x < width * dots; x++) {
			const [cell, bell] = [Math.floor(x / dots), bells[x % dots]]
			let sum = 0
			for (let k = -REACH; k <= REACH; k++) sum += bell[k + REACH] * cells[z * width + Math.min(Math.max(cell + k, 0), width - 1)]
			across[z * width * dots + x] = sum
		}
	const out = new Float32Array(width * dots * depth * dots)
	for (let z = 0; z < depth * dots; z++) {
		const [cell, bell] = [Math.floor(z / dots), bells[z % dots]]
		for (let k = -REACH; k <= REACH; k++) {
			const from = Math.min(Math.max(cell + k, 0), depth - 1) * width * dots
			for (let x = 0; x < width * dots; x++) out[z * width * dots + x] += bell[k + REACH] * across[from + x]
		}
	}
	return out
}

/**
 * How shut each dot is, 0 to 1, with the line at a half: the cells' own steps rounded off. Round enough, a lone cell would be lost; so each whose middle came
 * out on the wrong side is pushed until it is not
 */
export function shutness(shut: Uint8Array, width: number, depth: number, dots = DOTS): Float32Array {
	const cells = Float32Array.from(shut)
	for (let round = 0; round < 12; round++) {
		const seen = soften(cells, width, depth, 1)
		let wrong = 0
		for (let i = 0; i < shut.length; i++) {
			const short = shut[i] ? 0.53 - seen[i] : seen[i] - 0.47
			if (short <= 0) continue
			wrong++
			cells[i] += (shut[i] ? 1 : -1) * (short * 2 + 0.05)
		}
		if (!wrong) break
	}
	return soften(cells, width, depth, dots).map((each) => Math.min(Math.max(each, 0), 1))
}

/** What is known of a land, for the ground and the small map alike: worked out once, and again where the land itself became another (`same`) */
interface Known {
	shut: Uint8Array
	soft: Float32Array
	heights: Float32Array
}
const lands = new WeakMap<Terrain, Known>()
const alike = (a: ArrayLike<number>, b: ArrayLike<number>) => {
	if (a.length !== b.length) return false
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
	return true
}
function known(terrain: Terrain): Known {
	const was = lands.get(terrain)
	if (was) return was
	const shut = shutCells(terrain)
	const now = { shut, soft: shutness(shut, terrain.width, terrain.depth), heights: terrain.heights.slice() }
	lands.set(terrain, now)
	return now
}
/** Whether neither who may walk where nor how high the ground lies is another than it was: paint and plants change more often, and mean nothing here */
function same(terrain: Terrain): boolean {
	const was = lands.get(terrain)
	return !!was && alike(was.heights, terrain.heights) && alike(was.shut, shutCells(terrain))
}

/** How many cells it is from each to the nearest walked one, `DEEP.none` at the most */
function depthsOf(shut: Uint8Array, width: number, depth: number): Uint8Array {
	const far = new Uint8Array(shut.length).fill(DEEP.none)
	let edge: number[] = []
	for (let i = 0; i < shut.length; i++) if (!shut[i]) (edge.push(i), (far[i] = 0))
	for (let step = 1; step < DEEP.none; step++) {
		const next: number[] = []
		for (const cell of edge) {
			const [x, z] = [cell % width, Math.floor(cell / width)]
			for (const [nx, nz] of [
				[x - 1, z],
				[x + 1, z],
				[x, z - 1],
				[x, z + 1]
			]) {
				const at = nz * width + nx
				if (nx < 0 || nz < 0 || nx >= width || nz >= depth || far[at] <= step) continue
				far[at] = step
				next.push(at)
			}
		}
		edge = next
	}
	return far
}

const WALLS = /* wgsl */ `
${FRAME}
@group(1) @binding(0) var shut: texture_2d<f32>;
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) deep: f32 }
@vertex fn vertexMain(@location(0) position: vec3f, @location(1) uv: vec2f) -> Out {
	return Out(frame.viewProjection * vec4f(position, 1.0), position, uv.x);
}
fn chance(at: vec2f) -> f32 { return fract(sin(dot(at, vec2f(127.1, 311.7))) * 43758.5453); }
fn soft(at: vec2f) -> f32 {
	let cell = floor(at);
	let t = smoothstep(vec2f(0.0), vec2f(1.0), at - cell);
	return mix(mix(chance(cell), chance(cell + vec2f(1.0, 0.0)), t.x), mix(chance(cell + vec2f(0.0, 1.0)), chance(cell + vec2f(1.0, 1.0)), t.x), t.y);
}
// How far a place is from the joint of its stone, and a number of that stone's own
fn stones(at: vec2f) -> vec2f {
	let cell = floor(at);
	var near = vec2f(9.0);
	var own = 0.0;
	for (var z = -1; z <= 1; z++) {
		for (var x = -1; x <= 1; x++) {
			let one = cell + vec2f(f32(x), f32(z));
			let away = distance(at, one + 0.2 + 0.6 * vec2f(chance(one), chance(one + 17.0)));
			if (away < near.x) { near = vec2f(away, near.x); own = chance(one + 5.0); } else if (away < near.y) { near.y = away; }
		}
	}
	return vec2f(near.y - near.x, own);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let here = textureSampleLevel(shut, mapSampler, in.at.xz / vec2f(textureDimensions(shut)) * ${DOTS}.0, 0.0);
	// (a bell's share, turned back into cells from the line: more than 0 is shut)
	let share = clamp(here.r, 0.004, 0.996);
	let into = log(share / (1.0 - share)) * ${(ROUND * 0.6).toFixed(3)};
	// (never nothing: far in, the picture is all one)
	let pixel = fwidth(into) * 0.75 + 0.01;
	let wide = 0.34 + 0.08 * soft(in.at.xz * 1.7);
	let lip = smoothstep(-pixel, pixel, into) * (1.0 - smoothstep(wide - pixel, wide + pixel, into));
	var rock = vec3f(0.0);
	if (lip > 0.0) {
		// the lip is laid of stones: lit where they are turned to the sun, lighter on their outer edge, dark between
		let outward = normalize(vec2f(0.5) - here.gb + vec2f(0.0001));
		let turned = dot(outward, -normalize(frame.sunWay.xz + vec2f(0.0001)));
		let light = min(frame.sunColour.rgb * (0.5 + 0.2 * turned) + frame.skyColour.rgb, vec3f(1.15));
		let sworn = 1.0 - smoothstep(-4.0, 4.0, in.at.x + in.at.z - ${SIZE + MARGIN * 2}.0);
		let laid = stones(in.at.xz * 1.5);
		let joint = smoothstep(0.03, 0.13 + pixel, laid.x);
		let worn = (0.78 + 0.3 * laid.y) * (0.85 + 0.25 * (1.0 - smoothstep(0.0, wide, into))) * mix(0.55, 1.0, joint);
		rock = worldFogOfWar(worldMist(worldSpace(mix(vec3f(0.5, 0.56, 0.68), vec3f(0.64, 0.71, 0.69), sworn) * worn * light), in.at), in.at.xz);
	}
	// its foot: a dark line on the walked side, and the shade it throws there
	let foot = smoothstep(-0.13 - pixel, -0.13 + pixel, into) * (1.0 - smoothstep(-pixel, pixel, into));
	let thrown = smoothstep(-0.7, 0.0, into) * 0.35;
	// behind it all lies deep
	let behind = smoothstep(wide - pixel, wide + pixel, into) * mix(0.62, 0.0, smoothstep(${DEEP.full}.0, ${DEEP.none}.0, in.deep));
	let dark = max(max(foot * 0.8, thrown), behind);
	let cover = mix(dark, 0.95, lip);
	return vec4f(mix(vec3f(0.012, 0.014, 0.022), rock, lip), cover);
}
`
const KIND: MaterialKind = {
	name: 'centuries walls',
	streams: [{ name: 'uv', format: 'float32x2' }],
	copyFloats: () => 0,
	view: () => WALLS,
	cascade: () => undefined
}

/** Every cell that is shut or beside one that is, its corners a little over the ground there, and over the water where that is higher */
function shape({ heights, vertsX, width, depth }: Terrain, deep: Uint8Array) {
	const points: number[] = []
	const uvs: number[] = []
	const indices: number[] = []
	const made = new Map<number, number>()
	const river = width === SIZE + MARGIN * 2 ? RIVER_LEVEL : -Infinity
	const corner = (x: number, z: number) => {
		const at = z * vertsX + x
		const was = made.get(at)
		if (was !== undefined) return was
		points.push(x, Math.max(heights[at], river) + OVER, z)
		uvs.push(deep[Math.min(z, depth - 1) * width + Math.min(x, width - 1)], 0)
		made.set(at, made.size)
		return made.size - 1
	}
	const near = (x: number, z: number) => {
		for (let dz = -1; dz <= 1; dz++)
			for (let dx = -1; dx <= 1; dx++)
				if (x + dx >= 0 && z + dz >= 0 && x + dx < width && z + dz < depth && deep[(z + dz) * width + x + dx]) return true
		return false
	}
	for (let z = 0; z < depth; z++)
		for (let x = 0; x < width; x++) {
			if (deep[z * width + x] === DEEP.none || !near(x, z)) continue
			const [a, b, c, d] = [corner(x, z), corner(x + 1, z), corner(x, z + 1), corner(x + 1, z + 1)]
			indices.push(a, b, c, b, d, c)
		}
	return { positions: new Float32Array(points), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
}

/** How shut each dot is, and beside it which way it grows so: what the lip is lit by */
function picture(soft: Float32Array, wide: number, high: number): Uint8Array {
	const out = new Uint8Array(wide * high * 4)
	for (let z = 0; z < high; z++)
		for (let x = 0; x < wide; x++) {
			const at = z * wide + x
			const dx = soft[z * wide + Math.min(x + 1, wide - 1)] - soft[z * wide + Math.max(x - 1, 0)]
			const dz = soft[Math.min(z + 1, high - 1) * wide + x] - soft[Math.max(z - 1, 0) * wide + x]
			out.set([soft[at] * 255, (0.5 + dx) * 255, (0.5 + dz) * 255, 255].map(Math.round), at * 4)
		}
	return out
}

export class WallsView {
	private geometry?: Geometry
	private batch?: Batch
	private texture?: { dispose(): void }
	/** Which of its makings is the last: one that is overtaken is thrown away */
	private making = 0

	constructor(
		private readonly renderer: Renderer,
		private readonly terrain: Terrain
	) {
		void this.make()
	}

	/** The ground was touched: made again where that matters here */
	groundChanged(): void {
		if (same(this.terrain)) return
		lands.delete(this.terrain)
		void this.make()
	}

	private async make(): Promise<void> {
		const { renderer, terrain } = this
		const turn = ++this.making
		const { width, depth } = terrain
		const { shut, soft } = known(terrain)
		const mesh = shape(terrain, depthsOf(shut, width, depth))
		if (!mesh.indices.length) return this.clear()
		const [wide, high] = [width * DOTS, depth * DOTS]
		const dots = picture(soft, wide, high)
		const texture = await renderer.texture({ width: wide, height: high, format: 'rgba8unorm', label: 'walls' })
		if (turn !== this.making) return texture.dispose()
		this.clear()
		texture.write(dots)
		this.texture = texture
		const material = renderer.kindMaterial(KIND, {
			bindings: [textureBinding('shut', 0)],
			resources: { shut: texture.resource },
			backFaceCulling: false,
			blend: true,
			// (over the river, which runs on out of the field)
			order: 0.6
		})
		this.geometry = renderer.geometry(mesh)
		this.batch = renderer.batch(this.geometry, material, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 1)
	}

	private clear(): void {
		this.batch?.dispose()
		this.geometry?.dispose()
		this.texture?.dispose()
		this.batch = this.geometry = this.texture = undefined
	}

	dispose(): void {
		this.making++
		this.clear()
	}
}

/** The small map's picture of it: what is shut dark, with a light line round it. Painted once for a land */
let painted: { soft: Float32Array; canvas: HTMLCanvasElement } | undefined
function paintedOf(terrain: Terrain): HTMLCanvasElement {
	const { soft } = known(terrain)
	if (painted?.soft === soft) return painted.canvas
	const { width, depth } = terrain
	const [wide, high] = [width * DOTS, depth * DOTS]
	const canvas = document.createElement('canvas')
	canvas.width = wide
	canvas.height = high
	const image = new ImageData(wide, high)
	for (let z = 0; z < high; z++)
		for (let x = 0; x < wide; x++) {
			const share = soft[z * wide + x]
			if (share < 0.5) continue
			// (up the screen is z: the last row first)
			image.data.set(share < 0.86 ? [176, 172, 150, 190] : [8, 10, 14, 165], ((high - 1 - z) * wide + x) * 4)
		}
	canvas.getContext('2d')!.putImageData(image, 0, 0)
	painted = { soft, canvas }
	return canvas
}
export const wallsLayer: MinimapLayer = {
	id: 'rc.walls',
	at: 'ground',
	draw(context, { toMap, client }) {
		const { terrain } = client.session
		const [from, to] = [toMap(0, terrain.depth), toMap(terrain.width, 0)]
		context.drawImage(paintedOf(terrain), from.x, from.y, to.x - from.x, to.y - from.y)
	}
}
