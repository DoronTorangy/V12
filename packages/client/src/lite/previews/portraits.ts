/**
 * The portraits of a client on the renderer of our own (`client.portraits`): the client's own `Portraits`
 * (`client/cinematics/portrait.ts`: its boxes, what a spec shows, a still where it cannot be live) on the stage here
 * (`PortraitStage`) with the units' figures (`unitFigures`). The stage
 * and its models are made the first time a live portrait is asked for; a still of a type is a picture of its model
 * (`ModelPreviews`).
 */
import type { Renderer } from '@v12-engine/render'
import type { Assets } from '#client/client/assets'
import { type PortraitHost, Portraits, type PortraitStage as ClientStage } from '#client/client/cinematics/portrait'
import { ModelPreviews } from './ModelPreviews'
import { PortraitStage } from './PortraitStage'
import { unitFigures } from './unitFigures'

/** What the portraits ask of the client: who a unit is and what it looks like (`PortraitHost`, less its stills) */
export type LitePortraitHost = Pick<PortraitHost, 'resolve' | 'typeOf' | 'modelOf' | 'colorOf' | 'look' | 'kindOf'> & {
	assets: Pick<Assets, 'modelUrl' | 'levelsOf'>
}

/** The portraits of a client on `renderer`, and what takes them and their stage away */
export function litePortraits(renderer: Renderer, host: LitePortraitHost): { portraits: Portraits; dispose(): void } {
	const assets = { modelUrl: (src: string) => host.assets.modelUrl(src), levelsOf: (src: string) => host.assets.levelsOf(src) }
	let figures: ReturnType<typeof unitFigures> | undefined
	let previews: ModelPreviews | undefined
	const { assets: _files, ...who } = host
	const portraits = new Portraits({
		...who,
		still: (type) => {
			const model = host.look(type)?.model
			if (!model) return Promise.resolve(undefined)
			previews ??= new ModelPreviews(renderer, 128, assets)
			return previews.image(model)
		},
		// the stage has the client's boxes by the same names (`box`, `targetCount`, `dispose`)
		stage: () => new PortraitStage(renderer, (figures ??= unitFigures(renderer, assets))) as unknown as ClientStage
	})
	return {
		portraits,
		dispose() {
			portraits.dispose()
			figures?.dispose()
			previews?.dispose()
		}
	}
}
