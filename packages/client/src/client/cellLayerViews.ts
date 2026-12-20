import { type Vec2 } from '@v12-engine/engine'
import type { CellLayerContext, CellLayerFrame, CellLayerView } from '../lite/foliage/context'
import type { GameState } from './GameState'
import type { Rgb } from '#client/client/render/kit'

/**
 * The colours of the ground as the ground's view draws them (`CellLayerContext.groundColors`): each tile of its paint
 * by its index (0, no paint, has none), and the ground where nothing is painted, by its slope (radians) and height
 *
 * @beta
 */
export interface CellGroundColors {
	/** Each tile's colour, by its index in the terrain's paint (`Terrain.tiles`): what its texture is on average */
	readonly tiles: readonly Readonly<Rgb>[]
	/** The colour of ground nothing is painted on, at a slope (radians) and a height (world units) */
	natural(slope: number, height: number): Readonly<Rgb>
}

/**
 * Something that stands on the ground as the screen knows it (an entity: `EntityView`), what the layers keep off the
 * ground under where it is a building (`CellLayerViews.standing`)
 *
 * @beta
 */
export interface CellStanding {
	/** Its entity id */
	readonly id: number
	/** Whether it is a building: what keeps grass off its footprint */
	readonly isBuilding: boolean
	/** Its footprint on the ground: its middle and half its width and depth, in cells */
	readonly rect: { readonly x: number; readonly z: number; readonly hw: number; readonly hd: number }
}

/**
 * A unit on the ground the player sees, as the parts of a layer hear of it each frame: where it is, whether it moves,
 * whether it is the player's or an ally's
 *
 * @beta
 */
export interface CellWalker {
	/** The unit's entity id */
	id: number
	/** Its place along the map's x axis, in cells */
	x: number
	/** Its place along the map's z axis, in cells */
	z: number
	/** Whether it is moving now */
	moving: boolean
	/** Whether it is the player's or an ally's */
	own: boolean
	/** How big it is: its type's radius, in cells. Half a cell when left out */
	radius?: number
}

/**
 * The units on the ground a player sees (`GameState`: what its session tells it, so never one hidden from it), where
 * they are between ticks (`alpha`), whether each moved since the frame before (`walked`, by id) and whether it is a
 * friend: into `into`, the same objects filled in anew. What the layers' parts hear as `CellLayerFrame.walkers`
 *
 * @internal
 */
export function cellWalkers(state: GameState, alpha: number, into: CellWalker[], walked: Map<number, Vec2>, at: Vec2): CellWalker[] {
	let count = 0
	for (const entity of state.entities.values()) {
		if (!entity.isUnit || entity.hidden || entity.def.flying) continue
		const now = entity.at(alpha, at)
		const was = walked.get(entity.id)
		const moving = !!was && (was.x - now.x) ** 2 + (was.z - now.z) ** 2 > 1e-6
		if (was) {
			was.x = now.x
			was.z = now.z
		} else walked.set(entity.id, { x: now.x, z: now.z })
		const walker = (into[count] ??= { id: 0, x: 0, z: 0, moving: false, own: false, radius: 0.5 })
		walker.id = entity.id
		walker.x = now.x
		walker.z = now.z
		walker.moving = moving
		walker.own = state.isFriend(entity)
		walker.radius = entity.def.radius
		count++
	}
	into.length = count
	if (walked.size > count * 2 + 64) for (const id of walked.keys()) if (!state.entities.has(id)) walked.delete(id)
	return into
}

/**
 * What a part of a layer's look is given when it is made (`CellLayerView`): where it draws, the layer's cells as they
 * are now, and the client's means (`lite/foliage`)
 *
 * @beta
 */
export type { CellLayerContext, CellLayerFrame, CellLayerView }

/**
 * Makes a part of a layer's look, for a layer (`GameView.ground.cellLayers`): `foliage`, `groundPaint`, or a game's own
 *
 * @beta
 */
export type CellLayerViewFactory = (context: CellLayerContext) => CellLayerView

/**
 * What a layer is drawn with, as a game's view gives it: one part or several
 *
 * @beta
 */
export type CellLayerViewFactories = CellLayerViewFactory | readonly CellLayerViewFactory[]
