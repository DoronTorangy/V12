/** The RTS camera and a camera's maths with no renderer in them: see `RtsCamera.ts`, `CameraMaths.ts`, `ground.ts` */
export {
	CameraMaths,
	projectionToRef,
	projectTo,
	rayTo,
	rayToPlane,
	rayToTerrain,
	type ViewCamera,
	viewMatrixToRef,
	viewProjectionToRef
} from './CameraMaths'
export { farthestGround, groundCornerTo, shadowDistanceFor, ShadowFit, type ShadowReach, viewCorners, viewCornersTo } from './ground'
export { FARTHEST_ZOOM, placeCamera, REST_FOV, RtsCamera, wheelPixels, zoomPitch } from './RtsCamera'
export type {
	BoundsChanged,
	CameraActions,
	CameraBounds,
	CameraLimits,
	CameraMove,
	CameraPose,
	CinematicPose,
	RtsCameraOptions
} from '#client/client/RtsCamera'
