/**
 * What glows its own colour, lit by nothing: the rods that beams, tethers and bolts are laid in (the client's
 * `client/fx/links.ts`), the rings a command or a level-up throws on the ground and those past the ground's own
 * sixteen (`render/marks.ts`, `render/rings.ts`: a torus there), and the plates that face the camera over
 * everything (the pings of `render/pingMarks.ts`).
 *
 * Drawn as it is said, every frame: who draws a beam says its rods before the effects' frame ends (`rod`, `ring`,
 * `plate`), and nothing is kept between frames, so nothing is made or let go as links come and go. A stream each:
 * the rods (a six-sided tube from one point to another, its sides placed in the vertex shader), the rings (a quad on
 * the ground, the ring worked out in the fragment), the plates (a quad to the camera with a picture of the sheets,
 * drawn whatever stands in front).
 *
 * What differs from the client's: a ring was a torus that hid what was behind it and wrote its depth; here it is
 * flat on its plane and laid over (the same from above, which is where the camera is). A rod is laid over or added
 * as it says, under the fog of war as the client's materials were.
 */
import { FRAME, type Renderer, type Stream, textureBinding, uniformBinding, type Uniforms } from '@v12-engine/render'
import type { FxPlace } from './draw'
import type { FxSheets } from './sheets'

/** Where what glows stands among what blends: after the trails; the plates after everything */
export const GLOW_ORDER = 33
export const PLATE_ORDER = 100

const ROD = 12
const RING = 12
const PLATE = 12

const rodSource = /* wgsl */ `
${FRAME}
struct Rod {
	// its foot and how thick, its other end and how opaque, its colour and 1 where it is added
	@location(0) foot: vec4f,
	@location(1) end: vec4f,
	@location(2) colour: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) @interpolate(flat) colour: vec4f,
	@location(2) @interpolate(flat) add: f32,
}
const QUAD = array<vec2u, 6>(vec2u(0u, 0u), vec2u(0u, 1u), vec2u(1u, 1u), vec2u(0u, 0u), vec2u(1u, 1u), vec2u(1u, 0u));
@vertex fn vertexMain(@builtin(vertex_index) index: u32, rod: Rod) -> Out {
	let corner = QUAD[index % 6u];
	let angle = f32(index / 6u + corner.y) * 1.0471976;
	let way = rod.end.xyz - rod.foot.xyz;
	let along = normalize(way);
	// two ways across it: from the world's up, or from its x where the rod stands straight
	let other = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(along.y) > 0.999);
	let side = normalize(cross(other, along));
	let up = cross(along, side);
	let world = rod.foot.xyz + way * f32(corner.x) + (side * cos(angle) + up * sin(angle)) * rod.foot.w * 0.5;
	var out: Out;
	out.clip = frame.viewProjection * vec4f(world, 1.0);
	out.world = world;
	out.colour = vec4f(rod.colour.rgb, rod.end.w);
	out.add = rod.colour.a;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let rgb = worldFogOfGlow(worldSpace(in.colour.rgb), in.world.xz);
	return vec4f(rgb * in.colour.a, select(in.colour.a, 0.0, in.add > 0.5));
}
`

const ringSource = /* wgsl */ `
${FRAME}
struct Ring {
	// its middle and its radius (to the middle of its line), how thick its line and how opaque, its colour
	@location(0) at: vec4f,
	@location(1) line: vec4f,
	@location(2) colour: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) across: vec2f,
	@location(1) world: vec3f,
	@location(2) @interpolate(flat) line: vec4f,
	@location(3) @interpolate(flat) colour: vec4f,
}
const CORNER = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
@vertex fn vertexMain(@builtin(vertex_index) index: u32, ring: Ring) -> Out {
	let reach = ring.at.w + ring.line.x;
	let across = CORNER[index] * reach;
	let world = ring.at.xyz + vec3f(across.x, 0.0, across.y);
	var out: Out;
	out.clip = frame.viewProjection * vec4f(world, 1.0);
	// (a hair nearer than where it lies: on a slope the ground would cut it)
	out.clip.z -= 0.0003 * out.clip.w;
	out.across = across;
	out.world = world;
	out.line = vec4f(ring.at.w, ring.line.x, ring.line.y, 0.0);
	out.colour = ring.colour;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let off = abs(length(in.across) - in.line.x);
	let soft = max(length(fwidth(in.across)) * 0.75, 0.0001);
	let a = (1.0 - smoothstep(in.line.y * 0.5 - soft, in.line.y * 0.5 + soft, off)) * in.line.z;
	let rgb = worldFogOfGlow(worldSpace(in.colour.rgb), in.world.xz);
	return vec4f(rgb * a, a);
}
`

const plateSource = (size: number) => /* wgsl */ `
${FRAME}
struct Facing {
	right: vec4f,
	up: vec4f,
}
@group(1) @binding(0) var<uniform> facing: Facing;
@group(1) @binding(1) var sheets: texture_2d_array<f32>;
struct Plate {
	// its middle and how wide, its colour and how opaque, its picture's layer
	@location(0) at: vec4f,
	@location(1) colour: vec4f,
	@location(2) picture: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
	@location(1) @interpolate(flat) colour: vec4f,
	@location(2) @interpolate(flat) layer: u32,
}
const CORNER = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
@vertex fn vertexMain(@builtin(vertex_index) index: u32, plate: Plate) -> Out {
	let offset = CORNER[index];
	let corner = (offset - 0.5) * plate.at.w;
	var out: Out;
	out.clip = frame.viewProjection * vec4f(plate.at.xyz + facing.right.xyz * corner.x + facing.up.xyz * corner.y, 1.0);
	out.uv = vec2f(offset.x, 1.0 - offset.y) * ${((size - 1) / size).toFixed(6)} + ${(0.5 / size).toFixed(6)};
	out.colour = plate.colour;
	out.layer = u32(plate.picture.x);
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let texel = textureSample(sheets, repeatSampler, in.uv, i32(in.layer)) * in.colour;
	return vec4f(worldSpace(texel.rgb) * texel.a, texel.a);
}
`

interface Lane {
	stream?: Stream
	floats?: Float32Array
	count: number
}

export class FxGlow {
	private readonly rods: Lane = { count: 0 }
	private readonly rings: Lane = { count: 0 }
	private readonly plates: Lane = { count: 0 }
	private facing?: Uniforms

	constructor(
		private readonly renderer: Renderer,
		private readonly sheets?: FxSheets,
		private readonly place: FxPlace = {}
	) {
		// (its streams made now, their pipelines with them off the frame, not as the first rod, ring or plate is drawn: a
		// pipeline first made as a frame draws it is made on the GPU process's own thread, the frame waiting)
		this.lane(this.rods, 'fx rods', rodSource, ROD, 1024, GLOW_ORDER)
		this.lane(this.rings, 'fx rings', ringSource, RING, 256, GLOW_ORDER + 0.5)
		if (sheets) this.lane(this.plates, 'fx plates', plateSource(sheets.size), PLATE, 256, PLATE_ORDER, true)
	}

	private lane(lane: Lane, name: string, source: string, floats: number, capacity: number, order: number, always = false): Float32Array {
		if (!lane.stream) {
			const plate = lane === this.plates
			if (plate) this.facing = this.renderer.uniforms(new Float32Array(8))
			lane.stream = this.renderer.stream({
				name,
				source,
				bindings: plate ? [uniformBinding('facing', 0), textureBinding('sheets', 1, { array: true })] : [],
				resources: plate ? { facing: this.facing!.resource, sheets: this.sheets!.texture.resource } : {},
				attributes: [0, 1, 2].map((at) => ({ shaderLocation: at, offset: at * 16, format: 'float32x4' as const })),
				stride: floats * 4,
				vertices: lane === this.rods ? 36 : 6,
				capacity,
				blend: 'premultiplied',
				depthCompare: always ? 'always' : 'less-equal',
				order,
				views: this.place.views
			})
			lane.floats = new Float32Array(lane.stream.data)
		}
		return lane.floats!
	}

	/** A rod from one point to another this frame, `width` thick, of a colour (0 to 1 each) and how opaque; `add`: added to what is behind */
	rod(
		ax: number,
		ay: number,
		az: number,
		bx: number,
		by: number,
		bz: number,
		width: number,
		r: number,
		g: number,
		b: number,
		alpha: number,
		add = false
	): void {
		if (alpha <= 0 || (ax === bx && ay === by && az === bz)) return
		const floats = this.lane(this.rods, 'fx rods', rodSource, ROD, 1024, GLOW_ORDER)
		if (this.rods.count >= 1024) return
		floats.set([ax, ay, az, width, bx, by, bz, alpha, r, g, b, add ? 1 : 0], this.rods.count++ * ROD)
	}

	/** A ring lying flat this frame: its middle, its radius, how thick its line, its colour and how opaque */
	ring(x: number, y: number, z: number, radius: number, thickness: number, r: number, g: number, b: number, alpha = 1): void {
		if (alpha <= 0) return
		const floats = this.lane(this.rings, 'fx rings', ringSource, RING, 256, GLOW_ORDER + 0.5)
		if (this.rings.count >= 256) return
		floats.set([x, y, z, radius, thickness, alpha, 0, 0, r, g, b, 1], this.rings.count++ * RING)
	}

	/** A plate facing the camera this frame, drawn over everything: its middle, how wide, a picture of the sheets by its layer, how opaque */
	plate(x: number, y: number, z: number, size: number, layer: number, alpha: number): void {
		if (alpha <= 0 || !this.sheets) return
		const floats = this.lane(this.plates, 'fx plates', plateSource(this.sheets.size), PLATE, 256, PLATE_ORDER, true)
		if (this.plates.count >= 256) return
		floats.set([x, y, z, size, 1, 1, 1, alpha, layer, 0, 0, 0], this.plates.count++ * PLATE)
	}

	/** A frame's end: what was said this frame, sent and drawn */
	draw(): void {
		if (this.plates.count && this.facing) {
			const camera = this.place.camera?.() ?? this.renderer.camera
			const fx = camera.target[0] - camera.position[0]
			const fy = camera.target[1] - camera.position[1]
			const fz = camera.target[2] - camera.position[2]
			const flat = Math.hypot(fx, fz) || 1
			const long = Math.hypot(fx, fy, fz) || 1
			const rx = fz / flat
			const rz = -fx / flat
			const data = this.facing.data
			data[0] = rx
			data[2] = rz
			data[4] = (fy * rz) / long
			data[5] = (fz * rx - fx * rz) / long
			data[6] = (-fy * rx) / long
			this.facing.write()
		}
		for (const lane of [this.rods, this.rings, this.plates]) {
			if (lane.stream && (lane.count || lane.stream.count)) lane.stream.send(lane.count)
			lane.count = 0
		}
	}

	dispose(): void {
		for (const lane of [this.rods, this.rings, this.plates]) lane.stream?.dispose()
		this.facing?.dispose()
	}
}
