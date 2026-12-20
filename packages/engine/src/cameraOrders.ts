import { cameraOrdered } from '#engine/engineEvents'
import { defineComponent } from './components'
import type { PlayerId } from './entity'
import { type Check, type Checked, Invalid, id, number, object, optional, string } from './fields'
import { replicateEvent, snapshotField } from './replication'
import type { Step } from './sequences'
import type { World } from './world'

/**
 * The rules move one player's camera, as a classic RTS's triggers do: a pan, a part of the map it stays in, a shake.
 * The camera is the screen's, so nothing of this changes the game; what the rules say comes at the same moment of the
 * game on that player's screen alone, and a replay has it, being said by the rules or by a command. What lasts (`lock`,
 * `bounds`) is kept in the world, so that a save and a player who comes back have it; what is over at once (`pan`,
 * `shake`) is an event
 */

/**
 * A part of the map, in cells: what a camera looks at, at most
 *
 * @beta
 */
export interface CameraRect {
	/** The west edge of the part, in cells */
	minX: number
	/** The north edge of the part, in cells */
	minZ: number
	/** The east edge of the part, in cells */
	maxX: number
	/** The south edge of the part, in cells */
	maxZ: number
}

/**
 * What the rules may say of a player's camera (`cameraFor`, the `camera` command). Any of them, together
 *
 * @beta
 */
export interface CameraOrder {
	/** Moves the view over to a point, in `seconds` (1 when left out), by an ease of the view's by name (`inOutQuad` when left out) */
	pan?: { x: number; z: number; seconds?: number; ease?: string }
	/** Keeps the view in this part of the map until told otherwise (`RtsCamera.lock`). `null` lets it go (`RtsCamera.free`) */
	lock?: CameraRect | null
	/** Where the player may look from now on, under any `lock` (`RtsCamera.bounds`). `null` goes back to what the game's view says */
	bounds?: CameraRect | null
	/** Shakes the view, about 1 for a big blast. Where it looks when no `x` and `z`, felt less the farther off they are (`RtsCamera.shake`) */
	shake?: { strength: number; x?: number; z?: number }
}

/**
 * What the rules said of a player's camera that lasts (`Snapshot.camera`)
 *
 * @beta
 */
export interface SeatCamera {
	/** The part the view is kept in until told otherwise */
	lock?: CameraRect
	/** The part the player may look at, under any `lock` */
	bounds?: CameraRect
}

const rect = object({ minX: number, minZ: number, maxX: number, maxZ: number })

/** A part of the map, or `null` for none, or nothing said */
const rectOrNone: Check<CameraRect | null | undefined> = (value, path) => {
	if (value === undefined || value === null) return value
	const checked = rect(value, path)
	if (checked.minX > checked.maxX || checked.minZ > checked.maxZ) throw new Invalid(`${path} is a part of the map with its minimum under its maximum`)
	return checked
}

const notUnderZero: Check<number> = (value, path) => {
	const checked = number(value, path)
	if (checked < 0) throw new Invalid(`${path} is not under 0`)
	return checked
}

const orderFields = {
	pan: optional(object({ x: number, z: number, seconds: optional(notUnderZero), ease: optional(string) })),
	lock: rectOrNone,
	bounds: rectOrNone,
	shake: optional(object({ strength: notUnderZero, x: optional(number), z: optional(number) }))
}

/**
 * The fields of the `camera` command: an order (`CameraOrder`), and whose camera it is about, the sender's when left out
 *
 * @internal
 */
export const cameraCommandFields = { seat: optional(id), ...orderFields }

/**
 * What lasts of what the rules said of each player's camera: only there once they said any, so a game that says none is as it was
 *
 * @internal
 */
export const seatCameras = defineComponent<Record<PlayerId, SeatCamera>>({ id: 'core.seatCameras', default: () => ({}) })

function carryOut(world: World, player: PlayerId, order: Checked<typeof orderFields>): void {
	const { lock, bounds, pan, shake } = order
	if (lock !== undefined || bounds !== undefined) {
		const all = world.state(seatCameras)
		const seat: SeatCamera = { ...all[player] }
		if (lock) seat.lock = lock
		else if (lock === null) delete seat.lock
		if (bounds) seat.bounds = bounds
		else if (bounds === null) delete seat.bounds
		const next = { ...all }
		if (seat.lock || seat.bounds) next[player] = seat
		else delete next[player]
		world.setState(seatCameras, next)
	}
	if (pan || shake) world.events.emit(cameraOrdered, { player, ...(pan && { pan }), ...(shake && { shake }) })
}

/**
 * The rules say something of one player's camera: on their screen alone, the same moment of the game each time.
 * `cameraFor(world, 1, { pan: { x: 40, z: 60, seconds: 2 }, shake: { strength: 0.5 } })`
 *
 * @throws Invalid for an order that is not one (a part of the map with its minimum over its maximum)
 * @beta
 */
export function cameraFor(world: World, player: PlayerId, order: CameraOrder): void {
	carryOut(world, player, object(orderFields)(order, 'camera'))
}

/**
 * A step of a sequence that says something of a player's camera (see `cameraFor`): `[wait(4), cameraStep(1, { shake: { strength: 1 } })]`
 *
 * @beta
 */
export const cameraStep =
	<D = undefined>(player: PlayerId, order: CameraOrder): Step<D> =>
	(world) =>
		cameraFor(world, player, order)

/**
 * The `camera` command carried out: a seat speaks for its own camera alone, so one that names another's is refused
 *
 * @internal
 */
export function cameraCommanded(world: World, player: PlayerId, command: Checked<typeof cameraCommandFields>): void {
	const { seat = player, ...order } = command
	if (seat !== player) world.message(player, 'cannotDoThat')
	else carryOut(world, player, order)
}

/** A pan or a shake, to the player it is for */
export const toldCamera = replicateEvent(cameraOrdered, 'camera', ({ player, pan, shake }, view) =>
	player === view.player ? { type: 'camera', ...(pan && { pan }), ...(shake && { shake }) } : undefined
)

/** What lasts of what the rules said of the camera, to the player it is about; never a computer's, which has no view */
export const cameraPart = snapshotField('camera', ({ world, player, forComputer }) =>
	forComputer || !world.states.has(seatCameras) ? undefined : world.state(seatCameras)[player]
)
