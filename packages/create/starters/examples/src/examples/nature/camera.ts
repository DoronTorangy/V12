/** Where the camera stands in an example: the client's side of the nature and post-processing examples */
import type { GameClientApi } from '@v12-engine/client'

/**
 * Puts the camera somewhere and keeps it there: the point looked at, how far back (cells), turned how far from
 * looking north (degrees, clockwise) and looking down how steeply (degrees). The view rests at that turn, and keeps
 * that steepness as the player zooms, steeper further out but at an angle still (`pitchCurve`, which the game's own would set again)
 */
export function stand(client: GameClientApi, at: { x: number; z: number }, distance: number, yaw: number, pitch: number): void {
	const turn = (yaw * Math.PI) / 180
	const { camera } = client
	camera.restYaw = turn
	camera.pitchCurve = (far) => Math.min(Math.max(pitch, 56), Math.max(15, pitch + (far - distance) * 0.5))
	camera.setPose({ x: at.x, z: at.z, distance, yaw: turn, pitch: (pitch * Math.PI) / 180 })
}
