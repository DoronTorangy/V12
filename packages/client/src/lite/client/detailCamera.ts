/**
 * The renderer's camera as the picker of levels goes by it (`DetailCamera`: the client's `WorldDetail`, `client.detail`
 * on lite): where the eye is and how wide it sees, and how tall the canvas is on the page
 */
import type { Renderer } from '@v12-engine/render'
import type { DetailCamera } from '#client/client/WorldDetail'

/** The renderer's camera, and the canvas's height in CSS pixels (its height in its own pixels where it is on no page) */
export function liteDetailCamera(
	renderer: Pick<Renderer, 'camera'>,
	canvas?: { clientHeight: number; height: number },
	/** The canvas's size on the page, where it is kept (0 until it is known) */
	size?: { readonly height: number }
): DetailCamera {
	const eye = { x: 0, y: 0, z: 0, fov: 0.8 }
	return {
		eye: () => {
			const { position, fov } = renderer.camera
			eye.x = position[0]
			eye.y = position[1]
			eye.z = position[2]
			eye.fov = fov
			return eye
		},
		height: () => size?.height || canvas?.clientHeight || canvas?.height || 720
	}
}
