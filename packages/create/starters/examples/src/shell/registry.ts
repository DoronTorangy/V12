/**
 * Where the examples' looks are kept once the game's look is fetched (`src/view.ts` fills it): what an example's scene
 * reads as it opens. Nothing of the client's code here, so the list's page can name it
 */
import type { GameView } from '@v12-engine/client'
import type { ExampleLook } from './look'

export const registry: {
	looks: Readonly<Record<string, ExampleLook>>
	/**
	 * What the look fetched does last to an example's look, once its own is laid over the game's (`src/view.ts`:
	 * `liteLook`)
	 */
	finish?: (view: GameView<any>) => GameView<any>
} = { looks: {} }
