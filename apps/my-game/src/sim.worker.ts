/**
 * The simulation's worker (architecture plan C7): a mission of the campaign played off the page's thread, so that a
 * long tick is not a late frame. The missions' code (`missionCode.ts`: their rules, what they carry) runs here on the
 * world; the page draws what it is sent and keeps what a mission won carries on. Given to the app in `main.ts`
 * (`worker`). Free play and the editor's Play here are played in the page
 */
import { createGame } from '@v12-engine/engine'
import { serveCampaign } from '@v12-engine/client/campaign-worker'
import { rules } from './game/rules'
import { maps } from './maps'
import { MISSION_RULES } from './missionCode'
import { onStart } from './rules'

// the game as `game.ts` makes it, without its look: a worker draws nothing, and `game.ts`'s `view` would bring the page's
// UI (Solid's JSX) into the worker's bundle, which a build does not compile there
const game = createGame({ ...rules, checkView: 'throw' })
	.maps(maps)
	.onStart(onStart)

serveCampaign(game.toRules(), { missions: MISSION_RULES })
