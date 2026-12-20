/**
 * The game, whole (`createGame`): its rules (`src/game/rules.ts`), its maps (`src/maps.ts`), what it does as a world of
 * a map starts (`onStart`: the map's mission, `src/rules.ts`) and how it looks (`src/look/view.ts`), fetched as the page
 * first plays it. What the page, the campaign, the editor and `v12 map` take; a test or a server never fetches the look
 */
import { createGame } from '@v12-engine/engine'
import { rules } from './game/rules'
import { maps } from './maps'
import { onStart } from './rules'

export const game = createGame({ ...rules, checkView: 'throw' })
	.maps(maps)
	.onStart(onStart)
	.view(() => import('./look/view').then((module) => module.view))

// the rules' new versions (npm run dev) are taken where they are made (`game/rules.ts`, `look/view.ts`): nothing here to make again
if (import.meta.hot) import.meta.hot.accept(['./game/rules', './rules'], () => {})
