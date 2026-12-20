/**
 * What a look's pose of the examples of moves made in code turns (`./looks.ts`): a node's place, turn and size
 * (`position`, `rotation`, `scaling`), which the renderer's placement is given as (`placed`). No renderer's code here
 */
import type { EntityView, UnitLook } from '@v12-engine/client'
import type { Placement } from '@v12-engine/client/lite'
import { withLitePose } from '../../shell/liteLook'

interface Xyz {
	x: number
	y: number
	z: number
}

/** A node as a pose turns it: a placement as one (`placed`) */
export interface Posed {
	position: Xyz
	rotation: Xyz
	scaling: Xyz
}

/**
 * A placement of the renderer as a node: its place, its turns (yaw round y, pitch round x, roll round z),
 * its size. The same node each time for the same unit (`id`): what a pose keeps by its node is kept
 */
export function placed(place: Placement, id?: number): Posed {
	const kept = id === undefined ? undefined : nodes.get(id)
	if (kept) {
		kept.place = place
		return kept.posed
	}
	const holder = { place, posed: undefined as unknown as Posed }
	const axes = (x: keyof Placement, y: keyof Placement, z: keyof Placement): Xyz => ({
		get x() {
			return holder.place[x]
		},
		set x(value) {
			holder.place[x] = value
		},
		get y() {
			return holder.place[y]
		},
		set y(value) {
			holder.place[y] = value
		},
		get z() {
			return holder.place[z]
		},
		set z(value) {
			holder.place[z] = value
		}
	})
	holder.posed = { position: axes('x', 'y', 'z'), rotation: axes('pitch', 'yaw', 'roll'), scaling: axes('sx', 'sy', 'sz') }
	if (id !== undefined) nodes.set(id, holder)
	return holder.posed
}
const nodes = new Map<number, { place: Placement; posed: Posed }>()

/** A pose of a look's, written on a node (`Posed`) */
export type Pose = (entity: EntityView, root: Posed, frame: { dt: number; time: number }) => void

/** A look's pose, on the renderer's placement (`placed`) */
export const posedBy = (pose: Pose): Pick<UnitLook, 'pose'> =>
	withLitePose({ pose: pose as unknown as UnitLook['pose'] } as UnitLook, (entity, place, frame) => pose(entity, placed(place, entity.id), frame))

/** Eases `now` toward `to` at `rate` a second, the same however long the frame was */
export const approach = (now: number, to: number, rate: number, dt: number): number => to + (now - to) * Math.exp(-rate * dt)
