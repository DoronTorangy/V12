/**
 * What a game's own renderers draw with on `@v12-engine/render`: shapes at their own sizes (`shapes.ts`), each in a
 * colour of its copy's, lit or as it is, solid or seen through. `lite/units/drawKit.ts` (`DrawKit`: solids a unit
 * across, opaque) carried on to what my-game's renderers ask, in a file of its own: the units' folder is not touched.
 *
 * `shape(key, make, look)` is every copy of one shape drawn one way: a batch, made the first time its key is asked
 * and kept (`make` runs once). `add(place, paint)` gives a **copy**: put somewhere as a Babylon node was (`set`),
 * painted (`paint`), taken away (`remove`). A copy is a slot of the batch (`units/copies.ts`): nothing is made a copy
 * on the card. `once(make, look)` is a shape nobody else draws (a ring of one radius, a line through points of the
 * world): its geometry goes with it. `flush()` once a frame, after every copy is set.
 *
 * **The kind** (`KIT_SHAPES`): a copy carries its colour with how much of it shows, and what it glows with whatever
 * the light. Lit as the client's standard material lit a mesh (the sky and the sun through its shadows times the
 * colour, the glow added, the sum clamped, the lamps after), then the world's terms; `unlit`, its colour as it is
 * under the haze and the mist alone (`disableLighting` with an emissive colour). A look that is `seenThrough` is
 * drawn after everything that hides, over it, writing no depth and casting no shadow: its copies' `alpha` is how
 * much of them shows. Seen-through copies of one batch are not sorted among themselves (the client's meshes were, by
 * their middles): flat marks on the ground, where it does not show.
 */
import { FRAME, type Geometry, type MaterialKind, type Renderer } from '@v12-engine/render'
import { Copies } from '../units/copies'
import { composeInto } from '../units/place'
import type { KitShape } from './shapes'

/**
 * A colour, each part 0 to 1
 *
 * @beta
 */
export type KitRgb = readonly [number, number, number]

/** Floats a copy carries: its colour and how much of it shows, what it glows with */
export const KIT_FLOATS = 8
/** Where a seen-through shape of the kit is drawn among what blends: after the water and the marks on the ground, before the particles */
export const KIT_ORDER = 2

const IN = /* wgsl */ `
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	@location(2) world0: vec4f,
	@location(3) world1: vec4f,
	@location(4) world2: vec4f,
	@location(5) world3: vec4f,
	// its colour, and how much of it shows
	@location(6) colour: vec4f,
	// what it glows with whatever the light
	@location(7) glow: vec4f,
}
`

const kitView = (flags: string): string => {
	const unlit = flags.includes('unlit')
	const both = flags.includes('both')
	const over = flags.includes('over')
	return /* wgsl */ `
${FRAME}
${IN}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) depth: f32,
	@location(3) @interpolate(flat) colour: vec4f,
	@location(4) @interpolate(flat) glow: vec3f,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = frame.viewProjection * at;
	out.world = at.xyz;
	out.normal = (world * vec4f(in.normal, 0.0)).xyz;
	out.depth = out.clip.w;
	out.colour = in.colour;
	out.glow = in.glow.rgb;
	return out;
}
${over ? 'struct Drawn { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }' : ''}
@fragment fn fragmentMain(in: Out) -> ${over ? 'Drawn' : '@location(0) vec4f'} {
	${
		unlit
			? `let share = worldHazeShare(distance(in.world, frame.eye.xyz));
	let colour = worldMist(worldSpace(worldHaze(clamp(in.colour.rgb + in.glow, vec3f(0.0), vec3f(1.0)), share)), in.world);`
			: `var normal = normalize(in.normal);
	${both ? '// (lit on the side that is seen, whichever way the face is wound)\n\tif (dot(normal, frame.eye.xyz - in.world) < 0.0) { normal = -normal; }' : ''}
	let hemi = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(normal, frame.skyWay.xyz) * 0.5 + 0.5);
	var sun = max(dot(normal, -frame.sunWay.xyz), 0.0);
	if (sun > 0.0) { sun *= sunlit(in.world, in.depth); }
	let lit = clamp((hemi + frame.sunColour.rgb * sun) * in.colour.rgb + in.glow, vec3f(0.0), vec3f(1.0)) + lamps(in.world, normal) * in.colour.rgb;
	let colour = worldOver(lit, in.world);`
	}
	${over ? '// (the nearest depth there is: nothing of the world hides it)\n\treturn Drawn(vec4f(colour, in.colour.a), 0.0);' : 'return vec4f(colour, in.colour.a);'}
}
`
}

const kitCascade = (): string => /* wgsl */ `
struct Cascade { viewProjection: mat4x4f }
@group(0) @binding(0) var<uniform> cascade: Cascade;
${IN}
@vertex fn vertexMain(in: In) -> @builtin(position) vec4f {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	return cascade.viewProjection * world * vec4f(in.position, 1.0);
}
@fragment fn fragmentMain() {}
`

/**
 * A shape of a game's own renderer: a colour and a glow of its copy's. Stream: `normal`. Flags: `unlit`, `both`
 * (both of its sides lit), `casts` (in the sun's shadows; never where its material blends), `over` (written at the
 * nearest depth, so that nothing of the world hides it: the renderer's blended draws all test the depth)
 */
export const KIT_SHAPES: MaterialKind = {
	name: 'kit shapes',
	streams: [{ name: 'normal', format: 'float32x3' }],
	copyFloats: () => KIT_FLOATS,
	view: kitView,
	cascade: (flags) => (flags.includes('casts') ? kitCascade() : undefined)
}

/**
 * How every copy of a shape is drawn
 *
 * @beta
 */
export interface KitLook {
	/** Its colour as it is, no light and no shadow on it (Babylon's `disableLighting` with an emissive colour) */
	unlit?: boolean
	/** Drawn over what is behind it, by each copy's `alpha` (a material with an `alpha` under 1) */
	seenThrough?: boolean
	/** Both of its sides drawn (`backFaceCulling` off): a flat shape seen from either side */
	bothSides?: boolean
	/**
	 * Drawn whatever is before it (a mark for the player, not a thing of the world: a rise in the ground does not hide
	 * it; Babylon's `depthFunction` ALWAYS). Where `seenThrough` only
	 */
	overAll?: boolean
	/** Whether its copies throw the sun's shadow (false; never where `unlit` or `seenThrough`) */
	casts?: boolean
	/** How many copies it holds from the start (16): made again twice as long where that fills */
	capacity?: number
}

/**
 * Where a copy stands, as a Babylon node was placed: a place, turns in radians (yaw about y, pitch about x, roll about z), a size
 *
 * @beta
 */
export interface KitPlace {
	/** Across the world */
	x: number
	/** Up */
	y: number
	/** Along the world */
	z: number
	/** Turned about y, in radians (0) */
	yaw?: number
	/** Turned about x, in radians (0) */
	pitch?: number
	/** Turned about z, in radians (0) */
	roll?: number
	/** One size, or across, up and deep */
	scale?: number | readonly [number, number, number]
}

/**
 * How a copy is painted: its colour, how much of it shows where its shape is seen through, what it glows with
 *
 * @beta
 */
export interface KitPaint {
	/** Its colour (white where never given): left as it was where left out */
	colour?: KitRgb
	/** 1 where left out */
	alpha?: number
	/** Added whatever the light (`emissiveColor` of a lit material) */
	glow?: KitRgb
}

/**
 * One copy of a shape, a slot of its set's batch: put somewhere, painted, taken away
 *
 * @beta
 */
export interface KitCopy {
	/** Puts it at `place`, as a Babylon node was placed */
	set(place: KitPlace): void
	/** Paints it: what `paint` leaves out stays as it was */
	paint(paint: KitPaint): void
	/** Takes it out of its set: what is asked of it after does nothing */
	remove(): void
}

/**
 * Every copy of one shape drawn one way: one batch
 *
 * @beta
 */
export interface KitShapeSet {
	/** A copy of the shape at `place` (the origin where left out), painted `paint` (white) */
	add(place?: KitPlace, paint?: KitPaint): KitCopy
	/** How many copies it holds now */
	readonly count: number
	/** Takes away its batch, and its geometry where the shape was its own (`once`) */
	dispose(): void
}

/**
 * What a game's own renderers draw with on this renderer: shapes at their own sizes, each in a colour of its copy's
 * (`LiteRenderKit.draw`)
 *
 * @beta
 */
export interface KitDraw {
	/** Every copy of one shape drawn one way: made the first time `key` is asked with this look, kept until the kit goes */
	shape(key: string, make: () => KitShape, look?: KitLook): KitShapeSet
	/** A shape of its own, drawn once: its geometry goes with it (`dispose`) */
	once(shape: KitShape, look?: KitLook): KitShapeSet
	/** Once a frame: the renderer told what changed */
	flush(): void
	/** What it holds now: for a test, and for the debug tools */
	readonly stats: { readonly sets: number; readonly copies: number }
	/** Takes away every set it made and their geometries */
	dispose(): void
}

/** What of the renderer the kit draws with: all a test needs to stand in for */
export type KitRenderer = Pick<Renderer, 'geometry' | 'kindMaterial' | 'batch'> & Partial<Pick<Renderer, 'prepare'>>

const WHITE: KitRgb = [1, 1, 1]
const flagsOf = (look: KitLook): string =>
	[
		look.unlit && 'unlit',
		look.bothSides && !look.unlit && 'both',
		look.casts && !look.unlit && !look.seenThrough && 'casts',
		look.overAll && look.seenThrough && 'over'
	]
		.filter(Boolean)
		.join(' ')
const lookKey = (look: KitLook): string => `${flagsOf(look)}|${look.seenThrough ? 'through' : 'solid'}|${look.bothSides ? 'both' : 'front'}`

/**
 * A kit of shapes on a renderer: what `LiteRenderKit.draw` is
 *
 * @beta
 */
export function createKitDraw(renderer: KitRenderer): KitDraw {
	const owned = new Set<Geometry>()
	const sets = new Set<Copies>()
	const materialOf = (look: KitLook) =>
		renderer.kindMaterial(KIT_SHAPES, {
			flags: flagsOf(look),
			bindings: [],
			resources: {},
			backFaceCulling: !look.bothSides,
			...(look.seenThrough && { blend: true, order: KIT_ORDER })
		})
	// the pipelines of every look a shape may be drawn with made ahead, off the frame (`Renderer.prepare`; the alike are
	// one): the first ring or mark of a look a game lays mid-game does not wait for its pipeline, which a frame that
	// draws it first has the GPU process make on its own thread, the frame waiting
	for (let bits = 0; bits < 32; bits++)
		void renderer.prepare?.(materialOf({ unlit: !!(bits & 1), seenThrough: !!(bits & 2), bothSides: !!(bits & 4), overAll: !!(bits & 8), casts: !!(bits & 16) }))
	const setOf = (geometry: Geometry, given: KitLook, flat: boolean, own: boolean, forget?: () => void): { copies: Copies; set: KitShapeSet } => {
		// (a flat shape is drawn from both of its sides: `KitShape.flat`)
		const look = flat && !given.bothSides ? { ...given, bothSides: true } : given
		const material = materialOf(look)
		const copies = new Copies(renderer as Renderer, geometry, material, look.capacity ?? 16, {
			castsShadows: !!look.casts && !look.unlit && !look.seenThrough,
			moving: true,
			velocity: false
		})
		sets.add(copies)
		const set: KitShapeSet = {
			get count() {
				return copies.count
			},
			add(place, paint) {
				const handle = copies.add()
				let gone = false
				const painted = { colour: WHITE as KitRgb, alpha: 1, glow: undefined as KitRgb | undefined }
				const copy: KitCopy = {
					set(at) {
						if (gone) return
						const scale = at.scale ?? 1
						const [sx, sy, sz] = typeof scale === 'number' ? [scale, scale, scale] : scale
						composeInto(copies.matrices, copies.place(handle) * 16, at.x, at.y, at.z, at.yaw ?? 0, at.pitch ?? 0, at.roll ?? 0, sx, sy, sz)
						copies.touched()
					},
					paint(next) {
						if (gone) return
						if (next.colour) painted.colour = next.colour
						if (next.alpha !== undefined) painted.alpha = next.alpha
						if (next.glow) painted.glow = next.glow
						const at = copies.place(handle) * copies.floats
						const { extra } = copies
						extra[at] = painted.colour[0]
						extra[at + 1] = painted.colour[1]
						extra[at + 2] = painted.colour[2]
						extra[at + 3] = painted.alpha
						extra[at + 4] = painted.glow?.[0] ?? 0
						extra[at + 5] = painted.glow?.[1] ?? 0
						extra[at + 6] = painted.glow?.[2] ?? 0
						extra[at + 7] = 0
						copies.carriedChanged()
					},
					remove() {
						if (gone) return
						gone = true
						copies.remove(handle)
					}
				}
				copy.set(place ?? { x: 0, y: 0, z: 0 })
				copy.paint(paint ?? {})
				return copy
			},
			dispose() {
				if (!sets.delete(copies)) return
				copies.dispose()
				if (own && owned.delete(geometry)) geometry.dispose()
				forget?.()
			}
		}
		return { copies, set }
	}
	const geometryOf = (shape: KitShape): Geometry => renderer.geometry({ positions: shape.positions, normals: shape.normals, indices: shape.indices })
	const shared = new Map<string, { geometry: Geometry; flat: boolean }>()
	const made = new Map<string, KitShapeSet>()
	return {
		shape(key, make, look = {}) {
			const name = `${key}|${lookKey(look)}`
			let set = made.get(name)
			if (!set) {
				let kept = shared.get(key)
				if (!kept) {
					const shape = make()
					shared.set(key, (kept = { geometry: geometryOf(shape), flat: !!shape.flat }))
				}
				made.set(name, (set = setOf(kept.geometry, look, kept.flat, false, () => made.delete(name)).set))
			}
			return set
		},
		once(shape, look = {}) {
			const geometry = geometryOf(shape)
			owned.add(geometry)
			return setOf(geometry, look, !!shape.flat, true).set
		},
		flush() {
			for (const copies of sets) copies.flush()
		},
		get stats() {
			let copies = 0
			for (const each of sets) copies += each.count
			return { sets: sets.size, copies }
		},
		dispose() {
			for (const copies of sets) copies.dispose()
			sets.clear()
			made.clear()
			for (const { geometry } of shared.values()) geometry.dispose()
			for (const geometry of owned) geometry.dispose()
			shared.clear()
			owned.clear()
		}
	}
}
