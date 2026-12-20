import type { Rgb } from './types'
import type { FxDef, FxHandle, FxPlay, ParticleDef } from '#client/client/fx/types'

/** What sparks are played on: the effects (`kit.fx`), as far as they read them */
export interface SparkEffects {
	play(effect: FxDef, options: FxPlay): FxHandle
}

/** The most sparks something that keeps sending them out has in the air at a time */
const MOST = 40

/**
 * The way sparks go. `up` and `down` from anywhere within a round space, `out` along the ground from its middle,
 * `away` from a point on the ground into the air, `about` from a point in the air every way there is
 *
 * @beta
 */
export type SparkWay = 'up' | 'down' | 'out' | 'away' | 'about'

/**
 * What a lot of sparks looks like
 *
 * @beta
 */
export interface SparkLook {
	/** The sparks' colour, 0 to 1 per channel */
	color: Rgb
	/** The colour some of them have instead. A lighter shade of the first when left out */
	tint?: Rgb
	/** How many of them: all in all for a burst, in a second for a stream */
	count: number
	/** Which way the sparks go from where they start */
	way: SparkWay
	/** How far from the middle they start */
	radius?: number
	/** How tall the space they start in is, half of it above the middle and half below */
	height?: number
	/** They start on the edge of that space only */
	rim?: boolean
	/** The smallest and the biggest of them */
	size?: [number, number]
	/** Seconds they last, the shortest and the longest */
	life?: [number, number]
	/** How fast they set off, the slowest and the fastest */
	speed?: [number, number]
	/** How hard they are pulled down */
	gravity?: number
	/** Drawn long and thin, along the way they go */
	streaks?: boolean
	/** Dust rather than light: it covers what is behind it */
	solid?: boolean
	/** They keep to where they came from when that moves, rather than staying behind */
	follow?: boolean
	/** For a burst: seconds they keep coming. All at once when left out */
	over?: number
}

const lighter = (color: Rgb): Rgb => [color[0] * 0.4 + 0.6, color[1] * 0.4 + 0.6, color[2] * 0.4 + 0.6]
const darker = (color: Rgb): Rgb => [color[0] * 0.75, color[1] * 0.75, color[2] * 0.75]

/**
 * A lot of sparks as a `ParticleDef` (effects plan C2): what `Sparks` plays, and what a game's own effect can take
 * as a part. `count` is how many in all for a burst (`stream: false`), or a second for a stream
 *
 * @beta
 */
export function sparkParticles(look: SparkLook, stream = false): ParticleDef {
	const { color, way, radius = 0.1, height = 0, size = [0.1, 0.25], life = [0.4, 0.8], speed = [1, 2] } = look
	const rim = !!look.rim
	const tint = look.tint ?? (look.solid ? darker(color) : lighter(color))
	const shape: ParticleDef['shape'] =
		way === 'up' || way === 'down'
			? { type: 'cylinder', radius, height, rim }
			: way === 'out'
				? { type: 'cylinder', radius, height, rim }
				: way === 'away'
					? { type: 'hemisphere', radius, rim }
					: { type: 'sphere', radius, rim }
	const y = way === 'down' ? -1 : 1
	// long and thin: a third as wide, two to three and a half times as long
	const streaks = !!look.streaks
	const across = streaks ? 0.35 : 1
	return {
		shape,
		direction:
			way === 'up' || way === 'down'
				? [
						[-0.15, y, -0.15],
						[0.15, y, 0.15]
					]
				: undefined,
		spread: way === 'out' ? 0.2 : 0,
		lifetime: life,
		speed,
		gravity: look.gravity ?? 0,
		size: [[0, size[0] * across, size[1] * across]],
		...(streaks && { billboard: 'stretched' as const, stretch: [2 / across, 3.5 / across] as const }),
		// some of one colour and some of the other, fading to nothing
		color: [
			[0, [...color, look.solid ? 0.55 : 1], [...tint, look.solid ? 0.4 : 0.9]],
			[1, [...color, 0]]
		],
		alpha: 1,
		blend: look.solid ? 'alpha' : 'add',
		local: !!look.follow,
		texture: 'dot',
		...(stream ? { rate: look.count } : { bursts: [{ at: 0, count: look.count }] })
	}
}

/**
 * The sparks of one style: bursts that are over by themselves, and streams that go on until they are let go. Each is
 * a `ParticleDef` (`sparkParticles`) played as an effect of the effect system it is given (`kit.fx`, `SpellContext.fx`),
 * so they keep to its budget, its detail by distance and the quality's `effects`, stand still off the screen and out
 * of range, are hidden in the fog of war and counted in its `stats`, as every other effect is
 *
 * @beta
 */
export class Sparks {
	/** Those still alive, to end with it */
	private readonly live = new Set<FxHandle>()

	constructor(private readonly fx: SparkEffects) {}

	/** One look played as an effect at `at`, for `length` seconds where it says (a burst spread over a time) */
	private play(def: ParticleDef, at: { x: number; y: number; z: number }, length?: number): FxHandle {
		const handle = this.fx.play({ parts: [{ particles: def, for: length }] }, { at })
		this.live.add(handle)
		void handle.done.then(() => this.live.delete(handle))
		return handle
	}

	/** Sparks that come once, around a point, and are gone when they have burnt out */
	burst(x: number, y: number, z: number, look: SparkLook): FxHandle {
		// as many as the quality has, one at least, comes of the effect system (`FxHost.amount`)
		if (!look.over) return this.play(sparkParticles(look), { x, y, z })
		const def = { ...sparkParticles({ ...look, count: look.count / look.over }, true), capacity: Math.ceil(look.count) + 1 }
		return this.play(def, { x, y, z }, look.over)
	}

	/**
	 * Sparks that keep coming from wherever `from` is moved to, until they are let go with `release`. `from` is the
	 * effect's place itself (`FxPlay.at`), read again every frame the effect system moves on. Its `rate` knob is how
	 * many a second, `look.count` until it is set (`handle.set({ rate: 0 })`: none for now)
	 */
	stream(from: { x: number; y: number; z: number }, look: SparkLook): FxHandle {
		const longest = look.life?.[1] ?? 0.8
		const count = Math.max(1, look.count)
		const def: ParticleDef = {
			...sparkParticles({ ...look, count }, true),
			rate: (params) => (typeof params.rate === 'number' ? params.rate : count),
			capacity: Math.min(Math.ceil(count * longest) + 2, MOST)
		}
		return this.play(def, from)
	}

	/** No more of them come. The ones in the air burn out */
	release(stream: FxHandle): void {
		stream.stop({ mode: 'finish' })
	}

	/** Every one of them gone at once */
	dispose(): void {
		for (const handle of [...this.live]) handle.stop({ mode: 'at-once' })
		this.live.clear()
	}
}
