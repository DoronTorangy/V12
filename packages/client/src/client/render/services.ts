import type { Rgb } from './kit'
import type { GroundRing } from '#client/client/groundMaterial'

/**
 * A service one renderer provides and the others and the game ask for (`kit.provide`, `kit.require`, `kit.optional`):
 * its name, said when nothing provides it, and the type of what is provided. The client's are `UNITS`, `MARKS`,
 * `BLOOD` and `SPELLS`; a game's renderers make their own (`service<RoadsApi>('roads')`) to give each other what they
 * draw
 *
 * @beta
 */
export interface Service<T> {
	/** The name the service is looked up by, and said when nothing provides it */
	readonly name: string
	/** Never set: it carries the type of what is provided */
	readonly provides?: T
}

/**
 * A service by its name (`Service`)
 *
 * @beta
 */
export function service<T>(name: string): Service<T> {
	return { name }
}

/**
 * What the renderer of the rings under what is selected gives: `kit.require(RINGS)`
 *
 * @beta
 */
export interface RingsApi {
	/** The selection changed: `before` is what was selected; what is now is the kit's `selected` */
	setSelection(before: ReadonlySet<number>): void
	/** What a box being dragged would select, ringed faintly */
	setPreview(ids: number[]): void
}

/**
 * The selection rings' renderer, provided by `SelectionRings`
 *
 * @beta
 */
export const RINGS: Service<RingsApi> = service('rings')

/**
 * What the renderer of marks on the ground gives (`kit.require(MARKS)`, `kit.ring`)
 *
 * @beta
 */
export interface MarksApi {
	/** Puts a ring on the ground that changes size and then goes away */
	ring(x: number, z: number, color: Rgb, from: number, to: number): void
	/** A ping's mark on the ground, where a player of the side pinged */
	ping(x: number, z: number, color: Rgb): void
	/** The circle a brush covers, or none (null) */
	setBrush(point: { x: number; z: number } | null, radius: number): void
	/** The circle an ability aimed at the ground would hit, or none (null) */
	setAim(point: { x: number; z: number } | null, radius: number): void
	/** The line an ability aimed in a direction would cover, or none */
	setAimLine(from: { x: number; z: number } | null, towards: { x: number; z: number } | null, length?: number, width?: number): void
}

/**
 * The marks renderer's service (`kit.require(MARKS)`, `kit.ring`): rings on the ground and the lines and circles of aiming
 *
 * @beta
 */
export const MARKS: Service<MarksApi> = service('marks')

/**
 * Circles laid on the ground as it is drawn, up and down the walls of cliffs (`GroundRing`): set by a name and taken
 * away with null. As many at once as the ground draws (`GROUND_RINGS_MAX`): `set` says whether this one is drawn,
 * so what is past them draws itself another way
 *
 * @beta
 */
export interface GroundRingsApi {
	/** Sets the ring called `name` on the ground, or takes it away with null; true when the ground draws it, false when it is past the most it draws */
	set(name: string, ring: GroundRing | null): boolean
}

/** The ground's circles, provided by the world's ground (`TerrainView.rings`) @beta */
export const GROUND_RINGS: Service<GroundRingsApi> = service('groundRings')
