/**
 * What the editor's stages are set with that is no drawing: the figure's id on a model stage, the knobs a HUD's
 * preview starts with, the numbers the floats' preview fires, a shot's picture's size. Here, apart from the files that
 * draw them, so that the files that read them fetch no drawing
 */
import type { HudRelation } from '@v12-engine/client'
import type { StageLook } from './ModelStage'

/**
 * The plain view of a model: solid, as made, with no normals and no bounds
 *
 * @beta
 */
export const PLAIN_LOOK: StageLook = { fill: 'solid', colour: 'as made', normals: false, bounds: false }

/**
 * The id the model on the stage goes by, for an effect played on it (`FxPlay.on`): its points (`FxPlay.point`) and
 * its meshes are the model's
 *
 * @beta
 */
export const STAGE_FIGURE = 1

/**
 * The state of the stand-in a HUD is previewed on (`HudPreview.show`)
 *
 * @beta
 */
export interface HudPreviewKnobs {
	/** How much of its health is lost, 0 to 1 */
	hurt: number
	/** How full its mana is, 0 to 1 (a type with none has none) */
	mana: number
	/** Its level: none for 0 */
	level: number
	/** Its buffs, by id */
	buffs: readonly string[]
	/** Selected by the one who looks */
	selected: boolean
	/** Under the pointer */
	hovered: boolean
	/** What the one who looks is to its owner */
	viewedAs: HudRelation
	/** Being built: half way */
	constructing: boolean
	/** A creep asleep */
	asleep: boolean
	/** A building remembered under the fog, not in sight */
	remembered: boolean
}

/**
 * The knobs a preview starts with: whole, half its mana, selected, seen by its owner
 *
 * @internal
 */
export const HUD_PREVIEW_KNOBS: HudPreviewKnobs = {
	hurt: 0.4,
	mana: 0.5,
	level: 0,
	buffs: [],
	selected: false,
	hovered: false,
	viewedAs: 'self',
	constructing: false,
	asleep: false,
	remembered: false
}

/**
 * The number each kind is fired with when none is given: a hit, a crit, healing, experience, mana spent, a bounty, a
 * level, a game's pool
 *
 * @internal
 */
export const FLOAT_SAMPLES: Readonly<Record<string, number>> = {
	damage: 42,
	damageTaken: 35,
	crit: 120,
	heal: 25,
	xp: 40,
	mana: -30,
	bounty: 15,
	levelUp: 5,
	resource: 10
}

/** How big a picture is, in pixels */
export const THUMB_WIDTH = 192
export const THUMB_HEIGHT = 108
