/**
 * The outline of a figure of the trophy room, all round it and at every height, and the camera kept out of it: measured from
 * its model by `scripts/trophyShape.ts`, asked every frame by `trophies.ts`
 */
import { clamp } from '../stage/motion'

/** How many parts the outline has round the figure, and how many from its feet to the highest of it */
export const AROUND = 24
export const UPWARDS = 12
/** What a digit of a written outline is worth, in cells */
export const STEP = 0.05

export interface Shape {
	/** How far its pose has its feet over (or under) where it is put: it is drawn so much lower */
	drop: number
	/** How far its feet are from its middle */
	stands: number
	/** How high the highest of it is, with what it holds; and how far that reaches to its sheet's side */
	top: number
	reach: number
	/** How far the upper half of it comes to who looks at it: what is so near is seen larger */
	fore: number
	/** How far out it comes, `UPWARDS` rows from its feet up of `AROUND` parts each, from straight before it round by its right hand; two letters each (`written`) */
	hull: string
	/** The same while it strikes, all heights in one */
	swing: string
}

export const written = (values: ArrayLike<number>, step: number): string =>
	Array.from(values, (value) =>
		Math.min(1295, Math.ceil(value / step))
			.toString(36)
			.padStart(2, '0')
	).join('')
export const unwritten = (words: string, step: number): Float32Array =>
	Float32Array.from({ length: words.length / 2 }, (_, index) => parseInt(words.slice(index * 2, index * 2 + 2), 36) * step)

export class Hull {
	private readonly rows: Float32Array
	private readonly swings: Float32Array

	constructor(private readonly shape: Shape) {
		this.rows = unwritten(shape.hull, STEP)
		this.swings = unwritten(shape.swing, STEP)
	}

	/**
	 * How far from the figure's middle a camera has to be to have so much room (`room`) round it: at a height over its feet, at a
	 * turn from straight before it, itself so far off (`off`: the nearer, the more of the outline is beside it)
	 */
	least(turn: number, height: number, off: number, room: number, striking = false): number {
		const wide = off <= room ? Math.PI : Math.asin(room / off)
		const part = (Math.PI * 2) / AROUND
		const [from, to] = [Math.floor((turn - wide) / part), Math.floor((turn + wide) / part)]
		const row = this.shape.top / UPWARDS
		const [low, high] = [clamp(Math.floor((height - room) / row), 0, UPWARDS), clamp(Math.floor((height + room) / row), -1, UPWARDS - 1)]
		let out = 0
		for (let each = from; each <= Math.min(to, from + AROUND - 1); each++) {
			const round = ((each % AROUND) + AROUND) % AROUND
			for (let up = low; up <= high; up++) out = Math.max(out, this.rows[up * AROUND + round])
			if (striking) out = Math.max(out, this.swings[round])
		}
		return out ? out + room : 0
	}

	/** How much further back along the way it looks (`back`, on the ground, from the figure to the camera's side) a camera has to stand to be out of it */
	backOff(eye: { x: number; z: number; height: number }, back: { x: number; z: number }, facing: number, room: number, striking = false): number {
		for (let more = 0; more < 14; more += 0.05) {
			const [x, z] = [eye.x + back.x * more, eye.z + back.z * more]
			const off = Math.hypot(x, z)
			if (off >= this.least(Math.atan2(x, z) - facing, eye.height, off, room, striking)) return more
		}
		return 14
	}
}
