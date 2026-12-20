import { type MapDoodad } from '@v12-engine/engine'
import { mapLightWhen } from './lights'
import type { ModelLightDef } from './looks'
import type { GameView } from './view'

/**
 * How scenery is merged by chunks of the map (`GameView.world.sceneryBatching`, `DoodadView.batching`): the doodads of a
 * chunk that use one material are one mesh, drawn in one go, whatever models they are of
 *
 * @beta
 */
export interface SceneryBatchLook {
	/** Scenery merged by chunks: yes when left out. No draws every model as copies of its mesh, as it always was */
	enabled?: boolean
	/** How big a chunk is, in cells on a side: 32 when left out */
	chunk?: number
	/**
	 * A model with this many doodads on the map or more is drawn as copies of its mesh, one draw for all of them, not
	 * merged: a forest of one tree. 16 when left out. A model the game says is merged (`SceneryDef.batch` true) is,
	 * however many
	 */
	instanced?: number
	/** Seconds a doodad that changed (moved, turned, tinted, a gate opened) is drawn on its own before it is merged again: 2 */
	settle?: number
	/**
	 * How big a chunk of the map the copies of trees, mines and other statics (`EntityRenderer.staticChunk`) are drawn
	 * by, in cells on a side: what is out of view is not drawn, nor drawn into the shadows. 0 draws all of a kind in one
	 * batch. 32 when left out
	 */
	staticChunk?: number
	/**
	 * How big a chunk of the map the copies of a model (what is not merged: a model with many doodads, what glows, what
	 * just changed) are drawn by, in cells on a side: each chunk's copies are a mesh of their own, culled by the box around
	 * them, in the view and in each part of the shadows: small, as a forest of one tree is thousands of them, each
	 * thousands of triangles. 0 (when left out) draws all of a model's copies as one mesh, its copies culled one by one in
	 * the view and in each part of the shadows (`CopyCulling`): the same triangles drawn as by chunks, in a draw a model
	 * where chunks of 16 were a draw a chunk (the examples' Oathbound zoomed out: 217 meshes of copies, 12 by model)
	 */
	copyChunk?: number
	/**
	 * Seconds scenery fades from the level of detail it was drawn at to the one it is, dithered: a chunk merged as a whole,
	 * a copy of a model alone, and whatever goes to a level of nothing or comes back from one: the one drawn on fewer
	 * pixels of the screen, the other on more, never both on one. Its shadow changes at the fade's middle. 0 (at once)
	 * when left out. The materials of the scenery take a pass for it (`LevelFadePlugin`) once it is on, no input and no
	 * varying added
	 */
	fade?: number
}

/**
 * What scenery batching is when a game says nothing (`SceneryBatchLook`)
 *
 * @internal
 */
export const SCENERY_BATCHING: Readonly<Required<SceneryBatchLook>> = {
	enabled: true,
	chunk: 32,
	instanced: 16,
	settle: 2,
	fade: 0,
	staticChunk: 32,
	copyChunk: 0
}

/**
 * How a doodad is drawn now: merged into its chunk (`chunk`), a copy of its model's mesh with the other copies
 * (`copies`), or a mesh of its own that code can move and animate (`own`, see `DoodadView.lift`)
 *
 * @beta
 */
export type DoodadDrawn = 'chunk' | 'copies' | 'own'

/**
 * What is said of a mesh of the scenery merged by chunks (its `metadata.scenery`): which chunk, the doodads in it, and
 * the biggest of them (the longest side of what it is drawn in, in cells), which the shadows go by (`WorldShadows`)
 *
 * @internal
 */
export interface SceneryChunkMesh {
	/** The chunk's key, as the scenery groups doodads into chunks of the map */
	chunk: string
	/** Ids of the doodads merged into this chunk's mesh */
	doodads: number[]
	/** The longest side of the biggest doodad in the chunk, in cells */
	size: number
	/** The model, for a chunk of copies of one model (`SceneryBatchLook.copyChunk`): none for one merged of many */
	model?: string
	/** The level of detail it is drawn at (`WorldDetail`), and whether it is drawn into the shadows alone (`DetailLevel.shadow`) */
	level?: number
	/** Whether this mesh is drawn into the shadows alone */
	shadow?: boolean
	/**
	 * Of a chunk merged, which doodad each of its triangles is, for a pick (`doodadPicked`): pairs of the first triangle
	 * of a run and the doodad it is, in the order of the triangles (two numbers a doodad's part). A chunk of copies says
	 * it by `doodads`, a copy's index
	 */
	ranges?: Int32Array
}

/**
 * The doodad a pick by ray hit (`EntityRenderer.pickHit`), from the mesh it hit and where: a copy of a chunk of copies
 * by its index (`doodads`), a triangle of a chunk merged by the runs it keeps (`ranges`), a doodad's own copy by its
 * `metadata.doodad`. Nothing for a mesh of no doodad
 *
 * @internal
 */
export function doodadPicked(metadata: unknown, faceId: number, instance: number): number | undefined {
	const said = metadata as { doodad?: number; scenery?: SceneryChunkMesh } | null | undefined
	if (typeof said?.doodad === 'number') return said.doodad
	const scenery = said?.scenery
	if (!scenery || scenery.shadow) return undefined
	if (scenery.model !== undefined) return instance >= 0 ? scenery.doodads[instance] : undefined
	const { ranges } = scenery
	if (!ranges?.length || faceId < 0) return undefined
	// the last run that begins at the triangle or before it
	let low = 0
	let high = ranges.length / 2 - 1
	while (low < high) {
		const middle = (low + high + 1) >> 1
		if (ranges[middle * 2] <= faceId) low = middle
		else high = middle - 1
	}
	return ranges[low * 2 + 1]
}

/**
 * How many doodads are drawn which way, and in how many meshes: `DoodadView.stats`
 *
 * @beta
 */
export interface SceneryStats {
	/** Doodads in the scenery */
	doodads: number
	/** Merged into chunks, the chunks they are in, and the meshes those make */
	merged: number
	/** Chunks the merged doodads are in */
	chunks: number
	/** Meshes the chunks make */
	chunkMeshes: number
	/** Drawn as copies of their model's mesh, and the meshes those are */
	copies: number
	/** Meshes the copies are drawn with */
	copyMeshes: number
	/** Drawn on their own */
	own: number
}

/**
 * What each doodad gives as a view says (`GameView.ground.scenery`, `sceneryLights`): for `DoodadView.lights`. The model's
 * declared lights are placed by their `offset` alone: scenery is drawn without the nodes of its file
 *
 * @internal
 */
export function sceneryLightsOf(view: GameView): (doodad: MapDoodad) => readonly ModelLightDef[] | undefined {
	return (doodad) => {
		const declared = view.ground?.scenery?.[doodad.model]?.lights ?? []
		const lights = view.ground?.sceneryLights ? (view.ground?.sceneryLights(doodad, declared) ?? declared) : declared
		// this one's own, as the map says (`MapDoodad.light`): over each of them (when it is on is the map's to say in words)
		const own = doodad.light
		if (!own) return lights
		const { when, ...rest } = own
		return lights.map((light) => ({ ...light, ...rest, ...(when !== undefined && { when: mapLightWhen(when) }) }))
	}
}
