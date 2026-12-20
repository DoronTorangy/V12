import type { CinematicDef, LaneItem } from '@v12-engine/client'
import { isKey } from '@v12-engine/client/common'
import { type CinematicEdit, laneOf, NO_SELECTION, SHORTEST } from './cinematic'

/*
 * A camera move recorded (CN43): while the cinematic plays from the playhead, the editor's view is flown by hand and
 * where it looks is taken every so often (a sample), then the samples a straight line between their neighbours already
 * gives (within a tolerance) are dropped, and those left are the camera lane's keys over the stretch recorded, in the
 * place of the keys there were. Plain functions of the samples and the def; the panel's recorder takes the samples.
 */

/**
 * Where the view looked at a moment of the cinematic: a shot of the camera lane (`x`, `z`, `distance`, `yaw`, `pitch`,
 * and `fov`, `roll`, `height` where they are not the view's own)
 *
 * @beta
 */
export interface CameraSample {
	/** The time of the sample, in seconds from the cinematic's start */
	at: number
	/** The shot at that moment: `x`, `z`, `distance`, `yaw`, `pitch`, and `fov`, `roll`, `height` where they are not the view's own */
	value: Record<string, unknown>
}

/**
 * How far a key may be from the straight line between the keys kept around it and still be dropped: the ground point
 * and the height in the map's units, the distance too, the yaw, the pitch and the roll in radians, the lens in degrees
 *
 * @beta
 */
export interface TakeTolerance {
	/** The ground distance, in map units, within which a dropped key may differ */
	position: number
	/** The camera distance, in map units, within which a dropped key may differ */
	distance: number
	/** The yaw, pitch and roll difference, in radians, within which a dropped key may differ */
	angle: number
	/** The lens difference, in degrees, within which a dropped key may differ */
	lens: number
}

/**
 * The tolerance a take is simplified by when none is given: a quarter of a unit, half a degree, half a degree of lens
 *
 * @beta
 */
export const TAKE_TOLERANCE: TakeTolerance = { position: 0.25, distance: 0.25, angle: 0.01, lens: 0.5 }

/** The fields of a shot a take keys, what each is when a shot leaves it out, and how close it must be */
const FIELDS: { key: string; empty: number; within: keyof TakeTolerance; turn?: boolean }[] = [
	{ key: 'x', empty: 0, within: 'position' },
	{ key: 'z', empty: 0, within: 'position' },
	{ key: 'height', empty: 0, within: 'position' },
	{ key: 'distance', empty: 0, within: 'distance' },
	{ key: 'yaw', empty: 0, within: 'angle', turn: true },
	{ key: 'pitch', empty: 0, within: 'angle' },
	{ key: 'roll', empty: 0, within: 'angle' },
	{ key: 'fov', empty: 34, within: 'lens' }
]

const numberOf = (value: Record<string, unknown>, key: string, empty: number) => (typeof value[key] === 'number' ? (value[key] as number) : empty)
/** The short way round from one angle to another, as the camera lane turns */
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/** Whether a sample is where the straight line between two others has it at its moment, within the tolerance */
function onLine(a: CameraSample, b: CameraSample, c: CameraSample, tolerance: TakeTolerance): boolean {
	const t = b.at === a.at ? 0 : (c.at - a.at) / (b.at - a.at)
	for (const field of FIELDS) {
		const from = numberOf(a.value, field.key, field.empty)
		const to = numberOf(b.value, field.key, field.empty)
		const at = numberOf(c.value, field.key, field.empty)
		const off = field.turn ? turn(from + turn(from, to) * t, at) : from + (to - from) * t - at
		if (Math.abs(off) > tolerance[field.within]) return false
	}
	// what is not a number (where it looks at) is the same along the line, or kept
	return JSON.stringify(a.value.lookAt) === JSON.stringify(c.value.lookAt) && JSON.stringify(b.value.lookAt) === JSON.stringify(c.value.lookAt)
}

/**
 * The samples of a take that a straight line between those kept around them does not already give (within
 * `tolerance`): the first and the last always, the rest where the move bends, speeds up or slows down
 *
 * @beta
 */
export function simplifyTake(samples: readonly CameraSample[], tolerance: TakeTolerance = TAKE_TOLERANCE): CameraSample[] {
	if (samples.length <= 2) return [...samples]
	const kept = [samples[0]]
	let anchor = 0
	for (let end = 2; end < samples.length; end++) {
		// every sample between the last kept and this one on the line between them: on; else the one before is kept
		let fits = true
		for (let k = anchor + 1; k < end && fits; k++) fits = onLine(samples[anchor], samples[end], samples[k], tolerance)
		if (!fits) {
			anchor = end - 1
			kept.push(samples[anchor])
		}
	}
	kept.push(samples[samples.length - 1])
	return kept
}

const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places

/**
 * A shot as a take keeps it: the ground point, the distance and the height to a thousandth, the angles to a
 * ten-thousandth of a radian, the lens to a tenth of a degree
 *
 * @beta
 */
export function tidyShot(value: Record<string, unknown>): Record<string, unknown> {
	const out: Record<string, unknown> = { ...value }
	for (const key of ['x', 'z', 'distance', 'height']) if (typeof out[key] === 'number') out[key] = round(out[key] as number, 3)
	for (const key of ['yaw', 'pitch', 'roll']) if (typeof out[key] === 'number') out[key] = round(out[key] as number, 4)
	if (typeof out.fov === 'number') out.fov = round(out.fov, 1)
	return out
}

/**
 * A take put on a camera lane: its keys in the place of the lane's keys over the stretch it covers (from its first to
 * its last, a frame either side), its clips (a follow, a shake) kept. The keys put are selected
 *
 * @beta
 */
export function putTake(def: CinematicDef, laneId: string, keys: readonly CameraSample[]): CinematicEdit {
	const lane = laneOf(def, laneId)
	if (!lane) throw new Error(`${def.id} has no lane "${laneId}"`)
	if (!keys.length) return { def, selection: NO_SELECTION }
	const from = Math.min(...keys.map((key) => key.at)) - SHORTEST
	const to = Math.max(...keys.map((key) => key.at)) + SHORTEST
	const kept = lane.items.filter((item) => !(isKey(item) && item.at > from && item.at < to))
	const made = keys.map((key) => ({ at: round(Math.max(0, key.at), 3), value: tidyShot(key.value) }) as LaneItem)
	const items = [...kept, ...made].sort((a, b) => a.at - b.at)
	const lanes = def.lanes.map((each) => (each.id === laneId ? { ...each, items } : each))
	const picked = new Set(made)
	return {
		def: { ...def, lanes },
		selection: { items: items.flatMap((item, index) => (picked.has(item) ? [{ lane: laneId, index }] : [])), markers: [] }
	}
}
