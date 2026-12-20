/**
 * The marks laid on the ground of a map (`MapEnvironment.decals`): the client's `MapDecals` (`client/mapDecals.ts`)
 * on the renderer. Scorches, blood, a road's ruts, runes: each a picture over a patch of the ground that follows it
 * up and down, turned, sized, tinted and faded.
 *
 * The client had a mesh a picture. The effects' pictures are the layers of one texture here (`sheets.ts`), and one
 * state of the card lays over and adds (`premultiplied`), so **every decal of every picture is one draw**: a stream
 * whose copy is one square of a decal's patch (a square a cell, eight at the most each way, as the client cut it),
 * with its four corners' heights, its part of the picture, its colour and whether it is added as light. Laid when
 * the map's decals or the ground under them change, and sent then: a frame where nothing changed sends nothing.
 *
 * Lit as the client's standard material lit them (the sun with its shadows, the sky, the lamps, then the world's
 * terms); one that is added is unlit, the same by night as by day.
 *
 * What differs from the client's: a square is lit by the ground's slope at its middle, where the client's mesh had a
 * normal a corner (Babylon's, smoothed); it is held off the ground by its 0.03 of a cell and a hair of depth, where
 * the client had Babylon's slope-scaled depth bias, which the renderer's pipelines do not set.
 */
import type { CellRect, MapEnvironment } from '@v12-engine/engine'
import { FRAME, type Renderer, type Stream, textureBinding } from '@v12-engine/render'
import type { DecalLook } from '#client/client/mapDecals'
import type { MapDecal } from '#client/client/maps/looks'
import type { ParticleTexture } from '#client/client/fx/types'
import type { Rgb } from '../maths'
import type { FxSheets } from './sheets'

/** How high over the ground a decal is laid, in cells: over the ground, under what stands on it */
const LIFT = 0.03
/** A decal's size where neither it nor its look says, in cells */
const SIZE = 2
/** The most squares a decal is cut into each way, to follow the ground: one a cell, no more than these */
const MOST_STEPS = 8
/** Where the map's marks stand among what blends: after the clouds, before the effects' marks */
export const MAP_DECAL_ORDER = 10
/** Floats a square takes */
export const SQUARE_FLOATS = 24

/** What a decal is drawn with: its picture, and its colour and how much it shows from its look and its own */
export interface DrawnDecal {
	texture: string
	fallback?: ParticleTexture
	/** Added to the ground as light, unlit (`DecalLook.blend`) */
	add: boolean
	color: Rgb
	alpha: number
	size: number
}

/**
 * What a decal of the map is drawn with: its look of the game's (`GameView.ground.decals`), else its `look` as a
 * picture, with its tint over the look's and its fade under the look's opacity (the client's `decalDrawn`)
 */
export function decalDrawn(decal: MapDecal, looks: Readonly<Record<string, DecalLook>> | undefined): DrawnDecal {
	const look = looks?.[decal.look] ?? { texture: decal.look }
	const tint = look.tint ?? [1, 1, 1]
	const own = decal.tint ?? [1, 1, 1]
	const fade = Math.min(Math.max(decal.fade ?? 0, 0), 1)
	return {
		texture: look.texture,
		fallback: look.fallback,
		add: look.blend === 'add',
		color: [tint[0] * own[0], tint[1] * own[1], tint[2] * own[2]],
		alpha: Math.min(Math.max(look.opacity ?? 1, 0), 1) * (1 - fade),
		size: Math.max(decal.size ?? look.size ?? SIZE, 0.05)
	}
}

/** How many squares a decal of a size is cut into, each way */
export const decalSteps = (size: number): number => Math.min(Math.max(Math.ceil(size), 1), MOST_STEPS)

/**
 * The squares of some decals, merged: each decal's patch cut a square a cell, every square a record of
 * `SQUARE_FLOATS` (its low corner and its two sides on the map; its part of the picture; its corners' heights; its
 * colour; the ground's up at its middle and its picture's layer; whether it is added). Into `out` where it has the
 * room, a new array else; `count` squares
 */
export function laySquares(
	decals: readonly MapDecal[],
	drawnOf: (decal: MapDecal) => DrawnDecal,
	heightAt: (x: number, z: number) => number,
	layerOf: (drawn: DrawnDecal) => number,
	out?: Float32Array
): { squares: Float32Array; count: number } {
	let count = 0
	for (const decal of decals) count += decalSteps(drawnOf(decal).size) ** 2
	const squares = out && out.length >= count * SQUARE_FLOATS ? out : new Float32Array(count * SQUARE_FLOATS)
	let at = 0
	for (const decal of decals) {
		const drawn = drawnOf(decal)
		const { color, alpha, size } = drawn
		const layer = layerOf(drawn)
		const steps = decalSteps(size)
		const cos = Math.cos(decal.facing ?? 0)
		const sin = Math.sin(decal.facing ?? 0)
		// across and along it, turned the way facings turn (a quarter takes +z to +x): a square's two sides
		const side = size / steps
		const ax = side * cos
		const az = -side * sin
		const bx = side * sin
		const bz = side * cos
		const height = (u: number, v: number) => {
			const across = (u - 0.5) * size
			const along = (v - 0.5) * size
			const x = decal.x + across * cos + along * sin
			const z = decal.z - across * sin + along * cos
			return heightAt(x, z) + LIFT
		}
		for (let j = 0; j < steps; j++)
			for (let i = 0; i < steps; i++) {
				const u = i / steps
				const v = j / steps
				const across = (u - 0.5) * size
				const along = (v - 0.5) * size
				const x = decal.x + across * cos + along * sin
				const z = decal.z - across * sin + along * cos
				const h00 = height(u, v)
				const h10 = height((i + 1) / steps, v)
				const h11 = height((i + 1) / steps, (j + 1) / steps)
				const h01 = height(u, (j + 1) / steps)
				// the ground's up at its middle: across its two diagonals
				const d1x = ax + bx
				const d1y = h11 - h00
				const d1z = az + bz
				const d2x = bx - ax
				const d2y = h01 - h10
				const d2z = bz - az
				let nx = d1y * d2z - d1z * d2y
				let ny = d1z * d2x - d1x * d2z
				let nz = d1x * d2y - d1y * d2x
				if (ny < 0) {
					nx = -nx
					ny = -ny
					nz = -nz
				}
				const long = Math.hypot(nx, ny, nz) || 1
				squares.set([x, z, ax, az, bx, bz, u, v, h00, h10, h11, h01, color[0], color[1], color[2], alpha, nx / long, ny / long, nz / long, layer, 1 / steps, drawn.add ? 1 : 0, 0, 0], at)
				at += SQUARE_FLOATS
			}
	}
	return { squares, count }
}

const squareSource = (size: number) => /* wgsl */ `
${FRAME}
@group(1) @binding(0) var sheets: texture_2d_array<f32>;
struct Square {
	// its low corner on the map (x, z) and its side across
	@location(0) corner: vec4f,
	// its side along, and its low corner in the picture
	@location(1) along: vec4f,
	// its corners' heights: low, across, both, along
	@location(2) heights: vec4f,
	@location(3) colour: vec4f,
	// the ground's up there, and the picture's layer
	@location(4) normal: vec4f,
	// its side in the picture; 1 where it is added as light
	@location(5) more: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) uv: vec2f,
	@location(2) depth: f32,
	@location(3) @interpolate(flat) colour: vec4f,
	@location(4) @interpolate(flat) normal: vec3f,
	@location(5) @interpolate(flat) layer: u32,
	@location(6) @interpolate(flat) add: f32,
}
const CORNER = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
const HEIGHT = array<u32, 6>(0u, 1u, 2u, 0u, 2u, 3u);
@vertex fn vertexMain(@builtin(vertex_index) index: u32, square: Square) -> Out {
	let c = CORNER[index];
	let place = square.corner.xy + square.corner.zw * c.x + square.along.xy * c.y;
	let world = vec3f(place.x, square.heights[HEIGHT[index]], place.y);
	var out: Out;
	out.clip = frame.viewProjection * vec4f(world, 1.0);
	out.depth = out.clip.w;
	// (a hair nearer than where it lies: the ground under it is at its depth but for its lift)
	out.clip.z -= 0.0001 * out.clip.w;
	out.world = world;
	out.uv = (square.along.zw + c * square.more.x) * ${((size - 1) / size).toFixed(6)} + ${(0.5 / size).toFixed(6)};
	out.colour = square.colour;
	out.normal = square.normal.xyz;
	out.layer = u32(square.normal.w);
	out.add = square.more.y;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let texel = textureSample(sheets, repeatSampler, in.uv, i32(in.layer));
	let base = texel.rgb * in.colour.rgb;
	let alpha = texel.a * in.colour.a;
	var lit = base;
	if (in.add < 0.5) {
		var sun = max(dot(in.normal, -frame.sunWay.xyz), 0.0);
		if (sun > 0.0) { sun *= sunlit(in.world, in.depth); }
		let sky = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(in.normal, frame.skyWay.xyz) * 0.5 + 0.5);
		lit = base * (min(frame.sunColour.rgb * sun + sky, vec3f(1.0)) + lamps(in.world, in.normal));
	}
	// by its alpha, and laid over by it; one that is added leaves what is under it as it is
	return vec4f(worldOver(lit, in.world) * alpha, select(alpha, 0.0, in.add > 0.5));
}
`

/** Whether a decal reaches into an area of the map (in cells) */
function over(decal: MapDecal, area: CellRect, size: number): boolean {
	const reach = size * 0.75 + 1
	return decal.x >= area.x - reach && decal.x <= area.x + area.width + reach && decal.z >= area.z - reach && decal.z <= area.z + area.depth + reach
}

export class MapDecals {
	private decals: readonly MapDecal[] = []
	private stream?: Stream
	private floats?: Float32Array
	private capacity = 0
	private count = 0

	constructor(
		private readonly renderer: Pick<Renderer, 'stream'>,
		private readonly sheets: FxSheets,
		private readonly heightAt: (x: number, z: number) => number,
		/** The game's decal looks (`GameView.ground.decals`) */
		private looks: () => Readonly<Record<string, DecalLook>> | undefined = () => undefined
	) {}

	/** The map's decals as they are now */
	set(decals: readonly MapDecal[] = []): void {
		this.decals = decals
		this.lay()
	}

	/** The game's decal looks changed (the view's file saved): every decal drawn again */
	setLooks(looks: () => Readonly<Record<string, DecalLook>> | undefined): void {
		this.looks = looks
		this.lay()
	}

	/** How many decals are drawn, in how many squares, and in how many draws: one */
	get stats(): { decals: number; squares: number; draws: number } {
		return { decals: this.decals.length, squares: this.count, draws: this.count ? 1 : 0 }
	}

	/** After the ground changed, all of it or an area (in cells, a step of a brush): laid again where a decal is over it */
	groundChanged(area?: CellRect): void {
		if (area && !this.decals.some((decal) => over(decal, area, decalDrawn(decal, this.looks()).size))) return
		this.lay()
	}

	/** Every decal's squares laid on the ground as it is now, and sent */
	private lay(): void {
		const looks = this.looks()
		const drawn = new Map<MapDecal, DrawnDecal>()
		const drawnOf = (decal: MapDecal) => {
			let made = drawn.get(decal)
			if (!made) drawn.set(decal, (made = decalDrawn(decal, looks)))
			return made
		}
		const { squares, count } = laySquares(this.decals, drawnOf, this.heightAt, (each) => this.sheets.layers(each.texture, undefined, each.fallback).first, this.floats)
		this.count = count
		if (count > this.capacity) {
			this.stream?.dispose()
			this.capacity = Math.max(64, count * 2)
			this.stream = this.renderer.stream({
				name: 'map decals',
				source: squareSource(this.sheets.size),
				bindings: [textureBinding('sheets', 0, { array: true })],
				resources: { sheets: this.sheets.texture.resource },
				attributes: [0, 1, 2, 3, 4, 5].map((at) => ({ shaderLocation: at, offset: at * 16, format: 'float32x4' as const })),
				stride: SQUARE_FLOATS * 4,
				vertices: 6,
				capacity: this.capacity,
				blend: 'premultiplied',
				order: MAP_DECAL_ORDER
			})
			this.floats = new Float32Array(this.stream.data)
		}
		if (!this.stream || !this.floats) return
		if (squares !== this.floats) this.floats.set(squares.subarray(0, count * SQUARE_FLOATS))
		this.stream.send(count)
	}

	/** Takes the decals away */
	dispose(): void {
		this.stream?.dispose()
		this.stream = this.floats = undefined
		this.capacity = this.count = 0
		this.decals = []
	}
}

/** The map's decals of a world: one of the environment's parts (`EnvironmentPart`) */
export class MapDecalsPart {
	constructor(readonly decals: MapDecals) {}

	apply(environment: MapEnvironment): void {
		this.decals.set(environment.decals as readonly MapDecal[] | undefined)
	}

	groundChanged(area?: CellRect): void {
		this.decals.groundChanged(area)
	}

	dispose(): void {
		this.decals.dispose()
	}
}
