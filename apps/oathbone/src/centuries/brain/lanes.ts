/** The lanes as one side walks them, read from the map: nothing here knows where anything is */
import type { Vec2, World } from '@v12-engine/engine'
import { type Side, SIDES } from '../numbers'

export const far = (a: Vec2, b: Vec2): number => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2)
export const within = (a: Vec2, b: Vec2, cells: number): boolean => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= cells * cells
export const copy = ({ x, z }: Vec2): Vec2 => ({ x, z })
/** So many cells from `from` on the way to `to`; away from it where less than nothing */
export function towards(from: Vec2, to: Vec2, cells: number): Vec2 {
	const length = far(from, to) || 1
	return { x: from.x + ((to.x - from.x) / length) * cells, z: from.z + ((to.z - from.z) / length) * cells }
}

/** The side's seats, by place, and the lane each holds: the jungler has none */
const HOLDS = ['salt', undefined, 'gallows', 'ash', 'ash'] as const
export const placeOfSeat = (player: number): number => (player - 1) % 5

export class Lane {
	readonly length: number

	constructor(
		readonly name: string,
		/** From its own side's end to the other's */
		readonly points: readonly Vec2[],
		/** The land is mirrored from side to side: with this, `beside` is toward the same kind of place for both */
		private readonly hand: 1 | -1
	) {
		this.length = points.slice(1).reduce((sum, point, i) => sum + far(points[i], point), 0)
	}

	/** How far along it a place is, from its own end, and how far off it */
	measure(at: Vec2): { along: number; off: number } {
		let [best, along, walked] = [Infinity, 0, 0]
		for (let i = 1; i < this.points.length; i++) {
			const [a, b] = [this.points[i - 1], this.points[i]]
			const [dx, dz] = [b.x - a.x, b.z - a.z]
			const length = Math.sqrt(dx * dx + dz * dz)
			const t = length > 0 ? Math.max(0, Math.min(((at.x - a.x) * dx + (at.z - a.z) * dz) / (length * length), 1)) : 0
			const off = (at.x - a.x - dx * t) ** 2 + (at.z - a.z - dz * t) ** 2
			if (off < best) [best, along] = [off, walked + length * t]
			walked += length
		}
		return { along, off: Math.sqrt(best) }
	}

	/** The place so far along it, and so far to the side of it */
	at(along: number, beside = 0): Vec2 {
		let left = Math.max(0, Math.min(along, this.length))
		for (let i = 1; i < this.points.length; i++) {
			const [a, b] = [this.points[i - 1], this.points[i]]
			const length = far(a, b)
			if (left > length && i < this.points.length - 1) {
				left -= length
				continue
			}
			const [dx, dz] = [(b.x - a.x) / (length || 1), (b.z - a.z) / (length || 1)]
			return { x: a.x + dx * left - dz * beside * this.hand, z: a.z + dz * left + dx * beside * this.hand }
		}
		return copy(this.points[0])
	}
}

export function lanesOf(world: World, side: Side): Lane[] {
	const home = world.map.points.find(({ name }) => name === `home.${SIDES[side].team}`) ?? { x: 0, z: 0 }
	return world.map.paths.map(({ name, points }) => {
		const ours = far(points[0], home) <= far(points.at(-1)!, home) ? points : [...points].reverse()
		return new Lane(name, ours.map(copy), ours === points ? 1 : -1)
	})
}

/** The lane a seat holds: on a map of one lane, that one */
export function laneOfSeat(lanes: readonly Lane[], player: number): Lane | undefined {
	const name = HOLDS[placeOfSeat(player)]
	return lanes.find((lane) => lane.name === name) ?? (lanes.length === 1 ? lanes[0] : undefined)
}
