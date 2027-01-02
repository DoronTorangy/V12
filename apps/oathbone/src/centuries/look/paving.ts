/**
 * The joints of the two homes' yards: stones laid in rings about the core, each ring's seams out of line with the next one's, moss in some of them. Drawn over the
 * painted ground as lines alone, so that the light, the shadows and the fog of war stay the ground's own
 */
import type { Terrain } from '@v12-engine/engine'
import { type Batch, FRAME, type Geometry, type MaterialKind, type Renderer } from '@v12-engine/render'
import { MARGIN, SIZE, walkedAt } from '../maps/tithefield'

const WHOLE = SIZE + MARGIN * 2
/** The sworn's core, and the round wall of their home, in the map's cells. The forsworn's are across its middle */
const CORE = MARGIN + 21
const WALL = { at: MARGIN + 6, radius: 42.5 }
/** How far over the ground the lines lie: under everybody's feet, and out of its way */
const OVER = 0.03

const LINES = /* wgsl */ `
${FRAME}
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) home: vec3f }
@vertex fn vertexMain(@location(0) position: vec3f) -> Out {
	// (from its own core, and whether moss grows there)
	let sworn = position.x + position.z < ${WHOLE}.0;
	let core = select(${WHOLE - CORE}.0, ${CORE}.0, sworn);
	return Out(frame.viewProjection * vec4f(position, 1.0), position, vec3f(position.xz - core, select(0.0, 1.0, sworn)));
}
fn chance(at: vec2f) -> f32 { return fract(sin(dot(at, vec2f(127.1, 311.7))) * 43758.5453); }
fn soft(at: vec2f) -> f32 {
	let cell = floor(at);
	let t = smoothstep(vec2f(0.0), vec2f(1.0), at - cell);
	return mix(mix(chance(cell), chance(cell + vec2f(1.0, 0.0)), t.x), mix(chance(cell + vec2f(0.0, 1.0)), chance(cell + vec2f(1.0, 1.0)), t.x), t.y);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	// (a hand's wander, so that no line is a compass's)
	let away = length(in.home.xy) + (soft(in.at.xz * 0.7) - 0.5) * 0.22;
	let pixel = fwidth(length(in.home.xy)) * 0.75;
	// a broad band of small stones, then two rows of great ones
	let rings = away / 6.6;
	let part = fract(rings) * 6.6;
	let small = part < 1.4;
	let row = floor(rings) * 3.0 + select(select(1.0, 2.0, part > 4.0), 0.0, small);
	let inner = select(select(1.4, 4.0, part > 4.0), 0.0, small);
	let outer = select(select(4.0, 6.6, part > 4.0), 1.4, small);
	let middle = floor(rings) * 6.6 + (inner + outer) * 0.5;
	let count = max(round(middle * 6.2832 / select(3.6, 1.7, small)), 6.0);
	let turn = (atan2(in.home.y, in.home.x) / 6.2832 + 0.5) * count + chance(vec2f(row, 3.0));
	let side = (0.5 - abs(fract(turn) - 0.5)) * 6.2832 * max(away, 0.5) / count;
	let edge = min(part - inner, outer - part);
	let near = min(side, edge);
	let stone = chance(vec2f(floor(turn) % count, row));
	// cracks through some of the great ones
	let crack = abs(soft(in.at.xz * 0.9 + stone * 40.0) - 0.5) / 0.9;
	let broken = select(0.0, smoothstep(0.03 + pixel, 0.0, crack) * 0.5, stone > 0.6 && !small);
	let wide = 0.05 + 0.07 * soft(in.at.xz * 0.5 + 9.0);
	let joint = smoothstep(wide + pixel, max(wide - pixel, 0.0), near);
	let worn = smoothstep(0.35, 0.0, near) * 0.14;
	let moss = smoothstep(0.55, 0.75, soft(in.at.xz * 0.16)) * in.home.z;
	let dark = max(max(joint * 0.5, broken * 0.7), worn) + (1.0 - stone) * 0.1;
	let colour = mix(vec3f(0.03, 0.03, 0.04), vec3f(0.05, 0.09, 0.02), moss);
	return vec4f(colour, min(dark + moss * joint * 0.2, 0.75));
}
`
const KIND: MaterialKind = { name: 'centuries paving', streams: [], copyFloats: () => 0, view: () => LINES, cascade: () => undefined }

/** The cells of the two yards, their corners a little over the ground there */
function shape({ heights, vertsX }: Terrain): { positions: Float32Array; indices: Uint32Array } {
	const points: number[] = []
	const indices: number[] = []
	const known = new Map<number, number>()
	const corner = (x: number, z: number) => {
		const at = z * vertsX + x
		const was = known.get(at)
		if (was !== undefined) return was
		points.push(x, heights[at] + OVER, z)
		known.set(at, known.size)
		return known.size - 1
	}
	for (let z = MARGIN; z < MARGIN + SIZE; z++)
		for (let x = MARGIN; x < MARGIN + SIZE; x++) {
			const far = Math.min(Math.hypot(x + 0.5 - WALL.at, z + 0.5 - WALL.at), Math.hypot(WHOLE - x - 0.5 - WALL.at, WHOLE - z - 0.5 - WALL.at))
			if (far > WALL.radius || walkedAt(x + 0.5, z + 0.5) < -0.5) continue
			const [a, b, c, d] = [corner(x, z), corner(x + 1, z), corner(x, z + 1), corner(x + 1, z + 1)]
			indices.push(a, b, c, b, d, c)
		}
	return { positions: new Float32Array(points), indices: new Uint32Array(indices) }
}

export class PavingView {
	private geometry?: Geometry
	private batch?: Batch

	constructor(renderer: Renderer, terrain: Terrain) {
		// (the mode's other maps have no yards)
		if (terrain.width !== WHOLE) return
		const material = renderer.kindMaterial(KIND, { bindings: [], resources: {}, backFaceCulling: false, blend: true, order: 0.4 })
		this.geometry = renderer.geometry(shape(terrain))
		this.batch = renderer.batch(this.geometry, material, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 1)
	}

	dispose(): void {
		this.batch?.dispose()
		this.geometry?.dispose()
	}
}
