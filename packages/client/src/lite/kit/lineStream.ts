/**
 * Lines in the world, a few pixels wide whatever their distance: a stream of segments (`renderer.stream`), each a
 * record of two ends, a width in pixels and a colour, drawn as a quad stretched between its ends on the screen. One
 * stream is hidden by what is nearer, or shows through everything (`onTop`: the handles on a selection, a skeleton
 * inside its model). The owner says every line of a frame again (`clear`, `line`…, `flush`): a few hundred at most.
 *
 * What the editor drew with Babylon's `CreateLines`, `CreateLineSystem`, its bounding boxes and its gizmos' meshes,
 * and what the lite client's debug views draw over the world (`lite/client/debugViews.ts`: the navmesh, the levels):
 * one stream for both, the editor's taken from here (`@v12-engine/client/lite-views`). A stream is drawn by the
 * renderer's main view, or by the side views it is given (`views`: a model stage's).
 */
import { FRAME, type Renderer, type SideView, type Stream, uniformBinding } from '@v12-engine/render'

/**
 * Floats a segment's record takes: an end and the width, the other end, the colour and how opaque
 *
 * @beta
 */
export const LINE_FLOATS = 12

const SOURCE = /* wgsl */ `
${FRAME}
struct Screen {
	// the view's width and height in the pixels a width is counted in
	size: vec4f,
}
@group(1) @binding(0) var<uniform> screen: Screen;
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) colour: vec4f,
}
const NEAR = 0.02;
@vertex fn vertexMain(@builtin(vertex_index) index: u32, @location(0) a: vec4f, @location(1) b: vec4f, @location(2) colour: vec4f) -> Out {
	// along the segment (0 at a, 1 at b) and across it (-1, 1)
	let corners = array<vec2f, 6>(vec2f(0.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(0.0, -1.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
	let corner = corners[index];
	var ca = frame.viewProjection * vec4f(a.xyz, 1.0);
	var cb = frame.viewProjection * vec4f(b.xyz, 1.0);
	var out: Out;
	out.colour = vec4f(colour.rgb * colour.a, colour.a);
	// behind the eye: none of it where both ends are, cut where the eye's plane crosses it otherwise
	if (ca.w < NEAR && cb.w < NEAR) {
		out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
		return out;
	}
	if (ca.w < NEAR) {
		ca = mix(ca, cb, (NEAR - ca.w) / (cb.w - ca.w));
	} else if (cb.w < NEAR) {
		cb = mix(cb, ca, (NEAR - cb.w) / (ca.w - cb.w));
	}
	let half = screen.size.xy * 0.5;
	var along = cb.xy / cb.w * half - ca.xy / ca.w * half;
	let reach = length(along);
	if (reach > 0.00001) {
		along = along / reach;
	} else {
		along = vec2f(1.0, 0.0);
	}
	let across = vec2f(-along.y, along.x) * corner.y * a.w * 0.5 / half;
	let at = mix(ca, cb, corner.x);
	out.clip = vec4f(at.xy + across * at.w, at.z, at.w);
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	return in.colour;
}
`

/**
 * Writes a segment's record at its place among the records: from `a` to `b`, `width` pixels wide, of a colour (0 to 1 each) and how opaque
 *
 * @beta
 */
export function writeLine(
	out: Float32Array,
	index: number,
	ax: number,
	ay: number,
	az: number,
	bx: number,
	by: number,
	bz: number,
	width: number,
	colour: readonly number[],
	alpha = 1
): void {
	const at = index * LINE_FLOATS
	out[at] = ax
	out[at + 1] = ay
	out[at + 2] = az
	out[at + 3] = width
	out[at + 4] = bx
	out[at + 5] = by
	out[at + 6] = bz
	out[at + 7] = 0
	out[at + 8] = colour[0]
	out[at + 9] = colour[1]
	out[at + 10] = colour[2]
	out[at + 11] = alpha
}

/**
 * The twelve edges of a box given by its least and greatest corners, as segments' ends: 24 points, three numbers each.
 * With `matrix` (the engine's layout, sixteen floats) the corners are turned and placed by it first
 *
 * @beta
 */
export function boxEdges(min: readonly number[], max: readonly number[], matrix?: ArrayLike<number>): number[] {
	const corner = (i: number): [number, number, number] => {
		const x = i & 1 ? max[0] : min[0]
		const y = i & 2 ? max[1] : min[1]
		const z = i & 4 ? max[2] : min[2]
		if (!matrix) return [x, y, z]
		return [
			x * matrix[0] + y * matrix[4] + z * matrix[8] + matrix[12],
			x * matrix[1] + y * matrix[5] + z * matrix[9] + matrix[13],
			x * matrix[2] + y * matrix[6] + z * matrix[10] + matrix[14]
		]
	}
	const points: number[] = []
	// each corner to the three it differs from by one bit, counted once
	for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) points.push(...corner(i), ...corner(i | bit))
	return points
}

/**
 * How a stream of lines is made
 *
 * @beta
 */
export interface LineStreamOptions {
	/** The stream's name on the renderer */
	name: string
	/** The most segments a frame says (1024) */
	capacity?: number
	/** Shown through everything: the handles on a selection. Hidden by what is nearer where left out */
	onTop?: boolean
	/** Its place among the blended draws, lowest first (90: after the world's own) */
	order?: number
	/** The views it is drawn in: the main view's alone where left out (a model stage's side view: `modelStage.ts`) */
	views?: readonly ('main' | SideView)[]
}

/**
 * Lines in the world a few pixels wide whatever their distance, said again every frame: `clear`, `line`…, `flush`
 *
 * @beta
 */
export class LineStream {
	private readonly stream: Stream
	private readonly floats: Float32Array
	private readonly screen: ReturnType<Renderer['uniforms']>
	private count = 0

	constructor(renderer: Renderer, options: LineStreamOptions) {
		this.screen = renderer.uniforms(new Float32Array(4))
		this.stream = renderer.stream({
			name: options.name,
			source: SOURCE,
			bindings: [uniformBinding('screen', 0)],
			resources: { screen: this.screen.resource },
			attributes: [0, 1, 2].map((at) => ({ shaderLocation: at, offset: at * 16, format: 'float32x4' as const })),
			stride: LINE_FLOATS * 4,
			vertices: 6,
			capacity: options.capacity ?? 1024,
			blend: 'premultiplied',
			depthCompare: options.onTop ? 'always' : 'less-equal',
			order: options.order ?? 90,
			views: options.views
		})
		this.floats = new Float32Array(this.stream.data)
	}

	/** No line said yet this frame */
	clear(): void {
		this.count = 0
	}

	/** A segment this frame; left out past the stream's capacity */
	line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, width: number, colour: readonly number[], alpha = 1): void {
		if (this.count >= this.stream.capacity) return
		writeLine(this.floats, this.count++, ax, ay, az, bx, by, bz, width, colour, alpha)
	}

	/** Segments by their ends one after the other (six numbers a segment), all of a width and a colour */
	segments(points: ArrayLike<number>, width: number, colour: readonly number[], alpha = 1): void {
		for (let i = 0; i + 5 < points.length; i += 6) this.line(points[i], points[i + 1], points[i + 2], points[i + 3], points[i + 4], points[i + 5], width, colour, alpha)
	}

	/** A line through points in turn (three numbers each), joined back to the first where `closed` */
	path(points: ArrayLike<number>, width: number, colour: readonly number[], alpha = 1, closed = false): void {
		const n = Math.floor(points.length / 3)
		for (let i = 0; i < (closed ? n : n - 1); i++) {
			const a = i * 3
			const b = ((i + 1) % n) * 3
			this.line(points[a], points[a + 1], points[a + 2], points[b], points[b + 1], points[b + 2], width, colour, alpha)
		}
	}

	/** Sends the frame's lines to be drawn on a view `width` by `height` pixels, in which a line's width is counted */
	flush(width: number, height: number): void {
		const size = this.screen.data
		if (size[0] !== width || size[1] !== height) {
			size[0] = width
			size[1] = height
			this.screen.write()
		}
		this.stream.send(this.count)
	}

	/** Takes away its stream and its uniforms */
	dispose(): void {
		this.stream.dispose()
		this.screen.dispose()
	}
}
