/**
 * Small things that lie about and are not fixed to the ground: skulls, helmets, long bones. Feet kick them, a body that falls among them throws them
 * aside, a blow into the ground makes them jump; they roll, knock against each other, rock and lie still. All of it is worked out once, before the
 * film is first shown, in small steps of the *world's* seconds, and written down: slowed, stopped or sought, the film finds them where they were.
 *
 * ```ts
 * const loose = await film.loose([
 * 	{ model: looseModel('skull_1'), kind: 'skull', at: { x: 101, z: 99 }, size: 1.6 },
 * 	{ model: looseModel('bone_1'), kind: 'bone', at: { x: 101.4, z: 99.3 }, size: 1.6, turned: 2.1 }
 * ])
 * loose.pusher((world) => footAt(world)) // { x, z, h, r }: a ball that shoves whatever is in its way, or nothing at the seconds it is not there
 * loose.pusher((world) => ({ ...hipsAt(world), r: 0.4, to: headAt(world) })) // from one place to another: a body that falls, or slides
 * loose.burst(38.4, { x: 100, z: 100 }, 5, 3.5) // at that second of the world: 5 m/s away from there where it is nearest, nothing 3.5 m off
 * loose.knocks // when they hit something, how hard, where: for their sounds
 * ```
 *
 * How they fall and roll is in `tumble.ts`
 */
import type { CutProp, ModelDef } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { Actor } from './actor'
import type { Film } from './film'
import { chance } from './sums'
import { type Burst, type Knock, type LooseThing, type Pusher, tumble, type Tumbled } from './tumble'

export type { Burst, Knock, LooseKind, LooseThing, Push, Pusher } from './tumble'

/** One of them in the film: a prop that is where the sums have it, its one joint (`body`) turned as they say, and not seen while they have it nowhere */
export class LooseActor extends Actor {
	private raised = 0
	private readonly now = [0, 0, 0, 0, 0, 0, 1]
	private where: Vec2

	constructor(
		prop: CutProp,
		seed: number,
		at: Vec2,
		private readonly at7: (world: number, out: number[]) => void,
		private readonly ground: (x: number, z: number) => number
	) {
		super(prop, seed)
		this.where = at
		this.tall = 0.3
		this.round = 0.2
		prop.bones?.((bones) => {
			const [, , , x, y, z, w] = this.now
			const long = Math.hypot(x, y, z)
			if (long > 1e-6) bones.rotate(bones.find('body'), { x: x / long, y: y / long, z: z / long }, 2 * Math.atan2(long, w))
		})
	}

	override place(world: number): Vec2 {
		const now: number[] = []
		this.at7(world, now)
		return now.length ? { x: now[0], z: now[2] } : this.where
	}

	override pose(world: number): void {
		const { prop, now } = this
		now.length = 0
		this.at7(world, now)
		const [x, y, z] = now
		if (!now.length) {
			if (prop.alpha) prop.alpha = 0
			return
		}
		prop.place({ x, z }, 0)
		// (as an actor's height: the change of it is given, not the height)
		const height = Math.max(0, y - this.ground(x, z))
		if (height !== this.raised) prop.root.position.y = prop.root.position.y + height - this.raised
		this.raised = height
		const alpha = this.covers ? 0 : 1
		if (prop.alpha !== alpha) prop.alpha = alpha
	}
}

/** The loose things of a film, before it is shown: say what moves among them. Made by `film.loose` */
export class Loose {
	private readonly pushers: Pusher[] = []
	private readonly bursts: Burst[] = []
	private worked?: Tumbled

	constructor(
		private readonly film: Film,
		readonly things: readonly LooseThing[]
	) {
		film.plan(() => this.work())
	}

	/** Something that goes among them: asked at every small step of the world's seconds, for the whole of the film, so let it be quick */
	pusher(where: Pusher): this {
		this.pushers.push(where)
		return this
	}

	/** They are thrown from a place at a second of the world: `force` metres a second where it is nearest, nothing at `radius` */
	burst(second: number, place: Vec2, force: number, radius: number): this {
		this.bursts.push({ at: second, place, force, radius })
		return this
	}

	/** When they hit something and how hard: known once the film is planned (`film.plan`, said after them) */
	get knocks(): readonly Knock[] {
		return this.worked?.knocks ?? []
	}

	/** Where one is at a second of the world: nothing before the film is planned */
	pose(thing: number, world: number, out: number[]): void {
		this.worked?.pose(thing, world, out)
	}

	private work(): void {
		const { film, things, pushers, bursts } = this
		this.worked = tumble({ things, pushers, bursts, ground: (x, z) => film.ground(x, z), from: film.world(0), until: film.world(film.seconds) })
	}
}

/** Puts them into the film: what `film.loose` does */
export async function loosen(film: Film, things: readonly (LooseThing & { model: ModelDef })[]): Promise<Loose> {
	const loose = new Loose(film, things)
	await Promise.all(
		things.map(async ({ model, at, size = 1 }, i) => {
			const prop = await film.cut.prop(model, at, { facing: 0, scale: size / model.scale })
			if (!prop) return
			film.actors.push(
				new LooseActor(
					prop,
					chance(i + 0.5),
					at,
					(world, out) => loose.pose(i, world, out),
					(x, z) => film.ground(x, z)
				)
			)
		})
	)
	return loose
}
