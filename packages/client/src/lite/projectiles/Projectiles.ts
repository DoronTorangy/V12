/**
 * What attacks send on their way, on the renderer of our own: the client's `Projectiles`
 * (`client/render/projectiles.ts`) as a renderer of the lite kit (`lite/kit`: `LiteFeatureRenderer`). Arrows,
 * cannonballs, bolts: they leave from whoever shot them and fly to whom they are after, or are lobbed onto a spot,
 * with a trail where the shooter's look says so.
 *
 * As the client's: a shot's look is its shooter's (`UnitLook.shot`, its attack's over it, each as a buff changes it,
 * the game's code over all: `shotFor`), by its kind where the shooter is out of sight; it leaves from the point of
 * the model the look names (`launch` otherwise) and flies as `flight.ts` says; the effect it carries
 * (`ShotDef.fx`) rides it and is let finish as it lands; what it lands with plays where it was last (`impact`, its
 * attack's, or what its effect's knobs name); what plays where it leaves from (`AttackLook.launch`); its trail is
 * the client's sparks (`Sparks`, which is plain data on the effects); a shot the game draws its own way
 * (`ShotDef.draw`) is flown and told where it is, handed the lite kit in the place of the client's.
 *
 * What is drawn: a ball of the kit's (a copy of one sphere in the shot's colour, lit as the client's ball), in the
 * place of an instance of Babylon's; a shot's own model (`ShotDef.model`) as the scenery draws a model's file
 * (`shotModels.ts`, where the host gives `models`), at its size and turned the way it goes, the ball until its file
 * is there, as on the client.
 */
import { lerp } from '@v12-engine/engine'
import type { FxHandle } from '#client/client/fx/types'
import type { EntityView, ProjectileView, StateChanges } from '#client/client/GameState'
import type { ShotDef, ShotDrawing, ShotFx, ShotSpin } from '#client/client/looks'
import { Sparks } from '#client/client/spells/particles'
import type { KitCopy, KitShapeSet } from '../kit/draw'
import type { LiteFeatureRenderer, LiteRendererFactory, LiteRenderKit } from '../kit/kit'
import { attackLookOf } from '../units/attackLooks'
import type { UnitVisual } from '../units/looks'
import { solid } from '../units/solids'
import { BALL, BALL_COLOUR, flyShot, launchShot, type ShotFlight } from './flight'
import type { ShotModelCopy, ShotModelsApi } from './shotModels'
import { attackShotOf, shotEffect, shotWhileBuffed } from './shotLooks'

/** What the shots ask of the client beside the kit: what a shooter looks like, and a place of its model */
export interface ProjectilesHost {
	/** The look an entity is drawn with now */
	visualOf(entity: EntityView): UnitVisual | undefined
	/** A type's look, for a shot whose shooter is out of sight */
	lookOf(type: string): UnitVisual | undefined
	/** A place of an entity's model as it is posed now (`ModelDef.points`, a node of its file) */
	point?(id: number, name: string): { x: number; y: number; z: number } | undefined
	/** What a shot's own model is drawn with (`shotModels.ts`): the ball for it where left out, said once */
	models?: ShotModelsApi
}

/** Something an attack sent on its way, as it is drawn */
interface Shot extends ShotFlight {
	/** What is drawn: a ball, or its model; none for a shot hidden, an effect alone, or drawn the game's way */
	copy?: KitCopy
	model?: ShotModelCopy
	/** How big the ball is, or the model */
	size: number
	/** How it turns over (`ShotDef.spin`), and how far it has by now, in radians */
	spin?: ShotSpin
	spun?: { whirl: number; tumble: number; roll: number }
	drawing?: ShotDrawing
	trail?: FxHandle
	/** Where the trail comes from: the same object for as long as the shot flies */
	at: { x: number; y: number; z: number }
	effect?: FxHandle
	impact?: ShotFx
	/** Plays what it leaves with, in its first frame */
	leaves?: () => void
}

export class LiteProjectiles implements LiteFeatureRenderer {
	private readonly shots = new Map<number, Shot>()
	private readonly sparks?: Sparks
	private readonly balls: KitShapeSet
	/** Which of its attacks each shooter swung last (`UnitTypeDef.attacks`, by place): what its shots look like */
	private readonly weapons = new Map<number, number>()
	private saidModel = false

	constructor(
		private readonly kit: LiteRenderKit,
		private readonly host: ProjectilesHost
	) {
		// (the effects' view is the client's `FxSystem` member for member: the sparks play on either)
		if (kit.fx) this.sparks = new Sparks(kit.fx as never)
		this.balls = kit.draw.shape('shot ball', () => solid('sphere'), { capacity: 64 })
	}

	/** The attack each shooter swung last: its shots are that attack's */
	sync(changes: StateChanges): void {
		for (const entity of changes.removed) this.weapons.delete(entity.id)
		for (const event of changes.events) if (event.type === 'attack') this.weapons.set(event.id, event.weapon ?? 0)
	}

	/** What an attack sent on its way starts to be drawn: a ball, with what it leaves behind */
	private launch(projectile: ProjectileView, x: number, z: number): Shot {
		const { kit, host } = this
		const source = projectile.source ?? -1
		// what it looks like is up to what fired it; by its kind, which comes with it: an archer out of sight still shoots arrows
		const shooter = kit.state.get(source)
		const drawn = kit.drawn(source)
		const visual = (shooter && drawn ? host.visualOf(shooter) : undefined) ?? host.lookOf(projectile.kind)
		const buffs = shooter?.state.buffs ?? []
		const weapon = this.weapons.get(source) ?? 0
		const decided = visual?.shotFor?.(projectile, shooter)
		const look: ShotDef | undefined = decided ? shotWhileBuffed(decided, buffs) : visual && attackShotOf(visual, weapon, buffs)
		const attack = visual && attackLookOf(visual, weapon, buffs)
		const model = !!look?.model && !look.draw && !look.hidden
		if (model && !host.models && !this.saidModel) {
			this.saidModel = true
			kit.log.warn('lite', `a shot's own model (${look!.model}): not on the lite path yet, a ball flies for it`)
		}
		// its model where its file is there: the ball until then
		const drawnModel = model ? host.models?.add(look!.model!) : undefined
		const seen = !!drawn?.visible
		// from the point of its model the look names, else its launch point (a staff's tip, a tower's top), where it has one
		const point = seen ? host.point?.(source, look?.from ?? 'launch') : undefined
		const flight = launchShot(
			x,
			z,
			(gx, gz) => kit.terrain.heightAt(gx, gz),
			{ tall: visual?.height, altitude: visual?.altitude, y: seen ? drawn!.y : undefined, point, facing: shooter?.facing },
			look?.arc
		)
		const size = drawnModel ? (look?.size ?? 1) : model ? BALL : (look?.size ?? BALL)
		const shot: Shot = { ...flight, size, at: { x: flight.x, y: flight.y, z: flight.z } }
		if (look?.spin) {
			shot.spin = look.spin
			shot.spun = { whirl: 0, tumble: 0, roll: 0 }
		}
		// an effect is its look where it names no model; the game's own drawing, or nothing: still flown, to be told where it is
		if (drawnModel) shot.model = drawnModel
		else if (!(look?.draw || look?.hidden || (look?.fx && !model)))
			shot.copy = this.balls.add({ x: shot.x, y: shot.y, z: shot.z, scale: size }, { colour: look?.color ?? BALL_COLOUR, glow: scaled(look?.color ?? BALL_COLOUR, 0.12) })
		if (look?.draw) shot.drawing = look.draw({ projectile, shooter, from: { x: shot.x, y: shot.y, z: shot.z }, kit: kit as never })
		if (look && !look.hidden) this.effects(shot, look)
		// where the shot names no landing of its own, its attack's (`AttackLook.impact`)
		if (look?.impact === undefined && attack?.impact) shot.impact = attack.impact
		// what plays where it leaves from (`AttackLook.launch`): a muzzle's flash, a bow's string
		if (attack?.launch && seen && kit.fx) {
			const { fx, params, scale } = shotEffect(attack.launch)
			const from = attack.from ?? look?.from
			const at = (from && host.point?.(source, from)) || point
			const spot = at ? { x: at.x, y: at.y, z: at.z } : { x: shot.x, y: shot.y, z: shot.z }
			// turned and tipped the way the shot goes, once that is known: a flash goes ahead of the muzzle
			shot.leaves = () => void kit.fx!.play(fx, { at: spot, params, scale, rotation: shot.yaw, pitch: shot.pitch })
		}
		const trail = look?.trail
		if (trail && this.sparks) {
			const { color, tint, count } = trail
			// as big as what leaves it: a burning cannonball trails more than an arrow
			const big = model ? Math.min(size, 1) : 0.4
			shot.trail = this.sparks.stream(shot.at as never, {
				color,
				tint,
				count,
				way: 'about',
				radius: big * 0.3,
				life: [0.2, 0.5],
				speed: [0.1, 0.8],
				size: [0.35 + big * 0.4, 0.6 + big * 0.9].map((part) => part * 0.5) as [number, number]
			})
		}
		this.shots.set(projectile.id, shot)
		return shot
	}

	/** The effect it carries, played where it leaves from, and the one it is to land with */
	private effects(shot: Shot, look: ShotDef): void {
		const { fx } = this.kit
		if (look.fx && fx) {
			const { fx: effect, params, scale } = shotEffect(look.fx)
			shot.effect = fx.play(effect, { at: { x: shot.x, y: shot.y, z: shot.z }, params, scale, rotation: shot.yaw, pitch: shot.pitch })
		}
		if (look.impact === false) return
		if (look.impact) shot.impact = look.impact
		else if (shot.effect) {
			// what the effect it carries says it lands with (`fireball`'s `impact`)
			const named = shot.effect.params.impact
			if (typeof named === 'string' && named) shot.impact = { fx: named, params: { size: shot.effect.params.impactSize ?? 1 } }
		}
	}

	/** It is gone: what it carries finishes, what it lands with plays where it was last */
	private land(shot: Shot): void {
		shot.effect?.stop()
		if (!shot.impact || !this.kit.fx) return
		const { fx: effect, params, scale } = shotEffect(shot.impact)
		this.kit.fx.play(effect, { at: { x: shot.x, y: shot.y, z: shot.z }, params, scale, rotation: shot.yaw })
	}

	frame(alpha: number, dt = 0): void {
		const { kit, host } = this
		const { state, terrain } = kit
		const ground = (x: number, z: number) => terrain.heightAt(x, z)
		for (const [id, shot] of this.shots) {
			if (state.projectiles.has(id)) continue
			this.land(shot)
			if (shot.trail) this.sparks?.release(shot.trail)
			shot.copy?.remove()
			shot.model?.remove()
			shot.drawing?.dispose()
			this.shots.delete(id)
		}
		for (const projectile of state.projectiles.values()) {
			const x = lerp(projectile.prevX, projectile.x, alpha)
			const z = lerp(projectile.prevZ, projectile.z, alpha)
			const shot = this.shots.get(projectile.id) ?? this.launch(projectile, x, z)
			const { from, to } = projectile
			let aim: Parameters<typeof flyShot>[5]
			if (!(from && to)) {
				const target = projectile.target ?? -1
				const drawn = kit.drawn(target)
				const entity = drawn?.visible ? state.get(target) : undefined
				if (drawn && entity) aim = { x: drawn.x, y: drawn.y, z: drawn.z, tall: host.visualOf(entity)?.height ?? 1.8 }
			}
			flyShot(shot, x, z, ground, from && to ? { from, to } : undefined, aim)
			shot.leaves?.()
			shot.leaves = undefined
			shot.at.x = shot.x
			shot.at.y = shot.y
			shot.at.z = shot.z
			shot.copy?.set({ x: shot.x, y: shot.y, z: shot.z, yaw: shot.yaw, pitch: shot.pitch, scale: shot.size })
			if (shot.spin && shot.spun) turnOver(shot.spun, shot.spin, dt)
			shot.model?.set(shot.x, shot.y, shot.z, shot.yaw, shot.pitch, shot.size, shot.spun)
			shot.drawing?.move(shot.at as never, { yaw: shot.yaw, pitch: shot.pitch })
			shot.effect?.move({ at: { x: shot.x, y: shot.y, z: shot.z }, rotation: shot.yaw, pitch: shot.pitch })
			shot.trail?.move({ at: shot.at })
		}
		host.models?.flush()
	}

	/** How many shots are drawn now */
	get count(): number {
		return this.shots.size
	}

	dispose(): void {
		for (const { copy, model, drawing, effect } of this.shots.values()) {
			copy?.remove()
			model?.remove()
			drawing?.dispose()
			effect?.stop({ mode: 'at-once' })
		}
		this.shots.clear()
		this.sparks?.dispose()
	}
}

const scaled = (colour: readonly [number, number, number], by: number): [number, number, number] => [colour[0] * by, colour[1] * by, colour[2] * by]

/** What has turned over so far, a frame on */
function turnOver(spun: NonNullable<Shot['spun']>, spin: ShotSpin, dt: number): void {
	const round = dt * Math.PI * 2
	spun.whirl += (spin.whirl ?? 0) * round
	spun.tumble += (spin.tumble ?? 0) * round
	spun.roll += (spin.roll ?? 0) * round
}

/** The shots as a renderer of the kit's (`LiteFeatures` runs it with the game's own) */
export const liteProjectiles =
	(host: ProjectilesHost): LiteRendererFactory =>
	(kit) =>
		new LiteProjectiles(kit, host)
