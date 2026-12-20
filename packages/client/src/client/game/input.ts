import { type Vec2 } from '@v12-engine/engine'

/**
 * How the camera stays on an entity (`GameClient.follow`)
 *
 * @beta
 */
export interface CameraFollow {
	/** Where the view looks from the entity, in cells: ahead of it, say. On it when left out */
	offset?: Vec2
	/** About how many seconds the view is behind it, catching up smoothly. Right on it when left out, or 0 */
	smoothing?: number
}
