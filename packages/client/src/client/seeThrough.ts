import type { MapDoodad } from '@v12-engine/engine'
import type { MapSeeThrough } from '#client/client/maps/looks'

/*
 * Trees and scenery seen through where they hide units. Each frame the units that matter (the player's own, by
 * default) are looked at from the camera: whatever of the scenery stands on the way from the camera to a unit's
 * middle, found by the chunks of the map the way crosses (not a test a tree a unit), is faded out over `fade` seconds,
 * and back in once nothing is behind it. Faded by a material plugin in every material of the scene, so it works the
 * same for trees drawn as copies of one mesh (a copy is told apart by where it stands: the foot its copy's matrix
 * puts it at), scenery merged by chunks (by the place of each vertex, inside the round of what is faded) and
 * buildings: a pattern of their pixels is left out (as the tall grass is seen through, `FoliageLook.seeThrough`),
 * so nothing is sorted, as real transparency would need. Or, `cutout`, a hole is cut through what is in front of a
 * unit, round it. Only the meshes of what can be seen through take the shader's code (a define): units, the ground and
 * the rest are drawn as without it, and a scene that sees through nothing pays nothing
 */

/**
 * How many things are faded at once (`fade`), or units cut out (`cutout`): the nearest the middle of the view first.
 * Each is a uniform of the shader of what is seen through
 *
 * @internal
 */
export const SEE_THROUGH_SLOTS = 16

/**
 * What is seen through, and for whom, as the game says (`GameView.world.seeThrough`): the map's say (`MapSeeThrough`) is
 * over it. `who` may be code: whether a unit is one to see
 *
 * @beta
 */
export interface SeeThroughLook extends Omit<MapSeeThrough, 'who'> {
	/** Whose units: as the map's `who`, or code that says of each unit whether it is one */
	who?: MapSeeThrough['who'] | ((unit: SeeThroughUnit) => boolean)
}

/**
 * A unit as `SeeThroughLook.who` is asked about it: the client's view of an entity
 *
 * @beta
 */
export interface SeeThroughUnit {
	/** The entity's id */
	readonly id: number
	/** The player it is of */
	readonly owner: number
	/** A unit (not a building, nor a resource) */
	readonly isUnit: boolean
	/** A building */
	readonly isBuilding: boolean
	/** A resource: a tree, a mine */
	readonly isResource: boolean
	/** Not drawn: inside a building or a transport, or hidden by the rules */
	readonly hidden: boolean
	/** Seen now by the player at this screen */
	readonly inSight: boolean
	/** Where it stands, in world units */
	readonly pos: { readonly x: number; readonly z: number }
}

/**
 * What is seen through when the game and the map say nothing of a part of it (`MapSeeThrough`)
 *
 * @beta
 */
export const SEE_THROUGH_DEFAULTS: Readonly<Required<Omit<MapSeeThrough, 'on'>>> = Object.freeze({
	who: 'own',
	style: 'fade',
	opacity: 0.3,
	fade: 0.25,
	radius: 1.6,
	trees: true,
	doodads: true,
	buildings: false
})

/**
 * A thing that can stand in the way (`client.seeThrough.occluders`): a tree or mine (an entity), a doodad, a
 * building; where it stands, how far round it reaches and how high, and how faded it is now, 0 not at all to 1 fully
 *
 * @beta
 */
export interface SeeThroughThing {
	/** What it is: a tree or mine, a doodad, a building */
	readonly kind: 'tree' | 'doodad' | 'building'
	/** The entity's id, or the doodad's (`MapDoodad.id`) */
	readonly id: number
	/** Where it stands, in world units */
	readonly x: number
	/** Where it stands, in world units */
	readonly z: number
	/** How far round it reaches, in world units */
	readonly radius: number
	/** Its foot and its top, in world units */
	readonly base: number
	/** Its top, in world units */
	readonly top: number
	/** How faded it is now: 0 not at all, 1 fully */
	readonly fade: number
}

/**
 * A unit things are seen through to (`WorldSeeThrough.targets`): where its feet are, how tall and how wide it is.
 * An id keeps its easing from frame to frame
 *
 * @beta
 */
export interface SeeThroughTarget {
	/** The unit's id: keeps its easing from frame to frame */
	id?: number
	/** Where its feet are, in world units */
	x: number
	/** Its feet, in world units */
	y: number
	/** Where its feet are, in world units */
	z: number
	/** How tall it is, in world units */
	height: number
	/** How wide it is round its middle, in world units */
	radius: number
}

/** What the scene hands over to find what stands in the way: the camera, the units, the scenery */
export interface SeeThroughSources {
	/** Where the camera is */
	eye(): { x: number; y: number; z: number } | undefined
	/** The entities the screen knows of: units to see, trees and buildings to see through */
	entities(): Iterable<SeeThroughEntity>
	/** Those selected now */
	selected(): ReadonlySet<number>
	/** Whether an entity is the player's or an ally's */
	friend(entity: SeeThroughEntity): boolean
	/** Where a unit is drawn this frame (between two ticks), its feet and how tall it is */
	place(entity: SeeThroughEntity, out: SeeThroughTarget): SeeThroughTarget
	/** Whether a point is in the view, with some slack */
	inView(x: number, y: number, z: number): boolean
	/** How far round a tree or a building reaches and how high, as drawn: nothing until its model is there */
	size(entity: SeeThroughEntity): { radius: number; top: number } | undefined
	ground(x: number, z: number): number
	/**
	 * A tree to be drawn with the code that sees through it, or back without, as it comes in the way and goes: where trees
	 * are copies in batches by chunk, it goes to a batch of its own, so that only what is seen through takes the code
	 */
	seen?(entity: SeeThroughEntity, seen: boolean): void
	/** The map's scenery: its doodads, how far each reaches, how big its model is, how it is drawn */
	doodads?: {
		readonly version: number
		readonly all: readonly MapDoodad[]
		reach(doodad: MapDoodad): number
		sizeOf(model: string): { y: number } | undefined
		drawnAs(id: number): 'chunk' | 'copies' | 'own' | undefined
	}
}

/** An entity as the see-through looks at it */
export interface SeeThroughEntity extends SeeThroughUnit {
	readonly own?: unknown
	readonly scale?: number
}

/**
 * What is in force of the see-through: the map's over the game's over the defaults (`WorldSeeThrough.settings`)
 *
 * @beta
 */
export type SeeThroughSettings = Required<Omit<MapSeeThrough, 'who'>> & { who: NonNullable<SeeThroughLook['who']> }
