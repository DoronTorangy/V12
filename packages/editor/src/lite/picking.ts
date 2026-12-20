/**
 * Between the screen and the map (`EditorPicking`, `parts/picking.ts`): on the world's own maths and picks
 * (`CameraMaths`, `PickIndex`, `ScreenPick`), the marks, the kinds found on the ground and what a box of the screen holds
 */
import { Path, type Vec2 } from '@v12-engine/engine'
import type { ScreenRect } from '@v12-engine/client/common'
import { type ByCollection, type CollectionId, named, type Named } from '#editor/editor/MapEditor'
import { distanceToEdge } from '#editor/editor/tools/region'
import type { OutlineGroup } from '#editor/editor/options'
import { MARKER_SIZE } from '#editor/editor/parts/lines'
import type { EditorPicking, PickingHost } from '#editor/editor/parts/picking'
import { insideArea } from './areas'
import type { LiteWorldView, PickRay } from './client'

/** Render ids of camp members start here (`parts/drawing.ts`: the same numbers) */
const CAMP_IDS = 1_000_000
const CAMP_SLOTS = 32
const campMember = (renderId: number) =>
	renderId >= CAMP_IDS ? { camp: Math.floor((renderId - CAMP_IDS) / CAMP_SLOTS), index: (renderId - CAMP_IDS) % CAMP_SLOTS } : null

/** How near the outline of a region, or its name in the middle, a click takes it with the select tool */
const REGION_EDGE = 0.6
const REGION_LABEL = 1.2
/** How close to one a click has to be, as the radius of a unit would say */
const STRANGER_RADIUS = 0.5
/** How far from a light's or a point's mark on the screen, in pixels, a click still picks it */
const MARK_PIXELS = 14
const DOODADS = ['doodad'] as const
/** How far past the ground along the ray what is hit is still picked: a foot sunk in it, a root under a hill's edge */
const GROUND_SLACK = 0.5

/**
 * Between the screen and the map: the ground under a point of the view, what is on the map there, and what a box on
 * the screen holds.
 *
 * A part of `EditorClient`, which hands on to it: what each thing here that the editor has too does is said there
 */
export class LiteEditorPicking {
	private readonly ray: PickRay = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } }

	/**
	 * @param world the world as it is drawn: its camera's maths for the frame, and what its views wrote to be picked
	 * @internal
	 */
	constructor(
		private readonly host: PickingHost,
		private readonly world: () => LiteWorldView
	) {}

	// ---- screen and world

	groundAt(x: number, y: number): Vec2 | null {
		return this.world().maths.groundAt(x, y, this.host.doc.terrain, 800)
	}

	/** How far along a ray of the view the ground is: nothing in the way where it meets none (the sky over the edge) */
	private groundAlong(ray: PickRay): number {
		const { origin: o, direction: d } = ray
		const hit = this.host.doc.terrain.raycast(o.x, o.y, o.z, d.x, d.y, d.z, 800)
		return hit ? Math.hypot(hit.x - o.x, hit.y - o.y, hit.z - o.z) : Infinity
	}

	project(x: number, y: number, z: number): { x: number; y: number } | null {
		return this.world().maths.project(x, y, z)
	}

	pickAt(x: number, y: number, options: { through?: boolean } = {}): Named | null {
		const picked = this.pickAny(x, y)
		// what is hidden or locked is not picked; Alt picks through a lock
		if (!picked) return null
		if (options.through) return this.host.editorState.isHidden(picked) ? null : picked
		return this.host.selection.takes(picked) ? picked : null
	}

	/**
	 * A light or a point whose mark is under the pointer, measured on the screen: as easy to hit far out as close in,
	 * and before any mesh behind it (the ground, a building, a lamppost)
	 */
	private markAt(x: number, y: number): Named | undefined {
		const { terrain } = this.host.doc
		let best = MARK_PIXELS
		let found: Named | undefined
		const consider = (wx: number, wz: number, target: Named, up = 0) => {
			if (this.host.editorState.isHidden(target)) return
			const at = this.project(wx, terrain.heightAt(wx, wz) + up, wz)
			if (!at) return
			const away = Math.hypot(at.x - x, at.y - y)
			if (away < best) {
				best = away
				found = target
			}
		}
		if (!this.host.hidden.has('lights')) for (const light of this.host.map.environment?.lights ?? []) consider(light.x, light.z, { light: light.id })
		if (!this.host.hidden.has('fx'))
			for (const effect of this.host.map.environment?.fx ?? []) consider(effect.x, effect.z, { effect: effect.id }, effect.height ?? 0)
		for (const point of this.host.map.points) consider(point.x, point.z, { point: point.id })
		return found
	}

	private pickAny(x: number, y: number): Named | null {
		const mark = this.markAt(x, y)
		if (mark) return mark
		// what is drawn there, nearest along the ray, by its triangles: not what is under the ground in front of it (a
		// hill's far side), nor a doodad that is hidden
		const world = this.world()
		const ray = world.maths.rayTo(x, y, this.ray)
		const far = this.groundAlong(ray)
		const hidden = (each: number) => this.host.editorState.isHidden({ doodad: each })
		// (through a model's holes, a canopy's leaves cut out of their cards, the box its model was made in: as the client)
		const doodad =
			world.picks.rayHit(ray, { kinds: DOODADS, far: far + GROUND_SLACK, skip: (_, each) => hidden(each) }) ??
			world.picks.boxHit(ray, 'doodad', far + GROUND_SLACK, hidden)
		// an entity by the client's rule (`ScreenPick.entityAt`): a unit by the box it is drawn in, a building in front of
		// it by its triangles, through a model's holes the box at its foot
		const entity = world.screen.entityAt(x, y)
		const { eye } = world.maths
		const reach = entity
			? Math.hypot(entity.pos.x - eye.x, world.terrain.heightAt(entity.pos.x, entity.pos.z) - eye.y, entity.pos.z - eye.z) - entity.def.radius
			: Infinity
		if (doodad && doodad.distance < reach) return { doodad: doodad.id }
		let id = entity && reach <= far + GROUND_SLACK + entity.def.radius * 2 ? entity.id : undefined
		let marker: Named | undefined
		// what stands on the map is a world's while the cinematic preview runs one (CN3): drawn by its own ids, which are no
		// object's of the map, so a click on one of its units is a click on the ground
		if (this.host.drawing.worldShown) id = undefined
		if (id === undefined) {
			// small things are hard to hit exactly
			const ground = this.groundAt(x, y)
			if (!ground) return null
			let best = 0.6
			// what the rules know by name: a point, the line of a path, the outline or the name of a region
			const consider = (reach: number, target: Named) => {
				if (reach >= best || this.host.editorState.isHidden(target)) return
				best = reach
				marker = target
			}
			for (const point of this.host.map.points) consider(Math.hypot(point.x - ground.x, point.z - ground.z) - MARKER_SIZE, { point: point.id })
			// the map's lights, each a mark on the ground as big as a point's
			if (!this.host.hidden.has('lights'))
				for (const light of this.host.map.environment?.lights ?? [])
					consider(Math.hypot(light.x - ground.x, light.z - ground.z) - MARKER_SIZE, { light: light.id })
			if (!this.host.hidden.has('fx'))
				for (const effect of this.host.map.environment?.fx ?? [])
					consider(Math.hypot(effect.x - ground.x, effect.z - ground.z) - MARKER_SIZE, { effect: effect.id })
			// the map's decals, under all the rest: the one whose square a click is in, the nearest middle of those
			if (!this.host.hidden.has('decals'))
				for (const decal of this.host.map.environment?.decals ?? []) {
					const away = Math.hypot(decal.x - ground.x, decal.z - ground.z)
					const half = (decal.size ?? 2) / 2
					if (away <= half) consider(0.4 + (0.1 * away) / half, { decal: decal.id })
				}
			// things of the game's own kinds, each a mark on the ground as big as a point's
			for (const kind of this.host.kinds.list()) {
				if (this.host.hidden.has(kind.id)) continue
				for (const thing of this.host.doc.things.of(kind.id))
					consider(Math.hypot(thing.x - ground.x, thing.z - ground.z) - MARKER_SIZE, { thing: thing.id, kind: kind.id })
			}
			// scenery, by how far it reaches on the ground
			const doodad = this.doodadAt(ground)
			if (doodad !== undefined) consider(0.05, { doodad })
			for (const path of this.host.map.paths) {
				consider(Math.max(new Path(path.points, path.width).distanceTo(ground) - path.width / 2, 0), { path: path.id })
			}
			for (const region of this.host.map.regions) {
				const toName = Math.hypot(region.shape.x - ground.x, region.shape.z - ground.z) - REGION_LABEL
				consider(Math.max(Math.min(distanceToEdge(region.shape, ground) - REGION_EDGE, toName), 0), { region: region.id })
			}
			for (const view of this.host.drawing.state.entities.values()) {
				const reach = Math.hypot(view.pos.x - ground.x, view.pos.z - ground.z) - view.def.radius
				if (reach < best) {
					best = reach
					id = view.id
					marker = undefined
				}
			}
			// the boxes are not the renderer's, so only this finds them
			for (const object of this.host.drawing.strangers) {
				const reach = Math.hypot(object.x - ground.x, object.z - ground.z) - STRANGER_RADIUS
				if (reach < best) {
					best = reach
					id = object.id
					marker = undefined
				}
			}
		}
		if (marker) return marker
		if (id === undefined) return null
		const member = campMember(id)
		return member ? { camp: member.camp } : { object: id }
	}

	/** The doodad whose reach on the ground a point is in, the nearest its middle: scenery with no triangles under the pointer (flat, or not loaded yet) */
	private doodadAt(ground: Vec2): number | undefined {
		const scenery = this.world().doodads
		let best = Infinity
		let found: number | undefined
		for (const doodad of this.host.map.doodads) {
			const away = Math.hypot(doodad.x - ground.x, doodad.z - ground.z)
			if (away >= best || away > (scenery?.reach(doodad) ?? doodad.radius ?? 0.5)) continue
			if (this.host.editorState.isHidden({ doodad: doodad.id })) continue
			best = away
			found = doodad.id
		}
		return found
	}

	/**
	 * What is in a box of the screen, or in a lasso drawn on it (its corners, in order), that can be picked (not hidden,
	 * not locked), by kind: for the selection to take
	 */
	selectIn(area: ScreenRect | readonly { x: number; y: number }[]): ByCollection<number[]> {
		const found: ByCollection<number[]> = {}
		const take = (kind: CollectionId, id: number) => void (found[kind] ??= []).push(id)
		const { terrain } = this.host.doc
		const inside = (x: number, z: number) => {
			const point = this.project(x, terrain.heightAt(x, z) + 0.5, z)
			return !!point && insideArea(area, point.x, point.y)
		}
		const open = (group: OutlineGroup) => !this.host.hidden.has(group) && !this.host.locked.has(group)
		for (const object of this.host.drawing.strangers)
			if (inside(object.x, object.z) && this.host.selection.takes({ object: object.id })) take('objects', object.id)
		// every kind but the objects and the camps (taken from what is drawn of them, below), each by where it stands: a
		// region by its middle, a path by any of its points
		for (const collection of this.host.doc.collections.all()) {
			if (collection.id === 'objects' || collection.id === 'camps') continue
			if (collection.id === 'doodads' && !this.host.boxTakes.doodads) continue
			const [group] = collection.groups
			if (!open(group)) continue
			for (const item of collection.list(this.host.map)) {
				const places = collection.placesOf?.(item) ?? [collection.placeOf(item)]
				if (places.some((at) => at && inside(at.x, at.z)) && this.host.selection.takes(named(collection.id, item.id))) take(collection.id, item.id)
			}
		}
		const scattered = new Set(this.host.doc.info.scatterTypes())
		for (const view of this.host.drawing.state.entities.values()) {
			if (!inside(view.pos.x, view.pos.z)) continue
			const member = campMember(view.id)
			if (member) {
				if (open('camps') && this.host.selection.takes({ camp: member.camp })) take('camps', member.camp)
				continue
			}
			const object = this.host.doc.objects.object(view.id)
			if (!object || !open(this.host.selection.groupOf(object)) || !this.host.selection.takes({ object: view.id })) continue
			// a box over a forest takes every tree with it only when it is told to
			// trees are what the game scatters (`MapEditorDef.scatter`), whatever it calls them
			if (this.host.boxTakes.trees || !view.isResource || !scattered.has(view.def.id)) take('objects', view.id)
		}
		return found
	}
}

/** A lite picking under the type the editor and its parts hold it by */
export const asPicking = (picking: LiteEditorPicking): EditorPicking => picking as unknown as EditorPicking
