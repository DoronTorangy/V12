/**
 * Between the screen and the world with no renderer in it: what is under a point of the view, what a box of the view
 * holds, where in the view a point of the world is. The client's `ScreenSpace` (`game/screenSpace.ts`) rule for rule,
 * on `CameraMaths` for the rays and the points and on a `PickIndex` for what a ray hits.
 *
 * What is under the pointer, in order (`entityAt`):
 * 1. a unit by its body: where the units' view keeps them in the index (`PickIndex`'s kind `unit`), the box each is
 *    drawn in now, posed, turned as it stands, the one the ray goes into first; where it does not (nobody writes
 *    them), by its body on the screen as the client's does it, from what the world says of it (`drawnBox`, `spanOf`:
 *    the box along the world's axes, or its capsule while it has none), the nearest the camera of those under the
 *    pointer. Unless what is not a unit stands in front of it by its triangles (a building), which is then what is
 *    under the pointer;
 * 2. what the ray hits by its triangles, but not a unit that is drawn posed (its triangles are where it was made);
 * 3. through a model's holes, a tree's or a mine's foot before the ground;
 * 4. what stands within a third of a cell of the ground point: small things are hard to hit exactly.
 *
 * What it needs of the game's state it is given (`PickWorld`), as `ScreenSpace` asked them of `GameState` and
 * `EntityRenderer`; of the units' view it needs nothing where that writes its units into the index.
 *
 * What differs from the client's with the units in the index: a unit's box is its own, turned with it, not the box
 * along the world's axes round it, so the corners of that larger box are no longer the unit; and a click is on a
 * unit where the ray goes into its box, with no four pixels' slack round it (the box is a little larger than the
 * pose instead: the body's margin, and the index's).
 */
import { distanceToEdge, type Placed, type Terrain, type Vec2 } from '@v12-engine/engine'
import { bodyHit, type DrawnBox } from '#client/client/game/bodies'
import type { ScreenRect } from '#client/client/Overlay'
import type { CameraMaths } from '../camera/CameraMaths'
import { viewCorners } from '../camera/ground'
import type { PickHit, PickIndex, PickKind } from './PickIndex'

/** An entity as a pick reads it: the client's `EntityView` is one */
export interface PickEntity extends Placed {
	id: number
	hidden: boolean
	isUnit: boolean
	isBuilding: boolean
}

/** What a pick asks of the game's state and of what draws its units */
export interface PickWorld<E extends PickEntity = PickEntity> {
	/** Every entity of the world as the player sees it */
	entities(): Iterable<E>
	get(id: number): E | undefined
	/** The items on the ground */
	items(): Iterable<{ id: number; x: number; z: number }>
	/** Whether the player may give an entity orders: what a selection box takes */
	mayCommand(entity: E): boolean
	/**
	 * How high an entity's body is above the ground, from its feet to its top (`EntityRenderer.spanOf`), and the box
	 * a unit's model is drawn in now, posed, in the world (`drawnBox`: nothing while it has no model): asked only
	 * where the units are not in the index (`PickIndex`'s kind `unit`), and not needed where they are
	 */
	spanOf?(id: number): { bottom: number; top: number }
	drawnBox?(id: number): DrawnBox | undefined
	/** Height of the middle of an entity above the ground (`middleOf`) */
	middleOf(id: number): number
}

/** How near the ground point an entity's edge is for a click beside it to take it, in cells, and an item's middle */
const BESIDE = 0.35
const BESIDE_ITEM = 0.7
/** How much farther than the ground a tree's foot may be along the ray */
const PAST_GROUND = 0.5
/** A box's slack in pixels, for what is taken by its middle: units on its edge are in */
const BOX_SLACK = 6

const ENTITIES: readonly PickKind[] = ['entity']
const ITEMS: readonly PickKind[] = ['item']
const NO_SPAN = { bottom: 0, top: 0 }

export class ScreenPick<E extends PickEntity = PickEntity> {
	/** The units as a pick under the pointer goes through them: kept from pick to pick, filled in place */
	private readonly bodies: { id: number; pos: Vec2; radius: number; entity: E }[] = []
	/**
	 * Where `projectDeep` puts what it projects, in turn: a pick holds at most twelve at once for a unit (its foot, its
	 * head, its middle, its side, the corners of its box), and nothing from one unit to the next
	 */
	private readonly deep = Array.from({ length: 12 }, () => ({ x: 0, y: 0, z: 0 }))
	private deepNext = 0
	private readonly flat = { x: 0, y: 0 }
	private readonly right = { x: 1, z: 0 }
	private readonly corners = new Float32Array(24)

	constructor(
		private readonly index: PickIndex,
		/** The camera's matrices for the frame: whoever moves the camera has them worked out again (`CameraMaths.update`) */
		private readonly maths: CameraMaths,
		private readonly terrain: Terrain,
		private readonly world: PickWorld<E>
	) {}

	/** Ground position under a point of the view. The ray is left in the camera's maths (`maths.ray`) */
	groundAt(x: number, y: number): Vec2 | null {
		return this.maths.groundAt(x, y, this.terrain)
	}

	/** Corners of the part of the ground that is in view about `focus`, clockwise from the top left */
	viewCorners(focus: Vec2): Vec2[] {
		return viewCorners(this.maths, focus, this.terrain)
	}

	/** What a ray through a point of the view hits by its triangles, of the kinds asked (`PickIndex.rayHit`) */
	hitAt(x: number, y: number, kinds?: readonly PickKind[], skip?: (kind: PickKind, id: number) => boolean): PickHit | undefined {
		return this.index.rayHit(this.maths.rayTo(x, y, this.maths.ray), { kinds, skip })
	}

	/** Item on the ground under a point of the view */
	itemAt(x: number, y: number): number | undefined {
		const picked = this.hitAt(x, y, ITEMS)
		if (picked) return picked.id
		const ground = this.groundAt(x, y)
		if (!ground) return undefined
		// they are small: next to it is good enough
		for (const item of this.world.items()) if (Math.hypot(item.x - ground.x, item.z - ground.z) < BESIDE_ITEM) return item.id
		return undefined
	}

	/** Entity under a point of the view */
	entityAt(x: number, y: number): E | undefined {
		const { world, terrain } = this
		const hit = this.hitAt(x, y, ENTITIES)
		const picked = hit ? world.get(hit.id) : undefined
		const indexed = this.index.count('unit') > 0
		if (indexed) {
			// a unit by the box it is drawn in now, turned as it stands: the one the ray goes into first (the ray is the
			// maths', left there by `hitAt`)
			const unit = this.index.boxHit(this.maths.ray, 'unit', Infinity, this.notSeen)
			if (unit) {
				// what is not a unit and stands in front of it, by its triangles, is what is under the pointer: a building
				if (picked && !picked.hidden && !picked.isUnit && hit && hit.distance < unit.distance) return picked
				return world.get(unit.id)
			}
			if (picked && !picked.hidden && !(picked.isUnit && this.index.has('unit', picked.id))) return picked
		}
		// a unit by the box its model is drawn in now, posed, or its capsule while it has no model: a tall one's head, a
		// wide one's shoulder, a skinned one as its clips bend it
		const { bodies } = this
		let count = 0
		for (const entity of world.entities()) {
			if (indexed || entity.hidden || !entity.isUnit) continue
			const body = (bodies[count++] ??= { id: 0, pos: entity.pos, radius: 0, entity })
			body.id = entity.id
			body.pos = entity.pos
			body.radius = entity.def.radius
			body.entity = entity
		}
		bodies.length = count
		const body = bodyHit(
			x,
			y,
			bodies,
			(each) => world.spanOf?.(each.id) ?? NO_SPAN,
			(wx, wz) => terrain.heightAt(wx, wz),
			(wx, wy, wz) => this.projectDeep(wx, wy, wz),
			this.maths.rightTo(this.right),
			(each) => world.drawnBox?.(each.id)
		)
		if (body) {
			// what is not a unit and stands in front of it, by its triangles, is what is under the pointer: a building
			const front = picked && !picked.hidden && !picked.isUnit && hit ? this.projectDeep(hit.point.x, hit.point.y, hit.point.z) : null
			return front && front.z < body.depth ? picked : body.body.entity
		}
		// (not a unit drawn posed outside the box it is drawn in: what the triangles hit of it is where it was made)
		if (!indexed && picked && !picked.hidden && !(picked.isUnit && world.drawnBox?.(picked.id))) return picked

		// the ray through a model's holes (a tree's leaves cut out of their cards): the box a tree or a mine is drawn in,
		// before the ground where the ray meets it (`groundAt` leaves the ray in the maths)
		const ground = this.groundAt(x, y)
		const { ray } = this.maths
		const far = ground ? Math.hypot(ground.x - ray.origin.x, terrain.heightAt(ground.x, ground.z) - ray.origin.y, ground.z - ray.origin.z) : Infinity
		const boxed = this.index.footHit(ray, far + PAST_GROUND, this.notStatic)
		const tree = boxed && world.get(boxed.id)
		if (tree && !tree.hidden) return tree
		// small units are hard to hit exactly, so accept clicks right next to them
		if (!ground) return undefined
		let best: E | undefined
		let bestDistance = BESIDE
		for (const entity of world.entities()) {
			if (entity.hidden) continue
			const distance = distanceToEdge(ground, entity)
			if (distance < bestDistance) {
				bestDistance = distance
				best = entity
			}
		}
		return best
	}

	/** What a pick of the units' boxes passes over: one gone, or not seen */
	private readonly notSeen = (id: number): boolean => {
		const entity = this.world.get(id)
		return !entity || entity.hidden
	}

	/** What a foot's pick passes over: what is gone, hidden, or a unit */
	private readonly notStatic = (id: number): boolean => {
		const entity = this.world.get(id)
		return !entity || entity.hidden || entity.isUnit
	}

	/**
	 * Position in the view of a point in the world, with its depth (0 near, 1 far), or null when it is behind the camera:
	 * one of `deep`'s, in turn, good until twelve more are asked
	 */
	private projectDeep(x: number, y: number, z: number): { x: number; y: number; z: number } | null {
		const out = this.deep[this.deepNext]
		if (!this.maths.projectTo(x, y, z, out)) return null
		this.deepNext = (this.deepNext + 1) % this.deep.length
		return out
	}

	/** Position in the view of a point in the world, or null when it is behind the camera */
	project(x: number, y: number, z: number): { x: number; y: number } | null {
		return this.maths.project(x, y, z)
	}

	/** Puts the position in the view of a point in the world into `out`. False, and `out` left alone, when it is behind the camera */
	projectTo(x: number, y: number, z: number, out: { x: number; y: number }): boolean {
		return this.maths.projectTo(x, y, z, out)
	}

	/** What a selection box would select: the player's units (and those whose control is shared with them), or buildings when there is no unit in it */
	boxCandidates(rect: ScreenRect): E[] {
		const own = (entity: E) => this.world.mayCommand(entity)
		const units = this.entitiesInRect(rect, (entity) => own(entity) && entity.isUnit)
		return units.length ? units : this.entitiesInRect(rect, (entity) => own(entity) && entity.isBuilding)
	}

	/**
	 * Entities inside a rectangle of the view: a unit whose drawn box (posed: the index's, else the world's) it overlaps, the head of a tall one too;
	 * anything else, or a unit with no model of its own yet, by its middle, with a few pixels of slack. In the order
	 * the world has them
	 */
	entitiesInRect(rect: ScreenRect, filter: (entity: E) => boolean): E[] {
		const result: E[] = []
		const left = rect.x - BOX_SLACK
		const right = rect.x + rect.width + BOX_SLACK
		const top = rect.y - BOX_SLACK
		const bottom = rect.y + rect.height + BOX_SLACK
		const point = this.flat
		for (const entity of this.world.entities()) {
			if (entity.hidden || !filter(entity)) continue
			if (entity.isUnit && this.index.corners('unit', entity.id, this.corners)) {
				// the box it is drawn in, turned as it stands: its corners' bounds on the screen
				const { corners } = this
				let x0 = Infinity
				let x1 = -Infinity
				let y0 = Infinity
				let y1 = -Infinity
				for (let corner = 0; corner < 24; corner += 3) {
					if (!this.maths.projectTo(corners[corner], corners[corner + 1], corners[corner + 2], point)) continue
					x0 = Math.min(x0, point.x)
					x1 = Math.max(x1, point.x)
					y0 = Math.min(y0, point.y)
					y1 = Math.max(y1, point.y)
				}
				if (x1 >= rect.x && x0 <= rect.x + rect.width && y1 >= rect.y && y0 <= rect.y + rect.height) result.push(entity)
				continue
			}
			const box = entity.isUnit ? this.world.drawnBox?.(entity.id) : undefined
			if (box) {
				let x0 = Infinity
				let x1 = -Infinity
				let y0 = Infinity
				let y1 = -Infinity
				// its eight corners by the bits of a number, each into the same point
				for (let bits = 0; bits < 8; bits++) {
					if (!this.maths.projectTo(bits & 1 ? box.max.x : box.min.x, bits & 2 ? box.max.y : box.min.y, bits & 4 ? box.max.z : box.min.z, point))
						continue
					x0 = Math.min(x0, point.x)
					x1 = Math.max(x1, point.x)
					y0 = Math.min(y0, point.y)
					y1 = Math.max(y1, point.y)
				}
				if (x1 >= rect.x && x0 <= rect.x + rect.width && y1 >= rect.y && y0 <= rect.y + rect.height) result.push(entity)
				continue
			}
			const height = this.world.middleOf(entity.id)
			if (!this.maths.projectTo(entity.pos.x, this.terrain.heightAt(entity.pos.x, entity.pos.z) + height, entity.pos.z, point)) continue
			if (point.x < left || point.x > right || point.y < top || point.y > bottom) continue
			result.push(entity)
		}
		return result
	}
}
