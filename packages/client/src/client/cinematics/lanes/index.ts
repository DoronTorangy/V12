import type { LaneDef } from '#client/client/cinematics/api'
import { audioLane } from './audio'
import { cameraLane } from './camera'
import { controlLane } from './control'
import { dialogLane } from './dialog'
import { envLane } from './env'
import { fxLane } from './fx'
import { hooksLane } from './hooks'
import { pictureLane } from './picture'
import { screenLane } from './screen'
import { timeLane } from './time'
import { uiLane } from './ui'
import { videoLane } from './video'
import { unitsLane } from './units'
import { propsLane } from './props'

/**
 * The client's own lanes, in the order the editor lists them: each a plugin like a game's (`LaneDef`), registered
 * on the kit as the game starts (`kit.lanes`), where a game adds its own (`GameView.cinematics.lanes`) or puts one of its own in
 * a built-in's place
 *
 * @beta
 */
export const BUILT_IN_LANES: readonly LaneDef[] = [
	cameraLane,
	screenLane,
	pictureLane,
	timeLane,
	envLane,
	dialogLane,
	uiLane,
	videoLane,
	audioLane,
	controlLane,
	unitsLane,
	propsLane,
	fxLane,
	hooksLane
] as LaneDef[]
