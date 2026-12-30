/**
 * The units' models on the renderer: a file with a skeleton read (`gltfSkin.ts`), its pictures on the card, its
 * triangles a geometry a material, its rig's clips, what it holds bound to its hands, and its clips baked for the
 * copies drawn from afar (`bake.ts`). What the client's `ModelLibrary` does for a unit's model, where it reaches a
 * pixel:
 * - the standard look (`ownMaterial`): its picture or its colour, both sides drawn and lit where the file says
 *   both, what it glows with, a picture's alpha cutting at 0.4;
 * - the parts of one material one geometry, rigid parts bound to their joints (one draw a model and material: the
 *   client's merged skin, C10 and C15), drawn at as many places as there are units of it: every unit of a model a
 *   copy of one batch, where the client had a mesh and a bone texture a unit;
 * - its clips, the first of a name the one played: its file of clips (`ModelDef.clipsFile`), then the animation
 *   files its look names, each retargeted by its bones (`animationFile.ts`), then its rig's
 *   (`asset.extras.clips`, beside it), then the file's own; a file of clips read once for every model of the rig;
 * - what the model holds (`ModelDef.hold`) from its own file, on the node named; the nodes it leaves out (`hide`);
 * - **the owner's colour** in the cells of its picture its look names (`ModelDef.team`): each texel of such a cell
 *   the owner's colour, as light or dark as the texel was against its cell's mean (`ModelLibrary.paint`). The
 *   client paints a picture a colour; here the cells' means are in the material's block (`teamCells`) and the
 *   colour is the copy's, so every owner's units of a model are copies of the same batches (the variant `team`);
 * - **lighter levels** from other files (`<model>.lod<n>.glb`: the same skin, no pictures): their triangles drawn
 *   with the model's own materials, pose rows and bake, in batches of their own (`level`), what the model holds as
 *   it is at full;
 * - a file with no skin (a building) read as one whose nodes are its joints, drawn as a copy of its rest where it
 *   has no clips (`still`): one draw for every building of a model.
 *
 * A model is loaded once for a `ModelDef`'s file, what it holds and how it is painted. Its size and turn (`scale`,
 * `turn`, `up`) are the unit's (`local`), so two looks of one file at two sizes are one model.
 *
 * - **what shines**: a material whose emissive colour is not black is lit with it whatever the light, its picture
 *   of where it shines added (the variant `shine`), and its batches glow in the renderer's glow layer with that
 *   colour times its look's say (`ModelDef.glow`, by the hour: `night`), as the client gives such a mesh to its glow.
 *
 * TODO: PBR as made, a look's own material (`ModelDef.material`), a level that is another model wholly (its own rig).
 */
import { errorFields } from '@v12-engine/engine'
import type { DataTexture, Geometry, Material, Picture, PictureSampling, Renderer, Uniforms } from '@v12-engine/render'
import { besideFrames, loadTurn } from '#client/client/turns'
import type { MaskBone } from '#client/client/clipMask'
import { clientLog } from '#client/client/log'
import type { AnimationFileDef, MaterialDef, MaterialRim, ModelDef } from '#client/client/looks'
import { materialDefOf, modelMaterialsKey } from '#client/client/materialDefs'
import { glowColour, shines } from '../scenery/glow'
import { readModelFile } from '../scenery/beside'
import { type ModelMaterial, parseGlb } from '../scenery/gltf'
import { SURFACE_FLOATS, type Surfaces } from '../scenery/surfaces'
import { animationFileDef, isAnimationFile, retargetedClip } from './animationFile'
import { type BakedFrames, bakeClips, bakedNames, bakeRest } from './bake'
import { Copies } from './copies'
import { type DrawnMesh, drawnMeshOf, type DrawnPiece, drawnPiece } from './drawnMesh'
import { boundTo, layClips, type NamedClips, namedClipsOf, parseSkinnedGlb, type SkinnedPiece } from './gltfSkin'
import { type PartShadows, UNIT_CASTER } from './parts'
import { type ModelPoint, pointOn } from './points'
import type { PoseRows } from './pose'
import {
	MODEL_BINDINGS,
	MODEL_HIGHLIGHT_AT,
	MODEL_HOLES_AT,
	MODEL_MATERIAL_FLOATS,
	MODEL_NORMAL_BINDING,
	MODEL_SHINE_BINDINGS,
	MODEL_RIM_AT,
	MODEL_SURFACE_AT,
	MODEL_WORN_AT,
	quantizedSkin,
	TEAM_MATERIAL_FLOATS,
	MODEL_SURFACES_BINDINGS,
	UNIT_MODEL,
	UNIT_MODEL_SURFACED
} from './shaders'
import { seeHolesBinding } from './seeThrough'
import { type Clip, maskBonesOf, type Rig } from './skeleton'
import type { StandOut } from './standOut'
import { teamCells } from './team'

/** Where the files are: the client's `Assets`, as far as the units' models ask it */
export interface UnitAssets {
	/** The address of a model's file, by its path in `models/` */
	modelUrl(src: string): string
	/** The lighter levels made beside a model, by their files, where known (`Assets.levelsOf`): `<model>.lod<n>.glb` tried otherwise */
	levelsOf?(src: string): readonly { src: string; ratio?: number }[] | undefined
	/** The address of a picture, by its path in `textures/` (`Assets.textureUrl`): what a look's material names (`MaterialDef.texture`). None read where left out */
	textureUrl?(path: string): string
}

/** The triangles of one material of a model, on the card */
export interface ModelPiece {
	geometry: Geometry
	uniforms: Uniforms
	picture: Picture
	cutout: boolean
	twoSided: boolean
	/** The node of the file it is, by its name, where the model is kept with its parts by name (`ModelDef.merge: false`) */
	part?: string
	/** Its material's name in the file: what a lighter level's triangles find it by */
	name: string
	/** Whether it is of what the model holds: drawn as it is at every level */
	held: boolean
	triangles: number
	/** What its material is made to shine with (its emissive colour), where it shines: its batches glow with it, times its look's say */
	emissive?: readonly [number, number, number]
	/** Its picture of where it shines, where its file has one (the variant `shine`) */
	shine?: Picture
	/** Less than opaque, as its look says: blended (the variant `blend`) */
	blend?: boolean
	/** Its picture's alpha blended, not cut (the variant `soft`, with `blend`) */
	soft?: boolean
	/** An edge of light round it (the variant `rim`) */
	rim?: boolean
	/** Its normal map, as its look names it (the variant `normal`) */
	normal?: Picture
	/** How its picture is sampled, as its file says: the renderer's own where left out */
	sampling?: PictureSampling
	/** Laid over with the game's repeating surfaces (`scenery/surfaces.ts`, the kind `UNIT_MODEL_SURFACED`): its triangles carry which, and where on them */
	surfaced?: boolean
}

/** How a model's copies are drawn for: the view and the shadows, the view alone (another level casts for it), the shadows alone */
export type DrawnFor = 'both' | 'view' | 'shadow'

/**
 * A unit's model on the card: its rig, its clips, its pieces and their batches
 *
 * @beta
 */
export interface UnitModel {
	/** What it is loaded once for (`modelKey`): its file, what it holds, the clips laid on it, how it is painted */
	key: string
	/** The nodes that move its skin, with their rest and inverse binds */
	rig: Rig
	/** The rows of the poses its skeletons are posed in: of its rig's size (`PoseRows.for`) */
	poses: PoseRows
	/** Its rig as the masks read it: its nodes by name, each with its parent's */
	bones: MaskBone[]
	/** The triangles of each material of it at full, on the card */
	pieces: ModelPiece[]
	/** Its clips by name, the first of a name the one played */
	clips: Map<string, Clip>
	/** The names of its clips */
	clipNames: string[]
	/** Its clips baked, and their rows on the card, where any of its kinds' clips is there */
	baked?: { frames: BakedFrames; texture: DataTexture }
	/** It has no clips at all: a copy of its rest wherever it stands (a building) */
	still: boolean
	/** Its copies carry their owner's colour for the cells of its picture that take it */
	team: boolean
	/** How tall it stands and how far it reaches at rest, in its own units */
	min: [number, number, number]
	/** The highest corner of its box at rest (`min` the lowest) */
	max: [number, number, number]
	/** How many triangles it is drawn with at full */
	triangles: number
	/** The triangles of each level: its own first (`pieces`), then the lighter ones read so far */
	levels: ModelPiece[][]
	/**
	 * The level of a lighter file, by its path: its place in `levels` once it is read (asking starts that), nothing
	 * until then, 0 for one that could not be
	 */
	level(src: string): number | undefined
	/** Its triangles as a pick tries a ray against them (`drawnMesh.ts`): of its lightest level read so far, with what it holds */
	drawnMesh(): DrawnMesh
	/** A place on it by name (`ModelDef.points`, else a node of its file): nothing where it has no such place */
	point(name: string, offset?: readonly [number, number, number]): ModelPoint | undefined
	/** The batch of each piece for a way of drawing: `baked` copies or skeletons, the shader's variant, the level, what for */
	sets(baked: boolean, variant: string, level?: number, drawn?: DrawnFor): Copies[]
	/** Every batch made of it */
	all: Copies[]
	/** The batches that glow, each with what its material shines with: told again as the hour changes */
	glowing: { set: Copies; emissive: readonly [number, number, number] }[]
	/** How its look says it glows (`ModelDef.glow`) */
	glow: ModelDef['glow']
}

/** The alpha under which a pixel of a picture that cuts out is left out: Babylon's standard material's own */
const ALPHA_CUT = 0.4
/** Where a model's pieces less than opaque stand among what blends: after the ground's marks, before the effects */
export const UNIT_BLEND_ORDER = 20
/** How much farther than its rest a model's clips may carry it, of its rest's reach: a body lying where it fell */
const POSED_REACH = 2.2

/** Lets the page's thread go until its other tasks (a frame among them) have had their turn */
const yieldTask = (): Promise<void> => {
	if (besideFrames()) return loadTurn()
	const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler
	return scheduler?.yield ? scheduler.yield() : new Promise((done) => setTimeout(done, 0))
}

/**
 * A picture's bytes by what they are (`digest`): by the browser's own hash where it has one (`crypto.subtle`, on a
 * thread of its own, a megabyte's atlas a model in a few milliseconds the page's thread went without), else here
 */
async function digestOf(bytes: Uint8Array): Promise<string> {
	const subtle = globalThis.crypto?.subtle
	if (!subtle) return digest(bytes)
	const hash = new Uint8Array(await subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>))
	let hex = ''
	for (let i = 0; i < hash.length; i++) hex += hash[i].toString(16).padStart(2, '0')
	return `${bytes.length}:${hex}`
}

function digest(bytes: Uint8Array): string {
	// (every byte, two sums of them: a large atlas that differs in one texel is another picture, as the client's)
	let hash = 0x811c9dc5
	let other = 0x9e3779b9
	for (let i = 0; i < bytes.length; i++) {
		hash = Math.imul(hash ^ bytes[i], 0x01000193)
		other = Math.imul(other ^ bytes[i], 0x85ebca6b) + i
	}
	return `${bytes.length}:${(hash >>> 0).toString(16)}:${(other >>> 0).toString(16)}`
}

/** The animation files a model's look names: what its kinds and casts are played with, and those it lists */
export function animationFilesOf(def: ModelDef): string[] {
	const names = [...Object.values(def.animations ?? {}), ...Object.values(def.casts ?? {}), ...Object.keys(def.animationFiles ?? {})]
	return [...new Set(names)].filter((name) => !!name && isAnimationFile(name))
}

/** The model a look's `ModelDef` is drawn with: its file, what it holds, the clips laid on it, how it is painted */
export const modelKey = (def: ModelDef): string =>
	`${def.src}${(def.hold ?? []).map((held) => `+${held.src}@${held.at}${held.team?.length ? `#${held.team.join(';')}` : ''}`).join('')}${def.clipsFile ? `~${def.clipsFile}` : ''}${animationFilesOf(
		def
	)
		.map((file) => `~${file}${def.animationFiles?.[file]?.bones ? JSON.stringify(def.animationFiles[file].bones) : ''}`)
		.join(
			''
		)}${def.hide?.length ? `-${def.hide.join(',')}` : ''}${def.team?.length ? `#${def.team.join(';')}*${(def.tint ?? []).join(',')}${def.teamWorn ? `~${def.teamWorn}` : ''}` : ''}${def.glow === undefined ? '' : `^${JSON.stringify(def.glow)}`}${def.material ? `&${modelMaterialsKey(def)}` : ''}${def.merge === false ? '!parts' : ''}${def.fileColours ? '*file' : ''}`

/**
 * The units' models on the renderer: each loaded once for its key, its batches drawn for every unit of it
 *
 * @beta
 */
export class UnitModels {
	private readonly loading = new Map<string, Promise<UnitModel>>()
	private readonly ready = new Map<string, UnitModel>()
	private readonly failed = new Set<string>()
	private readonly files = new Map<string, Promise<ArrayBuffer>>()
	/** Each file of clips by its nodes' names, read once: every rig it is laid on plays its keys (`layClips`) */
	private readonly namedFiles = new Map<string, Promise<NamedClips>>()
	/** Files of clips laid on a model's file from now on (`setClips`), in the order laid: each as it is now, or bytes previewed */
	private readonly laidClips = new Map<string, Map<string, Uint8Array | undefined>>()
	/** Animation files laid on a model's file at run time (`setAnimation`), each by its table of bones */
	private readonly laidAnimations = new Map<string, Map<string, AnimationFileDef>>()

	/**
	 * Lays an animation file on a model's file at run time (the client's `ModelLibrary.setAnimation`, `client.applyAnimation`),
	 * as it is now and by its table of bones; with `null`, none of it. A clip of the model by the file's path from now on,
	 * its marks and loop on a look that says none; every model of the file read anew: resolves as `setClips` does
	 */
	async setAnimation(src: string, file: string, how: AnimationFileDef | null = {}): Promise<{ keys: Set<string>; retire(): void } | undefined> {
		let laid = this.laidAnimations.get(src)
		laid?.delete(file)
		if (how !== null) {
			if (!laid) this.laidAnimations.set(src, (laid = new Map()))
			laid.set(file, how)
			// (the file as it is now)
			this.files.delete(file)
		}
		return this.reread([...this.made].filter(([, made]) => made.def.src === src))
	}
	private readonly pictures = new Map<string, Promise<Picture>>()
	private readonly clipFiles = new Map<string, Clip[]>()
	private readonly owned: { dispose(): void }[] = []
	/** What each model read is made of on the card, and the files it was read from, by its key: what a file changed on disk reads again (`reload`) */
	private readonly made = new Map<string, { def: ModelDef; owned: { dispose(): void }[]; files: Set<string>; pictures?: Set<string> }>()
	private white?: Promise<Picture>
	private disposed = false
	/** The clips baked beside each model's kinds' (the clips its looks swing and cast with) */
	extraClips: (def: ModelDef) => readonly string[] = () => []
	/** A picture's pixels as they are stored, the top row first: what the cells of an owner's colour are measured on. The page's canvas where left out */
	pixelsOf?: (bytes: Uint8Array, mime: string) => Promise<{ data: Uint8Array | Uint8ClampedArray; width: number; height: number }>

	constructor(
		private readonly renderer: Renderer,
		private readonly assets: UnitAssets,
		private readonly poses: PoseRows,
		private readonly capacity: { skeletons: number; copies: number; shadows: PartShadows; velocity?: boolean; holes?: unknown; unseen?: boolean },
		/** The repeating pictures what a model's file says so of is laid over with (`GameView.world.surfaces`): none, and nothing is */
		private readonly laidWith?: Surfaces,
		/** How what moves is told from the land (`GameView.units.standOut`): as it is made, where left out */
		private readonly standOut?: StandOut
	) {}

	/** A model there to draw now */
	loaded(def: ModelDef): UnitModel | undefined {
		return this.ready.get(modelKey(def))
	}

	/** Whether a model could not be read: one never to be drawn */
	missing(def: ModelDef): boolean {
		return this.failed.has(modelKey(def))
	}

	/**
	 * A model's pieces as numbers on the processor, each with the piece it is drawn as (its skin's vertices, joints,
	 * weights and triangles): what a shatter cuts (`shatter.ts`). Read again from its file the first time, then kept
	 */
	surfaceOf(model: UnitModel): Promise<{ piece: ModelPiece; skinned: SkinnedPiece }[]> {
		let surface = this.surfaces.get(model)
		if (!surface) {
			const def = this.made.get(model.key)?.def
			surface = def
				? this.file(def.src).then((bytes) => {
						const file = parseSkinnedGlb(bytes, { rigid: this.poses.joints, hide: def.hide, merge: def.merge !== false })
						const out: { piece: ModelPiece; skinned: SkinnedPiece }[] = []
						for (const skinned of file.pieces) {
							const piece =
								model.pieces.find((each) => each.name === skinned.material.name && each.part === skinned.part) ??
								model.pieces.find((each) => each.name === skinned.material.name)
							if (piece && skinned.indices.length) out.push({ piece, skinned })
						}
						return out
					})
				: Promise.resolve([])
			this.surfaces.set(model, surface)
		}
		return surface
	}
	private readonly surfaces = new WeakMap<UnitModel, Promise<{ piece: ModelPiece; skinned: SkinnedPiece }[]>>()

	/** Told of each model built, its file and the milliseconds from its ask to its batches made (the first-seen report's) */
	onBuilt?: (src: string, ms: number) => void

	/** A model, once its files are read and on the card */
	load(def: ModelDef): Promise<UnitModel> {
		const key = modelKey(def)
		let loading = this.loading.get(key)
		if (!loading) {
			const made = { def, owned: [], files: new Set<string>(), pictures: new Set<string>() }
			this.made.set(key, made)
			const started = performance.now()
			loading = this.read(def, key, made).then(
				(model) => {
					this.ready.set(key, model)
					this.onBuilt?.(def.src, performance.now() - started)
					return model
				},
				(error) => {
					this.failed.add(key)
					throw error
				}
			)
			this.loading.set(key, loading)
		}
		return loading
	}

	private file(src: string): Promise<ArrayBuffer> {
		let file = this.files.get(src)
		if (!file) {
			file = readModelFile(this.assets.modelUrl(src), src)
			this.files.set(src, file)
		}
		return file
	}

	/** A picture a look's material names, by its path in `textures/` (`MaterialDef.texture`): none, said once, where it cannot be read */
	private async namedPicture(path: string, of: string, pictures?: Set<string>): Promise<Picture | undefined> {
		const url = this.assets.textureUrl?.(path)
		if (!url) {
			sayOnce(
				`${of}: its look's material names the picture ${path}, but the units' assets read no pictures (UnitAssets.textureUrl): the file's is drawn`
			)
			return undefined
		}
		try {
			const response = await fetch(url)
			if (!response.ok) throw new Error(`${response.status}`)
			const bytes = new Uint8Array(await response.arrayBuffer())
			const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase()
			const key = await digestOf(bytes)
			pictures?.add(key)
			return await this.pictureOf(bytes, ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png', key)
		} catch (error) {
			sayOnce(`${of}: the picture ${path} its look's material names could not be read: the file's is drawn`, error)
			return undefined
		}
	}

	private async pictureOf(bytes: Uint8Array, mime: string, known?: string): Promise<Picture> {
		const key = known ?? (await digestOf(bytes))
		let made = this.pictures.get(key)
		if (!made) {
			// (turned upside down here, as the renderer turns a picture over when it takes it; its colours as stored)
			made = createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }), {
				premultiplyAlpha: 'none',
				colorSpaceConversion: 'none',
				imageOrientation: 'flipY'
			}).then((bitmap) => this.renderer.picture(bitmap).finally(() => bitmap.close?.()))
			this.pictures.set(key, made)
		}
		return made
	}

	/** A picture's pixels, read on a canvas of the page */
	private async pixels(bytes: Uint8Array, mime: string): Promise<{ data: Uint8Array | Uint8ClampedArray; width: number; height: number }> {
		if (this.pixelsOf) return this.pixelsOf(bytes, mime)
		const bitmap = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }), {
			premultiplyAlpha: 'none',
			colorSpaceConversion: 'none'
		})
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
		const context = canvas.getContext('2d', { willReadFrequently: true })!
		context.drawImage(bitmap, 0, 0)
		const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height)
		bitmap.close()
		return { data, width, height }
	}

	/**
	 * Lets go of a model nothing draws any more (the client's `ModelLibrary.release`): its batches, geometries and
	 * blocks, and each picture it shows but where another model still shows it (a pack's atlas in every model of it),
	 * the picture with the last of them; read anew if it is asked for again. Whether there was one to let go of. Its
	 * units are the caller's to have drawn otherwise first (`UnitsView.release`)
	 */
	release(def: ModelDef): boolean {
		const key = modelKey(def)
		const model = this.ready.get(key)
		const made = this.made.get(key)
		if (!model || !made) return false
		for (const set of model.all) set.dispose()
		for (const each of made.owned) each.dispose()
		this.ready.delete(key)
		this.loading.delete(key)
		this.made.delete(key)
		for (const picture of made.pictures ?? []) {
			if ([...this.made.values()].some((other) => other.pictures?.has(picture))) continue
			// (freed on the card: no model draws it any more)
			void this.pictures.get(picture)?.then(
				(made) => made.dispose(),
				() => undefined
			)
			this.pictures.delete(picture)
		}
		return true
	}

	/** How many pictures are kept for the models now */
	get pictureCount(): number {
		return this.pictures.size
	}

	/**
	 * Files changed on disk (`hotFiles`, their addresses new by `Assets.changed`): every model read from one of them
	 * (its own, what it holds, its clips, its levels) read anew, the one there was kept to draw until it is let go of
	 * (`retire`), and kept as it is where the new file does not load (a save caught half written); one that could not
	 * be read before is asked again. Resolves with the keys of the models to draw again (`modelKey`): undefined where
	 * no model was read from them
	 */
	async reload(files: readonly string[]): Promise<{ keys: Set<string>; retire(): void } | undefined> {
		const changed = new Set(files)
		for (const src of changed) this.files.delete(src)
		for (const shared of [...this.clipFiles.keys()]) if (changed.has(shared.slice(0, shared.lastIndexOf('|')))) this.clipFiles.delete(shared)
		for (const src of changed) this.namedFiles.delete(src)
		return this.reread([...this.made].filter(([, made]) => [...made.files].some((src) => changed.has(src))))
	}

	/**
	 * Lays a file of clips on a model's file again, for what is drawn of it from now on (the client's
	 * `ModelLibrary.setClips`): the file as it is now, the bytes given (a preview, under any name, of what is not
	 * written yet), or with `null` none of it. Every model of the file read anew as `reload` reads it: resolves with the
	 * keys of the models to draw again, and what lets go of the ones before
	 */
	async setClips(src: string, file: string, data?: Uint8Array | null): Promise<{ keys: Set<string>; retire(): void } | undefined> {
		let laid = this.laidClips.get(src)
		laid?.delete(file)
		if (data !== null) {
			if (!laid) this.laidClips.set(src, (laid = new Map()))
			laid.set(file, data)
			if (!data) {
				this.files.delete(file)
				this.namedFiles.delete(file)
				for (const shared of [...this.clipFiles.keys()]) if (shared.slice(0, shared.lastIndexOf('|')) === file) this.clipFiles.delete(shared)
			}
		}
		return this.reread([...this.made].filter(([, made]) => made.def.src === src))
	}

	/** A file of clips by its nodes' names, read once */
	private named(src: string): Promise<NamedClips> {
		let named = this.namedFiles.get(src)
		if (!named) {
			named = this.file(src).then(namedClipsOf)
			named.catch(() => this.namedFiles.delete(src))
			this.namedFiles.set(src, named)
		}
		return named
	}

	/** A file of clips laid on a rig, read once for every model of the same nodes: none, said, where it does not load */
	private async clipsOf(src: string, rig: Rig, of: string): Promise<Clip[]> {
		const shared = `${src}|${rig.names.join(',')}`
		let laid = this.clipFiles.get(shared)
		if (!laid) {
			try {
				laid = layClips(await this.named(src), rig)
			} catch (error) {
				clientLog.error('models', `${of}: its file of clips ${src} could not be read: the model is drawn without it`, { error: errorFields(error) })
				this.files.delete(src)
				return []
			}
			this.clipFiles.set(shared, laid)
		}
		return laid
	}

	/** These models read anew (`reload`, `setClips`): the one there was kept to draw until it is let go of, and kept as it is where the new does not read */
	private async reread(
		touched: [string, { def: ModelDef; owned: { dispose(): void }[]; files: Set<string>; pictures?: Set<string> }][]
	): Promise<{ keys: Set<string>; retire(): void } | undefined> {
		if (!touched.length) return undefined
		const keys = new Set<string>()
		const old: { model?: UnitModel; owned: { dispose(): void }[] }[] = []
		await Promise.all(
			touched.map(async ([key, made]) => {
				const fresh = { def: made.def, owned: [] as { dispose(): void }[], files: new Set<string>(), pictures: new Set<string>() }
				try {
					// (one still being read as it was: that first, or it would take the new one's place as it comes, its triangles gone)
					await this.loading.get(key)?.catch(() => undefined)
					const model = await this.read(made.def, key, fresh)
					if (this.disposed) return
					old.push({ model: this.ready.get(key), owned: (this.made.get(key) ?? made).owned })
					this.made.set(key, fresh)
					this.ready.set(key, model)
					this.loading.set(key, Promise.resolve(model))
					this.failed.delete(key)
					keys.add(key)
				} catch (error) {
					for (const each of fresh.owned) each.dispose()
					for (const src of fresh.files) made.files.add(src)
					clientLog.warn('models', `${made.def.src} changed on disk and could not be read again: it is drawn as it was`, {
						error: errorFields(error)
					})
				}
			})
		)
		return {
			keys,
			retire: () => {
				for (const { model, owned } of old) {
					for (const set of model?.all ?? []) set.dispose()
					for (const each of owned) each.dispose()
				}
			}
		}
	}

	private async read(
		def: ModelDef,
		key: string,
		made: { owned: { dispose(): void }[]; files: Set<string>; pictures?: Set<string> }
	): Promise<UnitModel> {
		const { renderer, poses } = this
		const owned = made.owned
		const readFile = (src: string): Promise<ArrayBuffer> => {
			made.files.add(src)
			return this.file(src)
		}
		// (with its parts by name where its look says not merged: `ModelDef.merge`)
		const bytes = await readFile(def.src)
		await loadTurn()
		const file = parseSkinnedGlb(bytes, { rigid: poses.joints, hide: def.hide, merge: def.merge !== false })
		// (the page's thread let go of between the long steps of a read: the file read, its clips laid, its clips baked,
		// each a few milliseconds of a character's, a frame drawn between them rather than one frame held for them all)
		await yieldTask()
		const { rig } = file
		// the rows of the poses its rig is posed in: as wide as its joints need (`PoseRows.for`); a vertex's four joints
		// a byte each on the card (`quantizedSkin`): 256 joints at most
		if (rig.joints.length > 256)
			throw new Error(`${def.src} has ${rig.joints.length} joints: a vertex's joints are a byte each on this renderer (256 at most)`)
		const rows = poses.for(rig.joints.length)
		// its file of clips first (the first of a name wins), then its animation files, then its rig's, then the file's own
		const folder = def.src.slice(0, def.src.lastIndexOf('/') + 1)
		const clips = new Map<string, Clip>()
		const lay = async (src: string): Promise<void> => {
			const shared = `${src}|${rig.names.join(',')}`
			let laid = this.clipFiles.get(shared)
			made.files.add(src)
			if (!laid) this.clipFiles.set(shared, (laid = layClips(await this.named(src), rig)))
			for (const clip of laid) if (!clips.has(clip.name)) clips.set(clip.name, clip)
		}
		// the files of clips laid on it from now on (`setClips`), the last laid first: a file as it is now, or bytes previewed
		const extra = [...(this.laidClips.get(def.src) ?? [])].reverse()
		for (const [name, bytes] of extra) {
			made.files.add(name)
			const laid = bytes ? layClips(namedClipsOf(bytes.slice().buffer), rig) : await this.clipsOf(name, rig, def.src)
			for (const clip of laid) if (!clips.has(clip.name)) clips.set(clip.name, clip)
		}
		// its own file of clips: one that does not load is said, and the model drawn without it (the client's)
		if (def.clipsFile && !this.laidClips.get(def.src)?.has(def.clipsFile)) {
			made.files.add(def.clipsFile)
			for (const clip of await this.clipsOf(def.clipsFile, rig, def.src)) if (!clips.has(clip.name)) clips.set(clip.name, clip)
		}
		// its animation files, the look's and those laid at run time (`setAnimation`): one that does not load, or none of
		// whose bones is the model's, is said and the model drawn without it (the client's); its marks and loop on a look
		// that says none
		const laidAnimations = this.laidAnimations.get(def.src)
		for (const name of new Set([...animationFilesOf(def), ...(laidAnimations?.keys() ?? [])])) {
			if (clips.has(name)) continue
			try {
				const bytes = await readFile(name)
				const clip = retargetedClip(bytes, rig, file.nodes, name, def.animationFiles?.[name]?.bones ?? laidAnimations?.get(name)?.bones)
				if (!clip) throw new Error(`${name}: none of its bones is a bone of ${def.src}: say which is which (animationFiles.bones)`)
				clips.set(name, clip)
				const said = animationFileDef(bytes)
				if (said) (def.clips ??= {})[name] ??= said
			} catch (error) {
				clientLog.error('models', `${def.src}: its animation file ${name} could not be laid on it: the model is drawn without it`, {
					error: errorFields(error)
				})
				this.files.delete(name)
			}
		}
		for (const name of file.clipFiles) await lay(`${folder}${name}`)
		for (const clip of file.clips) if (!clips.has(clip.name)) clips.set(clip.name, clip)

		// its own pieces, and those of what it holds, each with the pictures of its own file
		const drawn: {
			piece: SkinnedPiece
			picture?: Picture
			shine?: Picture
			normal?: Picture
			bytes?: { bytes: Uint8Array; mime: string }
			held: boolean
			said?: MaterialDef
			team?: ModelDef['team']
		}[] = []
		// (each picture it shows kept by what it is, and noted as its: let go of with the last model that shows it, `release`)
		const pictureOf = async (bytes: Uint8Array, mime: string) => {
			const key = await digestOf(bytes)
			made.pictures?.add(key)
			return this.pictureOf(bytes, mime, key)
		}
		const own = await Promise.all(file.images.map((image) => pictureOf(image.bytes, image.mime)))
		for (const piece of file.pieces) {
			const { image, emissiveImage } = piece.material
			// a look's own say of the material (`ModelDef.material`): its pictures in place of the file's
			const said = materialDefOf(def, piece.material.name)
			const texture = said?.texture ? await this.namedPicture(said.texture, def.src, made.pictures) : undefined
			const shineOf = said?.emissiveTexture ? await this.namedPicture(said.emissiveTexture, def.src, made.pictures) : undefined
			const normal = said?.normalTexture ? await this.namedPicture(said.normalTexture, def.src, made.pictures) : undefined
			drawn.push({
				piece,
				picture: texture ?? (image === undefined ? undefined : own[image]),
				shine: shineOf ?? (emissiveImage === undefined ? undefined : own[emissiveImage]),
				normal,
				bytes: texture ? undefined : image === undefined ? undefined : file.images[image],
				held: false,
				said,
				team: def.team
			})
		}
		for (const held of def.hold ?? []) {
			const item = parseGlb(await readFile(held.src))
			const bound = boundTo(rig, held.at, item.pieces)
			if (!bound) continue
			const theirs = await Promise.all(item.images.map((image) => pictureOf(image.bytes, image.mime)))
			for (const piece of bound)
				drawn.push({
					piece,
					picture: piece.material.image === undefined ? undefined : theirs[piece.material.image],
					shine: piece.material.emissiveImage === undefined ? undefined : theirs[piece.material.emissiveImage],
					// (its picture's own cells take the owner's colour, where the look names any)
					bytes: held.team?.length && piece.material.image !== undefined ? item.images[piece.material.image] : undefined,
					held: true,
					team: held.team
				})
		}
		this.white ??= renderer.picture(new ImageData(new Uint8ClampedArray([255, 255, 255, 255]), 1, 1))
		const white = await this.white
		const posesTexture = await rows.ready
		// which layer each of its file's surfaces is, once their pictures are there
		const layers = this.laidWith && file.surfaces?.map((name) => this.laidWith!.layerOf(name))
		if (layers) await this.laidWith!.ready
		const laidOver = (piece: SkinnedPiece): boolean => !!layers && !!piece.surfaces && !!this.laidWith?.resource
		// the cells of its own pictures, and of what it holds, that take the owner's colour: each one's mean, by the picture
		const team = drawn.some((each) => each.team?.length)
		const cellsOf = new Map<Uint8Array, Float32Array>()
		if (team)
			for (const { bytes, team: cells } of drawn) {
				if (!bytes || !cells?.length || cellsOf.has(bytes.bytes)) continue
				const pixels = await this.pixels(bytes.bytes, bytes.mime)
				cellsOf.set(bytes.bytes, teamCells(pixels.data, pixels.width, pixels.height, cells, def.tint, def.teamWorn))
			}
		if (this.disposed) throw new Error('the units were let go of')

		// its rest's sphere, made larger for where its clips carry it: what a copy is culled by
		const centre: [number, number, number] = [(file.min[0] + file.max[0]) / 2, (file.min[1] + file.max[1]) / 2, (file.min[2] + file.max[2]) / 2]
		const reach = (Math.hypot(file.max[0] - file.min[0], file.max[1] - file.min[1], file.max[2] - file.min[2]) / 2) * POSED_REACH
		const geometryOf = (piece: SkinnedPiece, surfaced: boolean): Geometry => {
			// (a lighter level that says nothing of surfaces, one the game has no picture of: of none)
			const surface = surfaced ? new Float32Array((piece.positions.length / 3) * SURFACE_FLOATS) : undefined
			if (surface)
				for (let i = 0; i < surface.length; i += SURFACE_FLOATS)
					surface.set([piece.surfaces?.[i] ?? 0, piece.surfaces?.[i + 1] ?? 0, layers?.[piece.surfaces?.[i + 2] ?? -1] ?? -1], i)
			const geometry = renderer.geometry({
				positions: piece.positions,
				indices: piece.indices,
				normals: piece.normals,
				uvs: piece.uvs,
				// (a byte a joint and a byte a weight: a quarter of what floats took)
				streams: { ...quantizedSkin(piece.joints, piece.weights), ...(surface && { surface }) }
			})
			geometry.bounds(centre, reach)
			owned.push(geometry)
			return geometry
		}
		const pbr = def.materials === 'pbr'
		const pieces: ModelPiece[] = drawn.map(({ piece, picture, shine, bytes, held, said, normal }) => {
			// what the look says of it over what its file says: its colour (its picture's times it), what it shines with,
			// both sides (`materialSaid`)
			const own = held ? piece.material : fileMaterial(def, piece.material)
			const material: SaidMaterial = said ? materialSaid(own, said, def.src, pbr) : own
			const cutout = !!picture && material.alpha === 'cutout'
			const cells = bytes && cellsOf.get(bytes.bytes)
			const data = new Float32Array(team ? TEAM_MATERIAL_FLOATS : MODEL_MATERIAL_FLOATS)
			data.set([
				material.colour[0],
				material.colour[1],
				material.colour[2],
				cutout ? ALPHA_CUT : 0,
				material.emissive[0],
				material.emissive[1],
				material.emissive[2],
				material.doubleSided ? 1 : 0
			])
			const { highlight, surface } = highlightsOf(material, pbr)
			data.set(highlight, MODEL_HIGHLIGHT_AT)
			data.set(surface, MODEL_SURFACE_AT)
			if (material.rim) data.set(rimOf(material.rim), MODEL_RIM_AT)
			const soft = cutout && material.soft === true
			if (cells) {
				data.set(cells, MODEL_MATERIAL_FLOATS)
				data[MODEL_WORN_AT] = def.teamWorn ?? 0
			}
			const uniforms = renderer.uniforms(data)
			uniforms.write()
			owned.push(uniforms)
			const standsOut = clips.size > 0 && this.standOut
			if (standsOut) owned.push(standsOut.add(uniforms, !!material.rim))
			return {
				geometry: geometryOf(piece, !held && !!picture && laidOver(piece)),
				...(!held && !!picture && laidOver(piece) && { surfaced: true }),
				uniforms,
				picture: picture ?? white,
				cutout,
				twoSided: material.doubleSided,
				name: material.name,
				...(piece.part !== undefined && { part: piece.part }),
				held,
				triangles: piece.indices.length / 3,
				emissive: shines(material.emissive) ? material.emissive : undefined,
				// (read with the uvs: of a piece with any)
				// (none where its look puts it out: what it shines with said black)
				shine: piece.uvs && !(said?.emissive && !shines(said.emissive)) ? shine : undefined,
				blend: soft || material.opacity !== undefined,
				...(soft && { soft }),
				...((material.rim || standsOut) && { rim: true }),
				normal: piece.uvs ? normal : undefined,
				// (its file's picture as its file samples it; one its look names by its path, as the renderer does)
				...(!said?.texture && material.sampling && { sampling: material.sampling })
			}
		})

		// the clips its kinds are played with, baked: the rows the copies drawn from afar show
		let baked: UnitModel['baked']
		const still = clips.size === 0
		await yieldTask()
		const frames = still ? bakeRest(rig) : bakeClips(rig, clips, bakedNames(def, this.extraClips(def)))
		if (frames) {
			const texture = await renderer.texture({ label: `${def.src}, baked`, width: rig.joints.length * 4, height: frames.rows, format: 'rgba32float' })
			texture.write(frames.data)
			owned.push(texture)
			baked = { frames, texture }
		}
		if (this.disposed) throw new Error('the units were let go of')

		const materials = new Map<string, Material>()
		const night = (): number => this.nightNow
		const sets = new Map<string, Copies[]>()
		const all: Copies[] = []
		const { capacity } = this
		// a model no larger than what the shadows take for small leaves them far from the eye, as a unit of parts does
		const { small, near, smallFade } = capacity.shadows
		const smallCasts =
			Math.max(file.max[0] - file.min[0], file.max[1] - file.min[1], file.max[2] - file.min[2]) * def.scale > small
				? undefined
				: { near, fade: smallFade }
		/** A piece's material for a way of drawing and a variant: one for every level and every batch of it */
		const materialOf = (piece: ModelPiece, fromBake: boolean, variant: string): Material => {
			// (the see-through's holes where there are any to bind: a `hole` variant asked for without is dithered alone)
			const holed = variant.includes('hole') && this.capacity.holes !== undefined
			const own = holed ? variant : variant.replace('hole', '').trim()
			const flags =
				`${fromBake ? 'baked ' : ''}${piece.cutout ? 'cutout ' : ''}${team ? 'team ' : ''}${piece.shine ? 'shine ' : ''}${piece.normal ? 'normal ' : ''}${piece.blend ? 'blend ' : ''}${piece.soft ? 'soft ' : ''}${piece.rim ? 'rim ' : ''}${own}`.trim()
			// (a piece's material is its own whatever the level: by its uniforms)
			const which = `${pieces.findIndex((each) => each.uniforms === piece.uniforms)}|${flags}`
			let material = materials.get(which)
			if (!material) {
				material = renderer.kindMaterial(piece.surfaced ? UNIT_MODEL_SURFACED : UNIT_MODEL, {
					flags,
					bindings: [
						...(piece.shine ? MODEL_SHINE_BINDINGS : MODEL_BINDINGS),
						...(piece.normal ? [MODEL_NORMAL_BINDING] : []),
						...(holed ? [seeHolesBinding(MODEL_HOLES_AT)] : []),
						...(piece.surfaced ? MODEL_SURFACES_BINDINGS : [])
					],
					resources: {
						...(holed && { seeHoles: this.capacity.holes }),
						look: piece.uniforms.resource,
						poses: (fromBake ? baked!.texture : posesTexture).resource,
						picture: piece.picture.resource,
						pictureSampler: renderer.sampler(piece.sampling),
						...(piece.shine && { shinePicture: piece.shine.resource }),
						...(piece.normal && { normalPicture: piece.normal.resource }),
						...(piece.surfaced && { surfaces: this.laidWith!.resource, surfaceSampler: renderer.samplers.picture })
					},
					backFaceCulling: !piece.twoSided,
					// (less than opaque: blended after the ground's marks, before the effects; out of the velocity)
					...(piece.blend && { blend: true, order: UNIT_BLEND_ORDER })
				})
				materials.set(which, material)
			}
			return material
		}
		const levels: ModelPiece[][] = [pieces]
		// what a pick tries a ray against: worked out in a task of its own (a few milliseconds a model, which the first pick
		// would hold its frame for), again once a lighter level is there
		const heldPieces = drawn.filter((each) => each.held).map(({ piece }) => drawnPiece(piece))
		let picked: { pieces?: DrawnPiece[]; mesh?: DrawnMesh; triangles: number } = {
			pieces: [...drawn.filter((each) => !each.held).map(({ piece }) => drawnPiece(piece)), ...heldPieces],
			triangles: file.triangles
		}
		const pickable = (): void => void yieldTask().then(() => model.drawnMesh())
		const levelOf = new Map<string, number | undefined>()
		const points = new Map<string, ModelPoint | undefined>()
		const model: UnitModel = {
			key,
			rig,
			poses: rows,
			bones: maskBonesOf(rig),
			pieces,
			clips,
			clipNames: [...clips.keys()],
			baked,
			still,
			team,
			min: file.min,
			max: file.max,
			triangles: drawn.reduce((sum, { piece }) => sum + piece.indices.length / 3, 0),
			levels,
			level: (src) => {
				if (levelOf.has(src)) return levelOf.get(src)
				levelOf.set(src, undefined)
				// its triangles by its materials' names with the model's own materials, and what the model holds as it is
				readFile(src)
					.then((bytes) => {
						if (this.disposed) return
						const lighter = parseSkinnedGlb(bytes, { rigid: poses.joints, hide: def.hide })
						if (
							lighter.rig.joints.length !== rig.joints.length ||
							lighter.rig.joints.some((node, joint) => lighter.rig.names[node] !== rig.names[rig.joints[joint]])
						)
							throw new Error("its joints are not the model's")
						const made: ModelPiece[] = []
						for (const piece of lighter.pieces) {
							const like = pieces.find((each) => !each.held && each.name === piece.material.name) ?? pieces.find((each) => !each.held)
							if (like) made.push({ ...like, geometry: geometryOf(piece, !!like.surfaced), triangles: piece.indices.length / 3 })
						}
						for (const piece of pieces) if (piece.held) made.push(piece)
						if (lighter.triangles < picked.triangles) {
							picked = { pieces: [...lighter.pieces.map(drawnPiece), ...heldPieces], triangles: lighter.triangles }
							pickable()
						}
						levelOf.set(src, levels.push(made) - 1)
					})
					.catch(() => levelOf.set(src, 0))
				return undefined
			},
			drawnMesh: () => {
				if (picked.pieces) picked = { mesh: drawnMeshOf(picked.pieces, rig), triangles: picked.triangles }
				return picked.mesh!
			},
			point: (name, offset) => {
				const key = offset ? `${name}|${offset.join(',')}` : name
				if (!points.has(key)) points.set(key, pointOn(rig, def, name, offset))
				return points.get(key)
			},
			all,
			glowing: [],
			glow: def.glow,
			sets(fromBake, variant, level = 0, drawnFor = 'both') {
				const way = `${fromBake ? 'baked' : 'posed'}|${variant}|${level}|${drawnFor}`
				let made = sets.get(way)
				if (made) return made
				made = levels[level].map((piece) => {
					const material = materialOf(piece, fromBake, variant)
					const size = fromBake ? capacity.copies : capacity.skeletons
					// (what stands whole and casts for itself is most of them, at any level: the others begin a quarter as long)
					const set = new Copies(renderer, piece.geometry, material, variant || drawnFor !== 'both' ? Math.max(8, size >> 2) : size, {
						castsShadows: drawnFor !== 'view',
						seen: drawnFor !== 'shadow',
						moving: true,
						// (never a blended piece: asked for by name it would be drawn there, over the motion of what is behind it)
						velocity: !piece.blend && (capacity.velocity ?? true),
						smallCasts,
						caster: UNIT_CASTER
					})
					// what its material is made to shine with glows past its edges, as its look says (`glow.ts`)
					if (piece.emissive && drawnFor !== 'shadow') {
						model.glowing.push({ set, emissive: piece.emissive })
						set.glow(glowColour(piece.emissive, def.glow, night()))
					}
					return set
				})
				sets.set(way, made)
				all.push(...made)
				return made
			}
		}
		// the pipelines of its variants made ahead, off the frame, the layers' with them (`Renderer.prepare`): the plain
		// one, which a unit first drawn with a skeleton of its own up close or as a baked copy afar is drawn with; the one
		// that leaves pixels out, which the first unit half there (unseen by its enemies, seen through, fading) is; and the
		// see-through likeness of a unit (`client.ghost`: its pieces blended, every face but the back ones), the same
		// variants blended. A pipeline first made as a frame draws it is made on the GPU process's own thread, and the
		// frame waits for it (a few milliseconds from the driver's cache, a quarter of a second without)
		const variants = ['', 'dither', ...(this.capacity.holes === undefined ? [] : ['dither hole']), ...(this.capacity.unseen ? ['dither veil'] : [])]
		for (const piece of pieces)
			for (const like of piece.blend ? [piece] : [piece, { ...piece, blend: true, twoSided: false }])
				for (const fromBake of baked ? [false, true] : [false])
					for (const variant of variants) void renderer.prepare?.(materialOf(like, fromBake, variant))
		pickable()
		return model
	}

	/**
	 * How far into the night it is, 0 by day to 1 once the lamps are fully up: what a model that glows by the hour
	 * glows with (`ModelGlow.night`)
	 */
	get night(): number {
		return this.nightNow
	}
	set night(night: number) {
		if (night === this.nightNow) return
		this.nightNow = night
		for (const model of this.ready.values()) for (const { set, emissive } of model.glowing) set.glow(glowColour(emissive, model.glow, night))
	}
	private nightNow = 0

	/** Once a frame, after every unit is placed and posed */
	flush(): void {
		for (const model of this.ready.values()) for (const set of model.all) set.flush()
	}

	/**
	 * How many models are ready, their batches and the copies in them, and how many times a batch that filled was made
	 * again twice as long
	 */
	get stats(): { models: number; batches: number; copies: number; grown: number } {
		let batches = 0
		let copies = 0
		let grown = 0
		for (const model of this.ready.values())
			for (const set of model.all) {
				batches++
				copies += set.count
				grown += set.grown
			}
		return { models: this.ready.size, batches, copies, grown }
	}

	/** Takes away every model's batches and what was made for them on the card */
	dispose(): void {
		this.disposed = true
		for (const model of this.ready.values()) for (const set of model.all) set.dispose()
		for (const each of this.owned) each.dispose()
		this.owned.length = 0
		for (const made of this.made.values()) for (const each of made.owned) each.dispose()
		this.made.clear()
		this.ready.clear()
		for (const picture of this.pictures.values())
			void picture.then(
				(made) => made.dispose(),
				() => undefined
			)
		this.pictures.clear()
		void this.white?.then(
			(made) => made.dispose(),
			() => undefined
		)
	}
}

/** What is said once, by what it says */
const said = new Set<string>()
function sayOnce(message: string, error?: unknown): void {
	if (said.has(message)) return
	said.add(message)
	clientLog.warn('models', message, error === undefined ? undefined : { error: errorFields(error) })
}

/** A material as the model's file has it: the colour it multiplies its picture by too, where the look asks for it (`ModelDef.fileColours`) */
export const fileMaterial = (def: ModelDef, material: ModelMaterial): ModelMaterial =>
	def.fileColours && material.pictureColour ? { ...material, colour: material.pictureColour } : material

/**
 * A material of a model's file with what its look says over it (`materialSaid`): its colour, what it shines with, its
 * sides, and what the units' kind draws of the rest: the highlights' colour of a standard one (`specular`), the metal
 * and the roughness of a PBR one (`ModelDef.materials: 'pbr'`), a normal map by its path, how opaque it is
 *
 * @internal
 */
export interface SaidMaterial extends ModelMaterial {
	specular?: [number, number, number]
	metallic?: number
	roughness?: number
	/** How opaque, under 1: blended after the rest (the variant `blend`) */
	opacity?: number
	normalTexture?: string
	/** An edge of light round it (the variant `rim`) */
	rim?: MaterialRim
	/** Its picture's alpha blended, not cut (the variant `soft`) */
	soft?: boolean
}

/**
 * An edge of light as a material's block has it (`MODEL_RIM_AT`): its colour as bright as it is, and the power it falls off with
 *
 * @internal
 */
export function rimOf(rim: MaterialRim): [number, number, number, number] {
	const { color, strength = 1, width = 0.35 } = rim
	return [color[0] * strength, color[1] * strength, color[2] * strength, 6 - 5 * Math.min(Math.max(width, 0), 1)]
}

/** The power of a standard material's highlights (Babylon's `specularPower`) */
const SPECULAR_POWER = 64
/** What a material that is no metal reflects head on (a PBR material's F0) */
const DIELECTRIC = 0.04

/**
 * A material of a model's file with what its look says of it over it (`MaterialDef`, `ModelDef.material`), as the
 * client's `dressMaterial` dresses Babylon's: its colour (its picture's multiplied by it), what it shines with, both
 * sides drawn and lit, a normal map, how opaque (under 1, blended); a standard material's highlights (`specular`), a
 * PBR one's metal and roughness (`pbr`: the model's materials are `'pbr'`), each where the material is of that sort and
 * not otherwise
 *
 * @internal
 */
export function materialSaid(material: ModelMaterial, def: MaterialDef, _of: string, pbr = false): SaidMaterial {
	return {
		...material,
		colour: def.color ? [def.color[0], def.color[1], def.color[2]] : material.colour,
		emissive: def.emissive ? [def.emissive[0], def.emissive[1], def.emissive[2]] : material.emissive,
		doubleSided: def.backFaces ?? material.doubleSided,
		...(!pbr && def.specular && { specular: [def.specular[0], def.specular[1], def.specular[2]] as [number, number, number] }),
		...(pbr && def.metallic !== undefined && { metallic: Math.min(Math.max(def.metallic, 0), 1) }),
		...(pbr && def.roughness !== undefined && { roughness: Math.min(Math.max(def.roughness, 0), 1) }),
		...(def.alpha !== undefined && def.alpha < 1 && { opacity: Math.max(def.alpha, 0) }),
		...(def.normalTexture && { normalTexture: def.normalTexture }),
		...(def.rim && { rim: def.rim }),
		...(def.soft && { soft: true })
	}
}

/**
 * A said material's highlights and surface as the units' kind reads them (`MODEL_HIGHLIGHT_AT`, `MODEL_SURFACE_AT`):
 * a standard one's highlights in their colour at Babylon's power; a PBR one's as far as Blinn-Phong goes, what is no
 * metal reflecting a little white, a metal its own colour, the rougher the duller and the wider
 *
 * @internal
 */
export function highlightsOf(
	material: SaidMaterial,
	pbr: boolean
): { highlight: [number, number, number, number]; surface: [number, number, number, number] } {
	const opacity = material.opacity ?? 1
	if (!pbr || (material.metallic === undefined && material.roughness === undefined)) {
		const [r, g, b] = material.specular ?? [0, 0, 0]
		return { highlight: [r, g, b, SPECULAR_POWER], surface: [0, 1, opacity, 1] }
	}
	const metal = material.metallic ?? 0
	const rough = material.roughness ?? 1
	const strength = 1 - rough * 0.85
	const power = Math.pow(2, 1 + 10 * (1 - rough))
	const white = DIELECTRIC * strength
	return { highlight: [white, white, white, power], surface: [metal, strength, opacity, 1] }
}
