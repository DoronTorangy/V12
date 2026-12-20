/**
 * A shot's own model (`ShotDef.model`, a file under `models/` made one unit long and pointing ahead): what the
 * client's `Projectiles` drew as an instance of the model's prototype (`kit.shotModel`: the file as it is, at size 1).
 * Here the file is read as the scenery reads its models (`SceneryModels`: its pictures on the card, its plain colours
 * in its vertices, its materials lit as the client's standard material) and each piece of it is a batch of moving
 * copies, one copy a shot, placed where the shot is and turned the way it goes. Until a file is there (and where it
 * cannot be read) the shot is the ball, as on the client.
 */
import type { Renderer } from '@v12-engine/render'
import { type SceneryAssets, SceneryModels } from '../scenery/models'
import { RetiringBatches } from '../scenery/retiring'
import { Copies } from '../units/copies'
import { composeInto } from '../units/place'

/** A copy of a shot's model: each of its pieces at one place */
export interface ShotModelCopy {
	set(x: number, y: number, z: number, yaw: number, pitch: number, scale: number): void
	remove(): void
}

/** What a shot's model is drawn with (`ProjectilesHost.models`) */
export interface ShotModelsApi {
	/** A copy of a model, once its file is there: nothing until then (it is asked for), or where it cannot be read */
	add(src: string): ShotModelCopy | undefined
	/** Once a frame, after every copy is placed */
	flush(): void
	dispose(): void
}

export class ShotModels implements ShotModelsApi {
	private readonly models: SceneryModels
	/** Each model's pieces as batches, made once its file is there */
	private readonly batches = new Map<string, Copies[]>()
	/** The batches of models read anew while copies of the old are still out (`reload`) */
	private readonly retiring = new RetiringBatches()

	constructor(
		private readonly renderer: Renderer,
		assets: Pick<SceneryAssets, 'modelUrl'>
	) {
		this.models = new SceneryModels(renderer, { modelUrl: (src) => assets.modelUrl(src), levelsOf: () => undefined })
	}

	add(src: string): ShotModelCopy | undefined {
		let batches = this.batches.get(src)
		if (!batches) {
			const model = this.models.loaded(src)
			if (!model) {
				if (!this.models.missing(src)) void this.models.load(src).catch(() => undefined)
				return undefined
			}
			batches = model.pieces.map(
				(piece) => new Copies(this.renderer, piece.geometry, piece.look.material(false), 8, { castsShadows: false, moving: true, velocity: false })
			)
			this.batches.set(src, batches)
		}
		const pieces = batches
		const handles = pieces.map((copies) => {
			const handle = copies.add()
			// its tint white and all of it there (`SCENERY_FLOATS`: a tint and a share)
			const at = copies.place(handle) * copies.floats
			copies.extra.fill(0, at, at + copies.floats)
			copies.extra[at] = copies.extra[at + 1] = copies.extra[at + 2] = copies.extra[at + 3] = 1
			copies.carriedChanged()
			return handle
		})
		let gone = false
		return {
			set(x, y, z, yaw, pitch, scale) {
				if (gone) return
				for (let i = 0; i < pieces.length; i++) {
					const copies = pieces[i]
					composeInto(copies.matrices, copies.place(handles[i]) * 16, x, y, z, yaw, pitch, 0, scale, scale, scale)
					copies.touched()
				}
			},
			remove() {
				if (gone) return
				gone = true
				for (let i = 0; i < pieces.length; i++) pieces[i].remove(handles[i])
			}
		}
	}

	/**
	 * Model files changed on disk (`hotFiles`): each read before read anew, the copies asked from now on of the new,
	 * those out now standing on the old until they are removed. Resolves with the files read anew
	 */
	reload(files: readonly string[]): Promise<Set<string>> {
		return this.retiring.reload(this.models, this.batches, files)
	}

	flush(): void {
		for (const batches of this.batches.values()) for (const copies of batches) copies.flush()
		this.retiring.flush()
	}

	dispose(): void {
		for (const batches of this.batches.values()) for (const copies of batches) copies.dispose()
		this.retiring.dispose()
		this.batches.clear()
		this.models.dispose()
	}
}
