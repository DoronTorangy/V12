/**
 * The scenery's models on the renderer: a file read (`gltf.ts`), its pictures on the card, its triangles a geometry
 * for each look, and the materials each look is drawn with. What the client's `ModelLibrary` does for scenery,
 * where it reaches a pixel:
 * - a file's materials become the standard look (`shaders.ts`): its picture or its colour, both sides drawn and lit
 *   where the file says both, what it glows with;
 * - the parts of one look are one geometry, drawn in one go; every plain colour of a model is one geometry with
 *   its colours in its vertices (the client's `plainColored`), so a model of ten plain materials is one draw;
 * - a look alike in two files is one material (`lookOf`); a picture with the same bytes in two files is one
 *   picture on the card (the seven dry grasses of my-game share theirs);
 * - a model's lighter level (`<model>.lod<n>.glb`, made without its pictures) is drawn with its full model's
 *   materials, by their names.
 *
 * Not here: the colour of an owner painted into a picture's cells and a model's tint over its picture
 * (`ModelLibrary.paint`: buildings and units, with their task); PBR as made (`materials: 'pbr'`); a look's Node
 * Material. TODO with the units.
 */
import { type Geometry, type Material, type Picture, type Renderer, samplingKey, type Uniforms } from '@v12-engine/render'
import { loadTurn } from '#client/client/turns'
import { clientLog } from '#client/client/log'
import type { MaterialDef, ModelDef } from '#client/client/looks'
import { materialDefOf, modelMaterialsKey } from '#client/client/materialDefs'
import { simplifyIndices } from '#client/client/simplify'
import { readModelFile } from './beside'
import { shines } from './glow'
import { type ModelMaterial, openGlb, parseGlb } from './gltf'
import { MADE_HERE } from './levels'
import { type BakedImpostor, type BakedPiece, ImpostorBaker } from './impostorBake'
import {
	IMPOSTOR,
	IMPOSTOR_BINDINGS,
	IMPOSTOR_COLUMNS,
	IMPOSTOR_FLOATS,
	IMPOSTOR_ROWS,
	PLAIN_BINDINGS,
	SCENERY_FLOATS,
	SCENERY_HOLES_AT,
	SCENERY_PLAIN,
	SCENERY_SURFACED,
	SCENERY_SWAYING,
	SCENERY_TEXTURED,
	SURFACED_FLOATS,
	SURFACES_BINDINGS,
	SURFACES_DRAINED,
	SWAY_BINDING,
	TEXTURED_BINDINGS,
	TEXTURED_SHINE_BINDINGS
} from './shaders'
import { Surfaces, type SurfacesLook } from './surfaces'
import { type ModelSway, SWAY_WIND_FLOATS, swayWeights } from './sway'
import { type ModelSwing, OPENED, swingOf } from './swing'
import { seeHolesBinding } from '../units/seeThrough'
import { type WitherLook, witherDrainOf } from '../../client/wither'

/** Where the files are: the client's `Assets`, as far as scenery asks it */
export interface SceneryAssets {
	/** The address of a model's file, by its path in `models/` */
	modelUrl(src: string): string
	/** A model's lighter levels made beside it, where known (`Assets.levelsOf`) */
	levelsOf(src: string): readonly { src: string; ratio?: number }[] | undefined
	/** The address of a picture, by its path in `textures/` (`Assets.textureUrl`): its path as it is where left out */
	textureUrl?(path: string): string
}

/** A look: what triangles are drawn with. One for all that look alike, whatever files they came in */
export interface Look {
	readonly key: string
	/** Plain colours in the vertices, no picture */
	readonly plain: boolean
	readonly cutout: boolean
	readonly twoSided: boolean
	readonly picture?: Picture
	readonly colour: readonly [number, number, number, number]
	/** What it is made to shine with (its emissive colour), where it shines: what its batches glow with, times its model's say (`glow.ts`) */
	readonly emissive?: readonly [number, number, number]
	/** Moved by the map's wind (`sway.ts`): its triangles carry how far each vertex goes */
	readonly sways: boolean
	/** Laid over with the game's repeating surfaces (`surfaces.ts`): its triangles carry which, and where on them */
	readonly surfaced: boolean
	/** The material that draws it: whole, or between two levels (`fade`: the variant that leaves pixels out) */
	material(fade: boolean): Material
}

/** The triangles of one look of a model: on the card, and as numbers for what is merged from them */
export interface DrawnPiece {
	look: Look
	geometry: Geometry
	positions: Float32Array
	normals: Float32Array
	/** Two floats a vertex of a look with a picture */
	uvs?: Float32Array
	/** Three floats a vertex of a plain look */
	colours?: Float32Array
	/** Three floats a vertex of a swaying look (`swayWeights`) */
	sways?: Float32Array
	/** Three floats a vertex of a look laid over with surfaces (`surfaces.ts`): the third its layer */
	surfaces?: Float32Array
	/** The farthest any of them goes, in metres */
	swayReach?: number
	/** The part of a gate that moves on its own it is of (`swing.ts`), in a model read with them apart: none, it stands still */
	part?: number
	indices: Uint32Array
}

/** The streams of a piece beside its normals and uvs, as `Renderer.geometry` takes them */
export const streamsOf = (piece: Pick<DrawnPiece, 'colours' | 'sways' | 'surfaces'>): Record<string, Float32Array> | undefined =>
	piece.colours || piece.sways || piece.surfaces
		? {
				...(piece.colours && { colour: piece.colours }),
				...(piece.sways && { sway: piece.sways }),
				...(piece.surfaces && { surface: piece.surfaces })
			}
		: undefined

export interface DrawnModel {
	src: string
	pieces: DrawnPiece[]
	min: [number, number, number]
	max: [number, number, number]
	/** Across, up, deep */
	size: [number, number, number]
	triangles: number
	/** Its looks by the names of the file's materials: what its lighter levels are drawn with */
	byName: Map<string, Look>
	/** How the wind moves them, by the same names: its lighter levels sway as it does, whatever their own file says */
	sways: Map<string, ModelSway>
	/** How a gate of it opens, where its file has a clip for it (`swing.ts`) */
	swing?: ModelSwing
}

/** A picture of a model: its card, what draws it, how big it is */
export interface DrawnImpostor {
	card: Geometry
	material: Material
	size: number
	middle: number
	baked: BakedImpostor
}

/** The most of its triangles a level made in the page may keep and be worth drawing (the client's `USEFUL`) */
const USEFUL = 0.85

/** The alpha under which a pixel of a picture that cuts out is left out: Babylon's standard material's own */
const ALPHA_CUT = 0.4

/** A short number of some bytes: the same bytes, the same number (FNV-1a over a sample of them and their length) */
function digest(bytes: Uint8Array): string {
	let hash = 0x811c9dc5
	const step = Math.max(1, Math.floor(bytes.length / 4096))
	for (let i = 0; i < bytes.length; i += step) hash = Math.imul(hash ^ bytes[i], 0x01000193)
	return `${bytes.length}:${(hash >>> 0).toString(16)}`
}

export class SceneryModels {
	private readonly models = new Map<string, Promise<DrawnModel>>()
	private readonly ready = new Map<string, DrawnModel>()
	private readonly failed = new Set<string>()
	private readonly pictures = new Map<string, Promise<{ picture: Picture; id: number }>>()
	private readonly looks = new Map<string, Look>()
	private readonly impostors = new Map<string, Promise<DrawnImpostor>>()
	private readonly impostorsReady = new Map<string, DrawnImpostor>()
	private readonly owned: { dispose(): void }[] = []
	private baker: ImpostorBaker | undefined
	private baking: Promise<unknown> = Promise.resolve()
	private pictureCount = 0
	/** What every picture's material reads: the camera's way round, how bright they are lit, their cut */
	readonly impostorUniforms: Uniforms
	/** The wind every swaying look reads (`writeSwayWind`): still air until it is written */
	readonly windUniforms: Uniforms
	/** Whether any look here sways: the wind is not written for none */
	swaying = false
	private disposed = false
	private readonly surfaces: Surfaces | undefined

	constructor(
		private readonly renderer: Renderer,
		private readonly assets: SceneryAssets,
		/** The see-through's holes, bound by the fading materials (`hole`): none, and they cut nothing */
		private readonly holes?: unknown,
		/** The repeating pictures what its file says so of is laid over with (`GameView.world.surfaces`): none, and nothing is */
		surfaces?: SurfacesLook,
		/** How some of it is drained by itself where the land dies (`WitherLook.drain`): as everything is without it */
		private readonly drain?: WitherLook['drain']
	) {
		this.surfaces = Surfaces.shared(renderer, surfaces, (path) => assets.textureUrl?.(path) ?? path, clientLog)
		this.impostorUniforms = renderer.uniforms(new Float32Array(IMPOSTOR_FLOATS))
		this.impostorUniforms.data.set([0, 1, 0.45, 0])
		this.impostorUniforms.write()
		this.windUniforms = renderer.uniforms(new Float32Array(SWAY_WIND_FLOATS))
	}

	/** The models a look's materials are said of (`ModelDef.material`), by the name they are drawn by (`keyOf`) */
	private readonly said = new Map<string, ModelDef>()

	/**
	 * The name a model is loaded and drawn by: its file's where its look says nothing of its materials, else its file's
	 * with what it says (`modelMaterialsKey`), read with its materials so dressed (`materialSaid`: their colour, what they
	 * shine with, their sides; what the scenery's kind has not, said once). What `load`, `loaded`, `missing` take
	 */
	keyOf(def: ModelDef): string {
		const materials = modelMaterialsKey(def)
		if (!materials) return def.src
		const key = `${def.src}|${materials}`
		if (!this.said.has(key)) this.said.set(key, def)
		return key
	}

	/** A model there to draw now */
	loaded(src: string): DrawnModel | undefined {
		return this.ready.get(src)
	}

	/** Whether a file was asked for and could not be drawn */
	missing(src: string): boolean {
		return this.failed.has(src)
	}

	/** A model, once its file is read and on the card: `from`, the full model whose materials a lighter level is drawn with */
	load(src: string, from?: DrawnModel): Promise<DrawnModel> {
		let loading = this.models.get(src)
		if (!loading) {
			this.froms.set(src, from)
			loading = this.read(src, from).then(
				(model) => {
					this.ready.set(src, model)
					return model
				},
				(error) => {
					this.failed.add(src)
					throw error
				}
			)
			this.models.set(src, loading)
		}
		return loading
	}

	/** The full model each lighter level's file was asked with (`load`'s `from`), by its file */
	private readonly froms = new Map<string, DrawnModel | undefined>()

	/**
	 * Files changed on disk (`hotFiles`, their addresses new by `Assets.changed`): each read before read anew, its
	 * picture to be baked again; the model there was kept to draw until it is let go of (`retire`: its triangles and
	 * its picture), and kept as it is where the new file does not load (a save caught half written). One that could
	 * not be read before is asked again. Resolves with the files read anew
	 */
	async reload(files: Iterable<string>): Promise<{ files: Set<string>; retire(): void }> {
		const read = new Set<string>()
		const old: { model?: DrawnModel; impostor?: Promise<DrawnImpostor> }[] = []
		await Promise.all(
			// (a gate's file is read twice, its moving parts apart the second time)
			[...new Set([...files].flatMap((src) => [src, src + OPENED]))]
				.filter((src) => this.models.has(src))
				.map(async (src) => {
					try {
						// (one still being read as it was: that first, or it would take the new one's place as it comes)
						await this.models.get(src)?.catch(() => undefined)
						const model = await this.read(src, this.froms.get(src))
						if (this.disposed) return
						old.push({ model: this.ready.get(src), impostor: this.impostors.get(src) })
						this.impostors.delete(src)
						this.impostorsReady.delete(src)
						this.ready.set(src, model)
						this.models.set(src, Promise.resolve(model))
						this.failed.delete(src)
						read.add(src)
					} catch {
						// (said by who draws it: it is drawn as it was)
					}
				})
		)
		const letGo = (each: { dispose(): void }) => {
			each.dispose()
			const at = this.owned.indexOf(each)
			if (at >= 0) this.owned.splice(at, 1)
		}
		return {
			files: read,
			retire: () => {
				for (const { model, impostor } of old) {
					for (const piece of model?.pieces ?? []) letGo(piece.geometry)
					void impostor?.then(
						(made) => {
							letGo(made.card)
							letGo(made.baked)
						},
						() => undefined
					)
				}
			}
		}
	}

	/** The triangles of a level made in the page (`MADE_HERE`): nothing for one not made (the client's `DetailModels.madeInPage`) */
	madeInPage(src: string): number | undefined {
		return this.madeHere.get(src)
	}
	private readonly madeHere = new Map<string, number>()

	/** The bytes a model's geometries take on the card: what a level's file costs while it is kept */
	bytesOf(model: DrawnModel): number {
		let bytes = 0
		for (const piece of model.pieces)
			bytes +=
				piece.positions.byteLength +
				piece.normals.byteLength +
				(piece.uvs?.byteLength ?? 0) +
				(piece.colours?.byteLength ?? 0) +
				(piece.sways?.byteLength ?? 0) +
				(piece.surfaces?.byteLength ?? 0) +
				piece.indices.byteLength
		return bytes
	}

	/**
	 * A lighter level's file let go of (nothing drew it a while, over the budget: `SceneryView`): its geometries freed,
	 * read again the next time it is asked for. Its looks are its full model's, kept
	 */
	release(src: string): void {
		const model = this.ready.get(src)
		this.models.delete(src)
		this.ready.delete(src)
		this.froms.delete(src)
		this.madeHere.delete(src)
		if (!model) return
		for (const piece of model.pieces) {
			const at = this.owned.indexOf(piece.geometry)
			if (at >= 0) this.owned.splice(at, 1)
			piece.geometry.dispose()
		}
	}

	/**
	 * A lighter level made in the page (`<model>#lod@<ratio>`, where the game says so: the client's `DetailModels`
	 * `makeHere`): each piece of the full model its indices simplified to the ratio of its triangles (`simplifyIndices`,
	 * meshoptimizer's), the same vertices. Refused where it keeps more than `USEFUL` of them: drawn at the finer then
	 */
	private async make(key: string, full: DrawnModel): Promise<DrawnModel> {
		const ratio = Number(key.slice(key.lastIndexOf(MADE_HERE) + MADE_HERE.length))
		let kept = 0
		let of = 0
		const made = await Promise.all(
			full.pieces.map(async (piece) => {
				const simplified = await simplifyIndices(piece.positions, piece.uvs, piece.indices, [{ start: 0, count: piece.indices.length }], ratio)
				kept += simplified.triangles
				of += piece.indices.length / 3
				return { piece, indices: simplified.indices }
			})
		)
		if (this.disposed) throw new Error('the scenery was let go of')
		if (!(kept <= of * USEFUL)) throw new Error(`it keeps ${kept} of ${of} triangles`)
		const pieces: DrawnPiece[] = made.map(({ piece, indices }) => {
			const geometry = this.renderer.geometry({
				positions: piece.positions,
				indices,
				normals: piece.normals,
				uvs: piece.uvs,
				streams: streamsOf(piece)
			})
			this.owned.push(geometry)
			return { ...piece, geometry, indices }
		})
		this.madeHere.set(key, kept)
		return { ...full, src: key, pieces, triangles: kept }
	}

	private async read(key: string, from: DrawnModel | undefined): Promise<DrawnModel> {
		if (from && key.includes(MADE_HERE)) return this.make(key, from)
		// (a model with its look's say of its materials: its file's, dressed as said)
		const parted = key.endsWith(OPENED)
		const whole = parted ? key.slice(0, -OPENED.length) : key
		const def = this.said.get(whole)
		const src = def?.src ?? whole
		const bytes = await readModelFile(this.assets.modelUrl(src), src)
		await loadTurn()
		const opened = openGlb(bytes)
		const swing = swingOf(opened)
		const file = parseGlb(opened, parted ? swing?.partOf : undefined)
		const pictures = await Promise.all(file.images.map((image) => this.pictureOf(image.bytes, image.mime)))
		// which layer each of the file's surfaces is, once they are there
		const layers = this.surfaces && file.surfaces ? file.surfaces.map((name) => this.surfaces!.layerOf(name)) : undefined
		if (layers) await this.surfaces!.ready
		await loadTurn()
		const byName = new Map<string, Look>()
		// the file's pieces by look: those of one look joined; the plain ones of one sidedness and glow, with a colour a vertex
		const joined = new Map<
			string,
			{
				look: Look
				part?: number
				positions: number[]
				normals: number[]
				uvs: number[]
				colours: number[]
				sways: number[]
				surfaces: number[]
				indices: number[]
			}
		>()
		const sways = new Map<string, ModelSway>()
		for (const piece of file.pieces) {
			const said = def && materialDefOf(def, piece.material.name)
			// (a picture's own colour in its file, a leaf's green over a pale leaf, is what a look's colour stands in for)
			const own = piece.material.pictureColour ? { ...piece.material, colour: piece.material.pictureColour } : piece.material
			const material = said ? sceneryMaterialSaid(own, said, src) : own
			const look =
				from?.byName.get(piece.material.name) ??
				this.lookOf(material, pictures, !!layers && !!piece.surfaces, witherDrainOf(this.drain, src.split('|')[0]))
			byName.set(piece.material.name, look)
			const bucket = `${look.key}|${piece.part ?? 0}`
			let into = joined.get(bucket)
			if (!into)
				joined.set(
					bucket,
					(into = { look, part: piece.part, positions: [], normals: [], uvs: [], colours: [], sways: [], surfaces: [], indices: [] })
				)
			const sway = look.sways ? (from ? from.sways : new Map([[piece.material.name, material.sway!]])).get(piece.material.name) : undefined
			if (sway) {
				sways.set(piece.material.name, sway)
				for (const weight of swayWeights(piece.positions, sway)) into.sways.push(weight)
			} else if (look.sways) for (let i = 0; i < piece.positions.length; i++) into.sways.push(0)
			const first = into.positions.length / 3
			const count = piece.positions.length / 3
			// (a lighter level of its look whose file says nothing of surfaces, one the game has no picture of: of none)
			if (look.surfaced)
				for (let i = 0; i < count * 3; i += 3) {
					const on = piece.surfaces
					into.surfaces.push(on?.[i] ?? 0, on?.[i + 1] ?? 0, layers?.[on?.[i + 2] ?? -1] ?? -1)
				}
			for (let i = 0; i < piece.positions.length; i++) {
				into.positions.push(piece.positions[i])
				into.normals.push(piece.normals[i])
			}
			// (a plain look's colour a vertex: its material's, times the vertex's own where the file colours them, as
			// Babylon's standard material draws a mesh's vertex colours)
			const tints = piece.colours
			if (look.plain)
				for (let i = 0; i < count; i++)
					into.colours.push(
						material.colour[0] * (tints?.[i * 3] ?? 1),
						material.colour[1] * (tints?.[i * 3 + 1] ?? 1),
						material.colour[2] * (tints?.[i * 3 + 2] ?? 1)
					)
			else for (let i = 0; i < count; i++) into.uvs.push(piece.uvs?.[i * 2] ?? 0, piece.uvs?.[i * 2 + 1] ?? 0)
			for (let i = 0; i < piece.indices.length; i++) into.indices.push(first + piece.indices[i])
		}
		if (this.disposed) throw new Error('the scenery was let go of')
		const pieces: DrawnPiece[] = [...joined.values()].map(({ look, part, ...each }) => {
			const positions = Float32Array.from(each.positions)
			const normals = Float32Array.from(each.normals)
			const indices = Uint32Array.from(each.indices)
			const uvs = look.plain ? undefined : Float32Array.from(each.uvs)
			const colours = look.plain ? Float32Array.from(each.colours) : undefined
			const swayed = look.sways ? Float32Array.from(each.sways) : undefined
			const surfaces = look.surfaced ? Float32Array.from(each.surfaces) : undefined
			const geometry = this.renderer.geometry({ positions, indices, normals, uvs, streams: streamsOf({ colours, sways: swayed, surfaces }) })
			this.owned.push(geometry)
			return {
				look,
				geometry,
				positions,
				normals,
				uvs,
				colours,
				sways: swayed,
				surfaces,
				swayReach: swayed?.reduce((most, value) => Math.max(most, value), 0),
				...(part && { part }),
				indices
			}
		})
		return {
			src: key,
			pieces,
			min: file.min,
			max: file.max,
			size: [file.max[0] - file.min[0], file.max[1] - file.min[1], file.max[2] - file.min[2]],
			triangles: file.triangles,
			byName,
			sways,
			...(swing && { swing })
		}
	}

	private pictureOf(bytes: Uint8Array, mime: string): Promise<{ picture: Picture; id: number }> {
		const key = digest(bytes)
		let made = this.pictures.get(key)
		if (!made) {
			const id = this.pictureCount++
			// (turned upside down here, as the renderer turns a picture over when it takes it: a file's rows stay as its UVs read them)
			made = createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }), {
				premultiplyAlpha: 'none',
				colorSpaceConversion: 'none',
				imageOrientation: 'flipY'
			})
				.then((bitmap) => this.renderer.picture(bitmap).finally(() => bitmap.close?.()))
				.then((picture) => ({ picture, id }))
			this.pictures.set(key, made)
		}
		return made
	}

	/** The look of a file's material: one for all alike */
	private lookOf(material: ModelMaterial, pictures: readonly { picture: Picture; id: number }[], laid = false, drained?: readonly number[]): Look {
		const painted = material.image === undefined ? undefined : pictures[material.image]
		const glows = material.emissive.some((value) => value > 0)
		// (a picture of where it shines is read with the uvs: a painted look's alone)
		const shining = painted && glows && material.emissiveImage !== undefined ? pictures[material.emissiveImage] : undefined
		// (what shines keeps still: the glow's layer draws it where it stands)
		const sways = !!painted && !glows && !!material.sway
		// (what sways is cloth and leaves, cut from pictures sharp enough)
		const surfaced = laid && !!painted && !sways && !!this.surfaces?.resource
		const key = [
			shining ? `s${shining.id}` : '-',
			painted ? `t${painted.id}` : 'plain',
			material.doubleSided ? 2 : 1,
			painted && material.alpha === 'cutout' ? 'cut' : '-',
			glows ? material.emissive.map((value) => value.toFixed(4)).join(',') : '-',
			// (sampled as its file says)
			painted ? samplingKey(material.sampling) : '-',
			// (a painted one's colour, its file's or as its look says, times its picture)
			painted ? material.colour.map((value) => value.toFixed(4)).join(',') : '-',
			sways ? 'sways' : surfaced ? 'surfaced' : '-',
			drained ? drained.map((value) => value.toFixed(3)).join(',') : '-'
		].join('|')
		let look = this.looks.get(key)
		if (look) return look
		const { renderer, holes } = this
		const cutout = !!painted && material.alpha === 'cutout'
		// (the client's standard material keeps Babylon's own cut whatever the file says: `ownMaterial` copies none)
		const cut = cutout ? ALPHA_CUT : 0
		const data = new Float32Array(surfaced ? SURFACED_FLOATS : SCENERY_FLOATS)
		// (a plain look's colours are its vertices'; a painted one's is its file's, or its look's)
		const tint = painted ? material.colour : [1, 1, 1]
		data.set([tint[0], tint[1], tint[2], cut, material.emissive[0], material.emissive[1], material.emissive[2], material.doubleSided ? 1 : 0])
		// (under 0: as everything is)
		data.set(drained ?? [0, 0, 0, -1], 8)
		if (surfaced) for (let layer = 0; layer < SURFACES_DRAINED; layer++) data.set([0, 0, 0, -1], SCENERY_FLOATS + layer * 4)
		if (surfaced)
			for (const name of Object.keys(this.drain?.of ?? {})) {
				const layer = this.surfaces!.layerOf(name)
				if (layer >= 0 && layer < SURFACES_DRAINED) data.set(witherDrainOf(this.drain, name)!, SCENERY_FLOATS + layer * 4)
			}
		const uniforms = renderer.uniforms(data)
		this.owned.push(uniforms)
		const materials = new Map<boolean, Material>()
		if (sways) this.swaying = true
		look = {
			key,
			plain: !painted,
			cutout,
			twoSided: material.doubleSided,
			sways,
			surfaced,
			picture: painted?.picture,
			colour: [tint[0], tint[1], tint[2], cut],
			emissive: glows ? material.emissive : undefined,
			material: (fade) => {
				let made = materials.get(fade)
				if (!made) {
					// (a fading batch cuts the see-through's holes too, where there are any: what is seen through is drawn by it)
					const holed = fade && holes !== undefined
					made = renderer.kindMaterial(sways ? SCENERY_SWAYING : surfaced ? SCENERY_SURFACED : painted ? SCENERY_TEXTURED : SCENERY_PLAIN, {
						flags: `${cutout ? 'cutout' : ''}${fade ? ' fade' : ''}${holed ? ' hole' : ''}${shining ? ' shine' : ''}`.trim(),
						bindings: [
							...(shining ? TEXTURED_SHINE_BINDINGS : painted ? TEXTURED_BINDINGS : PLAIN_BINDINGS),
							...(holed ? [seeHolesBinding(SCENERY_HOLES_AT)] : []),
							...(sways ? [SWAY_BINDING] : []),
							...(surfaced ? SURFACES_BINDINGS : [])
						],
						resources: painted
							? {
									scenery: uniforms.resource,
									picture: painted.picture.resource,
									pictureSampler: renderer.sampler(material.sampling),
									...(shining && { shinePicture: shining.picture.resource }),
									...(holed && { seeHoles: holes }),
									...(sways && { swayWind: this.windUniforms.resource }),
									...(surfaced && { surfaces: this.surfaces!.resource, surfaceSampler: renderer.samplers.picture })
								}
							: { scenery: uniforms.resource, ...(holed && { seeHoles: holes }) },
						backFaceCulling: !material.doubleSided
					})
					materials.set(fade, made)
				}
				return made
			}
		}
		this.looks.set(key, look)
		// the pipelines of both made ahead, off the frame: the fading one (between two levels, and seen through with the
		// see-through's holes, `hole`) is first drawn as a unit walks behind it, and a pipeline first made then is made on
		// the GPU process's own thread with the frame waiting for it
		for (const fade of [false, true]) void renderer.prepare?.(look.material(fade))
		return look
	}

	/** The picture of a model there to draw now */
	impostorNow(src: string): DrawnImpostor | undefined {
		return this.impostorsReady.get(src)
	}

	/** The picture of a model, baked once: one model after the other */
	impostor(model: DrawnModel): Promise<DrawnImpostor> {
		let made = this.impostors.get(model.src)
		if (!made) {
			made = this.baking.then(() => this.bake(model))
			this.baking = made.catch(() => undefined)
			this.impostors.set(model.src, made)
		}
		return made
	}

	private async bake(model: DrawnModel): Promise<DrawnImpostor> {
		const { renderer } = this
		if (this.disposed) throw new Error('the scenery was let go of')
		this.baker ??= new ImpostorBaker(renderer)
		const pieces: BakedPiece[] = model.pieces.map(({ look, geometry }) => ({
			geometry,
			picture: look.picture,
			colour: look.colour,
			twoSided: look.twoSided
		}))
		const baked = await this.baker.bake(pieces, model.min, model.max, model.src)
		this.owned.push(baked)
		// a square a unit across about its middle, facing +z, showing the first view's cell less half a texel: the
		// picture's left on the card's left as seen from +z, its top row at the card's top
		const insetU = 0.5 / baked.atlas.width
		const insetV = 0.5 / baked.atlas.height
		const [u0, v0, u1, v1] = [insetU, insetV, 1 / IMPOSTOR_COLUMNS - insetU, 1 / IMPOSTOR_ROWS - insetV]
		const card = renderer.geometry({
			positions: new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]),
			uvs: new Float32Array([u1, v1, u0, v1, u0, v0, u1, v0]),
			indices: new Uint32Array([0, 1, 2, 0, 2, 3])
		})
		this.owned.push(card)
		const material = renderer.kindMaterial(IMPOSTOR, {
			flags: model.pieces.every((piece) => piece.look.plain) ? 'plain' : '',
			bindings: IMPOSTOR_BINDINGS,
			resources: {
				impostor: this.impostorUniforms.resource,
				atlas: baked.atlas.resource,
				lightUp: baked.up.resource,
				lightDown: baked.down.resource,
				atlasSampler: renderer.samplers.map
			},
			backFaceCulling: false
		})
		const impostor = { card, material, size: baked.size, middle: baked.middle, baked }
		this.impostorsReady.set(model.src, impostor)
		return impostor
	}

	dispose(): void {
		this.disposed = true
		for (const each of this.owned) each.dispose()
		this.owned.length = 0
		// (its pictures freed on the card with it)
		for (const picture of this.pictures.values())
			void picture.then(
				(made) => made.picture.dispose(),
				() => undefined
			)
		this.pictures.clear()
		this.impostorUniforms.dispose()
		this.windUniforms.dispose()
		this.surfaces?.dispose()
		this.baker?.dispose()
	}
}

const saidOnce = new Set<string>()

/**
 * A material of a scenery model's file with what its look says over it (`MaterialDef`): its colour (a picture's times
 * it), what it shines with, both sides, as the units' `materialSaid`. What the scenery's kind has not (its own picture
 * by path, highlights, metal and roughness, a normal map, how opaque: the client's standard look, opaque, of a file's
 * own pictures) is said once by the model and the material, and the rest drawn
 *
 * @internal
 */
export function sceneryMaterialSaid(material: ModelMaterial, def: MaterialDef, of: string): ModelMaterial {
	const unsaid = (['texture', 'emissiveTexture', 'normalTexture', 'specular', 'metallic', 'roughness'] as const).filter(
		(key) => def[key] !== undefined
	)
	if (def.alpha !== undefined && def.alpha < 1) unsaid.push('alpha' as never)
	const message = `${of}, ${material.name}: ${unsaid.join(', ')} of its look's material: not drawn by the scenery's kind on this renderer`
	if (unsaid.length && !saidOnce.has(message)) {
		saidOnce.add(message)
		clientLog.warn('models', message)
	}
	return {
		...material,
		colour: def.color ? [def.color[0], def.color[1], def.color[2]] : material.colour,
		emissive: def.emissive ? [def.emissive[0], def.emissive[1], def.emissive[2]] : material.emissive,
		// (put out: its picture of where it shines goes with it)
		...(def.emissive && !shines(def.emissive) && { emissiveImage: undefined }),
		doubleSided: def.backFaces ?? material.doubleSided
	}
}
