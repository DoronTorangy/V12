/**
 * A renderer for tests: the `Renderer` with no card (`@v12-engine/render/testing`).
 *
 * What a view hands it is kept as plain data a test reads (`recorded`): every geometry, material, batch, data
 * texture, block of uniforms, picture, stream and side view it was asked for, what was written to each and whether
 * it was let go of; the lamps, the outlines' styles, the glow and the passes' settings are the objects the real one
 * has. Nothing is drawn: `frame()` is the renderer's frame without the card, run when the test says: the callbacks of
 * `onFrame` in their order (what one throws to who hears `onError`, as the real one does), then the main view's pass
 * culled by the renderer's own culling (`culling.ts`: a copy by its sphere as `touch` last worked it out, a batch in
 * parts by its runs, one kept whole by its box), what each batch keeps of it recorded (`TestBatch.seen`), the view's
 * matrices, planes and aspect written where the renderer writes them, and the frame's stats. The kinds' WGSL is asked
 * for where the real one would make a pipeline (a batch made, `prepare`): `recorded.shaders`, in the order first asked.
 *
 * The sun's cascades of the main view are culled as the real one culls them (`cascadeCull`: each cascade's box round
 * its slice of the view, what casts into the view where the cascade is read, the small things' casting distance):
 * what each keeps of a batch is `TestBatch.cast`, and the frame's stats count them. Whether each drew its still layer
 * again, and whether it drew at all, is decided as the real one decides it (`cascadesNow`); and whether the glow's
 * layer runs (`layersNow`).
 *
 * What it does not do: draw, read pixels back (`read`, `capture` and `screenshot` give zeros of the size asked), cull
 * a side view's own map of shadows, run the layers' passes or the screen's stages, bin the lamps.
 */
import { CASCADES, type MaterialKind, restoreSource, STANDARD } from './shaders'
import {
	addPlane,
	boxOut,
	callsSunlit,
	type CascadeEye,
	cascadeCull,
	type Cull,
	copyCast,
	copyOut,
	createCull,
	createReadView,
	nearestOfCopies,
	nearestRead,
	partRuns,
	setReadView,
	type Sweep,
	wholeCast
} from './culling'
import { boxOf, copySpheres, cross, lookTo, multiply, normalized, orthographic, perspective, rolledUp, sidePlanes, sphereOf } from './math'
import type {
	Batch,
	BatchOptions,
	CameraState,
	FrameStats,
	Geometry,
	GeometryData,
	KindMaterialOptions,
	Material,
	MaterialOptions,
	Picture,
	Renderer,
	SkyState,
	StreamData,
	SunState,
	Uniforms,
	WorldState
} from './renderer'
import { type PictureSampling, samplingKey } from './sampling'
import type { DataRegion, DataTexture, DataTextureOptions } from './textures'
import type { Stream, StreamOptions } from './streams'
import type { Capture, SideView, ViewOptions } from './views'
import type { Lamp, LampOptions, Lamps } from './lamps'
import { type GlowSettings, OUTLINE_STYLES, type Outline, type OutlineLook } from './layers'
import { PLAIN_PICTURE, type PictureSettings } from './picture'
import { addPostPass, GAME_PASS_SLOTS, type PostPassOptions, type PostPlace } from './post/gamePasses'
import {
	blend,
	bloomBlur,
	bloomExtract,
	blurKernel,
	DOF_COC,
	DOF_MERGE,
	dofBlur,
	FILM,
	finish,
	FXAA,
	OCCLUSION,
	occlusionBlur,
	passSource,
	SHARPEN,
	SHOW,
	type Slot
} from './post/shaders'
import { glowDepth } from './layerShaders'
import { LINES_WGSL } from './debugDraws'

/** What a test of the client looks at by itself: a geometry let go of with no draw bound again */
export { freeVertices } from './copies'
export { type Beside, createShelves, joined, type Shelves, type Stretch } from './shelves'

/**
 * How a renderer for tests is made: the real one's options, the canvas's size, and a stand-in for the card
 *
 * @beta
 */
export interface TestRendererOptions {
	/** The canvas's size in pixels (1280 by 720) */
	width?: number
	/** The canvas's height in pixels (720) */
	height?: number
	/** The map's size in cells, as the real one's option (1 by 1) */
	map?: { width: number; depth: number }
	/** A cascade's side in texels (2048) */
	shadowMapSize?: number
	/** How many cascades the sun's shadows are in, 2 or 3 (3) */
	cascades?: number
	/** What the picture is cleared to, each part 0 to 1 (black) */
	clearColour?: readonly [number, number, number]
	/** Whether copies out of the view are left out (true), as the real one's option */
	cull?: boolean
	/**
	 * Whether a cascade keeps the depth of what stands still apart and draws it again only when that changed (the real
	 * one's option, `true`): `cascadesNow` says what each cascade drew
	 */
	shadowCache?: boolean
	/**
	 * A stand-in for the card, for code that reads what it is (its adapter) or waits on its loss (`device.lost`): a
	 * device that never says lost, of no adapter, with `true`; the caller's own object as it is. None: `card` throws
	 */
	card?: true | { readonly device: object }
}

/**
 * A geometry as it was given, and what was written into it since
 *
 * @beta
 */
export interface TestGeometry extends Geometry {
	/** What it was made of, as it was given */
	readonly data: GeometryData
	/** Each write after it was made, in order: what, from where, how many values */
	readonly writes: { what: 'positions' | 'indices' | string; first: number; length: number }[]
	/** Whether it was let go of */
	disposed: boolean
}

/**
 * A material as it was asked for: a standard one keeps its options
 *
 * @beta
 */
export interface TestMaterial extends Material {
	/** The options of a standard material (`renderer.material`) */
	readonly standard?: MaterialOptions & { tinted?: boolean }
	/** The resources a kind's material binds, by name */
	readonly resources: Record<string, unknown>
}

/**
 * A batch as the renderer keeps it, and what the last frame's view kept of it
 *
 * @beta
 */
export interface TestBatch extends Batch {
	/** Its place among every batch made: the order the view's pass draws them in, within their task */
	readonly made: number
	/** The options it was made with */
	readonly options: BatchOptions
	/** The floats its copies carry besides their matrices, where its kind reads any */
	readonly extra: Float32Array | undefined
	/** Each copy's sphere, as `touch` last worked them out (four floats: x, y, z, r) */
	readonly spheres: Float32Array
	/** The copies the view's pass keeps, by their place in the batch (`seenCount` of them) */
	readonly seen: Uint32Array
	/** How many copies the view's pass keeps */
	seenCount: number
	/** Of a batch in parts: the runs the view's pass draws, pairs of the first index and how many (`runCount` of them) */
	readonly runs?: Uint32Array
	/** How many runs the view's pass draws */
	runCount: number
	/** Triangles the view's pass draws of it */
	triangles: number
	/** How many cascades of the sun's shadows it is cast into (none: casts nothing) */
	readonly cascades: number
	/**
	 * What each cascade of the main view's kept of it in the last frame, by cascade (as many as it may be cast into): the copies by
	 * their place (`count` of them), a batch in parts its runs, the triangles drawn into it. A cascade not drawn (the
	 * quality's fewer, the sun's shadows off) keeps nothing
	 */
	readonly cast: TestCast[]
	/** Calls of each, since it was made */
	touched: number
	/** Calls of `touchExtra`, since it was made */
	extraTouched: number
	/** Calls of `animated`, since it was made */
	animations: number
	/** What `limit`, `range` and `glow` last said */
	most: number
	/** The first index `range` last said */
	rangeFirst: number
	/** How many indices `range` last said */
	rangeCount: number
	/** The colour `glow` last said, none where it said none or black */
	glowColour: readonly number[] | undefined
	/** The copies outlined, by their place: in what style, as part of which thing */
	readonly outlined: Map<number, { style: Outline; thing: number }>
	/** The materials it was drawn with, the first first (`use`) */
	readonly materials: Material[]
	/** Whether it was let go of */
	disposed: boolean
	/** The side view it is drawn in (`BatchOptions.view`), none for the main view's */
	readonly view: SideView | undefined
}

/**
 * What a cascade keeps of a batch
 *
 * @beta
 */
export interface TestCast {
	/** The copies it keeps, by their place in the batch (`count` of them) */
	readonly seen: Uint32Array
	/** How many copies it keeps */
	count: number
	/** Of a batch in parts: the runs it draws, pairs of the first index and how many (`runCount` of them) */
	readonly runs?: Uint32Array
	/** How many runs it draws */
	runCount: number
	/** Triangles drawn of the batch into it */
	triangles: number
}

/**
 * A data texture as it was asked for, and what was written into it since
 *
 * @beta
 */
export interface TestTexture extends DataTexture {
	/** The options it was made with */
	readonly options: DataTextureOptions
	/** Each write: its region and how many values */
	readonly writes: { region: DataRegion | undefined; length: number }[]
	/** The last values written into a region that began at its origin (the whole, mostly) */
	last: Uint8Array | Float32Array | undefined
	/** Calls of `mips`, since it was made */
	mipsMade: number
	/** Whether it was let go of */
	disposed: boolean
}

/**
 * A block of uniforms as it was asked for: how often it was written
 *
 * @beta
 */
export interface TestUniforms extends Uniforms {
	/** Calls of `write`, since it was made */
	writes: number
	/** Whether it was let go of */
	disposed: boolean
}

/**
 * A stream as it was asked for, and what was sent of it
 *
 * @beta
 */
export interface TestStream extends Stream {
	/** The options it was made with */
	readonly options: StreamOptions
	/** Its place among every batch and stream made: the order the view's pass draws them in at the same order */
	readonly made: number
	/** Each `send`, the count asked */
	readonly sends: number[]
	/** Whether it was let go of */
	disposed: boolean
}

/**
 * A side view as it was asked for, how often it was drawn and what it kept
 *
 * @beta
 */
export interface TestSideView extends SideView {
	/** The options it was made with */
	readonly options: ViewOptions
	/** How many times it was drawn (`render`, or with a frame where it is live) */
	renders: number
	/** Whether it was let go of */
	disposed: boolean
	/** What its pass kept of each batch it draws, by batch, the last time it was drawn */
	readonly seen: Map<TestBatch, number>
}

/**
 * What a kind's shader was asked for: its WGSL, and the pass
 *
 * @beta
 */
export interface TestShader {
	/** The kind of material */
	kind: MaterialKind
	/** The material's flags, the variant of its kind */
	flags: string
	/** Which pass: the view's, or a cascade of the sun's shadows */
	pass: 'view' | 'cascade'
	/** The WGSL the kind gave */
	source: string
}

/**
 * Everything the renderer was asked for, kept
 *
 * @beta
 */
export interface Recorded {
	/** Every geometry made, in order */
	readonly geometries: TestGeometry[]
	/** Every material made, standard and of a kind, in order */
	readonly materials: TestMaterial[]
	/** Every batch made, in order */
	readonly batches: TestBatch[]
	/** Every data texture made, in order */
	readonly textures: TestTexture[]
	/** Every block of uniforms made, in order */
	readonly uniforms: TestUniforms[]
	/** Every picture made of an image: what it was made of, and its size in pixels */
	// (its sampling's key, `samplingKey`, and whether it was freed)
	readonly pictures: { source: unknown; width: number; height: number; sampling?: string; disposed?: boolean }[]
	/** Every stream made, in order */
	readonly streams: TestStream[]
	/** Every side view made, in order */
	readonly views: TestSideView[]
	/** The shaders asked for, by `kind flags pass`, in the order first asked: what the real one makes pipelines of */
	readonly shaders: Map<string, TestShader>
	/** The callbacks of `onFrame` there are now */
	readonly callbacks: number
}

/**
 * A renderer that draws nothing and keeps what it is handed, its frames run when the test says (the file's comment)
 *
 * @beta
 */
export interface TestRenderer extends Renderer {
	/** Everything it was asked for, kept */
	readonly recorded: Recorded
	/** A frame, now: the callbacks of `onFrame` with `deltaMs`, then the view culled and its stats */
	frame(deltaMs?: number): void
	/** `count` frames of `deltaMs` each */
	frames(count: number, deltaMs?: number): void
	/** The canvas at another size (what `resize` then takes) */
	size(width: number, height: number): void
	/** The batches not let go of (those that pass `filter`) */
	live(filter?: (batch: TestBatch) => boolean): TestBatch[]
	/** Copies of the live batches: as many as their counts, or (`seen`) as the last frame's view kept */
	copies(filter?: (batch: TestBatch) => boolean, seen?: boolean): number
	/** What the main view's pass draws, in its order: the batches and streams with something to draw, the hiding first
	 * ('first' then 'last'), the blended after by their order and, at the same order, as they were made */
	drawOrder(): (TestBatch | TestStream)[]
	/** The passes after the view's: `resets` counts `reset`; `checkPass` says what is wrong with a game's pass's whole
	 * WGSL (nothing: right), as the card would, a promise after it is added */
	readonly post: Renderer['post'] & { resets: number; checkPass(code: string): string | undefined }
	/**
	 * What each cascade of the main view drew in the last frame, as the real one decides it: its still layer again
	 * (`still`: its box moved, or what stands still in it changed: a copy came, went or was touched, what it carries
	 * changed, its material, its range or its limit, or its vertices moved), and the cascade at all (`drawn`: the still
	 * layer put back and what moves over it, where that or anything moving in it changed). The first frames draw every
	 * cascade; one no pixel reads draws nothing, and its still layer again once one does. `stats.cascadesDrawn` and
	 * `stats.stillDrawn` count them
	 */
	readonly cascadesNow: readonly TestCascadeFrame[]
	/** Which layers the last frame ran, as the real one decides it: the glow's only while what glows enough is in view (`layers.ts`) */
	readonly layersNow: { glow: boolean }
	/** Whether the frame is timed (`timePasses`), and what its passes are taken to take, by name, for `stats().passTimes`
	 * while it is (the card's frame time `gpuMs` with them, and the processor's parts `cpu`, where set); none timed until
	 * a test says */
	readonly timing: { on: boolean; passes?: { name: string; ms: number }[]; gpuMs?: number; cpu?: { name: string; ms: number }[] }
}

/**
 * What a cascade drew in a frame (`TestRenderer.cascadesNow`)
 *
 * @beta
 */
export interface TestCascadeFrame {
	/** Its still layer drawn again */
	still: boolean
	/** The cascade drawn: its still layer put back and what moves over it */
	drawn: boolean
}

/** The least glow, times the intensity, that is drawn (`layers.ts` `GLOW_SEEN`, the client's) */
const GLOW_SEEN = 0.02

/** The geometry's own sphere, its copies' spheres, and the view's pass culled over them */
interface State {
	batch: TestBatch
	geometry: TestGeometry
	stride: number
	margin: number
	capacity: number
	dirty: boolean
	previous?: Float32Array
	/** Of each cascade, as the real one keeps them a pass: its copies touched, what they carry, drawn again whatever (a material, a range, a limit) */
	castDirty: boolean[]
	castExtra: boolean[]
	castRedraw: boolean[]
	/** Its vertices moved this frame (`animated`) */
	posed: boolean
}

/**
 * A renderer that draws nothing and keeps what it is handed (the file's comment)
 *
 * @beta
 */
export function createTestRenderer(options: TestRendererOptions = {}): TestRenderer {
	let width = options.width ?? 1280
	let height = options.height ?? 720
	let pending: [number, number] | undefined
	const culls = options.cull ?? true
	let cascadeCount = Math.min(CASCADES, Math.max(2, options.cascades ?? CASCADES))
	let mapSize = options.shadowMapSize ?? 2048
	let map = { width: Math.max(1, Math.floor(options.map?.width ?? 1)), depth: Math.max(1, Math.floor(options.map?.depth ?? 1)) }

	const camera: CameraState = { position: [0, 30, -30], target: [0, 0, 0], fov: 0.8, near: 1, far: 500 }
	const sun: SunState = { direction: [-0.5, -1, -0.4], colour: [1, 1, 1], shadowDistance: 120, lambda: 0.6, shadows: true }
	const sky: SkyState = { direction: [0, 1, 0], colour: [0.5, 0.5, 0.5], ground: [0.2, 0.2, 0.2] }
	const world: WorldState = { fogOfWar: false, shadowFade: 12 }
	let clearColour: readonly [number, number, number] = options.clearColour ?? [0, 0, 0]

	const timing: TestRenderer['timing'] = { on: false }
	const recorded = {
		geometries: [] as TestGeometry[],
		materials: [] as TestMaterial[],
		batches: [] as TestBatch[],
		textures: [] as TestTexture[],
		uniforms: [] as TestUniforms[],
		pictures: [] as Recorded['pictures'],
		streams: [] as TestStream[],
		views: [] as TestSideView[],
		shaders: new Map<string, TestShader>(),
		get callbacks() {
			return callbacks.size
		}
	}
	const states = new Map<TestBatch, State>()
	/** Batches and streams made, counted together: their order among the blended */
	let made = 0

	// ---- the shaders, asked for where the real one makes a pipeline
	const shaderOf = (pass: 'view' | 'cascade', material: Material): void => {
		const key = `${material.kind.name} ${material.flags} ${pass}`
		if (recorded.shaders.has(key)) return
		const source = pass === 'view' ? material.kind.view(material.flags) : material.kind.cascade(material.flags)
		if (source !== undefined) recorded.shaders.set(key, { kind: material.kind, flags: material.flags, pass, source })
	}

	// ---- what is made
	const texture = (given: DataTextureOptions): TestTexture => {
		let across = given.width
		let down = given.height
		const made: TestTexture = {
			options: given,
			get width() {
				return across
			},
			get height() {
				return down
			},
			layers: given.layers ?? 1,
			format: given.format,
			resource: { texture: given.label ?? 'data texture' } as never,
			texture: {} as never,
			writes: [],
			last: undefined,
			mipsMade: 0,
			disposed: false,
			write(data, region) {
				made.writes.push({ region, length: data.length })
				if (!region || (!region.x && !region.y && !region.layer && !region.mip)) made.last = data.slice()
			},
			mips: () => void made.mipsMade++,
			resize(w, h) {
				across = w
				down = h
			},
			dispose: () => void (made.disposed = true)
		}
		recorded.textures.push(made)
		return made
	}
	const fogOfWar = texture({ label: 'fog of war', width: map.width, height: map.depth, format: 'r8unorm' })
	fogOfWar.write(new Uint8Array(map.width * map.depth).fill(255))
	const cloudPicture = texture({ label: 'clouds', width: 256, height: 256, format: 'rgba8unorm', mips: true })
	const cloudMask = texture({ label: 'cloud mask', width: map.width, height: map.depth, format: 'rgba8unorm' })
	cloudMask.write(new Uint8Array(map.width * map.depth * 4).fill(255))
	const witherField = texture({ label: 'withering', width: map.width, height: map.depth, format: 'rgba8unorm' })
	witherField.write(new Uint8Array(map.width * map.depth * 4))

	const geometry = (data: GeometryData): TestGeometry => {
		const { centre, radius } = sphereOf(data.positions)
		const made: TestGeometry = {
			data,
			writes: [],
			disposed: false,
			indexCount: data.indices.length,
			triangles: data.indices.length / 3,
			vertices: data.positions.length / 3,
			centre,
			radius,
			box: boxOf(data.positions),
			positions: {} as never,
			indices: {} as never,
			streams: new Map(Object.entries({ normal: data.normals, uv: data.uvs, ...data.streams }).filter(([, values]) => values) as [string, never][]),
			writePositions: (values, first = 0) => void made.writes.push({ what: 'positions', first, length: values.length }),
			writeStream(name: string, values: StreamData, first = 0) {
				if (!made.streams.has(name)) throw new Error(`The geometry has no stream "${name}"`)
				made.writes.push({ what: name, first, length: values.length })
			},
			writeIndices: (values, first = 0) => void made.writes.push({ what: 'indices', first, length: values.length }),
			bounds(at, r) {
				;(made as { centre: readonly [number, number, number] }).centre = [at[0], at[1], at[2]]
				;(made as { radius: number }).radius = r
				;(made as { box: Float32Array }).box = new Float32Array([at[0] - r, at[1] - r, at[2] - r, at[0] + r, at[1] + r, at[2] + r])
			},
			dispose: () => void (made.disposed = true)
		}
		recorded.geometries.push(made)
		return made
	}

	const kindMaterial = (kind: MaterialKind, given: KindMaterialOptions): TestMaterial => {
		const made: TestMaterial = {
			kind,
			flags: given.flags ?? '',
			bindings: given.bindings,
			resources: given.resources,
			backFaceCulling: given.backFaceCulling ?? true,
			blend: given.blend ?? false,
			order: given.order ?? 'first'
		}
		recorded.materials.push(made)
		return made
	}
	// (the standard kind is the real one's: its WGSL is asked for as for any kind)
	const material = (given: MaterialOptions & { tinted?: boolean }): TestMaterial => {
		const alpha = given.alpha ?? 'opaque'
		const made = kindMaterial(STANDARD, {
			flags: `${alpha === 'cutout' && given.picture ? 'cutout ' : ''}${given.tinted ? 'tinted' : ''}`,
			bindings: [],
			resources: { picture: given.picture?.resource },
			backFaceCulling: given.backFaceCulling,
			blend: alpha === 'blend'
		})
		;(made as { standard?: MaterialOptions }).standard = given
		return made
	}

	// ---- the outlines' styles, as the real one gives them
	const styles: (Outline | undefined)[] = Array.from({ length: OUTLINE_STYLES })
	const outlines = {
		style(look: OutlineLook = {}): Outline {
			const at = styles.indexOf(undefined)
			if (at < 0) throw new Error(`No more than ${OUTLINE_STYLES} styles of outline at once`)
			const colour = look.colour ?? [1, 0.85, 0.4]
			const made = {
				colour: [colour[0], colour[1], colour[2]] as [number, number, number],
				width: look.width ?? 2,
				through: look.through ?? false,
				glow: look.glow ?? false,
				behind: look.behind ?? false,
				at,
				remove() {
					if (made.at < 0) return
					styles[made.at] = undefined
					made.at = -1
				}
			}
			styles[at] = made
			return made
		},
		get drawn() {
			let drawn = 0
			for (const batch of recorded.batches) if (!batch.disposed) for (const [, mark] of batch.outlined) if (mark.style.at >= 0) drawn++
			return drawn
		}
	}
	const glow: GlowSettings = { intensity: 1, kernel: 32, quality: 'high', hidden: false }
	const layersNow = { glow: false }

	// ---- the lamps, as the real one keeps them (none binned)
	const lampSet = new Set<Lamp>()
	const lamps: Lamps = {
		add(given: LampOptions) {
			const lamp: Lamp = {
				position: [given.position[0], given.position[1], given.position[2]],
				colour: given.colour ? [given.colour[0], given.colour[1], given.colour[2]] : [1, 0.78, 0.5],
				intensity: given.intensity ?? 1,
				range: given.range ?? 8,
				specular: given.specular ?? 0.25,
				direction: given.direction && [given.direction[0], given.direction[1], given.direction[2]],
				angle: given.angle ?? 0.8,
				focus: given.focus ?? 2,
				on: true,
				remove: () => void lampSet.delete(lamp)
			}
			lampSet.add(lamp)
			return lamp
		},
		get count() {
			return lampSet.size
		},
		max: 256,
		get lit() {
			let lit = 0
			for (const lamp of lampSet) if (lamp.on) lit++
			return Math.min(lit, 256)
		},
		binMs: 0,
		sendMs: 0
	}

	// ---- batches
	const batch = (of: Geometry, given: Material, matrices: Float32Array, count: number, options: BatchOptions = {}): Batch => {
		const geometry = of as TestGeometry
		// (as the renderer refuses it: Lite's error 855, a draw of a buffer that is gone)
		if (geometry.disposed) throw new Error('A batch of a geometry that was let go of')
		const capacity = Math.floor(matrices.length / 16)
		const { kind, flags } = given
		const copyFloats = kind.copyFloats(flags)
		if (copyFloats && !options.extra)
			throw new Error(`A batch of the material "${kind.name} ${flags}" needs ${copyFloats} more floats a copy (BatchOptions.extra)`)
		const view = options.view
		const seen = options.seen !== false
		const cascades = !options.castsShadows || given.blend ? 0 : view ? CASCADES : cascadeCount
		if (seen) shaderOf('view', given)
		if (cascades) shaderOf('cascade', given)
		const state: State = {
			batch: undefined as never,
			geometry,
			stride: 16 + copyFloats,
			margin: options.margin ?? 0,
			capacity,
			dirty: true,
			castDirty: new Array(CASCADES).fill(true),
			castExtra: new Array(CASCADES).fill(false),
			castRedraw: new Array(CASCADES).fill(false),
			posed: false
		}
		const spheres = options.box ? new Float32Array(0) : copySpheres(matrices, count, geometry.centre, geometry.radius, new Float32Array(capacity * 4))
		// (a cascade the quality leaves out now may be drawn later: a place for each the batch may be cast into)
		const castInto = !options.castsShadows || given.blend ? 0 : CASCADES
		const cast: TestCast[] = Array.from({ length: castInto }, () => ({
			seen: new Uint32Array(options.box ? 0 : capacity),
			count: 0,
			runs: options.parts ? new Uint32Array(options.parts.starts.length * 2) : undefined,
			runCount: 0,
			triangles: 0
		}))
		// (what blends stays out of the velocity's layer: the pixels behind it keep their own, `blendedOutOfVelocity`)
		const velocity =
			!view &&
			(given.blend ? options.velocity === true : (options.velocity ?? options.moving)) &&
			seen &&
			!options.parts &&
			kind.layer?.(flags, 'velocity') !== undefined
		if (velocity) {
			state.previous = new Float32Array(capacity * 16)
			state.previous.set(matrices.subarray(0, count * 16))
		}
		const kept: TestBatch = {
			made: made++,
			options,
			geometry,
			material: given,
			matrices,
			count,
			extra: options.extra,
			spheres,
			seen: new Uint32Array(options.box ? 0 : capacity),
			seenCount: 0,
			runs: options.parts ? new Uint32Array(options.parts.starts.length * 2) : undefined,
			runCount: 0,
			triangles: 0,
			cascades,
			cast,
			touched: 0,
			extraTouched: 0,
			animations: 0,
			most: Infinity,
			rangeFirst: 0,
			rangeCount: -1,
			glowColour: undefined,
			outlined: new Map(),
			materials: [given],
			disposed: false,
			view,
			get previous() {
				return state.previous
			},
			touch(now = kept.count, from = 0, to = capacity) {
				kept.touched++
				;(kept as { count: number }).count = Math.min(capacity, now)
				const first = Math.max(0, Math.min(from, kept.count))
				const last = Math.min(to, kept.count)
				if (options.box) {
					// (no copy of it is culled)
				} else if (first === 0 && last === kept.count) copySpheres(matrices, kept.count, geometry.centre, geometry.radius, spheres)
				else if (last > first) copySpheres(matrices.subarray(first * 16), last - first, geometry.centre, geometry.radius, spheres.subarray(first * 4))
				state.dirty = true
				state.castDirty.fill(true)
			},
			touchExtra() {
				kept.extraTouched++
				;(options.box ? state.castDirty : state.castExtra).fill(true)
			},
			limit(most) {
				if (most !== kept.most) state.castRedraw.fill(true)
				kept.most = most
			},
			range(first, indices) {
				if (first !== kept.rangeFirst || indices !== kept.rangeCount) state.castRedraw.fill(true)
				kept.rangeFirst = first
				kept.rangeCount = indices
			},
			use(next) {
				if (next === kept.material) return
				if (next.kind !== kind || kind.copyFloats(next.flags) !== copyFloats || next.blend || kept.material.blend)
					throw new Error(
						`A batch of "${kind.name} ${flags}" is drawn with another material of its kind that reads the same of a copy and does not blend`
					)
				if (seen) shaderOf('view', next)
				if (cascades) shaderOf('cascade', next)
				;(kept as { material: Material }).material = next
				kept.materials.push(next)
				state.castRedraw.fill(true)
			},
			animated() {
				kept.animations++
				state.posed = true
			},
			outline(copy, style, thing = 0) {
				if (view) return
				if (!style || style.at < 0) kept.outlined.delete(copy)
				else kept.outlined.set(copy, { style, thing })
			},
			glow(colour) {
				if (view) return
				kept.glowColour = colour && colour.some((value, at) => at < 3 && value > 0) ? colour : undefined
			},
			dispose() {
				if (kept.disposed) return
				kept.disposed = true
				states.delete(kept)
				// (a cascade it cast into with copies kept: drawn whole again, as the real one's `lost`)
				if (!view) for (let c = 0; c < cast.length; c++) if (cast[c].count) lost[c] = true
			}
		}
		state.batch = kept
		states.set(kept, state)
		recorded.batches.push(kept)
		return kept
	}

	// ---- the view's pass, culled as the real one culls it
	const viewMatrix = new Float32Array(16)
	const projection = new Float32Array(16)
	const plain = new Float32Array(16)
	const planes = new Float32Array(16)
	const seenView = { viewProjection: new Float32Array(16), planes: new Float32Array(16), aspect: 1 }
	const viewCull = createCull()
	const stats: FrameStats = {
		frames: 0,
		draws: 0,
		copies: 0,
		triangles: 0,
		cascadesDrawn: 0,
		stillDrawn: 0,
		cascades: Array.from({ length: CASCADES }, () => ({ draws: 0, copies: 0, triangles: 0 }))
	}

	/** The planes of a camera's view at a size, into `cull` (the real one's `show`, without the jitter) */
	const cullOf = (eye: CameraState, across: number, down: number, cull: Cull): Float32Array => {
		const forward = [eye.target[0] - eye.position[0], eye.target[1] - eye.position[1], eye.target[2] - eye.position[2]]
		const aspect = across / down
		lookTo(eye.position, forward, eye.roll ? rolledUp(forward, eye.roll) : [0, 1, 0], viewMatrix)
		if (eye.ortho)
			orthographic(
				-eye.ortho.halfHeight * aspect,
				eye.ortho.halfHeight * aspect,
				-eye.ortho.halfHeight,
				eye.ortho.halfHeight,
				eye.near,
				eye.far,
				projection
			)
		else perspective(eye.fov, aspect, eye.near, eye.far, projection)
		multiply(viewMatrix, projection, plain)
		sidePlanes(plain, planes)
		cull.count = 0
		for (let p = 0; p < 4; p++) addPlane(cull, planes[p * 4], planes[p * 4 + 1], planes[p * 4 + 2], planes[p * 4 + 3])
		cull.eye.set(eye.position)
		return plain
	}

	/**
	 * What a pass keeps of a batch: its copies in view, its runs, or all of a box's or none; into the batch's own record
	 * of the view's pass, or a cascade's (`into`, with the small things' casting distance `castsTo`)
	 */
	const keep = (state: State, cull: Cull | undefined, into?: TestCast, castsTo?: { near: number; fade: number }, cascade = -1): number => {
		const { batch: kept } = state
		// the game's code asked of each caster in a cascade, over the culling (the real one's `keep`)
		const hook = cascade >= 0 ? fake.casters.casts : undefined
		const tag = kept.options.caster
		// (a copy cast into so many cascades at most, the nearest it falls in: `BatchOptions.cascadesMost`, a unit's `casters.unitsCascades`)
		const most = cascade >= 0 ? (kept.options.cascadesMost ?? (tag?.unit ? fake.casters.unitsCascades : 0) ?? 0) : 0
		const { options: given } = kept
		const indices = kept.rangeCount < 0 ? state.geometry.indexCount : kept.rangeCount
		const seen = into?.seen ?? kept.seen
		const runs = into ? into.runs : kept.runs
		let count = 0
		let runCount = 0
		let triangles = 0
		if (given.box) {
			count = kept.count && !(cull && boxOut(cull, given.box, 0)) ? Math.min(kept.count, kept.most) : 0
			if (hook && kept.count && !wholeCast(cascadeCulled, given.box, count > 0, hook, kept, tag, cascade)) count = 0
			triangles = (count * indices) / 3
		} else if (given.parts && runs) {
			runCount = kept.count ? partRuns(given.parts, cull, runs, castsTo) : 0
			if (hook && kept.count && !wholeCast(cascadeCulled, undefined, runCount > 0, hook, kept, tag, cascade)) runCount = 0
			let drawn = 0
			for (let run = 0; run < runCount; run++) drawn += runs[run * 2 + 1]
			triangles = drawn / 3
			count = runCount ? 1 : 0
		} else {
			for (let i = 0; i < kept.count; i++) {
				if (
					hook && cull
						? !copyCast(cull, kept.spheres, i, state.margin, castsTo, hook, kept, tag, cascade, most)
						: cull && copyOut(cull, kept.spheres, i, state.margin, castsTo, most)
				)
					continue
				seen[count++] = i
			}
			triangles = (count * indices) / 3
		}
		if (into) {
			into.count = count
			into.runCount = runCount
			into.triangles = triangles
		} else {
			kept.seenCount = count
			if (runs) kept.runCount = runCount
			kept.triangles = triangles
		}
		return count
	}

	// ---- what reads the shadows, nearest the camera (the real one's `nearestReader`): no farther than the first cascade's end
	const readView = createReadView()
	const readsShadows = (material: TestMaterial): boolean => {
		const standard = (material as { standard?: MaterialOptions }).standard
		return standard ? !standard.unlit && (standard.receivesShadows ?? true) : callsSunlit(material.kind.view(material.flags))
	}
	const nearestReader = (eye: CascadeEye): number => {
		const share = 1 / cascadeCount
		const enough = eye.lambda * eye.near * Math.pow(eye.far / eye.near, share) + (1 - eye.lambda) * (eye.near + (eye.far - eye.near) * share)
		// (the camera's right and up: the rows of the view's matrix the frame worked out, `cullOf`)
		const right = normalized([viewMatrix[0], viewMatrix[4], viewMatrix[8]])
		const up = normalized([viewMatrix[1], viewMatrix[5], viewMatrix[9]])
		setReadView(readView, camera.position, eye.z, right, up, eye.tanX, eye.tanY, eye.near, eye.far)
		let nearest = Infinity
		for (const state of states.values()) {
			const { batch: kept } = state
			if (kept.view || kept.options.seen === false || !kept.seenCount || !readsShadows(kept.material as TestMaterial)) continue
			const { box, parts } = kept.options
			if (box) nearest = Math.min(nearest, nearestRead(readView, box[0], box[1], box[2], box[3], box[4], box[5], nearest))
			else if (parts) {
				const b = parts.boxes
				for (let p = 0; p + 6 <= b.length; p += 6)
					nearest = Math.min(nearest, nearestRead(readView, b[p], b[p + 1], b[p + 2], b[p + 3], b[p + 4], b[p + 5], nearest))
			} else
				nearest = nearestOfCopies(
					readView,
					{ spheres: kept.spheres, matrices: kept.matrices, kept: kept.seen, count: kept.seenCount, box: state.geometry.box, margin: state.margin },
					nearest
				)
			if (nearest <= enough) return nearest
		}
		return nearest
	}

	// ---- the sun's cascades of the main view, culled as the real one culls them (`cascadeCull`)
	const cascadeMatrix = new Float32Array(16)
	const cascadeCulled = createCull()
	const sweep: Sweep = { x: 0, y: -1, z: 0, floor: 0, longest: 400 }
	/** Each cascade's box as it last drew its still layer (NaN: drawn whole the next time it is read), and what it drew */
	const lastCascade = Array.from({ length: CASCADES }, () => new Float32Array(16).fill(Number.NaN))
	const cascadesNow: TestCascadeFrame[] = Array.from({ length: CASCADES }, () => ({ still: false, drawn: false }))
	/** The cascades a batch with copies in them was let go of since they were drawn (the real one's `View.lost`) */
	const lost: boolean[] = Array.from({ length: CASCADES }, () => false)
	const caches = options.shadowCache ?? true
	const cascadesOf = (across: number, down: number): void => {
		const parts = cascadeCount
		for (let c = 0; c < CASCADES; c++) Object.assign(stats.cascades[c], { draws: 0, copies: 0, triangles: 0 })
		for (const each of cascadesNow) each.still = each.drawn = false
		// what each cascade kept of each batch the frame before, to tell what changed (the real one keeps it on the card)
		const was = new Map<State, { count: number; seen: Uint32Array; runs?: Uint32Array }[]>()
		for (const state of states.values()) {
			was.set(
				state,
				state.batch.cast.map((each) => ({ count: each.count, seen: each.seen.slice(0, each.count), runs: each.runs?.slice(0, each.runCount * 2) }))
			)
			for (const each of state.batch.cast) each.count = each.runCount = each.triangles = 0
		}
		stats.cascadesDrawn = 0
		stats.stillDrawn = 0
		if (!sun.shadows) return
		const forward = [camera.target[0] - camera.position[0], camera.target[1] - camera.position[1], camera.target[2] - camera.position[2]]
		const aspect = across / down
		const sunWay = normalized(sun.direction)
		const tanY = Math.tan(camera.fov / 2)
		const lx = normalized(cross([0, 1, 0], sunWay))
		Object.assign(sweep, { x: sunWay[0], y: sunWay[1], z: sunWay[2], floor: fake.casters.floor, longest: fake.casters.longest })
		const eye: CascadeEye = {
			position: camera.position,
			z: normalized(forward),
			near: camera.near,
			far: Math.min(sun.shadowDistance, camera.far),
			tanX: tanY * aspect,
			tanY,
			ortho: camera.ortho,
			aspect,
			lambda: sun.lambda,
			sunWay,
			lx,
			ly: cross(sunWay, lx),
			mapSize,
			edge: fake.casters.edge,
			cull: fake.casters.cull
		}
		// the cascades no pixel reads: nearer than the nearest of what the view keeps and reads the shadows (the real one's `nearestReader`)
		const nearest = camera.ortho || fake.debug ? 0 : nearestReader(eye)
		stats.nearestRead = nearest
		stats.unread = 0
		let from = camera.near
		for (let c = 0; c < parts; c++) {
			from = cascadeCull(c, parts, from, eye, viewCull, sweep, cascadeCulled, cascadeMatrix)
			if (from <= nearest) {
				stats.unread++
				lastCascade[c][0] = Number.NaN
				continue
			}
			// its still layer drawn again where its box moved or something still in it changed; the cascade (the still
			// layer put back, what moves over it) where that happened or something moving in it did (the real one's frame)
			let moved = false
			for (let k = 0; k < 16; k++) if (lastCascade[c][k] !== cascadeMatrix[k]) moved = true
			let still = moved || !caches || stats.frames < 3 || lost[c]
			lost[c] = false
			let moving = false
			const kept = stats.cascades[c]
			for (const state of states.values()) {
				const { batch: casting } = state
				if (casting.view || c >= casting.cast.length) continue
				const into = casting.cast[c]
				const count = keep(state, culls ? cascadeCulled : undefined, into, fake.casters.cull ? casting.options.smallCasts : undefined, c)
				const before = was.get(state)![c]
				let changed = state.castDirty[c] || state.castRedraw[c] || count !== before.count
				if (!changed && into.runs) {
					if (into.runCount * 2 !== (before.runs?.length ?? 0)) changed = true
					else for (let k = 0; k < into.runCount * 2 && !changed; k++) if (into.runs[k] !== before.runs![k]) changed = true
				} else if (!changed) for (let k = 0; k < count && !changed; k++) if (into.seen[k] !== before.seen[k]) changed = true
				if (state.castExtra[c] && count) changed = true
				if (state.posed && count) changed = true
				state.castDirty[c] = state.castExtra[c] = state.castRedraw[c] = false
				if (changed && (count || before.count)) {
					if (casting.options.moving) moving = true
					else still = true
				}
				if (!count) continue
				kept.draws += casting.runs ? into.runCount : 1
				kept.copies += count
				kept.triangles += into.triangles
			}
			cascadesNow[c].still = still
			cascadesNow[c].drawn = still || moving
			if (still) stats.stillDrawn++
			if (still || moving) stats.cascadesDrawn++
			if (moved) lastCascade[c].set(cascadeMatrix)
		}
	}

	const callbacks = new Set<(deltaMs: number) => void>()
	const errors = new Set<(error: unknown) => void>()
	let running = false
	let maxFps = 0

	const frame = (deltaMs = 1000 / 60): void => {
		if (pending) {
			;[width, height] = pending
			pending = undefined
		}
		for (const callback of [...callbacks]) {
			try {
				callback(deltaMs)
			} catch (error) {
				if (!errors.size) throw error
				for (const hear of [...errors]) hear(error)
			}
		}
		stats.frames++
		const shown = cullOf(camera, width, height, viewCull)
		seenView.viewProjection.set(shown)
		seenView.planes.set(planes)
		seenView.aspect = width / height
		stats.copies = 0
		stats.triangles = 0
		stats.draws = 1
		for (const state of states.values()) {
			const { batch: kept } = state
			if (kept.view || kept.options.seen === false) continue
			const count = keep(state, culls ? viewCull : undefined)
			stats.copies += count
			stats.triangles += kept.triangles
			if (count) stats.draws += kept.runs ? kept.runCount : 1
			if (state.previous && state.dirty) state.previous.set(kept.matrices.subarray(0, kept.count * 16))
			state.dirty = false
		}
		// the glow's layer: run while what glows enough is in the view (the real one's `layers.ts` frame)
		let strongest = 0
		for (const { batch: kept } of states.values()) {
			if (kept.view || kept.options.seen === false || !kept.glowColour || !kept.seenCount) continue
			strongest = Math.max(strongest, kept.glowColour[0], kept.glowColour[1], kept.glowColour[2])
		}
		layersNow.glow = glow.quality !== 'off' && strongest * glow.intensity >= GLOW_SEEN
		cascadesOf(width, height)
		for (const state of states.values()) state.posed = false
		for (let c = 0; c < CASCADES; c++) stats.draws += stats.cascades[c].draws
		for (const view of recorded.views) if (view.live && !view.disposed) view.render()
	}

	// ---- side views
	const sideView = async (given: ViewOptions = {}): Promise<SideView> => {
		const name = given.name ?? 'side view'
		const size = {
			width: Math.max(1, Math.floor(given.width ?? given.canvas?.width ?? 256)),
			height: Math.max(1, Math.floor(given.height ?? given.canvas?.height ?? 256))
		}
		const worldView = given.shows === 'world'
		const own = {
			camera: { position: [0, 2, -6], target: [0, 0, 0], fov: 0.8, near: 0.1, far: 500, ...given.camera } as CameraState,
			sun: worldView
				? sun
				: ({ direction: [-0.5, -1, -0.4], colour: [1, 1, 1], shadowDistance: 120, lambda: 0.6, shadows: !!given.shadows } as SunState),
			sky: worldView ? sky : ({ direction: [0, 1, 0], colour: [0.5, 0.5, 0.5], ground: [0.2, 0.2, 0.2] } as SkyState)
		}
		const cull = createCull()
		const viewStats: FrameStats = { ...stats, frames: 0, cascades: stats.cascades.map((each) => ({ ...each })) }
		const made: TestSideView = {
			name,
			options: given,
			...own,
			get width() {
				return size.width
			},
			get height() {
				return size.height
			},
			live: given.live ?? false,
			picture: { resource: { view: name } as never, view: {} as never, sampler: { sampler: 'picture' }, dispose() {} },
			renders: 0,
			disposed: false,
			seen: new Map(),
			render() {
				if (made.disposed) return
				made.renders++
				viewStats.frames++
				cullOf(own.camera, size.width, size.height, cull)
				made.seen.clear()
				viewStats.copies = 0
				for (const state of states.values()) {
					const { batch: kept } = state
					if (worldView ? kept.view !== undefined : kept.view !== made) continue
					if (kept.options.seen === false) continue
					// (a side view's own copies kept apart from the main view's: what its pass keeps is said in `seen`)
					const before = [kept.seenCount, kept.runCount, kept.triangles] as const
					const count = keep(state, culls ? cull : undefined)
					made.seen.set(kept, count)
					viewStats.copies += count
					if (worldView) [kept.seenCount, kept.runCount, kept.triangles] = before
				}
			},
			async read(into) {
				if (made.disposed) throw new Error(`The view "${name}" was let go of`)
				const pixels = into ?? new Uint8ClampedArray(size.width * size.height * 4)
				return pixels
			},
			async resize(w, h) {
				size.width = Math.max(1, Math.floor(w))
				size.height = Math.max(1, Math.floor(h))
			},
			get stats() {
				return viewStats
			},
			dispose() {
				if (made.disposed) return
				made.disposed = true
				if (!worldView) for (const kept of [...states.keys()]) if (kept.view === made) kept.dispose()
				for (const stream of recorded.streams) if (stream.options.views?.includes(made) && !stream.disposed) stream.dispose()
			},
			core: {} as never
		}
		recorded.views.push(made)
		return made
	}

	const capture = async (scale = 1): Promise<Capture> => {
		const across = Math.max(1, Math.round(width * scale))
		const down = Math.max(1, Math.round(height * scale))
		return { pixels: new Uint8ClampedArray(across * down * 4), width: across, height: down }
	}

	const settings: PictureSettings = { ...PLAIN_PICTURE }
	const standIn = options.card === true ? { device: { lost: new Promise<never>(() => {}), adapterInfo: {} } } : options.card
	const fake = {
		get engine(): never {
			throw new Error('The test renderer has no engine: no card under it')
		},
		get card(): never {
			if (standIn) return standIn as never
			throw new Error('The test renderer has no card')
		},
		camera,
		sun,
		sky,
		world,
		lamps,
		outlines,
		glow,
		shadows: {
			get cascades() {
				return cascadeCount
			},
			set cascades(count: number) {
				cascadeCount = Math.min(CASCADES, Math.max(2, Math.round(count)))
			},
			get size() {
				return mapSize
			},
			set size(side: number) {
				mapSize = side
			}
		},
		covers: [],
		get clearColour() {
			return clearColour
		},
		set clearColour(colour: readonly [number, number, number]) {
			clearColour = [colour[0], colour[1], colour[2]]
		},
		viewProjection: seenView.viewProjection,
		viewPlanes: seenView.planes,
		get aspect() {
			return seenView.aspect
		},
		async prepare(given: Material) {
			shaderOf('view', given)
			shaderOf('cascade', given)
		},
		async ready() {},
		post: {
			settings,
			resets: 0,
			reset() {
				fake.post.resets++
			},
			get passes() {
				return 0
			},
			// (no card: a pass's WGSL is said right once a promise has been waited for, or `checkPass` says else)
			addPass: (place: PostPlace, wgsl: string, options: PostPassOptions = {}) =>
				addPostPass(
					settings,
					place,
					wgsl,
					options,
					(body) => passSource(GAME_PASS_SLOTS, body),
					async (code) => fake.post.checkPass(code)
				),
			checkPass: (_code: string): string | undefined => undefined
		},
		get map() {
			return map
		},
		set map(size: { width: number; depth: number }) {
			const across = Math.max(1, Math.floor(size.width))
			const depth = Math.max(1, Math.floor(size.depth))
			if (across === map.width && depth === map.depth) return
			map = { width: across, depth }
			fogOfWar.resize(across, depth)
			fogOfWar.write(new Uint8Array(across * depth).fill(255))
			cloudMask.resize(across, depth)
			cloudMask.write(new Uint8Array(across * depth * 4).fill(255))
			witherField.resize(across, depth)
			witherField.write(new Uint8Array(across * depth * 4))
		},
		fogOfWar,
		cloudPicture,
		cloudMask,
		witherField,
		texture: async (given: DataTextureOptions) => texture(given),
		behind: async () => ({ texture: 'behind' }),
		geometry,
		uniforms(data: Float32Array): TestUniforms {
			const made: TestUniforms = {
				data,
				resource: { uniforms: recorded.uniforms.length },
				writes: 0,
				disposed: false,
				write: () => void made.writes++,
				dispose: () => void (made.disposed = true)
			}
			recorded.uniforms.push(made)
			return made
		},
		async picture(source: ImageBitmap | ImageData | HTMLCanvasElement | OffscreenCanvas, sampling?: PictureSampling): Promise<Picture> {
			const made = { source, width: source.width, height: source.height, sampling: samplingKey(sampling), disposed: false }
			recorded.pictures.push(made)
			return {
				resource: { picture: recorded.pictures.length - 1 } as never,
				view: {} as never,
				sampler: { sampler: made.sampling },
				dispose: () => void (made.disposed = true)
			}
		},
		sampler: (sampling?: PictureSampling) => ({ sampler: samplingKey(sampling) }),
		material,
		kindMaterial,
		samplers: { picture: { sampler: 'picture' }, map: { sampler: 'map' } },
		batch,
		stream(given: StreamOptions): TestStream {
			const kept: TestStream = {
				options: given,
				made: made++,
				data: new ArrayBuffer(given.capacity * given.stride),
				capacity: given.capacity,
				count: 0,
				sends: [],
				disposed: false,
				send(count: number) {
					kept.sends.push(count)
					;(kept as { count: number }).count = Math.min(count, given.capacity)
				},
				dispose() {
					kept.disposed = true
				}
			}
			recorded.streams.push(kept)
			return kept
		},
		view: sideView,
		capture: async (given: { scale?: number } = {}) => capture(given.scale ?? 1),
		screenshot: async () => capture(1),
		cascadesNow,
		layersNow,
		onFrame(callback: (deltaMs: number) => void) {
			callbacks.add(callback)
			return () => void callbacks.delete(callback)
		},
		onError(callback: (error: unknown) => void) {
			errors.add(callback)
			return () => void errors.delete(callback)
		},
		async start() {
			running = true
		},
		stop() {
			running = false
		},
		get running() {
			return running
		},
		get maxFps() {
			return maxFps
		},
		set maxFps(fps: number) {
			maxFps = Number.isFinite(fps) && fps > 0 ? fps : 0
		},
		async resize() {},
		dispose() {
			running = false
			callbacks.clear()
			// (its own, as the real one frees them: what a caller asked for is the caller's to let go of)
			for (const own of [fogOfWar, cloudPicture, cloudMask, witherField]) own.dispose()
		},
		stats: (): FrameStats => ({
			...stats,
			cascades: stats.cascades.map((each) => ({ ...each })),
			...(timing.on &&
				timing.passes && { passTimes: [...timing.passes].sort((a, b) => b.ms - a.ms).map((each) => ({ ...each })), gpuMs: timing.gpuMs }),
			...(timing.on && timing.cpu && { cpu: timing.cpu.map((each) => ({ ...each })) })
		}),
		timePasses(on: boolean) {
			timing.on = on
		},
		timing,
		debug: 0,
		casters: { floor: 0, longest: 400, edge: 1, cull: true } as TestRenderer['casters'],

		// ---- the test's own
		recorded,
		frame,
		frames(count: number, deltaMs?: number) {
			for (let i = 0; i < count; i++) frame(deltaMs)
		},
		size(across: number, down: number) {
			pending = [across, down]
		},
		live: (filter: (batch: TestBatch) => boolean = () => true) => recorded.batches.filter((each) => !each.disposed && filter(each)),
		copies: (filter: (batch: TestBatch) => boolean = () => true, seen = false) =>
			recorded.batches.filter((each) => !each.disposed && filter(each)).reduce((sum, each) => sum + (seen ? each.seenCount : each.count), 0),
		drawOrder() {
			const mine = recorded.batches.filter((each) => !each.disposed && !each.view && each.seenCount > 0)
			const hiding = mine.filter((each) => !each.material.blend)
			const blended = [
				...mine
					.filter((each) => each.material.blend)
					.map((each) => ({
						item: each as TestBatch | TestStream,
						order: typeof each.material.order === 'number' ? each.material.order : 0,
						made: each.made
					})),
				...recorded.streams
					.filter((each) => !each.disposed && each.count > 0 && (each.options.views ?? ['main']).includes('main'))
					.map((each) => ({ item: each as TestBatch | TestStream, order: each.options.order, made: each.made }))
			].sort((a, b) => a.order - b.order || a.made - b.made)
			return [
				...hiding.filter((each) => each.material.order !== 'last'),
				...hiding.filter((each) => each.material.order === 'last'),
				...blended.map((each) => each.item)
			]
		}
	}
	const typed: TestRenderer = fake
	return typed
}

/**
 * The renderer's own WGSL beside its kinds', each whole as the card is handed it, for a check with no card: the
 * picture's passes in each of their shapes (the temporal blend still and moving, the occlusion and its blurs, the
 * bloom, the finish occluded, bloomed and glowing, with its untoned share, the sharpening, FXAA, the lens), the
 * cascades' still layer put back, the wireframe's sides (debugDraws.ts); with the entry points each has
 *
 * @beta
 */
export function rendererSources(): { name: string; source: string; entries: string[] }[] {
	const passes: { name: string; slots: readonly Slot[]; body: string }[] = [
		{ name: 'show', ...SHOW },
		{ name: 'blend', ...blend(false) },
		{ name: 'blend moving', ...blend(true) },
		{ name: 'occlusion', ...OCCLUSION },
		{ name: 'occlusion blur across', ...occlusionBlur(true) },
		{ name: 'occlusion blur down', ...occlusionBlur(false) },
		{ name: 'bloom', ...bloomExtract(false) },
		{ name: 'bloom occluded', ...bloomExtract(true) },
		{ name: 'bloom blur across', ...bloomBlur(true, blurKernel(8)) },
		{ name: 'bloom blur down', ...bloomBlur(false, blurKernel(8)) },
		{ name: 'sharpen', ...SHARPEN },
		{ name: 'fxaa', ...FXAA },
		{ name: 'dof coc', ...DOF_COC },
		{ name: 'dof blur', ...dofBlur(false, blurKernel(6)) },
		{ name: 'dof merge', ...DOF_MERGE },
		{ name: 'film', ...FILM }
	]
	for (const occluded of [false, true])
		for (const bloomed of [false, true])
			for (const glowing of [false, true])
				passes.push({
					name: `finish${occluded ? ' occluded' : ''}${bloomed ? ' bloomed' : ''}${glowing ? ' glowing' : ''}`,
					...finish(occluded, bloomed, glowing)
				})
	return [
		...passes.map((pass) => ({ name: pass.name, source: passSource(pass.slots, pass.body), entries: ['vertexMain', 'fragmentMain'] })),
		{ name: 'cascade restore', source: restoreSource, entries: ['vertexMain', 'fragmentMain'] },
		...[2, 4].map((across) => ({ name: `glow depth ${across}`, source: glowDepth(across), entries: ['vertexMain', 'fragmentMain'] })),
		{ name: 'wireframe sides', source: LINES_WGSL, entries: ['sides'] }
	]
}
export { remember } from './deviceMemo'
