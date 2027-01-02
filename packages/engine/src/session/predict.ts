/**
 * A player's own units shown as they will be, not as they were (`ConnectOptions.predict`): the screen's side of it.
 *
 * What a player sees of the host's world is late by the line, and what they order is late by it again. A unit that is
 * predicted is shown at the tick an order given now will be carried out in (`at`): from where the host last said it
 * was (`UnitMotion`), walked on by the same arithmetic the host's crowd moves it with, through the orders the host has
 * not answered yet, each from the moment it was given. No world runs here: a few steps of one point along a path.
 *
 * The host stays the only authority. Each report starts the walk over from the truth; where that comes out somewhere
 * else than what was shown, the difference is kept (`offX`, `offZ`) and let go of over a moment, so that nothing
 * jumps; a real jump (a blink, a recall, a respawn) is shown at once
 */
import { attackStat, farthestAcquisition } from '#engine/attacks'
import { baseStats, type Stats, type UnitTypeDef } from '#engine/defs'
import { STRUCTURE_REACH } from '#engine/engagement'
import type { EntityId, PlayerId } from '#engine/entity'
import { atan2, exp, hypot } from '#engine/exactMath'
import { lerpAngle, rotateTowards, type Vec2 } from '#engine/math'
import { FOLLOW_DISTANCE } from '#engine/orders/basic'
import type { Registry } from '#engine/registry'
import { abilityReach } from '#engine/shared'
import { aimKind, targetingOf } from '#engine/targeting'
import type { MotionReport, UnitMotion } from './motion'
import type { EntityState, PlayerCommand, Snapshot } from './protocol'

/**
 * Which of the player's own units are predicted (`ConnectOptions.predict`): asked once of each, as it is first seen
 *
 * @beta
 */
export type PredictUnits = (unit: EntityState, def: UnitTypeDef) => boolean

/**
 * Where a predicted unit is to be drawn now (`GameSession.predicted`): written over each `update`, not to be kept
 *
 * @beta
 */
export interface PredictedPlace {
	/** The unit's id */
	readonly id: EntityId
	/** Where it is shown, in cells */
	x: number
	/** Where it is shown, in cells */
	z: number
	/** Which way it is shown facing, in radians */
	facing: number
	/** How fast it is shown going, in cells a second */
	vx: number
	/** How fast it is shown going, in cells a second */
	vz: number
}

/** What the predictor asks of the session it is part of */
export interface PredictorHost {
	readonly playerId: PlayerId
	readonly registry: Registry
	readonly tickRate: number
	findPath(from: Vec2, to: Vec2, flying?: boolean): Vec2[] | null
	/** The nearest ground one can walk, within so many cells of a point */
	closestPoint?(point: Vec2, reach: number): Vec2 | null
}

/** Further off than this, what was shown was no walk: it is put where it is, at once (the screen's own judge of a jump) */
const JUMP = 2.5
/** Seconds a unit gets up to speed in, as the crowd has it; and how hard the slowest brakes */
const PICK_UP = 0.1
const BRAKING = 60
/** As near a point as counts for there, where a goal is compared with one */
const SAME = 0.02
/** How near an order's place a move ends where it says nothing, as the host's `ARRIVE_RANGE` and a walk up to something */
const ARRIVE = 0.2
const UP_TO = 0.75
/** Under this share of its speed, and not picking up, one on its way is held up; for so many ticks, it is taken to stay so */
const SLOW = 0.6
const HELD = 2
/** Seconds without a report past what the line takes for which a unit walks on alone: then it stands until one comes */
const ALONE = 0.3
/** How far from a point sent to ground to walk on is looked for, in cells: as far as any map goes */
const FAR_OFF = 1000
/** Commands not answered that are kept, at most */
const KEPT = 64

/** A way to walk: to a point, or up to something */
interface Walk {
	x: number
	z: number
	/** How near is there: to the point, or to the edge of the target */
	range: number
	target?: EntityId
	/** It stands its ground there and faces what it came to (an attack, a cast) */
	holds?: boolean
	/** The target as it was last told of, and its type: its edge is what the walk ends by */
	to?: EntityState
	toDef?: UnitTypeDef
	corners: Vec2[]
	/** Where the way was looked for from */
	from: Vec2
}

/** What a command has a unit do, until the host's answer is in */
interface Intent {
	/** Where it sets out for. None for one that stops */
	walk?: Walk
	/** It stands its ground at once, rather than come to a halt */
	dead?: boolean
	/** What it turns to where it stands */
	face?: Vec2
	/** It calls a swing off whenever it comes: to stop, to hold, to cast */
	cuts?: boolean
}

/** A command on its way, or there and not answered */
interface Sent {
	seq: number
	/** The tick of the shown time it was given in */
	at: number
	intents?: Map<EntityId, Intent>
}

/** What of a command is looked at here: its fields are the host's to check */
interface Given {
	type: string
	point?: Vec2
	target?: EntityId
	ability?: string
	queue?: boolean
	order?: { type: string; point?: Vec2; target?: EntityId; ability?: string }
}

/** One of those standing or walking about near a predicted unit, which it does not walk through */
interface Body {
	x: number
	z: number
	reach: number
}

/** A predicted unit */
class Walker implements PredictedPlace {
	x = 0
	z = 0
	facing = 0
	vx = 0
	vz = 0
	/** The host's last word of it, and the tick of it */
	motion?: UnitMotion
	tick = 0
	walk?: Walk
	then?: Walk
	/** Where the walk comes out, before what is left to even out */
	px = 0
	pz = 0
	pf = 0
	/** What is left to even out */
	offX = 0
	offZ = 0
	offF = 0
	/** How it was placed in the last frame: walked on, or drawn where the snapshots have it. None before the first */
	by?: 'walk' | 'snapshots'
	/** The states of the last two snapshots given to the screen, for where it would be drawn without this */
	before?: EntityState
	after?: EntityState
	/** Ticks the host's has been held up on its way by others: it is not taken to get on any faster until it does */
	slow = 0
	readonly near: Body[] = []
	nearCount = 0

	constructor(
		readonly id: EntityId,
		public def: UnitTypeDef
	) {}
}

/** Keeps the time of what is predicted, the orders on their way, and where each unit comes out */
export class Predictor {
	/** The units predicted now and where each is shown: the same objects from frame to frame */
	readonly places: PredictedPlace[] = []
	private readonly walkers = new Map<EntityId, Walker>()
	/** What was said of each of the player's units (`PredictUnits`) */
	private readonly chosen = new Map<EntityId, boolean>()
	private sent: Sent[] = []
	/** The tick shown: that in which an order given now is carried out, as far as can be told */
	private now?: number
	/** Ticks that is ahead of the newest the host's world is taken to have sent, evened out from the answers */
	private lead?: number
	private snapshot?: Snapshot

	// what the walk is worked out in (`run`), kept to make nothing anew each frame
	private x = 0
	private z = 0
	private vx = 0
	private vz = 0
	private f = 0
	private walk?: Walk
	private leg = 0
	private dead = false
	private face?: Vec2

	constructor(
		private readonly host: PredictorHost,
		private readonly chooses: PredictUnits,
		/** Asks the host to tell how these units move, from now on */
		private readonly ask: (units: EntityId[]) => void
	) {}

	/** The tick the units are shown at, for a test that holds it against the host's */
	get at(): number | undefined {
		return this.now
	}

	// ---- what comes in

	/** A connection made anew: what was on its way is lost, and the host has to be asked again */
	again(): void {
		this.sent = []
		this.now = undefined
		this.lead = undefined
		if (this.walkers.size) this.ask([...this.walkers.keys()])
	}

	/** Takes in a snapshot as it arrives, and how the units move at it (`serverNow`: the newest tick, its lateness evened out; `ping` in ticks) */
	take(snapshot: Snapshot, report: MotionReport | undefined, serverNow: number, ping: number): void {
		this.snapshot = snapshot
		this.choose(snapshot)
		if (!report) return
		this.answer(report, snapshot.tick, serverNow)
		// the first time, and while everything stands still anyway, the time is set to what it is taken to be
		const ahead = serverNow + (this.lead ?? ping)
		if (this.now === undefined || (!this.sent.length && this.allStand())) this.now = Math.max(ahead, snapshot.tick)
		for (const { intents } of this.sent) if (intents) for (const { walk } of intents.values()) if (walk) this.aim(walk)
		for (const walker of this.walkers.values()) {
			const motion = report.units.find((each) => each.id === walker.id)
			this.start(walker, motion, snapshot)
		}
	}

	/** Brings the units up to date with a snapshot: those that came are asked about, those gone let go */
	private choose(snapshot: Snapshot): void {
		const { playerId, registry } = this.host
		let changed = false
		let found = 0
		for (const entity of snapshot.entities) {
			if (entity.owner !== playerId) continue
			let chosen = this.chosen.get(entity.id)
			if (chosen === undefined) {
				const def = registry.unit(entity.type)
				chosen = def.kind === 'unit' && this.chooses(entity, def)
				this.chosen.set(entity.id, chosen)
				if (chosen) {
					const walker = new Walker(entity.id, def)
					this.walkers.set(entity.id, walker)
					changed = true
				}
			}
			if (!chosen) continue
			found++
			const walker = this.walkers.get(entity.id)
			if (walker && walker.def.id !== entity.type) walker.def = registry.unit(entity.type)
		}
		if (found < this.walkers.size) {
			const there = new Set(snapshot.entities.map(({ id }) => id))
			for (const id of this.walkers.keys()) {
				if (there.has(id)) continue
				this.walkers.delete(id)
				this.chosen.delete(id)
				changed = true
			}
		}
		if (changed) this.ask([...this.walkers.keys()])
	}

	/**
	 * Drops the commands the host has carried out, and sets the time by the last of them: the hero shown has walked as
	 * long since the click as the host's will have by the tick shown. One the host could have had and has not is late:
	 * the time goes on with it
	 */
	private answer(report: MotionReport, tick: number, serverNow: number): void {
		let last: Sent | undefined
		if (report.done) {
			const [seq, done] = report.done
			while (this.sent.length && this.sent[0].seq <= seq) last = this.sent.shift()
			if (last && last.seq === seq) {
				this.shift(done - 1 - last.at)
				const ahead = this.now! - serverNow
				this.lead = this.lead === undefined ? ahead : this.lead + (ahead - this.lead) * 0.25
			}
		}
		if (this.sent.length && this.sent[0].at < tick) this.shift(tick - this.sent[0].at)
	}

	/** Moves the time shown, and the orders given in it, by as many ticks */
	private shift(ticks: number): void {
		const by = Math.max(-this.host.tickRate, Math.min(ticks, this.host.tickRate))
		this.now! += by
		for (const sent of this.sent) sent.at += by
	}

	private allStand(): boolean {
		for (const { motion } of this.walkers.values()) if (motion && (motion.goal || motion.going || motion.carried)) return false
		return true
	}

	/** Starts a unit over from the host's word of it: what was shown and is not so is left to even out */
	private start(walker: Walker, motion: UnitMotion | undefined, snapshot: Snapshot): void {
		const before = walker.motion
		const jumped =
			!!before &&
			!!motion &&
			hypot(motion.at[0] - before.at[0], motion.at[1] - before.at[1]) > JUMP + ((snapshot.tick - walker.tick) / this.host.tickRate) * before.speed
		walker.slow = heldUp(before, motion, (snapshot.tick - walker.tick) / this.host.tickRate) ? walker.slow + snapshot.tick - walker.tick : 0
		walker.motion = motion
		walker.tick = snapshot.tick
		if (motion) {
			this.follow(walker, motion)
			this.look(walker, motion, snapshot)
		} else walker.walk = walker.then = undefined
		// (one that changes from being walked on to being drawn by the snapshots, or back, is evened out by the frame)
		if (!motion || motion.carried || walker.by !== 'walk') return
		const { px, pz, pf } = walker
		this.run(walker)
		if (jumped) walker.offX = walker.offZ = walker.offF = 0
		else this.even(walker, px, pz, pf)
	}

	/** Keeps what the place shown is off the place worked out now, from where it came out before */
	private even(walker: Walker, x: number, z: number, facing: number): void {
		walker.offX += x - walker.px
		walker.offZ += z - walker.pz
		walker.offF = lerpAngle(0, walker.offF + facing - walker.pf, 1)
		if (hypot(walker.offX, walker.offZ) > JUMP) walker.offX = walker.offZ = walker.offF = 0
	}

	/** The way the host has it walk, by the corners it told */
	private follow(walker: Walker, motion: UnitMotion): void {
		const { goal, then, way, range = ARRIVE, target } = motion
		if (!goal) {
			walker.walk = walker.then = undefined
			return
		}
		const walk = (walker.walk ??= { x: 0, z: 0, range, corners: [], from: { x: 0, z: 0 } })
		walk.x = goal[0]
		walk.z = goal[1]
		walk.range = range
		walk.target = target
		// (what walks up to something to fight it stands its ground there)
		walk.holds = target !== undefined
		walk.from.x = motion.at[0]
		walk.from.z = motion.at[1]
		const { corners } = walk
		corners.length = 0
		if (way) corners.push({ x: way[0], z: way[1] })
		if (way && way[2] !== undefined) corners.push({ x: way[2], z: way[3]! })
		if (!way || motion.round) corners.push({ x: goal[0], z: goal[1] })
		this.aim(walk)
		if (!then) walker.then = undefined
		else if (!walker.then || hypot(walker.then.x - then[0], walker.then.z - then[1]) >= SAME)
			walker.then = this.way(walker, goal[0], goal[1], then[0], then[1], ARRIVE)
	}

	/** A way from a point to another, along the ground the player knows; straight where none is found */
	private way(walker: Walker, fromX: number, fromZ: number, x: number, z: number, range: number, target?: EntityId, holds?: boolean): Walk {
		const from = { x: fromX, z: fromZ }
		let corners = walker.def.flying ? undefined : this.host.findPath(from, { x, z })
		if (!corners?.length && !walker.def.flying && target === undefined) {
			// sent to where nobody stands (off the map, into rock): up to the nearest place one can, as the host has it
			const near = this.host.closestPoint?.({ x, z }, FAR_OFF)
			if (near) {
				;({ x, z } = near)
				corners = this.host.findPath(from, near)
			}
		}
		const walk: Walk = { x, z, range, target, holds, corners: corners?.length ? corners : [{ x, z }], from }
		this.aim(walk)
		return walk
	}

	/** Takes what is known of a walk's target now */
	private aim(walk: Walk): void {
		if (walk.target === undefined) return
		walk.to = this.find(walk.target)
		walk.toDef = walk.to && this.host.registry.unit(walk.to.type)
	}

	/** Who stands or walks near enough to be walked into before the next word comes */
	private look(walker: Walker, motion: UnitMotion, snapshot: Snapshot): void {
		walker.nearCount = 0
		if (walker.def.flying || (!motion.goal && !this.sent.length)) return
		const { registry } = this.host
		// one that walks through others now walks into nobody
		if (this.find(walker.id)?.buffs?.some((id) => registry.buff(id).phasing === true)) return
		const far = motion.speed * 0.4 + 2
		for (const entity of snapshot.entities) {
			if (entity.id === walker.id || !entity.visible || Math.abs(entity.x - motion.at[0]) > far || Math.abs(entity.z - motion.at[1]) > far) continue
			const def = registry.unit(entity.type)
			if (def.kind !== 'unit' || def.flying || entity.own?.hidden) continue
			const body = (walker.near[walker.nearCount] ??= { x: 0, z: 0, reach: 0 })
			walker.nearCount++
			body.x = entity.x
			body.z = entity.z
			body.reach = def.radius + walker.def.radius
		}
	}

	// ---- what the player orders

	/** A command was given: what it has the predicted units do is shown from now on */
	gave(seq: number, command: PlayerCommand): void {
		if (this.now === undefined || !this.snapshot || this.host.registry.command(command.type)?.outsideTick) return
		let intents: Map<EntityId, Intent> | undefined
		const { entities } = command as { entities?: unknown }
		if (Array.isArray(entities))
			for (const id of entities as EntityId[]) {
				const walker = this.walkers.get(id)
				const intent = walker?.motion && this.meant(walker, command as unknown as Given)
				if (intent) (intents ??= new Map()).set(id, intent)
			}
		this.sent.push({ seq, at: this.now, intents })
		if (this.sent.length > KEPT) this.sent.shift()
	}

	/** The host did not take a command: it is as if it was never given */
	refused(seq: number): void {
		const at = this.sent.findIndex((sent) => sent.seq === seq)
		if (at < 0) return
		this.sent.splice(at, 1)
		for (const walker of this.walkers.values()) {
			if (!walker.motion || walker.motion.carried) continue
			const { px, pz, pf } = walker
			this.run(walker)
			this.even(walker, px, pz, pf)
		}
	}

	/** What a command has a unit do, as far as a screen can tell. Nothing where it changes nothing of its walk */
	private meant(walker: Walker, command: Given): Intent | undefined {
		// one that waits its turn: the host says when it is (`UnitMotion.then`)
		if (command.queue && this.busy(walker)) return undefined
		const { order } = command
		switch (command.type) {
			case 'smart':
				return this.clicked(walker, command.target, command.point)
			case 'attack': {
				const target = this.find(command.target)
				return target && this.foe(target) ? this.strike(walker, target) : this.advance(walker, command.point)
			}
			case 'stop':
				return { cuts: true }
			case 'cast':
				return this.cutting(this.cast(walker, command.ability, command.target, command.point))
			case 'order':
				break
			default:
				return undefined
		}
		const target = this.find(order?.target)
		switch (order?.type) {
			case 'move':
				return target ? this.upTo(walker, target, UP_TO) : this.to(walker, order.point)
			case 'attackMove':
				return this.advance(walker, order.point)
			case 'attack':
				return target && this.strike(walker, target)
			case 'follow':
				return target && this.upTo(walker, target, FOLLOW_DISTANCE)
			case 'hold':
				return { dead: true, cuts: true }
			case 'cast':
				return this.cutting(this.cast(walker, order.ability, order.target, order.point))
			default:
				return undefined
		}
	}

	private cutting(intent: Intent | undefined): Intent | undefined {
		return intent && { ...intent, cuts: true }
	}

	/** Whether a unit has something to do already, so that what is queued waits */
	private busy(walker: Walker): boolean {
		if (walker.motion?.goal || walker.motion?.deaf || this.find(walker.id)?.own?.orders) return true
		for (const { intents } of this.sent) if (intents?.get(walker.id)?.walk) return true
		return false
	}

	/** The right click, as the host's `smartOrder` has it for one that walks and fights */
	private clicked(walker: Walker, id: EntityId | undefined, point: Vec2 | undefined): Intent | undefined {
		const target = id === walker.id ? undefined : this.find(id)
		if (!target) return this.to(walker, point)
		if (this.foe(target)) return this.strike(walker, target)
		const { kind } = this.host.registry.unit(target.type)
		return this.upTo(walker, target, kind === 'unit' ? FOLLOW_DISTANCE : UP_TO)
	}

	private to(walker: Walker, point: Vec2 | undefined): Intent | undefined {
		return point && { walk: this.way(walker, walker.px, walker.pz, point.x, point.z, ARRIVE) }
	}

	private upTo(walker: Walker, target: EntityState, range: number, holds = false): Intent {
		return { walk: this.way(walker, walker.px, walker.pz, target.x, target.z, range, target.id, holds), face: holds ? target : undefined }
	}

	/** Up to where its attack reaches the target, to stand there */
	private strike(walker: Walker, target: EntityState): Intent | undefined {
		const attack = walker.def.attacks?.[0]
		if (!attack) return this.to(walker, target)
		// (it is swinging at it: it goes on as it was, though the target has stepped back a little)
		if (walker.motion?.swings === target.id) return { dead: true, face: target }
		const def = this.host.registry.unit(target.type)
		const range = attackStat(this.statsOf(walker), attack, 'range') + (def.kind === 'unit' ? 0 : STRUCTURE_REACH)
		// (in range already it stands where it is: the margin is for one that has to walk)
		if (edgeOf(walker.px, walker.pz, walker.def.radius, target, def) <= range) return { dead: true, face: target }
		return this.upTo(walker, target, Math.max(range - 0.15, 0.05), true)
	}

	/** Walking somewhere and fighting on the way: what is near enough to be fought is gone to first */
	private advance(walker: Walker, point: Vec2 | undefined): Intent | undefined {
		let nearest: EntityState | undefined
		if (walker.def.attacks?.length) {
			let best = farthestAcquisition(walker.def)
			for (const entity of this.snapshot!.entities) {
				if (!entity.visible || Math.abs(entity.x - walker.px) > best + 4 || Math.abs(entity.z - walker.pz) > best + 4 || !this.foe(entity)) continue
				const far = edgeOf(walker.px, walker.pz, walker.def.radius, entity, this.host.registry.unit(entity.type))
				if (far >= best) continue
				best = far
				nearest = entity
			}
		}
		return nearest ? this.strike(walker, nearest) : this.to(walker, point)
	}

	/** A cast: on the way as it was for what goes off on the spot, up to where it reaches and standing there for the rest */
	private cast(walker: Walker, id: string | undefined, on: EntityId | undefined, point: Vec2 | undefined): Intent | undefined {
		const { registry } = this.host
		// (what an item does is the host's to say)
		if (id === undefined || !registry.abilities.has(id)) return undefined
		const ability = registry.ability(id)
		const kind = aimKind(registry, ability)
		const state = this.find(walker.id)
		const level = state?.own?.abilities?.find((each) => each.id === id)?.level ?? 0
		if (level < 1 || kind === 'passive') return undefined
		const waits = !!ability.castTime || !!ability.channel || !!targetingOf(registry, ability)
		if (!waits && (kind === 'none' || kind === 'direction')) return undefined
		const target = kind === 'unit' ? this.find(on) : undefined
		const aim = target ?? point
		if (aim && (kind === 'unit' || kind === 'point' || kind === 'vector') && target?.id !== walker.id) {
			const range = abilityReach(ability, level, this.statsOf(walker).attackRange ?? 0)
			const far = target
				? edgeOf(walker.px, walker.pz, walker.def.radius, target, registry.unit(target.type))
				: hypot(aim.x - walker.px, aim.z - walker.pz)
			if (far > range) {
				const near = Math.max(range - 0.25, 0.1)
				if (target) return this.upTo(walker, target, near, true)
				return { walk: this.way(walker, walker.px, walker.pz, aim.x, aim.z, near, undefined, true) }
			}
		}
		return { dead: true, face: aim }
	}

	private statsOf(walker: Walker): Readonly<Stats> {
		const stats = this.find(walker.id)?.stats
		const base = baseStats(walker.def, this.host.registry)
		return stats ? ({ ...base, ...stats } as Stats) : base
	}

	private find(id: EntityId | undefined): EntityState | undefined {
		return id === undefined ? undefined : this.snapshot?.entities.find((entity) => entity.id === id)
	}

	/** Whether what was clicked is to be fought */
	private foe(target: EntityState): boolean {
		if (this.host.registry.unit(target.type).invulnerable) return false
		return this.snapshot!.players.find(({ id }) => id === target.owner)?.relation === 'enemy'
	}

	// ---- the frame

	/** A snapshot goes to the screen: what it says of the units is where they are drawn while something carries them */
	shows(snapshot: Snapshot): void {
		if (!this.walkers.size) return
		for (const walker of this.walkers.values()) {
			walker.before = walker.after
			walker.after = snapshot.entities.find((entity) => entity.id === walker.id)
		}
	}

	/** Lets the time shown go on, and says where each unit is (`places`). `alpha` is how far the screen is between its last two snapshots */
	frame(dt: number, serverNow: number, alpha: number): void {
		this.places.length = 0
		if (this.now === undefined) return
		const { tickRate } = this.host
		const lead = this.lead ?? this.now - serverNow
		const late = serverNow + lead - this.now
		if (!this.sent.length && Math.abs(late) > tickRate) this.now += late
		else this.now += dt * tickRate * (1 + Math.max(-0.1, Math.min(late * 0.05, 0.1)))
		for (const walker of this.walkers.values()) {
			// nothing heard for long: it does not walk on into what nobody knows
			this.now = Math.min(this.now, Math.max(walker.tick + lead + ALONE * tickRate, this.sent.length ? this.sent[this.sent.length - 1].at : 0))
			const { motion, px, pz, pf } = walker
			const by = motion && !motion.carried ? 'walk' : 'snapshots'
			if (by === 'walk') this.run(walker)
			else if (!this.drawn(walker, alpha)) {
				walker.by = undefined
				continue
			}
			if (walker.by === undefined) walker.offX = walker.offZ = walker.offF = 0
			else if (walker.by !== by) this.even(walker, px, pz, pf)
			walker.by = by
			this.settle(walker, dt)
			walker.x = walker.px + walker.offX
			walker.z = walker.pz + walker.offZ
			walker.facing = walker.pf + walker.offF
			this.places.push(walker)
		}
	}

	/** Where the screen's own snapshots have a unit, between the last two. False where they do not have it */
	private drawn(walker: Walker, alpha: number): boolean {
		const { after } = walker
		if (!after) return false
		const { before = after } = walker
		const jumped = hypot(after.x - before.x, after.z - before.z) > JUMP
		const t = jumped ? 1 : alpha
		walker.px = before.x + (after.x - before.x) * t
		walker.pz = before.z + (after.z - before.z) * t
		walker.pf = lerpAngle(before.facing, after.facing, t)
		walker.vx = jumped ? 0 : (after.x - before.x) * this.host.tickRate
		walker.vz = jumped ? 0 : (after.z - before.z) * this.host.tickRate
		return true
	}

	/** Lets go of some of what a unit is shown off its place: a third of its speed more or less at the most, and faster the more there is */
	private settle(walker: Walker, dt: number): void {
		const off = hypot(walker.offX, walker.offZ)
		if (off > 1e-4) {
			const speed = Math.min(off / 0.1, (walker.def.stats.moveSpeed ?? 3) * 0.35 + off * 2)
			const left = Math.max(1 - (speed * dt) / off, 0)
			walker.offX *= left
			walker.offZ *= left
		} else walker.offX = walker.offZ = 0
		walker.offF *= exp(-dt * 12)
	}

	/** Walks a unit on from the host's word of it to the tick shown, through the orders given since: into `px`, `pz`, `pf` */
	private run(walker: Walker): void {
		const motion = walker.motion!
		const { sent } = this
		const { tickRate } = this.host
		const deaf = motion.deaf === 1
		this.x = motion.at[0]
		this.z = motion.at[1]
		this.vx = motion.going ? motion.going[0] : 0
		this.vz = motion.going ? motion.going[1] : 0
		this.f = motion.facing
		this.walk = walker.walk
		this.leg = 0
		this.dead = false
		this.face = undefined
		const to = this.now!
		let at = walker.tick
		let next = 0
		// what waits for a blow past calling off, and until when
		const { lands } = motion
		let landed = lands ? walker.tick + lands[1] : 0
		let waits: Intent | undefined
		for (;;) {
			while (!deaf && ((waits && at >= landed - 1e-6) || (next < sent.length && sent[next].at <= at + 1e-6))) {
				let intent = waits
				if (waits && at >= landed - 1e-6) waits = undefined
				else {
					intent = sent[next++].intents?.get(walker.id)
					if (!intent) continue
					const held = !!lands && !intent.cuts && at >= walker.tick + lands[0] - 1e-6 && at < landed - 1e-6
					waits = held ? intent : undefined
					if (held) continue
					// (called off, there is no blow to wait for)
					landed = 0
				}
				if (!intent) continue
				this.walk = intent.walk
				this.leg = 0
				this.dead = intent.dead === true
				this.face = intent.face
			}
			if (at >= to - 1e-6) break
			let end = Math.min(at + 1, to)
			if (!deaf && next < sent.length) end = Math.min(end, sent[next].at)
			if (waits) end = Math.min(end, landed)
			// (a whole tick's step, gone as much of as has passed: the host's own steps are whole, and a walk starts with one)
			const { x, z, f } = this
			this.step(walker, motion, 1 / tickRate)
			const part = end - at
			if (part < 1) {
				this.x = x + (this.x - x) * part
				this.z = z + (this.z - z) * part
				this.f = lerpAngle(f, this.f, part)
			}
			at = end
		}
		walker.px = this.x
		walker.pz = this.z
		walker.pf = this.f
		walker.vx = this.vx
		walker.vz = this.vz
	}

	/** Some of a tick of walking, as the host's crowd steers one with nobody to go round: up to speed, round its corners, slower as it gets there */
	private step(walker: Walker, motion: UnitMotion, dt: number): void {
		const { radius } = walker.def
		const { walk } = this
		// held up by others: as fast as it gets on, and a little
		const held = walk === walker.walk && walker.slow >= HELD
		const speed = held ? Math.min(motion.speed, (motion.going ? hypot(motion.going[0], motion.going[1]) : 0) * 1.1) : motion.speed
		let wantX = 0
		let wantZ = 0
		if (walk) {
			const { corners, to } = walk
			this.leg = passed(walk, this.leg, this.x, this.z)
			const last = this.leg === corners.length - 1
			const corner = corners[this.leg]
			// (what walks is gone to where it is now, not where it was as the way was found)
			const open = last && walk.toDef?.kind === 'unit' && to ? to : corner
			const after = last ? undefined : corners[this.leg + 1]
			let dx = open.x - this.x
			let dz = open.z - this.z
			const far = hypot(dx, dz)
			if (after) {
				// the corner taken with the next one in mind
				const ax = after.x - this.x
				const az = after.z - this.z
				const length = hypot(ax, az)
				if (length > 0.001) {
					dx -= (ax / length) * far * 0.5
					dz -= (az / length) * far * 0.5
				}
			}
			const length = hypot(dx, dz)
			if (length > 1e-6) {
				const pace = speed * (after ? 1 : Math.min(far / (radius * 2), 1))
				wantX = (dx / length) * pace
				wantZ = (dz / length) * pace
			}
		}
		if (this.dead) this.vx = this.vz = 0
		else {
			const most = Math.max(motion.speed / PICK_UP, BRAKING) * dt
			const dx = wantX - this.vx
			const dz = wantZ - this.vz
			const change = hypot(dx, dz)
			const share = change > most ? most / change : 1
			this.vx += dx * share
			this.vz += dz * share
			this.x += this.vx * dt
			this.z += this.vz * dt
			if (walk) this.keepOff(walker)
		}
		const turn = (walker.def.turnRate ?? this.host.registry.settings.movement.turnRate) * dt
		if (walk && this.vx * this.vx + this.vz * this.vz > 0.2) this.f = rotateTowards(this.f, atan2(this.vx, this.vz), turn)
		else if (!walk && this.face && hypot(this.face.x - this.x, this.face.z - this.z) > 0.05)
			this.f = rotateTowards(this.f, atan2(this.face.x - this.x, this.face.z - this.z), turn)
		if (!walk) return
		const left = walk.to && walk.toDef ? edgeOf(this.x, this.z, radius, walk.to, walk.toDef) : hypot(walk.x - this.x, walk.z - this.z)
		if (left > walk.range) return
		// there: it stands its ground, comes to a halt, or goes on to where its next order has it
		if (walk.holds) {
			this.dead = true
			this.face = walk.to ?? walk
		}
		this.walk = walk === walker.walk ? walker.then : undefined
		this.leg = 0
	}

	/** Does not walk through who stands there: pushed out of them, and so along them */
	private keepOff(walker: Walker): void {
		for (let i = 0; i < walker.nearCount; i++) {
			const body = walker.near[i]
			const dx = this.x - body.x
			const dz = this.z - body.z
			const apart = hypot(dx, dz)
			if (apart >= body.reach || apart < 1e-4) continue
			this.x = body.x + (dx / apart) * body.reach
			this.z = body.z + (dz / apart) * body.reach
		}
	}
}

/** Whether one on its way goes well under its speed from one report to the next, and is neither setting off nor turning round */
function heldUp(before: UnitMotion | undefined, now: UnitMotion | undefined, dt: number): boolean {
	if (!before?.goal || !now?.goal || now.speed <= 0) return false
	const x = now.going ? now.going[0] : 0
	const z = now.going ? now.going[1] : 0
	if (hypot(x, z) >= now.speed * SLOW) return false
	if (hypot(x - (before.going ? before.going[0] : 0), z - (before.going ? before.going[1] : 0)) > (now.speed / PICK_UP) * dt * 0.5) return false
	// (slowing as it gets there is no hold-up)
	return hypot(now.goal[0] - now.at[0], now.goal[1] - now.at[1]) > (now.range ?? ARRIVE) + 1.2
}

/** How far a unit's edge is from another's, as the host's `edgeDistance` */
function edgeOf(x: number, z: number, radius: number, target: EntityState, def: UnitTypeDef): number {
	const { footprint } = def
	if (footprint)
		return Math.max(hypot(Math.max(Math.abs(x - target.x) - footprint.w / 2, 0), Math.max(Math.abs(z - target.z) - footprint.d / 2, 0)) - radius, 0)
	return Math.max(hypot(x - target.x, z - target.z) - def.radius - radius, 0)
}

/** The corner of a way that one at a point heads for: past each it stands on, or has gone by, coming from the one before */
function passed(walk: Walk, leg: number, x: number, z: number): number {
	const { corners } = walk
	while (leg < corners.length - 1) {
		const corner = corners[leg]
		const before = leg > 0 ? corners[leg - 1] : walk.from
		const dx = x - corner.x
		const dz = z - corner.z
		if (hypot(dx, dz) > 0.12 && dx * (corner.x - before.x) + dz * (corner.z - before.z) < 0) break
		leg++
	}
	return leg
}
