/**
 * Items lying on the ground, in sight, on the renderer of our own: the client's `GroundItems` (`render/items.ts`). Each
 * as the game's view says it looks (`GameView.units.items`: `for` in code first, then `looks`): its model, or a small
 * chest of its colour (gold where it says none) 0.55 across and 0.4 high and deep, times its size; nothing for one it
 * hides. A chest stands where a model is still loading, and gives way to it once it is in. Each is turned by its id
 * (a seventh of a turn of 0.9 a step), its middle 0.2 over the ground, and casts the sun's shadow. An item is outlined
 * by its id (`outline`: its chest's copy or its model's marked as one thing, a line or a glow). A game draws them its
 * own way in the place of this (`GameView.replace.groundItems`: `lite/client/replaced.ts`).
 *
 * A model is read as the scenery reads its files (`ItemModels`: the file as it is, each piece a batch of copies), at its `ModelDef.scale` times the item's size and
 * turned by its `turn`, raised by its `raise`; the rest of what a `ModelDef` says (`up`, a node of the file, what it hides) is
 * not read here.
 */
import type { Terrain } from '@v12-engine/engine'
import type { GameState } from '#client/client/GameState'
import type { ModelDef } from '#client/client/looks'
import type { ItemLook } from '#client/client/view'
import { KIT_SHAPES, type KitRgb } from '../kit/draw'
import type { LiteFeatureRenderer } from '../kit/kit'
import { box } from '../kit/shapes'
import type { Outline, Renderer } from '@v12-engine/render'
import { type SceneryAssets, SceneryModels } from '../scenery/models'
import { RetiringBatches } from '../scenery/retiring'
import { Copies } from './copies'
import { composeInto } from './place'

/** The chest's colour where the look says none (the client's `ITEM_COLOR`) */
export const ITEM_COLOR: KitRgb = [0.95, 0.8, 0.35]
/** The chest's size at size 1: across, up and deep */
export const CHEST: readonly [number, number, number] = [0.55, 0.4, 0.4]

/** A copy of an item's model: each of its pieces at one place */
export interface ItemModelCopy {
	set(x: number, y: number, z: number, yaw: number, pitch: number, scale: number): void
	/** Outlined in a style as one thing (`Batch.outline`), or no longer */
	outline(style: Outline | undefined, thing: number): void
	remove(): void
}

/** What draws the items' models */
export interface ItemModelsApi {
	/** A copy of a model, once its file is there: nothing until then (it is asked for), or where it cannot be read */
	add(src: string): ItemModelCopy | undefined
	/** Once a frame, after every copy is placed */
	flush(): void
	/** The name a model is drawn by: its file's, with its look's say of its materials where it says any (`SceneryModels.keyOf`) */
	keyOf?(model: ModelDef): string
}

/** The items' models: each file read as the scenery reads it, each piece of it a batch of copies, one copy an item */
export class ItemModels implements ItemModelsApi {
	private readonly models: SceneryModels
	private readonly batches = new Map<string, Copies[]>()
	/** The batches of models read anew while copies of the old are still out (`reload`) */
	private readonly retiring = new RetiringBatches()

	constructor(
		private readonly renderer: Renderer,
		assets: Pick<SceneryAssets, 'modelUrl'>
	) {
		this.models = new SceneryModels(renderer, { modelUrl: (src) => assets.modelUrl(src), levelsOf: () => undefined })
	}

	keyOf(model: ModelDef): string {
		return this.models.keyOf(model)
	}

	add(src: string): ItemModelCopy | undefined {
		let pieces = this.batches.get(src)
		if (!pieces) {
			const model = this.models.loaded(src)
			if (!model) {
				if (!this.models.missing(src)) void this.models.load(src).catch(() => undefined)
				return undefined
			}
			pieces = model.pieces.map((piece) => new Copies(this.renderer, piece.geometry, piece.look.material(false), 8, { castsShadows: true, moving: false, velocity: false }))
			this.batches.set(src, pieces)
		}
		const batches = pieces
		const handles = batches.map((copies) => {
			const handle = copies.add()
			// its tint white and all of it there (a tint and a share)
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
				for (let i = 0; i < batches.length; i++) {
					composeInto(batches[i].matrices, batches[i].place(handles[i]) * 16, x, y, z, yaw, pitch, 0, scale, scale, scale)
					batches[i].touched()
				}
			},
			outline(style, thing) {
				if (gone) return
				for (let i = 0; i < batches.length; i++) batches[i].outline(handles[i], style, thing)
			},
			remove() {
				if (gone) return
				gone = true
				for (let i = 0; i < batches.length; i++) {
					batches[i].outline(handles[i], undefined)
					batches[i].remove(handles[i])
				}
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
		for (const pieces of this.batches.values()) for (const copies of pieces) copies.flush()
		this.retiring.flush()
	}

	dispose(): void {
		for (const pieces of this.batches.values()) for (const copies of pieces) copies.dispose()
		this.retiring.dispose()
		this.batches.clear()
		this.models.dispose()
	}
}

/** One item drawn: the chest's copy, or its model's */
interface DrawnItem {
	/** Its chest's copy among the chests (a handle of theirs) */
	chest?: number
	model?: ItemModelCopy
	/** The model it waits for while a chest is drawn */
	waiting?: string
	/** The frame it was last seen lying there */
	seen: number
}

/** What the items on the ground are drawn with */
export interface GroundItemsHost {
	readonly state: Pick<GameState, 'items'>
	readonly terrain: Pick<Terrain, 'heightAt'>
	/** What the chests are drawn on: copies of a box in the kit's shapes' kind (lit, casting) */
	readonly renderer: Pick<Renderer, 'geometry' | 'kindMaterial' | 'batch'>
	/** How an item looks, by its type (`GameView.units.items`: `for`, then `looks`) */
	itemLook(item: string): ItemLook | undefined
	/** What draws an item's model: none, every item a chest */
	models?: ItemModelsApi
}

export class GroundItemsView implements LiteFeatureRenderer {
	private readonly items = new Map<number, DrawnItem>()
	private frames = 0
	/** The chests: copies of one box, each its colour; made the first time one is drawn */
	private chests?: Copies
	/** The items outlined, by id: marked again on whatever draws them next (their model come in) */
	private readonly outlined = new Map<number, Outline>()

	constructor(private readonly host: GroundItemsHost) {}

	/** Outlines an item in a style of the renderer's (`renderer.outlines.style`), or no longer (`undefined`) */
	outline(id: number, style: Outline | undefined): void {
		if (style) this.outlined.set(id, style)
		else this.outlined.delete(id)
		const drawn = this.items.get(id)
		if (drawn) this.mark(id, drawn)
	}

	private mark(id: number, drawn: DrawnItem): void {
		const style = this.outlined.get(id)
		if (drawn.chest !== undefined) this.chests!.outline(drawn.chest, style, id)
		drawn.model?.outline(style, id)
	}

	private chestsOf(): Copies {
		if (!this.chests) {
			const { renderer } = this.host
			const shape = box()
			const material = renderer.kindMaterial(KIT_SHAPES, { flags: 'casts', bindings: [], resources: {}, backFaceCulling: true })
			this.chests = new Copies(renderer as Renderer, renderer.geometry({ positions: shape.positions, normals: shape.normals, indices: shape.indices }), material, 16, {
				castsShadows: true,
				moving: true,
				velocity: false
			})
		}
		return this.chests
	}

	private removeChest(drawn: DrawnItem): void {
		if (drawn.chest === undefined) return
		this.chests!.outline(drawn.chest, undefined)
		this.chests!.remove(drawn.chest)
		drawn.chest = undefined
	}

	/** Whether an item is drawn now, and as what: for a test and the debug tools */
	drawnAs(id: number): 'chest' | 'model' | undefined {
		const drawn = this.items.get(id)
		return drawn?.model ? 'model' : drawn?.chest !== undefined ? 'chest' : undefined
	}

	frame(): void {
		const { state, terrain, models } = this.host
		const frame = ++this.frames
		for (const item of state.items) {
			let drawn = this.items.get(item.id)
			if (drawn) {
				drawn.seen = frame
				// its model is in: the chest gives way to it
				if (drawn.waiting && models) {
					const copy = models.add(drawn.waiting)
					if (copy) {
						this.removeChest(drawn)
						drawn.model = copy
						this.placeModel(copy, item, this.host.itemLook(item.item)!)
						drawn.waiting = undefined
						this.mark(item.id, drawn)
					}
				}
				continue
			}
			const look = this.host.itemLook(item.item)
			drawn = { seen: frame }
			this.items.set(item.id, drawn)
			// one the game draws itself, or hides
			if (look?.hidden) continue
			// (its file, with its look's say of its materials: `keyOf`)
			const src = look?.model && (models?.keyOf?.(look.model) ?? look.model.src)
			const copy = src && models ? models.add(src) : undefined
			if (copy) {
				drawn.model = copy
				this.placeModel(copy, item, look!)
				this.mark(item.id, drawn)
				continue
			}
			// a chest until its model is in (it is asked for)
			if (src && models) drawn.waiting = src
			const size = look?.size ?? 1
			const chests = this.chestsOf()
			const handle = (drawn.chest = chests.add())
			const at = chests.place(handle)
			composeInto(chests.matrices, at * 16, item.x, terrain.heightAt(item.x, item.z) + 0.2, item.z, (item.id % 7) * 0.9, 0, 0, CHEST[0] * size, CHEST[1] * size, CHEST[2] * size)
			const colour = look?.color ?? ITEM_COLOR
			chests.extra.fill(0, at * chests.floats, (at + 1) * chests.floats)
			chests.extra.set([colour[0], colour[1], colour[2], 1], at * chests.floats)
			chests.touched()
			chests.carriedChanged()
			this.mark(item.id, drawn)
		}
		// most frames nothing was picked up
		if (this.items.size !== state.items.length)
			for (const [id, drawn] of this.items) {
				if (drawn.seen === frame) continue
				this.removeChest(drawn)
				drawn.model?.remove()
				this.items.delete(id)
			}
		this.chests?.flush()
		models?.flush()
	}

	/** Models read anew (`ItemModels.reload`): the items drawn with one drawn again, of the new, at the next frame */
	reloaded(files: ReadonlySet<string>): void {
		for (const item of this.host.state.items) {
			const drawn = this.items.get(item.id)
			const src = this.host.itemLook(item.item)?.model?.src
			if (!drawn || !src || !files.has(src)) continue
			this.removeChest(drawn)
			drawn.model?.remove()
			this.items.delete(item.id)
		}
	}

	private placeModel(copy: ItemModelCopy, item: { id: number; x: number; z: number }, look: ItemLook): void {
		const model = look.model!
		copy.set(item.x, this.host.terrain.heightAt(item.x, item.z) + 0.2 + (model.raise ?? 0), item.z, (item.id % 7) * 0.9 + (model.turn ?? 0), 0, (model.scale ?? 1) * (look.size ?? 1))
	}

	dispose(): void {
		for (const drawn of this.items.values()) drawn.model?.remove()
		this.chests?.dispose()
		this.chests = undefined
		this.items.clear()
		this.outlined.clear()
	}
}
