import { type UnitTypeDef, type Vec2 } from '@v12-engine/engine'
import type { Rgb } from '#client/client/render/kit'

/**
 * What is shown where a building is about to be put down, following the pointer (`GameView.input.placement`): the
 * client's own (`placementPreview`), or a game's
 *
 * @beta
 */
export interface PlacementPreview {
	/**
	 * A building of a type, at a point (its middle), and whether it fits there: every frame while placing. `blocked`,
	 * where the session says, is which of the cells it covers are in the way, row by row from its corner (RV88,
	 * `GameSession.placeCells`)
	 */
	show(def: UnitTypeDef, point: Vec2, fits: boolean, blocked?: readonly boolean[]): void
	/**
	 * A line of them as a drag lays it (a wall): each piece where it goes, and whether it fits there. A preview without
	 * it shows the piece under the pointer alone @beta
	 */
	showLine?(def: UnitTypeDef, pieces: readonly { point: Vec2; fits: boolean }[]): void
	/** Hides the preview, as placing ends or is cancelled */
	hide(): void
	/** Removes the preview from the scene and frees what it made */
	dispose(): void
}

/**
 * How the client's preview looks (`placementPreview`)
 *
 * @beta
 */
export interface PlacementLook {
	/** Its colour where the building fits, and where it does not, 0 to 1 each */
	fits?: Readonly<Rgb>
	/** Its colour where the building does not fit, 0 to 1 each */
	blocked?: Readonly<Rgb>
	/** How much of the building shows, 0 to 1: 0.45 when left out */
	opacity?: number
	/** The building's own model, see-through (yes when left out); a box of its height where it has none */
	model?: boolean
	/** Its ground, cell by cell, flat on the ground under it: yes when left out */
	cells?: boolean
}
