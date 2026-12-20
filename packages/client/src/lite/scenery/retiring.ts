/**
 * The batches of a model read anew while copies of the old are still out (a file changed on disk, `hotFiles`): what
 * draws a shot or an item of it takes the new from then on, while each copy of the old stands until it is removed.
 * The old batches, and the old model's triangles and picture, are let go of once nothing is drawn with them.
 */
import type { Copies } from '../units/copies'
import type { SceneryModels } from './models'

export class RetiringBatches {
	private readonly retiring: { batches: Copies[]; retire(): void }[] = []

	/**
	 * Reads `files` anew in `models` where it read them (`SceneryModels.reload`): the batches made of each (`batches`,
	 * by its file) taken out to be made again of the new at the next copy asked, and retired once they are empty.
	 * Resolves with the files read anew
	 */
	async reload(models: SceneryModels, batches: Map<string, Copies[]>, files: readonly string[]): Promise<Set<string>> {
		const reloaded = await models.reload(files)
		if (!reloaded.files.size) return reloaded.files
		const old = [...reloaded.files].flatMap((src) => {
			const made = batches.get(src) ?? []
			batches.delete(src)
			return made
		})
		this.retiring.push({ batches: old, retire: reloaded.retire })
		return reloaded.files
	}

	/** How many old models still wait for their copies to go */
	get waiting(): number {
		return this.retiring.length
	}

	/** Once a frame: the old batches flushed, and let go of with their model once no copy of them is left */
	flush(): void {
		for (let i = this.retiring.length - 1; i >= 0; i--) {
			const { batches, retire } = this.retiring[i]
			for (const copies of batches) copies.flush()
			if (batches.some((copies) => copies.count > 0)) continue
			for (const copies of batches) copies.dispose()
			retire()
			this.retiring.splice(i, 1)
		}
	}

	dispose(): void {
		for (const { batches } of this.retiring) for (const copies of batches) copies.dispose()
		this.retiring.length = 0
	}
}
