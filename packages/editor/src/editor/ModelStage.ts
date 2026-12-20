
/**
 * A bone's turn and place now, in its own frame (`ModelStage.poseOf`, `onPosed`)
 *
 * @beta
 */
export type BonePose = { rotation: number[]; translation: number[] }

/**
 * How the model on the stage is drawn for looking into it (`ModelStage.setLook`)
 *
 * @beta
 */
export interface StageLook {
	/** Its faces, its edges alone, or its vertices alone */
	fill: 'solid' | 'wireframe' | 'points'
	/** As made; a checked picture over its UVs; a colour for each material, or each part */
	colour: 'as made' | 'uv' | 'material' | 'part'
	/** A line out of each vertex, the way it faces */
	normals: boolean
	/** The box around each part */
	bounds: boolean
}

/** The keys held as a part was clicked: Ctrl (or ⌘) adds to a pick, Shift too */
export interface PickHeld {
	ctrl: boolean
	shift: boolean
}

/**
 * What a model costs as the game draws it: as a unit (its parts that move with a skeleton put together), and as scenery
 *
 * @beta
 */
export interface DrawnCost {
	/** What the model costs as a unit: its meshes, draw calls and triangles */
	unit: { meshes: number; draws: number; triangles: number }
	/** Nothing where its parts cannot be one mesh (some bent by a skeleton, some not: a skinned character's) */
	scenery?: { draws: number; triangles: number }
	/** Across, up and deep, at the scale it is drawn */
	size: [number, number, number]
}

/** A bone of the model on the stage, for the list of them: its name, and how many bones it hangs from */
export interface BoneInfo {
	name: string
	depth: number
}

/**
 * Settles once every promise has, or after so many milliseconds, whichever is first: for what must not be torn down
 * under work still going on, and must not wait for ever on work that never answers
 *
 * @internal
 */
export function settledWithin(promises: readonly Promise<unknown>[], ms: number): Promise<void> {
	if (!promises.length) return Promise.resolve()
	return new Promise((resolve) => {
		let done = false
		const finish = () => {
			if (done) return
			done = true
			clearTimeout(timer)
			resolve()
		}
		const timer = setTimeout(finish, ms)
		void Promise.allSettled(promises).then(finish)
	})
}

export { PLAIN_LOOK, STAGE_FIGURE } from './stageValues'

/**
 * Where a model is set up to be a unit: the model alone under an orbit camera of its own, turned and scaled as a
 * `ModelDef` says, next to a unit the game has for its size, on ground that moves under its feet while it walks. A
 * side view of the editor's renderer drawn onto the panel's canvas (`lite/modelStage.ts`)
 *
 * @beta
 */
export type ModelStage = import('#editor/lite/modelStage').LiteModelStage
