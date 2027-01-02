import { abilityReach, aimKind, type AimKind, type ProxyOrigin, targetRefusal, type Vec2 } from '@v12-engine/engine'
import { abilityNow, targetFacts } from '#client/client/facts'
import type { EntityView } from '#client/client/GameState'
import type { GameClientApi } from '#client/client/clientApi'
import type { Stick } from './sticks'

/*
 * A unit by the sticks: walked by the left one, its abilities pointed by the right one. What goes to the rules is
 * orders like any other (`move`, `stop`), so that the screen walks the unit ahead of the server's answer as it does for a click.
 */

/**
 * The way a stick points on the ground as the camera looks at it: up the stick is up the screen. As long as the stick is pushed
 *
 * @beta
 */
export function stickOnGround(stick: Readonly<Stick>, yaw: number, out: Vec2 = { x: 0, z: 0 }): Vec2 {
	const sin = Math.sin(yaw)
	const cos = Math.cos(yaw)
	out.x = stick.x * cos - stick.y * sin
	out.z = -stick.x * sin - stick.y * cos
	return out
}

const turned = (way: Vec2, by: number): Vec2 => ({
	x: way.x * Math.cos(by) + way.z * Math.sin(by),
	z: way.z * Math.cos(by) - way.x * Math.sin(by)
})

/**
 * How a unit is walked by a stick (`StickWalk`)
 *
 * @beta
 */
export interface StickWalkOptions {
	/** Seconds between two orders, at the least: 0.1 */
	every?: number
	/** Cells ahead of the unit each order goes to: 4 */
	ahead?: number
	/** What is sent as the stick is let go of: `stop` (default), or nothing, the unit walking on to where it was last sent */
	stops?: boolean
}

/** Degrees the way has to turn for an order before its time is up */
const TURNED = 0.2
/** How far ahead it is looked for a wall, in cells, and how much longer than straight the way there may be */
const LOOK = 1.6
const ROUND = 1.35
/** How far off the way a wall may lead it along, in radians, the smaller first */
const ALONG = [0.45, -0.45, 0.9, -0.9, 1.3, -1.3]

/**
 * Walks a unit by a stick: each frame is told the way, and orders go at a limited rate, to a point ahead that way. Against a wall
 * the unit goes along it rather than around it: a stick says a way, not a place
 *
 * @beta
 */
export class StickWalk {
	private since = Infinity
	private way?: Vec2
	private sent?: Vec2

	constructor(private readonly options: StickWalkOptions = {}) {}

	/** Whether it is walking the unit now */
	get walking(): boolean {
		return !!this.way
	}

	/** One frame: the way to go on the ground (`stickOnGround`), none to stand */
	frame(dt: number, client: Pick<GameClientApi, 'session'>, unit: EntityView, way: Readonly<Vec2> | undefined): void {
		const { every = 0.1, ahead = 4, stops = true } = this.options
		this.since += dt
		const long = way ? Math.hypot(way.x, way.z) : 0
		if (!way || !long) {
			if (this.way && stops) client.session.send({ type: 'stop', entities: [unit.id] })
			this.forget()
			return
		}
		const straight = { x: way.x / long, z: way.z / long }
		if (this.way && this.since < every) return
		const turn = this.way
			? Math.abs(Math.atan2(straight.x * this.way.z - straight.z * this.way.x, straight.x * this.way.x + straight.z * this.way.z))
			: Math.PI
		const left = this.sent ? Math.hypot(this.sent.x - unit.pos.x, this.sent.z - unit.pos.z) : 0
		// (going that way already, with far to go yet: nothing new to say)
		if (turn < TURNED && left > ahead * 0.55) return
		const point = this.open(client, unit, straight, ahead)
		this.way = straight
		if (!point) return
		this.since = 0
		this.sent = point
		client.session.send({ type: 'order', entities: [unit.id], order: { type: 'move', point } })
	}

	/** It walks nobody any more, and sends nothing for it: the unit was given another order */
	forget(): void {
		this.way = this.sent = undefined
		this.since = Infinity
	}

	/** The point ahead to go to: that way, or along what stands in it */
	private open({ session }: Pick<GameClientApi, 'session'>, unit: EntityView, way: Vec2, ahead: number): Vec2 | undefined {
		const from = unit.pos
		const at = (to: Vec2, far: number) => ({ x: from.x + to.x * far, z: from.z + to.z * far })
		const goes = (to: Vec2, far: number) => {
			const point = at(to, far)
			const path = session.findPath(from, point, !!unit.def.flying)
			if (!path?.length) return false
			let long = 0
			let last: Vec2 = from
			for (const next of path) {
				long += Math.hypot(next.x - last.x, next.z - last.z)
				last = next
			}
			// (a way to the nearest it can get is no way there)
			return Math.hypot(last.x - point.x, last.z - point.z) < 0.5 && long < far * ROUND
		}
		if (goes(way, ahead)) return at(way, ahead)
		if (goes(way, LOOK)) return at(way, LOOK)
		for (const by of ALONG) {
			const to = turned(way, by)
			if (goes(to, LOOK)) return at(to, LOOK)
		}
		return undefined
	}
}

/**
 * Something an aim may snap to
 *
 * @beta
 */
export interface AimChoice {
	/** Who it is */
	entity: EntityView
	/** How much it is wanted, over others as well aimed at: 1 when left out */
	weight?: number
}

/**
 * How an aim snaps (`snapAim`)
 *
 * @beta
 */
export interface SnapOptions {
	/** Cells from the unit beyond which nothing is taken */
	range: number
	/** Radians off the way aimed within which something is taken: 0.35 */
	cone?: number
}

/**
 * Who a stick points at from a spot: the one nearest to the line of the aim among those in reach, near ones and wanted ones
 * first. With no way aimed, the nearest. Nobody where none is within the cone
 *
 * @beta
 */
export function snapAim(
	from: Vec2,
	way: Readonly<Vec2> | undefined,
	choices: Iterable<AimChoice>,
	{ range, cone = 0.35 }: SnapOptions
): EntityView | undefined {
	const angle = way && (way.x || way.z) ? Math.atan2(way.x, way.z) : undefined
	let best: EntityView | undefined
	let most = 0
	for (const { entity, weight = 1 } of choices) {
		const x = entity.pos.x - from.x
		const z = entity.pos.z - from.z
		const far = Math.hypot(x, z)
		const radius = entity.def.radius ?? 0
		if (far - radius > range) continue
		let fit = 1
		if (angle !== undefined) {
			const off = Math.atan2(x, z) - angle
			// (its own width counts: a near one is wide)
			const wide = Math.max(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) - Math.atan2(radius, Math.max(far, 0.01)), 0)
			if (wide > cone) continue
			fit = 1.15 - wide / cone
		}
		const score = (fit * weight) / (1 + Math.max(far - radius, 0) / Math.max(range, 1))
		if (score > most) {
			most = score
			best = entity
		}
	}
	return best
}

/**
 * What an ability of a unit's is aimed with, as it is now: at what, how far, and who of those in sight it may be cast on
 *
 * @beta
 */
export interface AbilityAim {
	/** A spot, a way, a unit, two points, or nothing at all */
	kind: AimKind
	/** Cells it reaches */
	range: number
	/** Whether it is held to charge: it begins as the button is pressed, and goes off as it is let go of */
	charges: boolean
	/**
	 * Where it goes off from, when that is no spot of the caster's own but a unit put down before (`EffectCommon.origin`): the
	 * way is aimed from there, or that unit is what is aimed at (`origin.target`). None where any of it starts at the caster
	 */
	origin?: ProxyOrigin
	/** Whether it may be cast on somebody */
	fits(target: EntityView): boolean
}

/**
 * How an ability of a unit's is aimed now, for a game that aims it with a stick (`snapAim`)
 *
 * @beta
 */
export function abilityAim({ session, state }: Pick<GameClientApi, 'session' | 'state'>, caster: EntityView, ability: string): AbilityAim {
	const { registry } = session
	const def = abilityNow(registry, caster, ability)
	const level = caster.own?.abilities?.find(({ id }) => id === def.id)?.level || 1
	return {
		kind: aimKind(registry, def),
		range: abilityReach(def, level, caster.stats.attackRange ?? 0),
		charges: !!def.hold,
		origin: def.effects.length && def.effects.every(({ origin }) => origin && !origin.caster) ? def.effects[0].origin : undefined,
		fits: (target) => !targetRefusal(def, targetFacts(state, caster, target))
	}
}
