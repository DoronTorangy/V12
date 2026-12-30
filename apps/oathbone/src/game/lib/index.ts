/** What missions are made with, beside the engine's own: each file says at its head how it is used */
import { type GamePack, stancesPack } from '@v12-engine/engine'
import { byHandPack } from './byHand'
import { countdownPack } from './countdown'
import { coverPack } from './cover'
import { fallPack } from './fall'
import { followersPack } from './followers'
import { forestFirePacks } from './forestFire'
import { knownLandPack } from './knownLand'
import { landPack } from './land'
import { tidePack } from './tide'
import { watchersPack } from './watchers'
import { wavesPack } from './waves'
import { witheringPack } from './withering'

export * from '../difficulty'
export * from './countdown'
export * from './cover'
export * from './fall'
export * from './followers'
export * from './forestFire'
export * from './land'
export * from './onItsMap'
export * from './openWay'
export * from './reinforce'
export * from './sightline'
export * from './tide'
export * from './units'
export * from './watchers'
export * from './waves'
export * from './withering'

/** For the rules */
export const missionPacks: GamePack[] = [
	stancesPack(),
	byHandPack,
	countdownPack,
	coverPack,
	fallPack,
	followersPack,
	...forestFirePacks,
	knownLandPack,
	landPack,
	tidePack,
	watchersPack,
	wavesPack,
	witheringPack
]
