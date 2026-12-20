/**
 * How the game looks and sounds (`GameView`): the client's, fetched as the page first plays the game
 * (`game.view(() => import('./view'))` in `src/game.ts`): nothing of it is in what a server, a test or a worker reads.
 * Its look is `src/look.ts` (data), the client's ready-made looks under it (`presetView`: the tiles, the rain), the
 * units drawn with the same looks (`liteView`'s `visuals`: they are data) and the blight as the shared art's spoiled
 * ground on its layer
 */
import { type GameView, groundPaint, hotView, liteView, presetView, type UnitVisual } from '@v12-engine/client'
import { look } from './look'
import type { Unit } from './rules'

const shared: GameView<Unit> = presetView(look)

export const view: GameView<Unit> = liteView(shared, {
	visuals: shared.units.looks as Record<string, UnitVisual>,
	layers: {
		blight: groundPaint({ texture: 'textures/ground/blight.jpg', size: 512, scale: 14, opacity: 0.94, rough: 0.7, soft: 1.5, fade: 1.6 })
	}
})

// saved while it runs (npm run dev): the game and the editor open take its new look, with no new page
if (import.meta.hot) import.meta.hot.accept((module) => hotView(import.meta.hot, 'gallery', view, module?.view))
