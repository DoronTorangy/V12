/**
 * Where and how a unit or a building stands each frame: the client's `UnitMotion.place` with no Babylon, written on
 * the unit's placement. Between the last two snapshots of the simulation (`alpha`), on the ground or the water, as
 * high as it flies, bobbing, thrown up and tumbling, on a leap's arc, lunging at a blow where it has no clip for
 * one, nudged by a heavy blow, facing the way it does, going up as it is built, and last as the game's code poses it.
 */
import { clamp, lerp, lerpAngle } from '@v12-engine/engine'
import type { EntityView, GameState } from '#client/client/GameState'
import type { Placement, UnitVisual } from './looks'

/** How high something that is thrown into the air gets */
const THROW_HEIGHT = 1.9
/** How high above the ground what flies is held when it is pulled down */
const GROUNDED_ALTITUDE = 0.35
/** Units per second something that flies is pulled down or lets itself up again */
const CLIMB = 7
/** Seconds a nudge away from a heavy blow takes, there and back */
const NUDGE_TIME = 0.18
/** Seconds something that was knocked down takes to get up */
export const RISE_TIME = 1.1

/** The ground the units stand on */
export interface UnitGround {
	heightAt(x: number, z: number): number
	waterHeightAt(x: number, z: number): number
}

/** What moves of a unit from frame to frame, beside its placement */
export interface Moving {
	entity: EntityView
	visual: UnitVisual
	place: Placement
	/** Whether it is drawn by a model with clips: it does not lunge */
	animated: boolean
	speed: number
	lunge: number
	thrown: number
	altitude: number
	/** How far above where it stands it is drawn: thrown up, or on a leap */
	lift: number
	/** How far it is raised by whoever placed it, over the rest (a prop's root raised: a ghost rising) */
	raised?: number
	/** How far it is sunk under that by whoever placed it (a prop going into the ground: an effect's rubble) */
	under?: number
	/** How far it is tipped down from level by whoever placed it, its front first, in radians (an effect's arrow on its way down) */
	tip?: number
	/** The way it stands whichever way it faces: what does not walk and aims with a joint of its model (`aiming.ts`) */
	stands?: number
	down?: boolean
	nudge?: { x: number; z: number; time: number }
	last?: { x: number; z: number }
}

export class UnitMotion {
	private readonly at = { x: 0, z: 0 }
	/** Milliseconds the world has been drawn moving: what bobs, rocks and poses go by */
	now = 0
	/** Units stand as they are put, no time passing for their poses (the editor's map) */
	still = false
	/** How a building goes up, on its placement: the units' view's (`UnitsView.goUp`); grown from a fifth of its height where nobody says */
	goUp?: (record: Moving) => void

	constructor(
		private readonly ground: UnitGround,
		private readonly state: Pick<GameState, 'registry'>
	) {}

	advance(dt: number): void {
		this.now += dt * 1000
	}

	/** How long the throw lasts that the entity is in */
	private throwDuration(record: Moving): number {
		const { registry } = this.state
		for (const id of record.entity.state.buffs ?? []) {
			const buff = registry.buff(id)
			if (buff.airborne) return buff.duration ?? 1
		}
		return 1
	}

	/** Follows what the buffs on an entity do to where it is drawn: thrown up, pulled down. Says whether it was knocked down or got up */
	updateBuffed(record: Moving, dt: number): 'fell' | 'rose' | undefined {
		const { registry } = this.state
		let airborne = false
		let grounded = false
		let down = false
		const buffs = record.entity.state.buffs
		if (buffs)
			for (const id of buffs) {
				const buff = registry.buff(id)
				if (buff.airborne) airborne = true
				if (buff.grounds) grounded = true
				if (buff.down) down = true
			}
		let changed: 'fell' | 'rose' | undefined
		if (down !== !!record.down) {
			record.down = down
			changed = down ? 'fell' : 'rose'
		}
		if (airborne || record.thrown > 0) record.thrown += dt
		if (!airborne && record.thrown >= this.throwDuration(record)) record.thrown = 0
		const motion = record.visual.motion
		const target = grounded ? (motion?.grounded ?? GROUNDED_ALTITUDE) : (record.visual.altitude ?? 0)
		record.altitude += Math.sign(target - record.altitude) * Math.min(Math.abs(target - record.altitude), (motion?.climb ?? CLIMB) * dt)
		return changed
	}

	/** Where it stands this frame, between the last two snapshots (`alpha`) */
	place(record: Moving, alpha: number, dt: number): void {
		const { ground } = this
		const { entity, place, visual } = record
		const { x, z } = entity.at(alpha, this.at)
		const floor = ground.heightAt(x, z)
		const flies = !!visual.altitude
		const throwTime = record.thrown > 0 ? Math.min(record.thrown / this.throwDuration(record), 1) : 0
		const motion = visual.motion
		const thrown = Math.sin(throwTime * Math.PI) * (motion?.thrown ?? THROW_HEIGHT)
		const { leap } = entity.state
		// a boat sits on the water, rocking a little, not on the bottom
		const afloat = entity.def.naval ? Math.max(ground.waterHeightAt(x, z) - floor, 0) + Math.sin(this.now / 900 + entity.id) * (motion?.rock ?? 0.06) : 0
		let base = floor + afloat
		let lift = 0
		if (leap) {
			const whole = Math.hypot(leap.to.x - leap.from.x, leap.to.z - leap.from.z) || 1
			const t = clamp(Math.hypot(x - leap.from.x, z - leap.from.z) / whole, 0, 1)
			base = Math.max(floor, lerp(ground.heightAt(leap.from.x, leap.from.z), ground.heightAt(leap.to.x, leap.to.z), t))
			lift = Math.sin(t * Math.PI) * leap.height
		}
		const raised = visual.model?.raise ?? 0
		const y = base + raised + (record.raised ?? 0) - (record.under ?? 0) + record.altitude + thrown + lift + (flies && !thrown ? Math.sin(this.now / 600 + entity.id) * (motion?.bob ?? 0.12) : 0)
		record.lift = y - floor - record.altitude - raised
		const roll = motion?.roll ?? 1
		place.pitch = (thrown ? Math.sin(throwTime * Math.PI) * 0.7 * roll : 0) + (record.tip ?? 0)
		place.roll = thrown ? Math.sin(throwTime * Math.PI * 2) * 0.35 * roll : 0
		const facing = record.stands ?? lerpAngle(entity.prevFacing, entity.facing, alpha)
		let offset = 0
		if (record.lunge > 0 && !record.animated && entity.def.stats.moveSpeed) offset = Math.sin(record.lunge * Math.PI) * (motion?.lunge ?? 0.3)
		let nudgeX = 0
		let nudgeZ = 0
		const { nudge } = record
		if (nudge) {
			nudge.time += dt
			if (nudge.time >= NUDGE_TIME) record.nudge = undefined
			else {
				const out = Math.sin((nudge.time / NUDGE_TIME) * Math.PI)
				nudgeX = nudge.x * out
				nudgeZ = nudge.z * out
			}
		}
		place.x = x + Math.sin(facing) * offset + nudgeX
		place.y = y
		place.z = z + Math.cos(facing) * offset + nudgeZ
		place.yaw = facing
		place.sx = place.sy = place.sz = entity.scale
		// going up: as its look says (a reveal is the shader's), grown from a fifth of its height where nothing does
		if (this.goUp) this.goUp(record)
		else if (entity.construction !== undefined) {
			const going = motion?.construction ?? 'grow'
			if (going === 'grow') place.sy *= 0.2 + 0.8 * entity.construction
			else if (typeof going === 'function') going(entity.construction, place)
		}
		visual.pose?.(entity, place, { dt: this.still ? 0 : dt, time: this.still ? 0 : this.now / 1000 })
	}
}
