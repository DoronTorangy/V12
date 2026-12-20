/** The renderer's parts for the examples' looks (`./drawn.ts`): imported first by `src/view.ts` */
import type { CellLayerViewFactory, GameClientApi } from '@v12-engine/client'
import { foliage, LITE_PRESET_DECALS, type LiteRendererFactory, type LiteViewParts, linkFx } from '@v12-engine/client/lite'
import { setDrawn, setOwn } from './drawn'
import { lookAtPointer, reachForOrb } from '../custom-animation/pointerBones'
import { runesRenderer } from '../custom-animation/runes'
import { litePicture } from '../post/pictureLite'
import { addShader } from '../post/passes'
import { SHADERS } from '../post/shaders'

/** The renderer the lite client draws with (`LiteGameClient.lite`), as far as these read it */
interface Renderer {
	onFrame(callback: (deltaMs: number) => void): () => void
	stats(): { frames: number; draws: number }
}

const rendererOf = (client: GameClientApi): Renderer => (client as unknown as { lite: Renderer }).lite

setDrawn({
	// (a part of `GameView.lite.layers` on this renderer: `shell/liteLook.ts` moves it there from `ground.cellLayers`)
	foliage: (look) => foliage(look) as unknown as CellLayerViewFactory,
	linkFx: () => linkFx(),
	LINK_FX: linkFx() as never,
	presetDecals: () => ({ ...LITE_PRESET_DECALS }),
	everyFrame: (client, step) => rendererOf(client).onFrame((ms) => step(Math.min(ms / 1000, 0.1))),
	// the draws the renderer counted of the frame (`renderer.stats()`), told as the next begins
	afterFrames: (client, drawn) => {
		const renderer = rendererOf(client)
		let frames = renderer.stats().frames
		return renderer.onFrame(() => {
			const stats = renderer.stats()
			if (stats.frames !== frames) drawn(stats.draws)
			frames = stats.frames
		})
	},
	// a renderer of the game's own on this renderer: under `GameView.lite.renderers`
	withRenderer: (view, renderer) => {
		const lite: LiteViewParts = (view as { lite?: LiteViewParts }).lite ?? {}
		return { ...view, lite: { ...lite, renderers: [...(lite.renderers ?? []), renderer as LiteRendererFactory] } } as typeof view
	}
})

/** What of the lite client the examples reach past `GameClientApi` (its world's lamps and units) */
const worldOf = (client: GameClientApi) =>
	(client as unknown as { world: { lights: { add: GameClientApi['lights']['add'] }; units?: { point?(id: number, name: string): { x: number; y: number; z: number } | undefined } } })
		.world

setOwn({
	// the world's lamps (`client.lights` is the client's stand-in on this renderer), and a place on a unit's model
	'client.lights': (client: GameClientApi) => worldOf(client).lights,
	'client.point': (client: GameClientApi, id: number, name: string) => worldOf(client).units?.point?.(id, name),
	'customAnimation.lookAt': lookAtPointer,
	'customAnimation.reach': reachForOrb,
	'customAnimation.runes': runesRenderer,
	'post.picture': litePicture,
	'post.addShader': addShader,
	'post.shaders': SHADERS
})
