import type { ItemRef } from './cinematic'

/**
 * How the paths are drawn (`CameraPathMeshes.update`): the height of the ground, the camera lane's colour, which keys
 * are picked
 *
 * @internal
 */
export interface CameraPathLook {
	/** The height of the ground at a point of the map, in map units */
	heightAt: (x: number, z: number) => number
	/** The colour of the camera lane's path, as CSS text such as `#4a90d9` */
	color: string
	/** Whether the key a reference points to is picked */
	selected: (ref: ItemRef) => boolean
}
