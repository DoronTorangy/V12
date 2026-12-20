/**
 * The marks on units that are drawn in the world and belong to a unit (the client's `UnitAppearance.updateFlag` and
 * `updateMarker`, its ready-made `presetRallyFlag` and `presetBuffMarker`):
 *
 * - **the rally flag** of a selected building, where its rally point is, on the ground: a grey pole and a cloth in
 *   its owner's colour (or the look's), as big as the look says;
 * - **the ball over a unit that carries a buff** with a colour: a small ball of that colour that takes no light,
 *   over its head, moving with it.
 *
 * Both are copies of the parts' solids in batches of their own variants (`mark`: lit, casting nothing; `unlit mark`),
 * so every flag and every ball of a map is a copy among the others: neither casts a shadow, neither is picked.
 *
 * The other marks the client hangs on a unit are not meshes and not here: its plate, its bars and what floats over
 * it are the HUD's canvas (`game/unitHud.ts`), the rings round the selected are the ground's shader's.
 * TODO(models): a flag's or a marker's own model (`RallyFlagLook.model`, `BuffMarkerLook.model`) in the place of
 * the ready-made parts, which stand for it.
 */
import type { ShapeDef } from '#client/client/looks'
import type { Rgb } from './looks'
import type { UnitGround } from './motion'
import type { PartCarried, PartsBody, UnitParts } from './parts'
import { composeInto } from './place'

/** A rally flag as data (the client's `RallyFlagLook`) */
export interface RallyFlagLook {
	/** The cloth's colour: the owner's when left out */
	color?: [number, number, number]
	/** How big, times what it is made: 1 when left out */
	scale?: number
}

/** A buff marker as data (the client's `BuffMarkerLook`) */
export interface BuffMarkerLook {
	/** How big, times what it is made: 1 when left out */
	scale?: number
	/** How far over the unit's head: 0.25 when left out */
	lift?: number
}

/** The ready-made flag: a pole, and a cloth in a colour of its copy's */
export const FLAG_PARTS: readonly ShapeDef[] = [
	{ shape: 'cylinder', size: [0.07, 1.6, 0.07], offset: [0, 0.8, 0], color: [0.85, 0.85, 0.85] },
	{ shape: 'box', size: [0.6, 0.38, 0.04], offset: [0.32, 1.38, 0], color: 'team' }
]
/** How big the ready-made ball is, and how far over a head */
export const MARKER_SIZE = 0.24
export const MARKER_LIFT = 0.25

/** What a mark is of: a unit as far as its marks read it */
interface Marked {
	entity: { id: number }
	visual: { height: number; rallyFlag?: RallyFlagLook | false }
	matrix: Float32Array
	carried: { team: Rgb }
}

interface Flag {
	body: PartsBody
	matrix: Float32Array
	carried: PartCarried
	x: number
	z: number
	scale: number
	shown: boolean
}

interface Marker {
	body: PartsBody
	carried: PartCarried
	buff: string
}

const NOT_LAID: readonly [number, number, number, number] = [0, 0, 0, 0]

export class UnitMarks {
	private readonly flags = new Map<Marked, Flag>()
	private readonly markers = new Map<Marked, Marker>()
	/** A ball's part by how high it hangs and how big it is: a look's every unit of a height the same list */
	private readonly balls = new Map<string, ShapeDef[]>()

	constructor(
		private readonly parts: UnitParts,
		private readonly ground: UnitGround
	) {}

	/**
	 * A building's rally flag: at its rally point while it is selected (`rally`), not drawn otherwise. Its type's own
	 * look (`UnitLook.rallyFlag`; `false`: none for it), else the view's; none where neither has one
	 */
	flag(record: Marked, rally: { x: number; z: number } | undefined, view: RallyFlagLook | undefined): void {
		let flag = this.flags.get(record)
		const own = record.visual.rallyFlag
		const look = own === false ? undefined : (own ?? view)
		if (!rally || !look) {
			if (flag?.shown) {
				this.parts.stand(flag.body, false, undefined, 'mark')
				flag.shown = false
			}
			return
		}
		if (!flag) {
			flag = { body: this.parts.body(FLAG_PARTS), matrix: new Float32Array(16), carried: { team: look.color ?? record.carried.team, share: 1, over: NOT_LAID }, x: NaN, z: NaN, scale: 0, shown: false }
			this.flags.set(record, flag)
		}
		const scale = look.scale ?? 1
		const stood = this.parts.stand(flag.body, true, undefined, 'mark')
		const moved = flag.x !== rally.x || flag.z !== rally.z || flag.scale !== scale
		if (moved) {
			flag.x = rally.x
			flag.z = rally.z
			flag.scale = scale
			composeInto(flag.matrix, 0, rally.x, this.ground.heightAt(rally.x, rally.z), rally.z, 0, 0, 0, scale, scale, scale)
		}
		if (stood || moved) this.parts.follow(flag.body, flag.matrix)
		if (stood) this.parts.carry(flag.body, flag.carried)
		flag.shown = true
	}

	/**
	 * The ball over a unit that carries a buff with a colour (`buff`, `colour`): none where it carries none, or the view
	 * has no marker. Follows the unit where it stands now
	 */
	marker(record: Marked, buff: string | undefined, colour: Rgb | undefined, view?: BuffMarkerLook): void {
		let marker = this.markers.get(record)
		if (!buff || !colour || !view) {
			if (marker) {
				this.parts.stand(marker.body, false, undefined, 'unlit mark')
				this.markers.delete(record)
			}
			return
		}
		const fresh = !marker || marker.buff !== buff
		if (!marker) {
			const size = MARKER_SIZE * (view.scale ?? 1)
			const key = `${record.visual.height + (view.lift ?? MARKER_LIFT)}|${size}`
			let ball = this.balls.get(key)
			if (!ball) this.balls.set(key, (ball = [{ shape: 'sphere', size: [size, size, size], offset: [0, record.visual.height + (view.lift ?? MARKER_LIFT), 0], color: 'team' }]))
			marker = { body: this.parts.body(ball), carried: { team: colour, share: 1, over: NOT_LAID }, buff }
			this.markers.set(record, marker)
		}
		marker.buff = buff
		marker.carried.team = colour
		const stood = this.parts.stand(marker.body, true, undefined, 'unlit mark')
		this.parts.follow(marker.body, record.matrix)
		if (stood || fresh) this.parts.carry(marker.body, marker.carried)
	}

	/** Its owner's colour is another now: its flag's cloth with it, where the look gave it none */
	recolor(record: Marked, team: Rgb): void {
		const flag = this.flags.get(record)
		const own = record.visual.rallyFlag
		if (!flag || (own && own.color)) return
		flag.carried.team = team
		if (flag.shown) this.parts.carry(flag.body, flag.carried)
	}

	/** A unit gone: its marks with it */
	forget(record: Marked): void {
		const flag = this.flags.get(record)
		if (flag) {
			this.parts.stand(flag.body, false, undefined, 'mark')
			this.flags.delete(record)
		}
		const marker = this.markers.get(record)
		if (marker) {
			this.parts.stand(marker.body, false, undefined, 'unlit mark')
			this.markers.delete(record)
		}
	}

	/** How many of each are drawn now */
	get stats(): { flags: number; markers: number } {
		let flags = 0
		for (const flag of this.flags.values()) if (flag.shown) flags++
		return { flags, markers: this.markers.size }
	}

	dispose(): void {
		this.flags.clear()
		this.markers.clear()
	}
}
