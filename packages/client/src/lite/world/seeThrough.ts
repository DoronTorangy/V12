/**
 * What the world hands the see-through (`lite/units/seeThrough.ts`) to find what stands in the way: the client's
 * `GameClient`'s sources with no scene. The camera is the renderer's, a point in the view is on the inner side of the
 * renderer's planes of the frame it last drew (`viewPlanes`), a unit is where the units' view draws it and as tall as
 * its box, a building as wide and as tall as its box; what is told how much of it to draw is the units' view
 * (`UnitsView.seeThrough`: a building dithered while it is in the way), and the scenery for a doodad
 * (`SceneryView.seeThrough`: a copy of its own in its fading batch), the scenery's doodads indexed as it has them
 * (`all`, `version`, `reach`, `sizeOf`). The holes of the `cutout` style are the world's block (`holes`), bound by both.
 */
import type { EntityView, GameState } from '#client/client/GameState'
import type { Terrain } from '@v12-engine/engine'
import type { Renderer } from '@v12-engine/render'

import type { SeeThroughHost } from '../units/seeThrough'

type SeenDoodad = NonNullable<SeeThroughHost['doodads']>['all'][number]

/** What of the scenery's view the see-through goes by (`SceneryView`) */
export interface SeenScenery {
	readonly version: number
	readonly all: readonly SeenDoodad[]
	reach(doodad: SeenDoodad): number
	sizeOf(model: string): readonly number[] | undefined
	seeThrough(id: number, share: number, hole?: boolean): void
}

/** What of the units' view the see-through goes by (`UnitsView`) */
export interface SeenUnits {
	placeOf(id: number): { readonly x: number; readonly y: number; readonly z: number } | undefined
	boxOf(id: number): { min: [number, number, number]; max: [number, number, number] } | undefined
	seeThrough(id: number, share: number, hole?: boolean): void
}

/** How far outside the view a unit's middle may be and still be seen to: the client's 40 pixels, in world units */
const SLACK = 2
/** How many times a unit is placed by the box it had, before its box is asked again: a pose moves it little, and asking costs */
const BOXED_EVERY = 10
const MOST_BOXES = 2000

export function seeThroughHost(
	renderer: Renderer,
	state: GameState,
	terrain: Terrain,
	units: SeenUnits,
	selected: () => ReadonlySet<number>,
	/** The scenery, once there is one (it is made after the units) */
	scenery?: () => SeenScenery | undefined,
	holes?: SeeThroughHost['holes'],
	/** The camera's way to the ground it looks at, nothing while a film has it; the ground under the pointer */
	view: Pick<SeeThroughHost, 'away' | 'pointer'> = {}
): SeeThroughHost {
	const eye = { x: 0, y: 0, z: 0 }
	/** How high a unit's box starts over its feet and how tall it is, by its id: looked at again one time in `BOXED_EVERY` */
	const boxes = new Map<number, { low: number; height: number; turn: number }>()
	// (one for good, which reads the scenery as it is: it is asked every frame)
	const doodads: SeeThroughHost['doodads'] = {
		get version() {
			return scenery!()!.version
		},
		get all() {
			return scenery!()!.all
		},
		reach: (doodad) => scenery!()!.reach(doodad as SeenDoodad),
		sizeOf: (model) => scenery!()!.sizeOf(model)
	}
	return {
		holes,
		...view,
		viewProjection: () => renderer.viewProjection,
		get doodads() {
			return scenery?.() && doodads
		},
		eye: () => {
			const at = renderer.camera.position
			eye.x = at[0]
			eye.y = at[1]
			eye.z = at[2]
			return eye
		},
		entities: () => state.entities.values(),
		selected,
		friend: (entity) => state.isFriend(entity as EntityView),
		place: (entity, out) => {
			const view = entity as EntityView
			const at = units.placeOf(view.id)
			out.x = at?.x ?? view.pos.x
			out.z = at?.z ?? view.pos.z
			const feet = at?.y ?? terrain.heightAt(out.x, out.z)
			let kept = boxes.get(view.id)
			if (!kept || --kept.turn <= 0) {
				if (boxes.size > MOST_BOXES) boxes.clear()
				const box = units.boxOf(view.id)
				if (!kept) boxes.set(view.id, (kept = { low: 0, height: 0, turn: view.id % BOXED_EVERY }))
				else kept.turn = BOXED_EVERY
				kept.low = box ? box.min[1] - feet : 0
				kept.height = box ? box.max[1] - box.min[1] : view.def.radius * 2
			}
			out.y = feet + kept.low
			out.height = kept.height
			out.radius = view.def.radius
			return out
		},
		inView: (x, y, z) => {
			const planes = renderer.viewPlanes
			for (let p = 0; p < planes.length; p += 4) if (planes[p] * x + planes[p + 1] * y + planes[p + 2] * z + planes[p + 3] < -SLACK) return false
			return true
		},
		size: (entity) => {
			const box = units.boxOf(entity.id)
			return box && { radius: Math.hypot(box.max[0] - box.min[0], box.max[2] - box.min[2]) / 2, top: box.max[1] - box.min[1] }
		},
		ground: (x, z) => terrain.heightAt(x, z),
		show: (thing, share, hole) => {
			if (thing.kind !== 'doodad') units.seeThrough(thing.id, share, hole)
			else scenery?.()?.seeThrough(thing.id, share, hole)
		}
	}
}
