/**
 * What stands in a cinematic's way (`Stage.sight`, `client/cinematics/sight.ts`): asked of the pick index, which has
 * every doodad by its triangles, the buildings and the units by their boxes, and taken out through the see-through
 * (`SeeThrough.clear`), which already tells who draws a thing how much of it is left. The grass is taken out by its
 * own clearings, those that open round a unit (`FoliageView`), which hear of the places here. The game's trees, which
 * the index has not got, are taken as the upright rounds they are drawn in.
 */
import type { Terrain, Vec2 } from '@v12-engine/engine'
import type { SightPoint, SightThing, StageSight } from '#client/client/cinematics/sight'
import type { PickIndex, PickKind } from '../picking'
import type { SeeThrough } from '../units/seeThrough'

const KINDS: readonly PickKind[] = ['entity', 'doodad', 'unit']
/** At most so many things on one look: a wood seen end to end */
const MOST = 48

/** A tree of the game's as it stands: how far round it reaches as drawn, its foot and its top */
export interface StandingTree {
	id: number
	x: number
	z: number
	radius: number
	base: number
	top: number
}
/** How much of a tree's reach hides what is behind it: its rim is leaves here and there */
const SOLID = 0.75

/** A round of grass taken out (`StageSight.clear`) */
export type ClearedGrass = Vec2 & { radius: number }

export class WorldSight implements StageSight {
	/** Where the grass is taken out: read by the layers each frame */
	grass: readonly ClearedGrass[] = []

	constructor(
		private readonly terrain: Terrain,
		private readonly picks: Pick<PickIndex, 'rayHit'>,
		private readonly seeThrough: Pick<SeeThrough, 'clear'>,
		/** The game's trees and mines that are drawn */
		private readonly trees: () => Iterable<StandingTree> = () => []
	) {}

	ground(x: number, z: number): number {
		return this.terrain.heightAt(x, z)
	}

	between(from: SightPoint, to: SightPoint, skip?: (thing: SightThing) => boolean): SightThing[] {
		const direction = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }
		const far = Math.hypot(direction.x, direction.y, direction.z)
		const found: SightThing[] = []
		if (far < 1e-6) return found
		direction.x /= far
		direction.y /= far
		direction.z /= far
		const thing = (kind: PickKind, id: number): SightThing => ({ kind: kind === 'entity' ? 'building' : (kind as 'doodad' | 'unit'), id })
		const told = new Set<string>()
		while (found.length < MOST) {
			const hit = this.picks.rayHit(
				{ origin: from, direction },
				{ kinds: KINDS, far, boxes: true, skip: (kind, id) => told.has(kind + id) || !!skip?.(thing(kind, id)) }
			)
			if (!hit) break
			told.add(hit.kind + hit.id)
			found.push(thing(hit.kind, hit.id))
		}
		for (const tree of this.trees()) {
			// where the look passes the tree's middle nearest, on the ground
			const along = (tree.x - from.x) * direction.x + (tree.z - from.z) * direction.z
			const level = direction.x * direction.x + direction.z * direction.z
			const t = level > 1e-9 ? Math.min(Math.max(along / level, 0), far) : 0
			if (Math.hypot(from.x + direction.x * t - tree.x, from.z + direction.z * t - tree.z) > tree.radius * SOLID) continue
			const height = from.y + direction.y * t
			if (height < tree.base || height > tree.top) continue
			const one: SightThing = { kind: 'tree', id: tree.id }
			if (!skip?.(one)) found.push(one)
		}
		return found
	}

	clear(things: readonly SightThing[] | null, grass: readonly ClearedGrass[] = []): void {
		this.seeThrough.clear((things ?? []).filter((each) => each.kind !== 'unit') as Parameters<SeeThrough['clear']>[0])
		this.grass = things ? grass : []
	}
}
