/**
 * The marks of pings over the world (the client's `PingMarks`, `client/render/pingMarks.ts`): a dark disc ringed in
 * the pinger's colour with the kind's picture or mark in it, facing the camera above where it was pinged, as big on
 * the screen from any distance, bobbing, drawn over everything, gone after its seconds. Each is a plate of the
 * effects' glow (`FxGlow.plate`), its picture a layer of the sheets drawn once a kind and colour: no mesh, material
 * or texture a mark.
 */
import type { FxGlow } from './glow'
import type { FxSheets } from './sheets'

/** How high above the ground a ping's mark floats, in cells (the client's) */
export const PING_MARK_LIFT = 2.4
const SIZE_PER_DISTANCE = 0.034

/** What of a kind of ping its mark is drawn from (the client's `PingDef`, the fields read here) */
export interface PingLook {
	id: string
	label: string
	glyph?: string
	short?: string
	/** The address of a picture in place of the glyph */
	icon?: string
}

interface Mark {
	layer: number
	x: number
	z: number
	age: number
	seconds: number
}

export class FxPings {
	private readonly marks: Mark[] = []
	private readonly spare: Mark[] = []

	constructor(
		private readonly glow: FxGlow,
		private readonly sheets: FxSheets,
		private readonly groundAt: (x: number, z: number) => number
	) {}

	get count(): number {
		return this.marks.length
	}

	/** Shows a kind's mark in a colour (CSS) over a place for so many seconds */
	show(def: PingLook, color: string, x: number, z: number, seconds: number): void {
		const mark = this.spare.pop() ?? { layer: 0, x: 0, z: 0, age: 0, seconds: 0 }
		mark.layer = this.picture(def, color)
		mark.x = x
		mark.z = z
		mark.age = 0
		mark.seconds = seconds
		this.marks.push(mark)
	}

	/** The picture of a kind in a colour: a dark disc ringed in the colour, the kind's mark in it */
	private picture(def: PingLook, color: string): number {
		// TODO(pings): a kind's own picture (`icon`) in place of its glyph, once it is loaded
		return this.sheets.drawn(`ping|${def.id}|${color}|${def.glyph ?? def.short ?? def.label}`, (c, size) => {
			const scale = size / 128
			const half = size / 2
			c.beginPath()
			c.arc(half, half, half - 8 * scale, 0, Math.PI * 2)
			c.fillStyle = 'rgba(12, 12, 16, 0.96)'
			c.fill()
			c.lineWidth = 7 * scale
			c.strokeStyle = color
			c.stroke()
			c.font = `700 ${64 * scale}px 'Alegreya Sans', sans-serif`
			c.textAlign = 'center'
			c.textBaseline = 'middle'
			c.fillStyle = color
			c.fillText(def.glyph ?? def.short ?? def.label.slice(0, 1), half, half + 4 * scale)
		})
	}

	/** Moves time on and draws: each mark bobs, keeps its size on the screen, fades over its last second, and goes after its seconds */
	frame(dt: number, eye: ArrayLike<number>): void {
		const { marks } = this
		for (let i = marks.length - 1; i >= 0; i--) {
			const mark = marks[i]
			mark.age += dt
			if (mark.age >= mark.seconds) {
				marks.splice(i, 1)
				this.spare.push(mark)
				continue
			}
			// in at once, a little bob, out over the last second
			const pop = Math.min(mark.age / 0.15, 1)
			const y = this.groundAt(mark.x, mark.z) + PING_MARK_LIFT + Math.sin(mark.age * 4) * 0.12
			const distance = Math.hypot(mark.x - eye[0], y - eye[1], mark.z - eye[2])
			this.glow.plate(
				mark.x,
				y,
				mark.z,
				Math.max(distance * SIZE_PER_DISTANCE, 0.6) * (0.6 + 0.4 * pop),
				mark.layer,
				Math.min(mark.seconds - mark.age, 1)
			)
		}
	}

	clear(): void {
		for (const mark of this.marks) this.spare.push(mark)
		this.marks.length = 0
	}
}
