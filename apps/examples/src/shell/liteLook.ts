/**
 * The game's look made ready for the renderer, after an example's own is laid over it (`./scenes.ts`): what the units
 * are drawn with (`GameView.lite.visuals`) made from the units' looks as they stand then, and the layers of cells
 * (`ground.cellLayers`, made by `common/drawn.ts`'s `foliage`) moved to where it reads them (`GameView.lite.layers`). Types alone of the client here:
 * the list's page names it
 */
import type { GameView, UnitLook } from '@v12-engine/client'
import type { LiteViewParts, Placement, UnitVisual } from '@v12-engine/client/lite'

/** A unit's look with its pose for the renderer: placed by code on its placement (`UnitVisual.pose`) */
export const withLitePose = (look: UnitLook, pose: NonNullable<UnitVisual['pose']>): UnitLook => ({ ...look, litePose: pose }) as UnitLook

/**
 * What a unit's look is on the renderer: its data as it is, its pose the one written for this renderer
 * (`withLitePose`)
 */
export function visualOf(look: UnitLook): UnitVisual {
	const { pose: _pose, litePose, motion, construction, ...data } = look as UnitLook & { litePose?: UnitVisual['pose'] }
	const rises = typeof motion?.construction === 'function'
	return {
		...data,
		...(litePose && { pose: litePose }),
		...(construction && typeof construction !== 'function' && { construction }),
		...(motion && {
			motion: {
				...motion,
				// a building risen out of the ground by code on its node: the same rise on a placement
				construction: rises ? (progress: number, place: Placement) => void (place.y -= (1 - progress) * look.height) : motion.construction
			}
		})
	} as UnitVisual
}

/** The units' looks as the renderer draws them, by type */
export function visualsOf(looks: Readonly<Record<string, UnitLook>>): Record<string, UnitVisual> {
	return Object.fromEntries(Object.entries(looks).map(([id, look]) => [id, visualOf(look)]))
}

/** The view, its units' visuals and its layers of cells where the renderer reads them */
export function liteLook<V extends GameView<any>>(view: V): V {
	const lite: LiteViewParts = (view as V & { lite?: LiteViewParts }).lite ?? {}
	const { cellLayers, ...ground } = view.ground ?? {}
	return {
		...view,
		...(view.ground && { ground }),
		lite: {
			...lite,
			// made again each time from the looks as they stand: an example's own over the game's
			visuals: visualsOf(view.units?.looks ?? {}),
			...((cellLayers || lite.layers) && { layers: { ...lite.layers, ...(cellLayers as LiteViewParts["layers"]) } })
		}
	}
}
