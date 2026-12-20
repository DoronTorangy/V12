/**
 * Two of the client's drawings that were meshes of their own, on the effects' draws: the streak behind a swing
 * (`client/render/unitFeel.ts`: Babylon's `TrailMesh`), through the trails' stream, and the edge of a place being
 * revealed (`client/RevealFx.ts`: a torus), through the glow's rings.
 *
 * TODO(marks): the aim indicator's filled shapes (a disc, strips and fans laid along the ground, drawn through
 * everything: the glow has rings and rods, no filled piece), the spells' own meshes (`client/spells`: tori,
 * spheres, cylinders lit and glowing: a kind of the units' solids with a glow, once the glow's pass is there) and
 * a float drawn in the world (`game/floatWorld.ts`: a picture a float, which the effects' sheets of 64 layers do not
 * hold; the default is the overlay's canvas).
 */
import type { FxDef, FxInstance, FxTrail } from '#client/client/fx/types'
import type { SwingTrailLook } from '#client/client/looks'
import type { Rgb } from '../maths'
import { liteMake } from './FxView'
import type { FxTrails, TrailRun } from './trails'

/** How long a streak takes to fade once its swing is done, in seconds (the client's) */
const TRAIL_FADE = 0.12
/** How far toward white a streak in its player's colour is lightened (`SwingTrailLook.color: 'team'`) */
const TEAM_LIGHTEN = 0.25
/** How long before the blow a streak begins, at most, in seconds */
const TRAIL_LEAD = 0.14
/** The most streaks at once (the client's feel) */
export const MOST_STREAKS = 16

/** A streak's colour: its own, or its swinger's player's lightened a quarter toward white (`team`), white for none */
export function streakColour(colour: SwingTrailLook['color'], team: Readonly<Rgb> | undefined): Rgb {
	if (colour && colour !== 'team') return [colour[0], colour[1], colour[2]]
	if (!team) return [1, 1, 1]
	return [team[0] + (1 - team[0]) * TEAM_LIGHTEN, team[1] + (1 - team[1]) * TEAM_LIGHTEN, team[2] + (1 - team[2]) * TEAM_LIGHTEN]
}

/** A swing's streak as a trail of the effects: a solid tube as wide as it says, as long as its seconds, see-through */
export function streakTrail(look: SwingTrailLook, team: Readonly<Rgb> | undefined): FxTrail {
	const [r, g, b] = streakColour(look.color ?? 'team', team)
	// (a trail's width is twice Babylon's diameter, which was the look's)
	return { color: [r, g, b, look.alpha ?? 0.7], width: (look.width ?? 0.12) * 2, time: look.seconds ?? 0.16 }
}

interface Streak {
	id: number
	at: string
	offset?: readonly [number, number, number]
	from: number
	to: number
	def: FxTrail
	run?: TrailRun
	fading: boolean
}

/** What the streaks ask of what draws the units (`UnitsView` has it) */
export interface StreakHost {
	/**
	 * Where a point of an entity's model is in the world this frame, `offset` from it in its node's own units along its
	 * axes (toward a blade's tip): nothing once it is gone or unseen
	 */
	point(id: number, name: string, offset?: readonly [number, number, number]): { x: number; y: number; z: number } | undefined
}

/**
 * The streaks behind swings: each begun a little before its blow, at a point of its swinger's model (its hand),
 * following it until the blow is done and a streak's length after, then fading
 */
export class SwingStreaks {
	private readonly streaks: Streak[] = []
	private clock = 0

	constructor(
		private readonly trails: FxTrails,
		private readonly host: StreakHost
	) {}

	get count(): number {
		return this.streaks.length
	}

	/** A swing begins: its blow lands `blow` seconds from now. The oldest streak goes where there are too many */
	swing(id: number, look: SwingTrailLook, blow: number, team?: Readonly<Rgb>): void {
		if (this.streaks.length >= MOST_STREAKS) this.end(this.streaks.shift()!)
		const seconds = look.seconds ?? 0.16
		this.streaks.push({
			id,
			at: look.at ?? 'handslot.r',
			offset: look.offset,
			from: this.clock + blow - Math.min(TRAIL_LEAD, blow / 2),
			to: this.clock + blow + seconds,
			def: streakTrail(look, team),
			fading: false
		})
	}

	/** Every frame: each streak begun once its time comes, moved to its point, faded once its swing is done */
	frame(dt: number): void {
		this.clock += dt
		const { clock, streaks } = this
		for (let i = streaks.length - 1; i >= 0; i--) {
			const streak = streaks[i]
			if (clock < streak.from) continue
			const at = this.host.point(streak.id, streak.at, streak.offset)
			if (!at || clock > streak.to + TRAIL_FADE) {
				this.end(streak)
				streaks.splice(i, 1)
				continue
			}
			streak.run ??= this.trails.start(streak.def, {}, 1, at, Infinity)
			if (clock > streak.to && !streak.fading) {
				streak.fading = true
				streak.run.stop('fade', TRAIL_FADE)
			}
			streak.run.update(dt, at)
		}
	}

	private end(streak: Streak): void {
		streak.run?.dispose()
		streak.run = undefined
	}

	dispose(): void {
		for (const streak of this.streaks) this.end(streak)
		this.streaks.length = 0
	}
}

/**
 * The edge of a place being revealed (the client's `REVEAL_FX`' own part): a ring on the ground of its radius and
 * colour (`params.radius`, `params.color`), pulsing, fading as its time runs out (`params.left`, in seconds) and
 * over a third of a second when stopped. For a def's `make`: `{ make: revealEdge }`
 */
export const revealEdge: FxDef['make'] = liteMake(({ glow, anchor, params }): FxInstance => {
	let now = params
	const total = params.left as number
	let out: number | undefined
	let time = 0
	return {
		update(dt) {
			time += dt
			let seen: number
			if (out !== undefined) {
				out -= dt
				seen = Math.max(0, out / 0.3) * 0.6
			} else seen = Math.max(0, Math.min((now.left as number) / Math.min(total, 1), 1)) * (0.6 + Math.sin(time * 5.5) * 0.25)
			const [r, g, b] = now.color as Rgb
			glow.ring(anchor.x, anchor.y + 0.15, anchor.z, now.radius as number, 0.08, r, g, b, 0.8 * seen)
			return out === undefined || out > 0
		},
		set(next) {
			now = next
		},
		stop(fade) {
			out = Math.min(fade, 0.3)
		},
		dispose() {}
	}
})
