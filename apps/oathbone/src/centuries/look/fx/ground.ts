/**
 * The marks on the ground that say what an ability covers, all in one hand: a thin soft line round it, a breath of light in it. The same for the aim in
 * the player's own colour, for a blow that is coming (it fills up until it falls) and for ground something lies on. To the cell: the line's outer side
 * is as far as it hits
 */
import type { FxBand, FxDef, FxHandle, FxPart, LiteRenderKit } from '@v12-engine/client'
import type { AimShape, Terrain, Vec2 } from '@v12-engine/engine'
import { mine } from './parts'

/** How wide the line's picture is laid (the line itself is a third of that), and how far inside the edge its middle is */
const WIDE = 0.3
const INSET = 0.05
/** A long path is laid in pieces of about so many cells, each on its own slope */
const PIECE = 3
/** How quickly one comes and goes */
const QUICK = 0.1

export interface MarkLook {
	color: string
	/** How strong its line and what is in it are */
	line?: number
	fill?: number
	/** Seconds it fills up over */
	time?: number
	/** How strong what fills it is */
	filling?: number
	/** With arrowheads along it, the way it goes */
	arrows?: boolean
	/** A reach: only its line, thinner */
	thin?: boolean
}

const laid = (look: MarkLook, alpha: number, band: Partial<FxBand>): FxPart => ({
	band: { ground: true, color: look.color, alpha, fadeIn: QUICK, fade: QUICK, ...band }
})
const line = (look: MarkLook, radius: number, arc: number, outer = true): FxPart => {
	const middle = radius + (outer ? -INSET : INSET)
	const wide = look.thin ? WIDE * 0.75 : WIDE
	return laid(look, look.line ?? 0.9, { ...mine('aim_line'), from: middle - wide / 2, to: middle + wide / 2, arc })
}
const inside = (look: MarkLook, from: number, to: number, arc: number): FxPart[] => [
	laid(look, look.fill ?? 0.4, { ...mine('aim_fill'), from, to, arc }),
	...(look.time
		? [
				{
					for: look.time,
					band: {
						ground: true,
						...mine('aim_fill'),
						from,
						to: [
							[0, from],
							[1, to]
						],
						arc,
						color: look.color,
						alpha: look.filling ?? 0.6
					}
				} satisfies FxPart
			]
		: [])
]
const side = (look: MarkLook, from: number, to: number, more: Partial<FxBand>): FxPart =>
	laid(look, look.line ?? 0.9, { shape: 'along', ...mine('aim_line'), from, to, width: WIDE, ...more })

/** One piece of a mark: its effect, and where it is from the mark's own place, ahead of it */
interface Piece {
	def: FxDef
	ahead: number
	turn: number
}
/** A path `length` long from `begins`, `width` out on either side */
function path(look: MarkLook, begins: number, length: number, width: number, turn = 0, closed = false): Piece[] {
	const count = Math.max(1, Math.round(length / PIECE))
	const each = length / count
	const half = each / 2
	return Array.from({ length: count }, (_, i) => {
		const ends = (at: number): FxPart => ({ ...side(look, -width, width, { turn: Math.PI / 2 }), offset: [0, 0, at] })
		const parts: FxPart[] = [
			laid(look, look.fill ?? 0.4, { shape: 'along', ...mine('aim_lane'), from: -half, to: half, width: width * 2 }),
			...[-1, 1].map((way): FxPart => ({ ...side(look, -half, half, {}), offset: [way * (width - INSET), 0, 0] })),
			...(i === count - 1 ? [ends(half - INSET)] : []),
			...(closed && i === 0 ? [ends(-half + INSET)] : []),
			...(look.arrows
				? [
						laid(look, 0.45, {
							shape: 'along',
							...mine('aim_arrows'),
							from: -half,
							to: half,
							width: Math.min(1.4, width * 1.3),
							every: each / Math.max(1, Math.round(each / 1.5)),
							...(i === 0 && { ends: [0.5, 0] })
						})
					]
				: []),
			...(look.time
				? [
						{
							at: (look.time * i) / count,
							band: {
								shape: 'along',
								ground: true,
								...mine('aim_lane'),
								from: -half,
								to: half,
								width: width * 2,
								color: look.color,
								alpha: look.filling ?? 0.6,
								fadeIn: look.time / count,
								fade: QUICK
							}
						} satisfies FxPart
					]
				: [])
		]
		return { def: whole(parts), ahead: begins + (i + 0.5) * each, turn }
	})
}
const whole = (parts: FxPart[]): FxDef => ({ parts, loop: false, length: Infinity, stop: 'fade', fade: QUICK, priority: 2, range: 90 })

const TURN = Math.PI * 2
function piecesOf(area: AimShape, look: MarkLook): Piece[] {
	const one = (...parts: FxPart[]): Piece[] => [{ def: whole(parts), ahead: 0, turn: 0 }]
	switch (area.shape) {
		case 'circle':
			return look.thin
				? one(line(look, area.radius, TURN), laid(look, 0.16, { ...mine('aim_fill'), from: Math.max(0, area.radius - 1.2), to: area.radius }))
				: one(...inside(look, 0, area.radius, TURN), line(look, area.radius, TURN))
		case 'ring': {
			const inner = Math.max(0, area.radius - area.width)
			return one(...inside(look, inner, area.radius, TURN), line(look, area.radius, TURN), ...(inner > 0.05 ? [line(look, inner, TURN, false)] : []))
		}
		case 'cone': {
			if (area.angle > 6.2) return piecesOf({ shape: 'circle', radius: area.length }, look)
			const edges = [-1, 1].map((way) => side(look, 0.1, area.length - INSET, { turn: (way * area.angle) / 2 }))
			return one(...inside(look, 0, area.length, area.angle), line(look, area.length, area.angle), ...edges)
		}
		case 'arc': {
			const [near, far] = [Math.max(0, area.radius - area.width), area.radius + area.width]
			const edges = [-1, 1].map((way) => side(look, near, far, { turn: (way * area.angle) / 2 }))
			return one(...inside(look, near, far, area.angle), line(look, far, area.angle), line(look, near, area.angle, false), ...edges)
		}
		case 'line':
			return path(look, 0, area.length, area.width)
		case 'rect':
			return path(look, -area.length / 2, area.length, area.width, 0, true)
		case 'cross':
			return [-1, 1].flatMap((way) => path(look, -area.length / 2, area.length, area.width, (way * Math.PI) / 4, true))
	}
}

type Fx = Pick<NonNullable<LiteRenderKit['fx']>, 'play'>
/** What each mark is made of, kept: the same few shapes are laid again and again */
const made = new Map<string, Piece[]>()

/** One mark on the ground. It is laid as it is first placed */
export class GroundMark {
	private readonly pieces: Piece[]
	private handles: FxHandle[] | undefined
	private at = { x: Number.NaN, z: 0, heading: 0 }

	constructor(
		private readonly fx: Fx,
		private readonly terrain: Pick<Terrain, 'heightAt'>,
		private readonly area: AimShape,
		look: MarkLook
	) {
		const key = JSON.stringify([area, look])
		let pieces = made.get(key)
		if (!pieces) made.set(key, (pieces = piecesOf(area, look)))
		this.pieces = pieces
	}

	/** As aimed from one place to another: around `to`, or from `from` the way of `to` */
	aim(from: Vec2, to: Vec2): void {
		const goes = this.area.shape === 'cone' || this.area.shape === 'line' || this.area.shape === 'arc'
		const [dx, dz] = [to.x - from.x, to.z - from.z]
		const heading = Math.hypot(dx, dz) < 0.05 ? this.at.heading : Math.atan2(dx, dz)
		this.place(goes ? from : to, heading)
	}

	place({ x, z }: Vec2, heading: number): void {
		const { at, terrain, fx } = this
		if (this.handles && at.x === x && at.z === z && at.heading === heading) return
		this.at = { x, z, heading }
		const where = this.pieces.map(({ ahead, turn }) => {
			const way = heading + turn
			const [px, pz] = [x + Math.sin(way) * ahead, z + Math.cos(way) * ahead]
			return { at: { x: px, y: terrain.heightAt(px, pz), z: pz }, rotation: way }
		})
		if (this.handles) this.handles.forEach((handle, i) => handle.move(where[i]))
		else this.handles = where.map((spot, i) => fx.play(this.pieces[i].def, { ...spot, overFog: true }))
	}

	/** Waits with whoever makes it (a stun), or goes on */
	hold(held: boolean): void {
		for (const handle of this.handles ?? []) if (handle.held !== held) handle.hold(held)
	}

	stop(): void {
		for (const handle of this.handles ?? []) handle.stop({ mode: 'fade', fade: QUICK })
		this.handles = undefined
	}
}
