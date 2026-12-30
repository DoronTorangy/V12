/**
 * What the views draw, written into the pick index (`lite/picking`: `PickIndex`) so that a ray is answered with no
 * renderer: the scenery's doodads by their models' triangles where they stand, and the buildings, the trees and the
 * mines that are entities by the boxes they are drawn in. The units write themselves (`units/picks.ts`). A box here says
 * only that a ray comes near: whether it is hit, the units' view says by what it draws (`ScreenPick.entityAt`).
 *
 * A doodad is picked by its own model's triangles at its own place whether it is drawn as a copy or merged into a
 * chunk (the chunk's triangles are those, moved there): the model's arrays are shared by every doodad of it, and a
 * chunk's runs (`ranges`) need not be kept on the CPU. A lighter level's triangles are not tried, nor a picture's card.
 * An open gate is picked by its leaves where they stand once it is open, from when it begins to open.
 */
import type { CellRect, MapDoodad } from '@v12-engine/engine'
import type { EntityView, StateChanges } from '#client/client/GameState'
import type { PickIndex, PickMesh } from '../picking'
import type { SceneryView } from '../scenery'
import type { DrawnModel } from '../scenery/models'
import { placeDoodad } from '../scenery/place'
import { openShape } from '../scenery/swing'

const MATRIX = new Float32Array(16)
const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])

/** The scenery's doodads in the index, kept up as they come, go, change and the ground moves under them */
export class SceneryPicks {
	private version = -1
	/** Each doodad as it was last written, and those whose model is not there yet */
	private readonly placed = new Map<number, MapDoodad>()
	private readonly waiting = new Map<number, MapDoodad>()
	/** A model's triangles as the index takes them: its pieces' own arrays */
	private readonly meshes = new Map<DrawnModel, { box: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } }; mesh: PickMesh[] }>()

	constructor(
		private readonly index: PickIndex,
		private readonly scenery: Pick<SceneryView, 'version' | 'all' | 'modelOf'> & Partial<Pick<SceneryView, 'openedOf'>>,
		private readonly ground: { heightAt(x: number, z: number): number }
	) {}

	/** Once a frame: nothing unless the scenery changed, or a model is still on its way */
	sync(): void {
		const { scenery, placed, waiting } = this
		if (scenery.version !== this.version) {
			this.version = scenery.version
			const seen = new Set<number>()
			for (const doodad of scenery.all) {
				seen.add(doodad.id)
				if (placed.get(doodad.id) !== doodad) waiting.set(doodad.id, doodad)
			}
			for (const id of placed.keys())
				if (!seen.has(id)) {
					placed.delete(id)
					this.index.remove('doodad', id)
				}
			for (const id of waiting.keys()) if (!seen.has(id)) waiting.delete(id)
		}
		if (!waiting.size) return
		for (const [id, doodad] of waiting) {
			const model = scenery.modelOf(doodad.model)
			if (model === undefined || (model && !this.shapeOf(doodad, model))) continue
			waiting.delete(id)
			// (a model that could not be read is drawn nowhere: nothing to pick)
			if (model) this.place(doodad, model)
		}
	}

	/** How many doodads are in the index, and how many wait for their model */
	get stats(): { placed: number; waiting: number } {
		return { placed: this.placed.size, waiting: this.waiting.size }
	}

	/** What a doodad is tried by: its model, or its model as an open gate stands (nothing while that is on its way) */
	private shapeOf(doodad: MapDoodad, model: DrawnModel) {
		const swings = !!(doodad.gate && doodad.open && model.swing)
		const drawn = swings ? this.scenery.openedOf?.(doodad.model) : model
		if (!drawn) return undefined
		let shape = this.meshes.get(drawn)
		if (!shape) {
			const made = swings ? openShape(drawn) : drawn
			const [x0, y0, z0] = made.min
			const [x1, y1, z1] = made.max
			shape = { box: { min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } }, mesh: made.pieces.map((piece) => ({ positions: piece.positions, indices: piece.indices })) }
			this.meshes.set(drawn, shape)
		}
		return { ...shape, swings }
	}

	private place(doodad: MapDoodad, model: DrawnModel): void {
		const shape = this.shapeOf(doodad, model)
		if (!shape) return
		// (a gate that swings stands where it stood: one with no clip to open by is down in the ground)
		placeDoodad(doodad, this.ground.heightAt(doodad.x, doodad.z), shape.swings ? 0 : model.size[1], MATRIX)
		this.index.set('doodad', doodad.id, { matrix: MATRIX, box: shape.box, mesh: shape.mesh })
		this.placed.set(doodad.id, doodad)
	}

	/** The ground changed (all of it, or a rectangle of cells): what stands there stands on it again */
	groundChanged(area?: CellRect): void {
		for (const doodad of this.placed.values()) {
			if (area && (doodad.x < area.x - 1 || doodad.z < area.z - 1 || doodad.x > area.x + area.width + 1 || doodad.z > area.z + area.depth + 1)) continue
			const model = this.scenery.modelOf(doodad.model)
			if (model) this.place(doodad, model)
		}
	}

	dispose(): void {
		for (const id of this.placed.keys()) this.index.remove('doodad', id)
		this.placed.clear()
		this.waiting.clear()
		this.meshes.clear()
	}
}

/** The twelve triangles of a box whose corners are numbered by their bits (x 1, y 2, z 4) */
const BOX_INDICES = new Uint16Array([0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3])

/** A box of the world as triangles a ray is tried against */
function boxMesh(min: readonly number[], max: readonly number[], positions: Float32Array = new Float32Array(24)): PickMesh {
	for (let corner = 0; corner < 8; corner++) {
		positions[corner * 3] = corner & 1 ? max[0] : min[0]
		positions[corner * 3 + 1] = corner & 2 ? max[1] : min[1]
		positions[corner * 3 + 2] = corner & 4 ? max[2] : min[2]
	}
	return { positions, indices: BOX_INDICES }
}

/** What the units' view says of where a thing is drawn (`UnitsView.boxOf`) */
export type DrawnBoxOf = (id: number) => { min: readonly [number, number, number]; max: readonly [number, number, number] } | undefined

/** One frame in so many a tree not drawn yet is asked for its box */
const WAITS = 16

/**
 * What stands in the index, each by the box it is drawn in: a building (the kind `entity`, as the triangles of its box:
 * the see-through asks those too), a tree or a mine (`resource`). A building going up is boxed again each frame (it grows);
 * what is not drawn yet is asked again, a few of a forest a frame.
 */
export class BuildingPicks {
	private readonly boxed = new Map<number, { entity: EntityView; positions: Float32Array; settled: boolean }>()
	/** The trees and mines whose box is not taken yet, and how many frames were counted */
	private readonly waiting = new Set<number>()
	private readonly resources = new Set<number>()
	private turn = 0

	constructor(
		private readonly index: PickIndex,
		private readonly boxOf: DrawnBoxOf
	) {}

	/** A snapshot came in: the buildings it added and removed */
	sync(changes: Pick<StateChanges, 'added' | 'removed'>): void {
		for (const entity of changes.removed) this.remove(entity.id)
		for (const entity of changes.added) this.add(entity)
	}

	add(entity: EntityView): void {
		if (entity.isResource && !this.resources.has(entity.id)) {
			this.resources.add(entity.id)
			this.waiting.add(entity.id)
		}
		if (!entity.isBuilding || this.boxed.has(entity.id)) return
		this.boxed.set(entity.id, { entity, positions: new Float32Array(24), settled: false })
	}

	private remove(id: number): void {
		if (this.boxed.delete(id)) this.index.remove('entity', id)
		if (!this.resources.delete(id)) return
		this.waiting.delete(id)
		this.index.remove('resource', id)
	}

	/** Once a frame, after the units' view placed what it draws: the boxes not taken yet, and those still growing */
	frame(): void {
		for (const [id, kept] of this.boxed) {
			if (kept.settled) continue
			const box = this.boxOf(id)
			if (!box) continue
			const { min, max } = box
			this.index.set('entity', id, {
				matrix: IDENTITY,
				box: { min: { x: min[0], y: min[1], z: min[2] }, max: { x: max[0], y: max[1], z: max[2] } },
				mesh: boxMesh(min, max, kept.positions)
			})
			kept.settled = kept.entity.construction === undefined
		}
		const turn = this.turn++
		for (const id of this.waiting) {
			if ((turn + id) % WAITS) continue
			const box = this.boxOf(id)
			if (!box) continue
			const { min, max } = box
			this.index.set('resource', id, { matrix: IDENTITY, box: { min: { x: min[0], y: min[1], z: min[2] }, max: { x: max[0], y: max[1], z: max[2] } } })
			this.waiting.delete(id)
		}
	}

	/** The ground changed: every box is taken again at the next frame */
	groundChanged(): void {
		for (const id of this.resources) this.waiting.add(id)
		for (const kept of this.boxed.values()) kept.settled = false
	}

	get count(): number {
		return this.boxed.size
	}

	dispose(): void {
		for (const id of this.boxed.keys()) this.index.remove('entity', id)
		for (const id of this.resources) this.index.remove('resource', id)
		this.boxed.clear()
		this.resources.clear()
		this.waiting.clear()
	}
}

