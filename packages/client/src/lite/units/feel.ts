/**
 * How hits feel on the screen (`GameView.feel`, `Feel`), on the renderer of our own: the client's `UnitFeel`
 * (`client/render/unitFeel.ts`) with no Babylon. Told the snapshot's events by `UnitsView` after its own (the clips a
 * swing starts are playing, so a streak knows its blow), before what died leaves; moved on every frame.
 *
 * - **A hit**: the game's hook first (`Feel.on`; `true` is the client doing none of its own), then, on what is drawn,
 *   the attack's own looks where it strikes (`AttackLook.impact` on the struck, `launch` where it was swung from, for
 *   an attack that shoots nothing), the flash (`UnitsView`'s), a flinch on a heavy hit (the reaction's clip, of one
 *   that does nothing else or whose own blow has landed: its next swing takes over from it) or a nudge away from the
 *   blow, and the hit-stop: the attacker and the struck held still on the screen for a moment on a critical strike, a kill or a
 *   heavy hit, times the player's setting (`client.hitStop`).
 * - **A critical strike**: the swing under way goes on as its attack's crit clip (`AttackLook.crit`), a shot that just
 *   left with one does the same for its shooter; a shake, a sound and words over the struck (`Feel.crit`) for whom
 *   they are said to. A killing blow the same by `Feel.kill`.
 * - **Blood**: a hit's and a death's, as the game and the type say (`blood.ts`).
 * - **A swing**: a streak behind a melee swing about its blow (`Feel.trails`, `AttackLook.trail`), on the effects'
 *   trails (`fx/marks.ts`' `SwingStreaks`), where it is near enough the camera.
 *
 * What it plays outside the units (the shake, the sounds, the words, the effects, the trails) is the client's, asked
 * through `UnitFeelHost`; what is not given is not played.
 */
import type { EntityView, GameState, StateChanges } from '#client/client/GameState'
import type { Feel, FeelHit } from '#client/client/feel'
import type { FxDef, FxPlay } from '#client/client/fx/types'
import type { FloatDef } from '#client/client/game/floats'
import type { DeathEvent, HitEvent, SwingTrailLook } from '#client/client/looks'
import type { FxTrails } from '../fx/trails'
import { SwingStreaks } from '../fx/marks'
import type { Rgb } from '../maths'
import { shotEffect } from '../projectiles/shotLooks'
import { attackLookOf } from './attackLooks'
import { Bleeding, type GameBlood } from './blood'
import type { CastEffect } from './castEffects'
import type { UnitRecord } from './UnitsView'

/** What the feel plays outside the units, the client's (each left out plays nothing) */
export interface UnitFeelHost {
	/** Shakes the view at a place, this strongly (the camera's `shake`) */
	shake?(x: number, z: number, strength: number): void
	/** Plays a sound at a place (the audio director's sounds) */
	sound?(name: string, at: { x: number; z: number }, volume?: number): void
	/** Puts words up over an entity (`client.floats.show`, of the kind `feel`) */
	float?(def: FloatDef | string, on: EntityView): void
	/** Plays an effect (the effects': `client.fx.play`): what it gives stops it, for what plays only as long as a cast (`castEffects.ts`) */
	fx?(effect: string | FxDef, options: FxPlay): CastEffect | void
	/** The effects' trails, the swings' streaks are drawn on: none draws none */
	trails?(): FxTrails | undefined
	/** How much of the hit-stop the player wants, 0 none to 1 all (`client.hitStop`): 1 when left out */
	hitStop?(): number
	/** How the game's units bleed (`GameView.units.blood`, `bloodFor`) */
	blood?: GameBlood
	/** Whether the player has blood on (`client.blood`): yes when left out */
	bleeds?(): boolean
	/** What the game's hook is given as its kit (`FeelHit.kit`) */
	kit?(): unknown
}

/** What the feel asks of the units' view */
export interface UnitFeelUnits {
	readonly state: GameState
	/** The record of a living entity drawn here */
	record(id: number): UnitRecord | undefined
	/** A colour laid over a unit, fading (the flash) */
	flash(record: UnitRecord, colour: Rgb, strength: number, time: number): void
	/** The swing under way goes on as another clip (on its bones where its copy has not got it baked) */
	finishWith(record: UnitRecord, clip: string): void
	/** Where a point of a unit's model is in the world now */
	point(id: number, name: string, out?: { x: number; y: number; z: number }, offset?: readonly [number, number, number]): { x: number; y: number; z: number } | undefined
	/** Where the camera is */
	eye(): readonly number[]
}

export class LiteUnitFeel {
	private streaks?: SwingStreaks
	/** The shots seen leave: a critical one makes its shooter's swing go on as its crit clip */
	private readonly shots = new Set<number>()
	private readonly bleeding?: Bleeding
	/** Seconds drawn so far, and when each last reacted to a blow (`ReactionFeel.every`) */
	private time = 0
	private readonly reacted = new WeakMap<UnitRecord, number>()

	constructor(
		private readonly feel: Feel,
		private readonly units: UnitFeelUnits,
		private readonly host: UnitFeelHost = {}
	) {
		const { fx } = host
		if (fx) this.bleeding = new Bleeding((effect, options) => fx(effect, options), host.blood)
	}

	/** How many streaks are drawn now */
	get streaking(): number {
		return this.streaks?.count ?? 0
	}

	/** What the snapshot's events do: swings begun (their streaks), hits and kills, shots that left with a critical strike */
	sync(changes: StateChanges): void {
		let deaths: Map<number, DeathEvent> | undefined
		for (const event of changes.events) if (event.type === 'death') (deaths ??= new Map()).set(event.id, event as DeathEvent)
		for (const event of changes.events) {
			if (event.type === 'attack') {
				const record = this.units.record(event.id)
				if (record) this.swung(record, event.weapon ?? 0)
			} else if (event.type === 'damage') this.hit(event, deaths?.get(event.id))
		}
		if (this.bleeding && this.host.bleeds?.() !== false) this.bleed(changes, deaths)
		this.critShots()
	}

	/** The blood of the snapshot's hits and deaths, of what is drawn: one that dies of a blow bleeds of its death alone */
	private bleed(changes: StateChanges, deaths: Map<number, DeathEvent> | undefined): void {
		for (const event of changes.events) {
			if (event.type !== 'damage' || deaths?.has(event.id)) continue
			const record = this.units.record(event.id)
			if (!record?.visible) continue
			this.bleeding!.hit(record.entity, record.visual, record.place, event, event.source === undefined ? undefined : this.units.state.entities.get(event.source)?.pos)
		}
		for (const event of deaths?.values() ?? []) {
			const record = this.units.record(event.id)
			if (record?.visible) this.bleeding!.death(record.entity, record.visual, record.place, event)
		}
	}

	/** A swing begun: a streak behind it, about its blow, where its attack is melee and the feel draws streaks */
	private swung(record: UnitRecord, weapon: number): void {
		const trails = this.feel.trails
		const { entity } = record
		// (a copy of the baked far off, as the client's crowds: none)
		if (!trails || !record.visible || record.body?.kind === 'crowd') return
		const attack = entity.def.attacks?.[weapon]
		if (!attack || attack.projectileSpeed) return
		const look = attackLookOf(record.visual, weapon, entity.state.buffs)
		if (look?.trail === false || (!look?.trail && !trails.melee)) return
		const drawn = this.host.trails?.()
		if (!drawn) return
		const streaks = (this.streaks ??= new SwingStreaks(drawn, { point: (id, name, offset) => this.units.point(id, name, undefined, offset) }))
		if (streaks.count >= trails.most) return
		// near enough the camera to be seen
		const eye = this.units.eye()
		const { x, y, z } = record.place
		if (Math.hypot(eye[0] - x, eye[1] - y, eye[2] - z) > trails.near) return
		const own: SwingTrailLook = look?.trail || {}
		const blow = record.body?.animator.pendingMarks().hit ?? entity.attackTiming(weapon)?.swing ?? 0.3
		const team = this.units.state.player(entity.owner)?.color
		streaks.swing(
			entity.id,
			{
				color: own.color ?? trails.color,
				width: own.width ?? trails.width,
				seconds: own.seconds ?? trails.seconds,
				at: own.at ?? trails.at,
				// (toward a blade's tip: along the hand's own axes, as the model turns it)
				offset: own.offset ?? trails.offset,
				alpha: own.alpha ?? trails.alpha
			},
			blow,
			team && [team[0], team[1], team[2]]
		)
	}

	/** A hit, and a kill where the blow was one: the game's hook first, then the client's feel and the attack's looks */
	private hit(event: HitEvent, death: DeathEvent | undefined): void {
		const { feel, units } = this
		const target = units.state.entities.get(event.id)
		const record = units.record(event.id)
		if (!target || !record) return
		const source = event.source === undefined ? undefined : units.state.entities.get(event.source)
		const attacker = event.source === undefined ? undefined : units.record(event.source)
		const weapon = event.attack ? (attacker?.weapon ?? 0) : undefined
		const killed = !!death && (death.killer === undefined || death.killer === event.source)
		const reaction = feel.reaction
		const heavy = (event.crit && (reaction?.crits ?? true)) || (target.maxHealth > 0 && event.amount >= target.maxHealth * (reaction?.heavy ?? 0.08))
		if (feel.on) {
			const told: FeelHit = { kind: killed ? 'kill' : 'hit', target, source, amount: event.amount, crit: event.crit, attack: event.attack, weapon, heavy, kit: this.host.kit?.() as FeelHit['kit'] }
			if (feel.on(told) === true) return
		}
		if (!record.visible) return
		// the attack's own looks where it strikes: what a blow leaves on what it struck, what plays where it was swung from
		if (weapon !== undefined && source && attacker) this.struck(attacker, source, record, weapon)
		if (feel.flash && target.isUnit) {
			const look = event.crit ? feel.flash.crit : feel.flash
			units.flash(record, look.color, look.strength, look.time)
		}
		if (reaction && heavy && !killed && target.isUnit) this.react(record, target, source, reaction)
		// a critical strike: the swing goes on as its crit clip, a pause, a shake, a sound
		let stop = heavy ? (feel.hitStop?.heavy ?? 0) : 0
		if (event.crit) {
			if (attacker && weapon !== undefined && !source?.def.attacks?.[weapon]?.projectileSpeed) this.critSwing(attacker, weapon)
			stop = Math.max(stop, feel.hitStop?.crit ?? 0)
			if (feel.crit && this.whose(feel.crit.who, target, source)) this.emphasise(feel.crit, target)
		}
		if (killed) {
			stop = Math.max(stop, feel.hitStop?.kill ?? 0)
			if (feel.kill && this.whose(feel.kill.who, target, source)) this.emphasise(feel.kill, target)
		}
		if (stop > 0) this.stop(stop, record, attacker)
	}

	/** What a blow of an attack leaves where it struck (`AttackLook.impact`) and plays where it was swung from (`launch`), for an attack that shoots nothing */
	private struck(attacker: UnitRecord, source: EntityView, record: UnitRecord, weapon: number): void {
		const play = this.host.fx
		if (!play || source.def.attacks?.[weapon]?.projectileSpeed) return
		const look = attackLookOf(attacker.visual, weapon, source.state.buffs)
		if (!look) return
		if (look.impact) {
			const { fx: effect, params, scale } = shotEffect(look.impact)
			play(effect, { on: record.entity.id, offset: [0, record.visual.height * 0.5, 0], params, scale, follow: false })
		}
		if (look.launch && attacker.visible) {
			const { fx: effect, params, scale } = shotEffect(look.launch)
			const point = look.from ?? look.shot?.from
			play(effect, { on: source.id, point, params, scale, offset: point ? undefined : [0, attacker.visual.height * 0.5, 0], follow: false })
		}
	}

	/** Whether an emphasis is for this hit: every one, a hero's, or the player's own */
	private whose(who: 'all' | 'heroes' | 'mine', target: EntityView, source: EntityView | undefined): boolean {
		if (who === 'all') return true
		if (who === 'heroes') return !!target.def.hero || !!source?.def.hero
		const me = this.units.state.playerId
		return target.owner === me || source?.owner === me
	}

	/** A shake, a sound and words over the struck (`EmphasisFeel`) */
	private emphasise(look: NonNullable<Feel['crit']>, target: EntityView): void {
		const { host } = this
		if (look.shake > 0) host.shake?.(target.pos.x, target.pos.z, look.shake)
		if (look.sound) host.sound?.(look.sound, target.pos, look.volume)
		if (look.float) host.float?.(look.float, target)
	}

	/** The attacker and the struck held still on the screen for a moment, times the player's setting */
	private stop(seconds: number, ...records: (UnitRecord | undefined)[]): void {
		const scaled = seconds * (this.host.hitStop?.() ?? 1)
		if (!(scaled > 0)) return
		for (const record of records) record?.body?.animator.hold(scaled)
	}

	/** The struck flinches (a clip, while it does nothing else or once its own blow has landed) or is nudged away from the blow */
	private react(record: UnitRecord, target: EntityView, source: EntityView | undefined, reaction: NonNullable<Feel['reaction']>): void {
		if (reaction.every > 0) {
			if (this.time - (this.reacted.get(record) ?? -Infinity) < reaction.every) return
			this.reacted.set(record, this.time)
		}
		if (reaction.clip && record.body?.animator.flinch(reaction.clip, reaction.whole)) return
		if (!(reaction.nudge > 0) || !source) return
		const dx = target.pos.x - source.pos.x
		const dz = target.pos.z - source.pos.z
		const length = Math.hypot(dx, dz)
		if (length < 1e-4) return
		record.nudge = { x: (dx / length) * reaction.nudge, z: (dz / length) * reaction.nudge, time: 0 }
	}

	/** The swing under way goes on as its attack's crit clip (`AttackLook.crit`), from that clip's blow */
	private critSwing(attacker: UnitRecord, weapon: number): void {
		const look = attackLookOf(attacker.visual, weapon, attacker.entity.state.buffs)
		if (look?.crit) this.units.finishWith(attacker, look.crit)
	}

	/** Shots that just left with a critical strike: their shooter's swing goes on as its crit clip */
	private critShots(): void {
		const { projectiles } = this.units.state
		for (const id of this.shots) if (!projectiles.has(id)) this.shots.delete(id)
		for (const projectile of projectiles.values()) {
			if (this.shots.has(projectile.id)) continue
			this.shots.add(projectile.id)
			if (!projectile.crit || projectile.source === undefined) continue
			const shooter = this.units.record(projectile.source)
			if (shooter) this.critSwing(shooter, shooter.weapon ?? 0)
		}
	}

	/** Every frame: the streaks follow their points */
	frame(dt: number): void {
		this.time += dt
		this.streaks?.frame(dt)
	}

	dispose(): void {
		this.streaks?.dispose()
		this.streaks = undefined
		this.shots.clear()
		this.bleeding?.dispose()
	}
}
