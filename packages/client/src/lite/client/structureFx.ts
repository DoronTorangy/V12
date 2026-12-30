/**
 * The effects a look puts on what stands there: how it looks hurt (`UnitLook.damaged`: smoke under half its health, fire
 * under a quarter, each on while its health is under its share, both ways) and how it goes up (`ConstructionLook`: each
 * stage's effect and sound as it begins, what plays at each blow of a builder, what plays as it is done). Looks are asked
 * four times a second, so what a look decides in code (`damaged` as a function) may go by more than its health.
 */
import type { SessionEvent } from '@v12-engine/engine'
import type { FxHandle, FxPlay } from '#client/client/fx/types'
import type { EntityView } from '#client/client/GameState'
import type { ConstructionLook, ConstructionStage, DamagedStage, UnitLook } from '#client/client/looks'
import { risingOf } from '../units/construction'

/** Seconds between two looks at what is on */
const ASKED = 0.25
/** Seconds an effect of a stage takes to fade once it is off */
const FADE = 1
/** How far from a building's edge whoever works on it may stand, in cells */
const AT_WORK = 2.5
/** Looks after the budget ended effects in which none is played again: what was ended would be made and ended over and over */
const CALM = 8

type Look = Pick<UnitLook, 'damaged' | 'construction'>
type Playing = Pick<FxHandle, 'stop' | 'alive' | 'length'>

/** What they are played with: the lite client's */
export interface StructureFxHost {
	/** Everything the screen knows of, by id */
	readonly entities: ReadonlyMap<number, EntityView>
	lookOf(entity: EntityView): Look | undefined
	play(effect: NonNullable<DamagedStage['fx']>, options: FxPlay): Playing
	sound?(name: string, at: { x: number; z: number }): void
	/** Effects the budget has ended so far (`FxView.dropped`) */
	readonly dropped?: number
}

export class StructureFx {
	/** What plays of the stages that are on, by the entity and by the stage (its `id`, else its place in the list) */
	private readonly on = new Map<number, Map<string, Playing[]>>()
	private wait = 0
	/** How many effects the budget had ended at the last look, and how many looks more none is played again for it */
	private dropped = 0
	private calm = 0

	constructor(private readonly host: StructureFxHost) {}

	/** Once a frame */
	frame(dt: number): void {
		this.wait -= dt
		if (this.wait > 0) return
		this.wait = ASKED
		const dropped = this.host.dropped ?? 0
		if (dropped !== this.dropped) this.calm = CALM
		else if (this.calm > 0) this.calm--
		this.dropped = dropped
		for (const id of this.on.keys()) if (!this.host.entities.has(id)) this.end(id)
		for (const entity of this.host.entities.values()) this.look(entity)
	}

	/** What the simulation told: a builder's blow, a building done */
	hear(event: SessionEvent): void {
		if (event.type !== 'work' && event.type !== 'built') return
		const entity = this.host.entities.get(event.id)
		if (!entity) return
		if (event.type === 'built') this.once(entity, this.host.lookOf(entity)?.construction?.done)
		else {
			const working = this.siteOf(entity)?.working
			this.once(entity, working && { ...working, point: working.at })
		}
	}

	/** A stage of its going up begins (`UnitsOptions.onStage`) */
	stage(id: number, stage: ConstructionStage): void {
		const entity = this.host.entities.get(id)
		if (entity) this.once(entity, stage)
	}

	dispose(): void {
		for (const id of this.on.keys()) this.end(id)
	}

	/** Starts what its health has come under, and stops what it has come over */
	private look(entity: EntityView): void {
		const damaged = this.host.lookOf(entity)?.damaged
		if (!damaged && !this.on.has(entity.id)) return
		const health = entity.health / Math.max(entity.maxHealth, 1)
		// (what is going up has little health for being half built, not for being hurt)
		const stands = entity.construction === undefined && entity.health > 0
		const said = stands ? (typeof damaged === 'function' ? damaged(entity, health) : damaged) : undefined
		const now = this.on.get(entity.id) ?? new Map<string, Playing[]>()
		const kept = new Set<string>()
		said?.forEach((stage, i) => {
			if (health >= stage.below) return
			const key = stage.id ?? String(i)
			kept.add(key)
			const playing = now.get(key)
			if (playing) {
				// what goes on until it is stopped and has ended all the same was ended for the budget: a chimney smokes again
				if (this.calm === 0 && playing.some(cutShort)) {
					stop(playing)
					now.set(key, this.started(entity, stage))
				}
				return
			}
			now.set(key, this.started(entity, stage))
			if (stage.sound) this.host.sound?.(stage.sound, entity.pos)
		})
		for (const [key, playing] of now) {
			if (kept.has(key)) continue
			stop(playing)
			now.delete(key)
		}
		if (now.size) this.on.set(entity.id, now)
		else this.on.delete(entity.id)
	}

	private started(entity: EntityView, { fx, at, params }: DamagedStage): Playing[] {
		if (!fx) return []
		// (about its middle where it names no point)
		if (at === undefined) return [this.host.play(fx, { on: entity.id, params, offset: [0, entity.def.radius ?? 1, 0] })]
		return (typeof at === 'string' ? [at] : at).map((point) => this.host.play(fx, { on: entity.id, point, params }))
	}

	private once(entity: EntityView, said: Pick<ConstructionStage & DamagedStage, 'fx' | 'sound' | 'point' | 'params'> | undefined): void {
		if (said?.fx) this.host.play(said.fx, { on: entity.id, params: said.params, ...(said.point && { point: said.point }) })
		if (said?.sound) this.host.sound?.(said.sound, entity.pos)
	}

	/** How the building a worker is at goes up: the nearest of its side's that does */
	private siteOf(worker: EntityView): Omit<ConstructionLook, 'upgrade'> | undefined {
		let best: Omit<ConstructionLook, 'upgrade'> | undefined
		let nearest = Infinity
		for (const site of this.host.entities.values()) {
			if (site.construction === undefined || site.owner !== worker.owner) continue
			const { x, z, hw, hd } = site.rect
			const far = Math.max(Math.abs(worker.pos.x - x) - hw, Math.abs(worker.pos.z - z) - hd)
			if (far > AT_WORK || far >= nearest) continue
			nearest = far
			best = risingOf(site, this.host.lookOf(site)?.construction)?.look
		}
		return best
	}

	private end(id: number): void {
		for (const playing of this.on.get(id)?.values() ?? []) stop(playing)
		this.on.delete(id)
	}
}

const cutShort = (playing: Playing): boolean => !playing.alive && playing.length === Infinity

function stop(playing: Playing[]): void {
	for (const handle of playing) if (handle.alive) handle.stop({ mode: 'fade', fade: FADE })
}
