/**
 * What a part of a layer of cells is given on the renderer (the client's `CellLayerContext` less Babylon): where it
 * draws, the layer's cells as they are now, and the client's means, each left out where a screen has none (a test, the
 * spike's page).
 */
import type { Terrain, Vec2 } from '@v12-engine/engine'
import type { Renderer } from '@v12-engine/render'
import type { CellGroundColors, CellWalker } from '#client/client/cellLayerViews'
import type { FoliageFireContext, FoliageFireLights } from '#client/client/foliageFire'
import type { SoundLoop } from '#client/client/SoundPlayer'
import type { FrameBudget } from '#client/client/frameBudget'
import type { SceneWind, WindNow } from '#client/client/wind'
import type { GroundPaintSurface } from '../ground'
import type { SceneryModels } from '../scenery'

/**
 * A model's levels of detail as the bushes ask after them: from how far each lighter file is drawn, and from how far none
 *
 * @beta
 */
export interface FoliageDetail {
	/** The player's Detail: what the distances of the levels are times (half on low, as the look says on high) */
	readonly scale: number
	/** A model's levels past its first: the part of its triangles a lighter file keeps (`ratio`) from a distance, or none drawn (`none`) */
	levelsOf?(src: string): readonly { from: number; ratio?: number; none?: boolean }[]
}

/**
 * What a part of a layer's look is made with on the renderer (`LiteLayerFactory`): the layer, the renderer, the ground,
 * the cells, and what of the world it may draw with
 *
 * @beta
 */
export interface CellLayerContext {
	/** The layer's id (`CellLayerDef.id`) */
	readonly layer: string
	/** The renderer it draws with */
	readonly renderer: Renderer
	/** The ground: its heights, its size, every layer's cells */
	readonly terrain: Terrain
	/** The layer's cells, a value a cell, row by row: none where nothing was ever painted */
	cells(): Uint8Array | undefined
	/** The ground, to lay paint into (`groundPaint`, the ash under what burnt): none where the screen has no ground */
	readonly ground?: GroundPaintSurface
	/** The scene's wind (its waves and gusts, one for every layer so their waves line up): still air without one */
	readonly wind?: SceneWind
	/** The models' files on the card (`SceneryModels`): what a style's bushes and a tuft of a model are drawn from */
	readonly models?: SceneryModels
	/** A model's lighter files made beside it, and the part of its triangles each keeps (`Assets.levelsOf`) */
	modelLevels?(src: string): readonly { src: string; ratio?: number }[] | undefined
	/** Plays a sound of the game's at a point, 1 the loudest */
	play?(sound: string, at: Vec2, volume?: number): void
	/** Plays an effect of the game's (leaves flying off): TODO with the effects */
	effect?(effect: unknown, options: { at: Vec2; params?: Record<string, number> }): void
	/** Where a file of the game's is fetched from, by its path under the page's assets */
	asset?(path: string): string
	/** Whether the player sees a point now, through the fog of war: always where left out */
	sees?(x: number, z: number): boolean
	/** Says what went wrong: the client's log where left out */
	log?(message: string): void
	/** The values the game names for the layer: a value on cells it does not name is drawn as the layer */
	values?(): readonly number[] | undefined
	/** Seconds between two workings out of a paint's edge where it changed (`Limits.groundPaintEvery`): a 30th where left out */
	readonly groundPaintEvery?: number
	/** The frame's budget for the work done in pieces (its `foliage` work): all of it at once where left out */
	readonly budget?: FrameBudget
	/** How far a model's lighter files are drawn from, as the player's Detail says: every level at its distance where left out */
	readonly detail?: FoliageDetail
	/** The ids of the tiles of the terrain's paint, by their index less one */
	tileset?(): readonly string[]
	/** The colours of the ground under the layer as it is drawn (`GroundView.groundColors`) */
	groundColors?(): CellGroundColors
	/** How many buildings stand over each cell, a byte a cell: what grass keeps off */
	readonly covered?: Uint8Array
	/** How many seconds a style of the layer burns, by its value, as the rules say */
	burns?(value: number): number | undefined
	/**
	 * The effects (`lite/fx` `FxView`): what plays over burning cells (`FoliageFireView`: flames, smoke, embers). No
	 * fire is drawn over them where left out (the glow of their burning edge is the grass's own)
	 */
	readonly fx?: FoliageFireContext['fx']
	/** The lights along a fire's front (`fireLights`, the world's lamps): none where left out */
	readonly lights?: FoliageFireLights
	/** A sound that loops (a fire's crackle): silent where left out */
	loop?(sound: string): SoundLoop | undefined
}

/**
 * What a part is told each frame (the client's `CellLayerFrame`)
 *
 * @beta
 */
export interface CellLayerFrame {
	/** Seconds since the frame before */
	readonly dt: number
	/** Where the camera looks */
	readonly focus: Vec2
	/** The wind as it blows this frame */
	readonly wind: WindNow
	/** The units on the ground the player sees */
	walkers(): readonly CellWalker[]
	/** Rounds of the layer a cinematic has taken out of its camera's way (`Stage.sight`): what grows high leaves them clear */
	readonly cleared?: readonly (Vec2 & { radius: number })[]
}

/**
 * A part of a layer's look on the renderer (the client's `CellLayerView`)
 *
 * @beta
 */
export interface CellLayerView {
	/** Lays its look over the cells: all of them, or those changed (their indices) */
	lay(changed?: readonly number[]): void
	/** Lays what the cells' state says (burning, burnt), over so many seconds, for the cells changed or all; `seen` whether the player sees them */
	layState?(changed?: readonly number[], over?: number, seen?: boolean): void
	/** Moves with the frame: the wind, the walkers, the camera */
	frame?(frame: CellLayerFrame): void
	/** How much of it is drawn, from 0 to 1, as the player's Detail says */
	setDetail?(amount: number): void
	/** How many things it draws now */
	readonly drawn?: number
	/** Stirs it at a place (a blast in the grass), 1 the strongest */
	disturb?(x: number, z: number, strength: number): void
	/** Lets go of what it drew with */
	dispose(): void
}

/** Still air: the wind a frame is told where the scene has none */
export const STILL_AIR: WindNow = { x: 0.8, z: 0.6, strength: 0, blowing: false }
