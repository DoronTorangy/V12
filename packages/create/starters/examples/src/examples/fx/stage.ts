/**
 * What the effects' examples share on the client's side: the camera put close to where an effect plays, and the units
 * of a type found as the screen knows them. Client code: only looks files import it
 */
import type { GameClientApi } from '@v12-engine/client'

/** Looks at a spot from `distance` cells away, `pitch` radians down from level (0.75 a little low, 1.1 steep), turned `yaw` */
export function aim(client: GameClientApi, at: { x: number; z: number }, distance: number, pitch = 0.8, yaw?: number): void {
	client.camera.setPose({ x: at.x, z: at.z, distance, pitch, yaw: yaw ?? client.camera.pose().yaw })
}

/** The ids of the units of a type the screen knows of, alive, in the order they came into the world */
export function idsOf(client: GameClientApi, type: string): number[] {
	const ids: number[] = []
	for (const entity of client.state.entities.values()) if (entity.def.id === type && entity.health > 0) ids.push(entity.id)
	return ids.sort((a, b) => a - b)
}

/** Where a unit is drawn now, on the ground: where it is when it is not drawn */
export function where(client: GameClientApi, id: number): { x: number; z: number } | undefined {
	// (the place the renderer draws it at)
	const drawn = client.renderer.kit.drawn(id) as { position?: { x: number; z: number } } | undefined
	const at = drawn && (drawn.position ?? (drawn as unknown as { x: number; z: number }))
	if (at) return { x: at.x, z: at.z }
	const entity = client.state.entities.get(id)
	return entity && { x: entity.pos.x, z: entity.pos.z }
}

/** Runs `step` every frame with the seconds since the last, until what it gives back is called (by the renderer drawing it: `../common/drawn.ts`) */
export { everyFrame } from '../common/drawn'
