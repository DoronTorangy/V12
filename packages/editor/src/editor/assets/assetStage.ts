import { createSignal } from 'solid-js'
import type { ModelDef } from '@v12-engine/client'
import type { ModelStage } from '../ModelStage'

/*
 * The model picked in the Assets panel, on a stage of its own in the details, to turn and come closer to: one stage
 * (one engine, one canvas) for the panel while it is open, made the first time a model is picked, each model picked
 * after put on it in the place of the one before. The cards keep their pictures (`editor.pictures`, one engine of
 * their own for all of them): no card has a stage
 */

/**
 * What the details' view does with its stage: a `ModelStage`, or what stands in for one in a test
 *
 * @beta
 */
export type AssetStageLike = Pick<ModelStage, 'setModel' | 'clearModel' | 'frame' | 'suspend' | 'dispose'>

/**
 * Where the stage of the Assets panel's details is: nothing on it, a model coming, one shown, or why it did not show
 *
 * @beta
 */
export type AssetStageState =
	{ now: 'none' } | { now: 'loading'; src: string } | { now: 'shown'; src: string } | { now: 'failed'; src: string; why: string }

/**
 * The stage of the Assets panel's details (`AssetStageLike`, made by `make` the first time a model is shown): a model
 * shown on it (`show`), framed to be seen whole, in the place of the one before; nothing shown, and nothing drawn, for
 * none. One model after the other: one picked while another loads is shown after it, and the one between not at all
 *
 * @beta
 */
export function createAssetStage(make: () => Promise<AssetStageLike>) {
	const [state, setState] = createSignal<AssetStageState>({ now: 'none' })
	let stage: Promise<AssetStageLike> | undefined
	/** What was asked last: a show waiting behind another is let go of once a newer one is asked */
	let asked = 0
	/** The shows, one after the other: a model that loads slowly does not come over one asked after it */
	let queue: Promise<void> = Promise.resolve()
	let gone = false

	const put = async (model: ModelDef | undefined, ask: number) => {
		if (ask !== asked || gone) return
		if (!model) {
			setState({ now: 'none' })
			// nothing to draw while there is nothing on it: and none made for nothing
			const made = await stage?.catch(() => undefined)
			made?.clearModel()
			made?.suspend(true)
			return
		}
		setState({ now: 'loading', src: model.src })
		try {
			// a stage that could not be made (no WebGL) is tried again for the next model
			const made = await (stage ??= make().catch((error: unknown) => {
				stage = undefined
				throw error
			}))
			if (ask !== asked || gone) return
			made.suspend(false)
			await made.setModel(model)
			if (ask !== asked || gone) return
			made.frame()
			setState({ now: 'shown', src: model.src })
		} catch (error) {
			if (ask === asked && !gone) setState({ now: 'failed', src: model.src, why: error instanceof Error ? error.message : String(error) })
		}
	}

	return {
		/** Where it is: nothing, a model coming, shown, or why not. A signal */
		state,
		/** Shows a model on the stage (made the first time), or nothing; done once it is shown, or another was asked */
		show(model: ModelDef | undefined): Promise<void> {
			const ask = ++asked
			queue = queue.then(() => put(model, ask))
			return queue
		},
		/** Lets the stage go, and its engine: the panel is closed */
		dispose(): void {
			gone = true
			void stage?.then(
				(made) => made.dispose(),
				() => undefined
			)
		}
	}
}

/**
 * The stage of the Assets panel's details (`createAssetStage`)
 *
 * @internal
 */
export type AssetStage = ReturnType<typeof createAssetStage>
