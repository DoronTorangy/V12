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
 *
 * **A picture** (`KitLook.picture`, made by `picture(source)` from a canvas, a bitmap or pixels): the shape drawn with
 * it by its points' places on it (`KitShape.uvs`), each copy's colour multiplying it and its glow added; where it is
 * not seen through, what of the picture is clearer than half is left out (its corners cut round). A sign, a card, a
 * button's face. A picture is a look of its own: its copies are a set of their own.
 *
 * **Picking** (`KitCopy.on`): a copy given what to do as the pointer comes over it, leaves it, presses it, lets go of
 * it and clicks it is found by a ray (`pick`): the box its shape was made in, placed as the copy is, the nearest along
 * the ray of those it goes into. What hears the pointer and asks is the client's (`KitPointer`): before the game's own
 * hands, so that a press on a copy is the copy's and selects nothing, orders nothing.
 */
import { FRAME, type Geometry, type MaterialKind, type Picture, type Renderer, samplerBinding, textureBinding } from '@v12-engine/render'
import { rayHitsBox, type PickRay } from '#client/client/pickBox'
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

/** A vertex and its copy, as the kind reads them: with its place on the picture where it has one */
const inOf = (pictured: boolean): string => /* wgsl */ `
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	${pictured ? '@location(2) uv: vec2f,' : ''}
	@location(${pictured ? 3 : 2}) world0: vec4f,
	@location(${pictured ? 4 : 3}) world1: vec4f,
	@location(${pictured ? 5 : 4}) world2: vec4f,
	@location(${pictured ? 6 : 5}) world3: vec4f,
	// its colour, and how much of it shows
	@location(${pictured ? 7 : 6}) colour: vec4f,
	// what it glows with whatever the light
	@location(${pictured ? 8 : 7}) glow: vec4f,
}
`

const kitView = (flags: string, pictured = false): string => {
	const unlit = flags.includes('unlit')
	const both = flags.includes('both')
	const over = flags.includes('over')
	const cut = pictured && !flags.includes('through')
	return /* wgsl */ `
${FRAME}
${inOf(pictured)}
${pictured ? '@group(1) @binding(0) var picture: texture_2d<f32>;\n@group(1) @binding(1) var pictureSampler: sampler;' : ''}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) depth: f32,
	@location(3) @interpolate(flat) colour: vec4f,
	@location(4) @interpolate(flat) glow: vec3f,
	${pictured ? '@location(5) uv: vec2f,' : ''}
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
	${pictured ? "// (a picture is kept on the card bottom row first, as Babylon kept one: a shape's places on it are from its top)\n\tout.uv = vec2f(in.uv.x, 1.0 - in.uv.y);" : ''}
	return out;
}
${over ? 'struct Drawn { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }' : ''}
@fragment fn fragmentMain(in: Out) -> ${over ? 'Drawn' : '@location(0) vec4f'} {
	${
		pictured
			? `let texel = textureSample(picture, pictureSampler, in.uv);
	${cut ? 'if (texel.a < 0.5) { discard; }' : ''}
	let base = vec4f(in.colour.rgb * texel.rgb, in.colour.a * ${cut ? '1.0' : 'texel.a'});`
			: 'let base = in.colour;'
	}
	${
		unlit
			? `let share = worldHazeShare(distance(in.world, frame.eye.xyz));
	let colour = worldMist(worldSpace(worldHaze(clamp(base.rgb + in.glow, vec3f(0.0), vec3f(1.0)), share)), in.world);`
			: `var normal = normalize(in.normal);
	${both ? '// (lit on the side that is seen, whichever way the face is wound)\n\tif (dot(normal, frame.eye.xyz - in.world) < 0.0) { normal = -normal; }' : ''}
	let hemi = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(normal, frame.skyWay.xyz) * 0.5 + 0.5);
	var sun = max(dot(normal, -frame.sunWay.xyz), 0.0);
	if (sun > 0.0) { sun *= sunlit(in.world, in.depth); }
	let lit = clamp((hemi + frame.sunColour.rgb * sun) * base.rgb + in.glow, vec3f(0.0), vec3f(1.0)) + lamps(in.world, normal) * base.rgb;
	let colour = worldOver(lit, in.world);`
	}
	${over ? '// (the nearest depth there is: nothing of the world hides it)\n\treturn Drawn(vec4f(colour, base.a), 0.0);' : 'return vec4f(colour, base.a);'}
}
`
}

const kitCascade = (pictured = false): string => /* wgsl */ `
struct Cascade { viewProjection: mat4x4f }
@group(0) @binding(0) var<uniform> cascade: Cascade;
${inOf(pictured)}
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
 * A shape of a game's own renderer with a picture on it (`KitLook.picture`): as `KIT_SHAPES`, its copy's colour
 * multiplying the picture. Streams: `normal`, `uv`. Flags as `KIT_SHAPES`'s, and `through` where it is seen through
 * (the picture's alpha then how much of it shows; else what is clearer than half is left out)
 */
export const KIT_PICTURED: MaterialKind = {
	name: 'kit pictured',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'uv', format: 'float32x2' }
	],
	copyFloats: () => KIT_FLOATS,
	view: (flags) => kitView(flags, true),
	cascade: (flags) => (flags.includes('casts') ? kitCascade(true) : undefined)
}

const PICTURE_BINDINGS = [textureBinding('picture', 0), samplerBinding('pictureSampler', 1)]

/**
 * A picture the kit draws on shapes (`KitDraw.picture`, `KitLook.picture`): on the card from the moment it is given
 *
 * @beta
 */
export interface KitPicture {
	/** Its width in pixels, as it was given */
	readonly width: number
	/** Its height in pixels */
	readonly height: number
	/** Frees it on the card, and takes away the sets drawn with it (their copies draw nothing after). Safe twice */
	dispose(): void
}

/**
 * What a picture can be made of: a canvas drawn on (on the page or off it), a bitmap, pixels
 *
 * @beta
 */
export type KitPictureSource = ImageBitmap | ImageData | HTMLCanvasElement | OffscreenCanvas

/** A copy of a set taken away: nothing it is told does anything */
const GONE_COPY: KitCopy = { set() {}, paint() {}, remove() {}, on: () => () => {} }

/** A picture as the kit holds it: the renderer's, and the number that tells its looks apart */
interface HeldPicture extends KitPicture {
	readonly picture: Picture
	readonly id: number
}

/**
 * How every copy of a shape is drawn
 *
 * @beta
 */
export interface KitLook {
	/**
	 * A picture on it (`KitDraw.picture`), by its points' places on it (`KitShape.uvs`): each copy's colour multiplies
	 * it. Where it is not seen through, what of it is clearer than half is left out; seen through, its alpha is how
	 * much shows. Its copies are a set of their own
	 */
	picture?: KitPicture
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
	/**
	 * Makes it something the pointer finds (`KitDraw.pick`): told as the pointer comes over it, leaves it, presses it,
	 * lets go and clicks it. A press on it is its own: the game's hands under it are not told. Given again, the new
	 * handlers take the place of the old; what it gives back makes it unpickable again. One painted clear (`alpha` 0)
	 * is not found
	 */
	on(handlers: KitPointerHandlers): () => void
}

/**
 * Where the pointer met a copy (`KitCopy.on`, `KitDraw.pick`)
 *
 * @beta
 */
export interface KitHit {
	/** The copy met */
	copy: KitCopy
	/** How far along the ray, in world units */
	distance: number
	/** Where, in the world */
	point: { x: number; y: number; z: number }
	/** Where, in the copy's own shape before it was placed: on a panel, `x` across its face and `y` up it */
	local: { x: number; y: number; z: number }
}

/**
 * What a copy does as the pointer comes and goes over it (`KitCopy.on`). Each is told the hit and the pointer's event
 *
 * @beta
 */
export interface KitPointerHandlers {
	/** The pointer came over it */
	enter?(hit: KitHit, event: PointerEvent): void
	/** The pointer moved on it */
	move?(hit: KitHit, event: PointerEvent): void
	/** The pointer left it (or it was made unpickable, or taken away) */
	leave?(event: PointerEvent | undefined): void
	/** A button was pressed on it */
	down?(hit: KitHit, event: PointerEvent): void
	/** The button pressed on it was let go: `over` whether still on it (a click follows), else elsewhere or cancelled */
	up?(over: boolean, event: PointerEvent | undefined): void
	/** A press on it let go on it */
	click?(hit: KitHit, event: PointerEvent): void
	/** The cursor while over it, as CSS says one (`pointer`); left as it is when left out */
	cursor?: string
	/** Which buttons it takes: the main one alone (`[0]`) when left out */
	buttons?: readonly number[]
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
	/**
	 * Moves the points of a shape made with `once`, as often as every frame: a cloth, a rope. As many points as it was made
	 * with, three numbers each, and the way each faces; its triangles and its places on a picture stay. The shape's box
	 * goes with them, for what is seen and what the pointer finds. A shape kept by its key (`shape`) is not moved
	 */
	reshape(positions: Float32Array, normals: Float32Array): void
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
	/**
	 * A picture to draw shapes with (`KitLook.picture`): a canvas as it is drawn now (drawn on after, it is not again),
	 * a bitmap, pixels. On the card once the promise is kept; it goes with the kit, or by its `dispose`
	 */
	picture(source: KitPictureSource): Promise<KitPicture>
	/** The pickable copy a ray first goes into (`KitCopy.on`): the box of its shape, placed as it is */
	pick(ray: PickRay): (KitHit & { handlers: KitPointerHandlers }) | undefined
	/** How many copies are pickable now: none, and a pointer need ask nothing */
	readonly pickable: number
	/** Once a frame: the renderer told what changed */
	flush(): void
	/** What it holds now: for a test, and for the debug tools */
	readonly stats: { readonly sets: number; readonly copies: number }
	/** Takes away every set it made and their geometries */
	dispose(): void
}

/** What of the renderer the kit draws with: all a test needs to stand in for */
export type KitRenderer = Pick<Renderer, 'geometry' | 'kindMaterial' | 'batch'> & Partial<Pick<Renderer, 'prepare' | 'picture'>>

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
const lookKey = (look: KitLook): string =>
	`${flagsOf(look)}|${look.seenThrough ? 'through' : 'solid'}|${look.bothSides ? 'both' : 'front'}${look.picture ? `|picture ${(look.picture as HeldPicture).id}` : ''}`

/** A copy the pointer finds: where its batch keeps its matrix, the box of its shape, what it does */
interface Pickable {
	copy: KitCopy
	matrix: () => { array: Float32Array; at: number } | undefined
	box: { min: [number, number, number]; max: [number, number, number] }
	shown: () => boolean
	handlers: KitPointerHandlers
}

/** The box a shape's points are in */
function boxOf(shape: Pick<KitShape, 'positions'>): Pickable['box'] {
	const min: [number, number, number] = [Infinity, Infinity, Infinity]
	const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
	const { positions } = shape
	for (let i = 0; i < positions.length; i += 3)
		for (let k = 0; k < 3; k++) {
			min[k] = Math.min(min[k], positions[i + k])
			max[k] = Math.max(max[k], positions[i + k])
		}
	// (a flat shape a hair thick, so that a ray along its face can meet it)
	for (let k = 0; k < 3; k++) if (max[k] - min[k] < 1e-3) [min[k], max[k]] = [min[k] - 5e-4, max[k] + 5e-4]
	return { min, max }
}

const LOCAL = new Float64Array(16)

/**
 * Inverts an affine matrix of a batch's (column after column, sixteen floats from `at`) into `LOCAL`: false where
 * it has no inverse (a copy scaled to nothing)
 */
function invertAffine(m: Float32Array, at: number): boolean {
	const [a, b, c] = [m[at], m[at + 1], m[at + 2]]
	const [d, e, f] = [m[at + 4], m[at + 5], m[at + 6]]
	const [g, h, i] = [m[at + 8], m[at + 9], m[at + 10]]
	const [tx, ty, tz] = [m[at + 12], m[at + 13], m[at + 14]]
	const A = e * i - f * h
	const B = f * g - d * i
	const C = d * h - e * g
	const det = a * A + b * B + c * C
	if (Math.abs(det) < 1e-12) return false
	const r = 1 / det
	// the 3×3's inverse, column after column
	LOCAL[0] = A * r
	LOCAL[1] = (c * h - b * i) * r
	LOCAL[2] = (b * f - c * e) * r
	LOCAL[4] = B * r
	LOCAL[5] = (a * i - c * g) * r
	LOCAL[6] = (c * d - a * f) * r
	LOCAL[8] = C * r
	LOCAL[9] = (b * g - a * h) * r
	LOCAL[10] = (a * e - b * d) * r
	LOCAL[12] = -(LOCAL[0] * tx + LOCAL[4] * ty + LOCAL[8] * tz)
	LOCAL[13] = -(LOCAL[1] * tx + LOCAL[5] * ty + LOCAL[9] * tz)
	LOCAL[14] = -(LOCAL[2] * tx + LOCAL[6] * ty + LOCAL[10] * tz)
	return true
}

/**
 * A kit of shapes on a renderer: what `LiteRenderKit.draw` is
 *
 * @beta
 */
export function createKitDraw(renderer: KitRenderer): KitDraw {
	const owned = new Set<Geometry>()
	const sets = new Set<Copies>()
	const pictures = new Set<HeldPicture>()
	/** The sets drawn with each picture, taken away with it */
	const users = new Map<HeldPicture, Set<KitShapeSet>>()
	/** Taken away itself: a picture still being made is freed as it comes */
	let disposed = false
	const pickables = new Set<Pickable>()
	let pictureIds = 0
	const materialOf = (look: KitLook) => {
		const held = look.picture as HeldPicture | undefined
		return renderer.kindMaterial(held ? KIT_PICTURED : KIT_SHAPES, {
			flags: `${flagsOf(look)}${held && look.seenThrough ? ' through' : ''}`.trim(),
			bindings: held ? PICTURE_BINDINGS : [],
			resources: held ? { picture: held.picture.resource, pictureSampler: held.picture.sampler } : {},
			backFaceCulling: !look.bothSides,
			...(look.seenThrough && { blend: true, order: KIT_ORDER })
		})
	}
	// the pipelines of every look a shape may be drawn with made ahead, off the frame (`Renderer.prepare`; the alike are
	// one): the first ring or mark of a look a game lays mid-game does not wait for its pipeline, which a frame that
	// draws it first has the GPU process make on its own thread, the frame waiting
	for (let bits = 0; bits < 32; bits++)
		void renderer.prepare?.(
			materialOf({ unlit: !!(bits & 1), seenThrough: !!(bits & 2), bothSides: !!(bits & 4), overAll: !!(bits & 8), casts: !!(bits & 16) })
		)
	const setOf = (
		geometry: Geometry,
		given: KitLook,
		flat: boolean,
		own: boolean,
		box: Pickable['box'],
		forget?: () => void
	): { copies: Copies; set: KitShapeSet } => {
		// (a flat shape is drawn from both of its sides: `KitShape.flat`)
		const look = flat && !given.bothSides ? { ...given, bothSides: true } : given
		const material = materialOf(look)
		const copies = new Copies(renderer as Renderer, geometry, material, look.capacity ?? 16, {
			castsShadows: !!look.casts && !look.unlit && !look.seenThrough,
			moving: true,
			velocity: false
		})
		sets.add(copies)
		const held = look.picture as HeldPicture | undefined
		/** Taken away: its copies are as gone, and are told nothing more */
		let setGone = false
		const set: KitShapeSet = {
			get count() {
				return setGone ? 0 : copies.count
			},
			add(place, paint) {
				// (one taken away, or gone with its picture, adds copies that draw nothing)
				if (setGone) return GONE_COPY
				const handle = copies.add()
				let gone = false
				let pickable: Pickable | undefined
				// (the pointer that was over it tells it it left, once, as its next frame finds it gone: `KitPointer`)
				const unpick = () => {
					if (!pickable) return
					pickables.delete(pickable)
					pickable = undefined
				}
				const painted = { colour: WHITE as KitRgb, alpha: 1, glow: undefined as KitRgb | undefined }
				const copy: KitCopy = {
					set(at) {
						if (gone || setGone) return
						const scale = at.scale ?? 1
						const [sx, sy, sz] = typeof scale === 'number' ? [scale, scale, scale] : scale
						composeInto(copies.matrices, copies.place(handle) * 16, at.x, at.y, at.z, at.yaw ?? 0, at.pitch ?? 0, at.roll ?? 0, sx, sy, sz)
						copies.touched()
					},
					paint(next) {
						if (gone || setGone) return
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
						unpick()
						gone = true
						if (!setGone) copies.remove(handle)
					},
					on(handlers) {
						if (gone || setGone) return () => {}
						if (pickable) pickables.delete(pickable)
						const made: Pickable = (pickable = {
							copy,
							matrix: () => (gone ? undefined : { array: copies.matrices, at: copies.place(handle) * 16 }),
							box,
							shown: () => painted.alpha > 0,
							handlers
						})
						pickables.add(made)
						return () => {
							if (pickable === made) unpick()
						}
					}
				}
				copy.set(place ?? { x: 0, y: 0, z: 0 })
				copy.paint(paint ?? {})
				return copy
			},
			reshape(positions, normals) {
				if (setGone) return
				if (!own) throw new Error('KitShapeSet.reshape: a shape kept by its key is drawn by others too; make it with `once`')
				geometry.writePositions(positions)
				geometry.writeStream('normal', normals)
				// (the pointer's box is this set's own: written in place, for the copies that hold it)
				const { min, max } = boxOf({ positions })
				for (let k = 0; k < 3; k++) [box.min[k], box.max[k]] = [min[k], max[k]]
				const centre = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] as const
				geometry.bounds(centre, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2, [...min, ...max])
				// (its shadow has moved with it, though no copy has)
				copies.touched()
			},
			dispose() {
				if (!sets.delete(copies)) return
				setGone = true
				if (held) users.get(held)?.delete(set)
				copies.dispose()
				if (own && owned.delete(geometry)) geometry.dispose()
				for (const each of [...pickables]) if (each.box === box && each.matrix()?.array === copies.matrices) pickables.delete(each)
				forget?.()
			}
		}
		// what is drawn with a picture goes with it: a set left on a freed picture would have the GPU drop the whole frame
		if (held) {
			let of = users.get(held)
			if (!of) users.set(held, (of = new Set()))
			of.add(set)
		}
		return { copies, set }
	}
	const geometryOf = (shape: KitShape): Geometry =>
		renderer.geometry({ positions: shape.positions, normals: shape.normals, indices: shape.indices, ...(shape.uvs && { uvs: shape.uvs }) })
	const shared = new Map<string, { geometry: Geometry; flat: boolean; box: Pickable['box'] }>()
	const made = new Map<string, KitShapeSet>()
	return {
		shape(key, make, look = {}) {
			const name = `${key}|${lookKey(look)}`
			let set = made.get(name)
			if (!set) {
				let kept = shared.get(key)
				if (!kept) {
					const shape = make()
					shared.set(key, (kept = { geometry: geometryOf(shape), flat: !!shape.flat, box: boxOf(shape) }))
				}
				made.set(name, (set = setOf(kept.geometry, look, kept.flat, false, kept.box, () => made.delete(name)).set))
			}
			return set
		},
		once(shape, look = {}) {
			const geometry = geometryOf(shape)
			owned.add(geometry)
			return setOf(geometry, look, !!shape.flat, true, boxOf(shape)).set
		},
		async picture(source) {
			if (!renderer.picture) throw new Error('kit.draw.picture: this renderer makes no pictures')
			const whole = source instanceof ImageData || (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap)
			const canvas = [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas].some((kind) => kind && source instanceof kind)
			const sampling = { wrapU: 'clamp', wrapV: 'clamp' } as const
			const { picture: put } = renderer
			const read = async () => {
				const bitmap = await createImageBitmap(source, { premultiplyAlpha: 'none' })
				return put(bitmap, sampling).finally(() => bitmap.close?.())
			}
			// (a canvas goes to the card as it is, so that one painted there is never read back to the page: but for one
			// nothing was ever painted on, which the card does not take)
			const picture = whole ? await put(source, sampling) : canvas ? await put(source as HTMLCanvasElement, sampling).catch(read) : await read()
			if (disposed) {
				picture.dispose()
				throw new Error('kit.draw.picture: the kit was taken away while the picture was made')
			}
			let gone = false
			const held: HeldPicture = {
				picture,
				id: ++pictureIds,
				width: source.width,
				height: source.height,
				dispose() {
					if (gone) return
					gone = true
					pictures.delete(held)
					// what is drawn with it first: no batch is left bound to a freed texture
					for (const set of [...(users.get(held) ?? [])]) set.dispose()
					users.delete(held)
					picture.dispose()
				}
			}
			pictures.add(held)
			return held
		},
		pick(ray) {
			const { origin: o, direction: d } = ray
			let best: (KitHit & { handlers: KitPointerHandlers }) | undefined
			for (const each of pickables) {
				const placed = each.matrix()
				if (!placed || !each.shown() || !invertAffine(placed.array, placed.at)) continue
				const L = LOCAL
				// the ray in the copy's own space: its length kept as the world's, so that a distance along it is one
				const ox = L[0] * o.x + L[4] * o.y + L[8] * o.z + L[12]
				const oy = L[1] * o.x + L[5] * o.y + L[9] * o.z + L[13]
				const oz = L[2] * o.x + L[6] * o.y + L[10] * o.z + L[14]
				const dx = L[0] * d.x + L[4] * d.y + L[8] * d.z
				const dy = L[1] * d.x + L[5] * d.y + L[9] * d.z
				const dz = L[2] * d.x + L[6] * d.y + L[10] * d.z
				const { min, max } = each.box
				const distance = rayHitsBox(ox, oy, oz, dx, dy, dz, min[0], min[1], min[2], max[0], max[1], max[2])
				if (distance === undefined || (best && distance >= best.distance)) continue
				best = {
					copy: each.copy,
					handlers: each.handlers,
					distance,
					point: { x: o.x + d.x * distance, y: o.y + d.y * distance, z: o.z + d.z * distance },
					local: { x: ox + dx * distance, y: oy + dy * distance, z: oz + dz * distance }
				}
			}
			return best
		},
		get pickable() {
			return pickables.size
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
			disposed = true
			for (const copies of sets) copies.dispose()
			sets.clear()
			made.clear()
			pickables.clear()
			for (const picture of [...pictures]) picture.dispose()
			for (const { geometry } of shared.values()) geometry.dispose()
			for (const geometry of owned) geometry.dispose()
			shared.clear()
			owned.clear()
		}
	}
}
