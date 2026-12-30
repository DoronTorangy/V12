/**
 * What is left where something died (`DeathDef.remains`): a model of the game's (bones, rubble, a wreck), standing
 * still where it stood and turned as it was, for its time (a minute), then sinking away. A unit's is laid as its body
 * starts to go, so a body that fades (`corpse.fade`) gives way to it; anything else's as it dies. View only: what blocks
 * the way is the rules'. Drawn as copies of the file, as the shots' models are (`ShotModels`), asked for with the looks'
 * other models (`remainsOf`): one whose file is not there yet is laid once it is, for what is left of its time.
 */
import type { DeathDef, DeathLook } from '#client/client/looks'
import type { ShotModelCopy, ShotModelsApi } from '../projectiles/shotModels'
import type { UnitVisual } from './looks'

/** Seconds what is left lies there, and then takes to sink away */
export const REMAINS_TIME = 60
export const REMAINS_FADE = 3
/** How many lie there at once at most: the oldest go first */
export const REMAINS_MOST = 160

type Left = NonNullable<DeathDef['remains']>

interface Laid {
	look: Left
	/** Whose they are, by the id of who died */
	of?: number
	at: { x: number; y: number; z: number; yaw: number; scale: number }
	/** How far down it goes to be out of sight */
	height: number
	time: number
	copy?: ShotModelCopy
}

export class Remains {
	private readonly laid: Laid[] = []

	constructor(private readonly models: ShotModelsApi) {}

	/** Lays a look's remains at a place; `scale`: how big what died was drawn, `height`: how tall, `of`: who, for `take` */
	lay(look: Left, at: { x: number; y: number; z: number; yaw: number; scale: number }, height: number, of?: number): void {
		if (this.laid.length >= REMAINS_MOST) this.laid.shift()!.copy?.remove()
		const one: Laid = { look, of, at: { ...at, scale: at.scale * (look.scale ?? 1) }, height, time: 0 }
		this.laid.push(one)
		this.place(one, 0)
	}

	/** What one left is taken away at once: who got up again leaves nothing where it lay */
	take(of: number): void {
		const index = this.laid.findIndex((one) => one.of === of)
		if (index >= 0) this.laid.splice(index, 1)[0].copy?.remove()
	}

	get count(): number {
		return this.laid.length
	}

	frame(dt: number): void {
		const { laid } = this
		for (let i = laid.length - 1; i >= 0; i--) {
			const one = laid[i]
			one.time += dt
			const past = one.time - (one.look.time ?? REMAINS_TIME)
			const fade = one.look.fade ?? REMAINS_FADE
			if (past >= fade) {
				one.copy?.remove()
				laid.splice(i, 1)
			} else if (past > 0 || !one.copy) this.place(one, Math.max(past, 0) / (fade || 1))
		}
		this.models.flush()
	}

	/** Where it lies, `gone` (0 to 1) of the way down */
	private place(one: Laid, gone: number): void {
		one.copy ??= this.models.add(one.look.model)
		const { x, y, z, yaw, scale } = one.at
		one.copy?.set(x, y - gone * one.height, z, yaw, 0, scale)
	}

	dispose(): void {
		for (const { copy } of this.laid) copy?.remove()
		this.laid.length = 0
	}
}

/** The models a look may leave behind, for loading them ahead */
export function remainsOf(visual: Pick<UnitVisual, 'death'> | undefined): string[] {
	const said = (look: DeathLook | undefined): string[] =>
		!look || typeof look === 'string' ? [] : [...(look.remains ? [look.remains.model] : []), ...Object.values(look.how ?? {}).flatMap(said)]
	return said(visual?.death)
}
