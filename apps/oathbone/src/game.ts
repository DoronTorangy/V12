/**
 * The game, whole: its rules (`game/rules.ts`), its maps (`maps.ts`) and how it looks (`look/view.ts`), fetched as a scene first
 * plays it. What the page, the campaign, the editor and the tests take
 */
import './game/missions'
import { rules } from './game/rules'
import { maps } from './maps'

export const game = rules.maps(maps).view(() => import('./look/view').then((module) => module.view))
