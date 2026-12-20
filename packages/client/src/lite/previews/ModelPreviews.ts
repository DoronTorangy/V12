/**
 * Small pictures of models on `@v12-engine/render` (the client's `ModelPreviews`, and the drawing of the editor's
 * `ModelPictures`): a model stood alone in a side view of the renderer (`renderer.view`), under the previews' own
 * sky and sun, drawn once from the front and a little to one side, and read back. One at a time, kept by model.
 * A model can also be left turning in a canvas of the page (`spin`), drawn straight onto it.
 *
 * A model is a file read by the scenery's loader (`scenery/models.ts`: its looks, its pieces a geometry each), so a
 * picture shows a model as the map draws its scenery, at rest. A side view draws on the renderer's own device: no
 * second engine (the editor's pictures had one of WebGL), and a picture is drawn when asked, whether frames come or
 * not (a page in the background has none).
 *
 * Not here: a character in a pose, an owner's colour in a model's cells, a model's `node`, `hide` or `up`
 * (`ModelLibrary.character`): TODO with the units' models (`lite/units`), which a stage of this kind then stands.
 * `info` reads a file's own animations, not those of a rig beside it (`clipFilesOf`).
 */
import type { Batch, Renderer, SideView } from '@v12-engine/render'
import { openGlb, parseGlb } from '../scenery/gltf'
import { type DrawnModel, type SceneryAssets, SceneryModels } from '../scenery/models'
import { PICTURE_SHOT, PREVIEW_LIGHT, PREVIEW_SHOT, type PreviewShot, shotCamera, turnedBox, turnMatrix } from './framing'

/**
 * What there is in a model file (`ModelPreviews.info`): the client's `ModelInfo`
 *
 * @beta
 */
export interface ModelInfo {
	/** Its triangles, all its meshes' */
	triangles: number
	/** Its meshes */
	meshes: number
	/** The bones of its skeletons */
	bones: number
	/** Its clips, by name */
	animations: string[]
	/** Across, up and deep, in the file's own units */
	size: [number, number, number]
}

/** A model to take a picture of: its file, and how it is turned to face +Z */
export interface PreviewModel {
	src: string
	turn?: number
}

/** A model turning in a canvas */
export interface SpunPreview {
	readonly view: SideView
	/** Radians a second */
	speed: number
	stop(): void
}

/**
 * Small pictures of models, for choosing between them, like the kinds of tree in the editor: each stood alone in a
 * side view of the renderer, drawn once and read back, one at a time, and kept
 *
 * @beta
 */
export class ModelPreviews {
	private readonly models: SceneryModels
	/** Files by their addresses as they are, for a file no game uses yet */
	private readonly files: SceneryModels
	private readonly stages = new Map<string, Promise<SideView>>()
	private readonly images = new Map<string, Promise<string>>()
	private readonly spun = new Set<SpunPreview>()
	/** Pictures are taken one after the other: a stage holds one model at a time */
	private queue: Promise<unknown> = Promise.resolve()
	private disposed = false

	constructor(
		private readonly renderer: Renderer,
		private readonly size = PREVIEW_SHOT.size,
		/** Where the files are: the game's own folder, then the shared one */
		assets: SceneryAssets = { modelUrl: (src) => src, levelsOf: () => undefined }
	) {
		this.models = new SceneryModels(renderer, assets)
		this.files = new SceneryModels(renderer, { modelUrl: (src) => src, levelsOf: () => undefined })
	}

	/** A picture of the model as a data URL */
	image(model: PreviewModel): Promise<string> {
		return this.kept(`${model.src}|${model.turn ?? 0}`, () => this.take(this.models, model, { ...PREVIEW_SHOT, size: this.size }).then(toDataUrl))
	}

	/** A picture of a model file as it is, by its address, as a data URL */
	fileImage(url: string): Promise<string> {
		return this.kept(`file|${url}`, () => this.take(this.files, { src: url }, { ...PREVIEW_SHOT, size: this.size }).then(toDataUrl))
	}

	/** The pixels of a shot of a model: the picture's rows from the top, four bytes a pixel. Taken in its turn */
	pixels(model: PreviewModel, shot: PreviewShot): Promise<ImageData> {
		return this.inTurn(() => this.take(this.models, model, shot))
	}

	private kept(key: string, make: () => Promise<string>): Promise<string> {
		let image = this.images.get(key)
		if (!image) this.images.set(key, (image = this.inTurn(make)))
		return image
	}

	private inTurn<T>(make: () => Promise<T>): Promise<T> {
		const made = this.queue.then(make)
		this.queue = made.catch(() => undefined)
		return made
	}

	/** The stage of a kind of shot: a side view of its size, cleared and lit as it says */
	private stage(shot: PreviewShot): Promise<SideView> {
		const key = `${shot.size}|${shot.clear.join(',')}|${shot.ambient}`
		let stage = this.stages.get(key)
		if (!stage) {
			stage = this.renderer.view({ name: `previews ${shot.size}`, width: shot.size, height: shot.size, clear: shot.clear }).then((view) => {
				light(view, shot.ambient)
				return view
			})
			this.stages.set(key, stage)
		}
		return stage
	}

	/** Stands a model alone on a stage, draws it with all of it in the picture, and reads the picture back */
	private async take(models: SceneryModels, model: PreviewModel, shot: PreviewShot): Promise<ImageData> {
		const drawn = await models.load(model.src)
		const view = await this.stage(shot)
		if (this.disposed) throw new Error('the previews were taken apart')
		const batches = stand(this.renderer, view, drawn, turnMatrix(model.turn ?? 0))
		try {
			const box = turnedBox(drawn.min, drawn.max, model.turn ?? 0)
			Object.assign(view.camera, shotCamera(box.min, box.max, shot))
			// drawn right away, not with the next frame: frames do not come while the page is in the background
			view.render()
			return new ImageData((await view.read()) as Uint8ClampedArray<ArrayBuffer>, shot.size, shot.size)
		} finally {
			for (const batch of batches) batch.dispose()
		}
	}

	/**
	 * A model turning in a canvas of the page, at the canvas's own size: drawn straight onto it, every `every` frames
	 * of the renderer (1: each), until `stop`
	 */
	async spin(canvas: HTMLCanvasElement, model: PreviewModel, options: { speed?: number; every?: number; shot?: PreviewShot } = {}): Promise<SpunPreview> {
		const shot = options.shot ?? PREVIEW_SHOT
		const every = Math.max(1, Math.round(options.every ?? 1))
		const drawn = await this.models.load(model.src)
		const view = await this.renderer.view({ name: `preview of ${model.src}`, canvas, clear: shot.clear })
		light(view, shot.ambient)
		const matrix = turnMatrix(model.turn ?? 0)
		const batches = stand(this.renderer, view, drawn, matrix)
		// (the camera for the model at its widest as it turns: the box of its box turned a quarter either way)
		const side = Math.hypot(drawn.max[0] - drawn.min[0], drawn.max[2] - drawn.min[2]) / 2
		const middle = [(drawn.min[0] + drawn.max[0]) / 2, (drawn.min[2] + drawn.max[2]) / 2]
		Object.assign(view.camera, shotCamera([-side, drawn.min[1], -side], [side, drawn.max[1], side], shot))
		let angle = model.turn ?? 0
		let count = 0
		const stopFrames = this.renderer.onFrame((deltaMs) => {
			angle += (Math.min(deltaMs, 100) / 1000) * preview.speed
			if (count++ % every) return
			// about its own middle, which is then the stage's
			turnMatrix(angle, matrix)
			matrix[12] = -(middle[0] * matrix[0] + middle[1] * matrix[8])
			matrix[14] = -(middle[0] * matrix[2] + middle[1] * matrix[10])
			for (const batch of batches) batch.touch()
			view.render()
		})
		const preview: SpunPreview = {
			view,
			speed: options.speed ?? 0.8,
			stop: () => {
				if (!this.spun.delete(preview)) return
				stopFrames()
				view.dispose()
			}
		}
		this.spun.add(preview)
		if (this.disposed) preview.stop()
		return preview
	}

	/** What there is in a model file: its triangles, meshes and bones, its animations by name, how big it is made */
	async info(url: string): Promise<ModelInfo> {
		const response = await fetch(url)
		if (!response.ok) throw new Error(`${url}: ${response.status}`)
		const bytes = await response.arrayBuffer()
		const file = parseGlb(bytes)
		const said = openGlb(bytes).gltf as { skins?: { joints?: number[] }[]; animations?: { name?: string }[] }
		const some = file.pieces.length > 0
		return {
			triangles: Math.round(file.triangles),
			meshes: file.pieces.length,
			bones: (said.skins ?? []).reduce((sum, skin) => sum + (skin.joints?.length ?? 0), 0),
			animations: (said.animations ?? []).map((each, at) => each.name ?? `animation ${at}`),
			size: some ? [file.max[0] - file.min[0], file.max[1] - file.min[1], file.max[2] - file.min[2]] : [0, 0, 0]
		}
	}

	/** Takes the previews' stages, their turning models and their models' files away */
	dispose(): void {
		this.disposed = true
		for (const each of [...this.spun]) each.stop()
		for (const stage of this.stages.values()) void stage.then((view) => view.dispose())
		this.stages.clear()
		this.models.dispose()
		this.files.dispose()
	}
}

/**
 * A picture of a model as the editor's Content keeps them (`ModelPictures.draw`): 160 pixels, see-through round it,
 * from the front and above, the model turned as it says; a WebP unless asked. Nothing where it cannot be drawn
 *
 * @beta
 */
export async function modelPicture(previews: ModelPreviews, model: PreviewModel, type = 'image/webp', quality = 0.9): Promise<Blob | undefined> {
	try {
		const pixels = await previews.pixels(model, PICTURE_SHOT)
		const canvas = new OffscreenCanvas(pixels.width, pixels.height)
		canvas.getContext('2d')!.putImageData(pixels, 0, 0)
		return await canvas.convertToBlob({ type, quality })
	} catch {
		return undefined
	}
}

/** The previews' sky and sun on a view (`PREVIEW_LIGHT`), the sky as bright as `ambient` */
function light(view: SideView, ambient: number): void {
	Object.assign(view.sky, {
		direction: PREVIEW_LIGHT.sky,
		colour: [ambient, ambient, ambient],
		ground: PREVIEW_LIGHT.ground.map((value) => value * ambient)
	})
	Object.assign(view.sun, { direction: PREVIEW_LIGHT.sun, colour: [PREVIEW_LIGHT.sunBright, PREVIEW_LIGHT.sunBright, PREVIEW_LIGHT.sunBright], shadows: false })
}

/** A model's pieces in a view, a batch of one copy each at `matrix` */
function stand(renderer: Renderer, view: SideView, model: DrawnModel, matrix: Float32Array): Batch[] {
	return model.pieces.map((piece) => renderer.batch(piece.geometry, piece.look.material(false), matrix, 1, { view, extra: WHOLE }))
}

/** What a copy of the scenery's kinds carries: no tint, all of it there */
export const WHOLE = new Float32Array([1, 1, 1, 1])

/** Pixels as a PNG's data URL */
function toDataUrl(pixels: ImageData): string {
	const canvas = document.createElement('canvas')
	canvas.width = pixels.width
	canvas.height = pixels.height
	canvas.getContext('2d')!.putImageData(pixels, 0, 0)
	return canvas.toDataURL()
}
