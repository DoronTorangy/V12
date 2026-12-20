import type { Vec2 } from '@v12-engine/engine'
import type { Cut } from '#client/client/cinematic'
import type { CinematicPicture } from '#client/client/picture'
import type { Ease } from '#client/client/viewTimers'
import type { MapPictureLook } from '#client/client/maps/looks'

/*
 * The picture in a cinematic (cinematic plan B5): its grade (exposure, contrast, saturation, a tint, a look-up table),
 * bloom, sharpening, a vignette; and what only a cinematic asks of the lens: depth of field on a unit or at a distance,
 * film grain, chromatic aberration. Laid over the picture the game and the map give (`WorldPicture.cinematic`), eased
 * on the cut's clock, and taken away when the cinematic is over: the map's picture comes back exactly as it was.
 * Where the picture is not finished at all (the quality's `picture` off), none of it shows, and the cut says so once.
 *
 * In code: `cut.picture.grade`, `bloom`, `sharpen`, `vignette`, `focus`, `grain`, `aberration`, `reset`. In data: the
 * picture lane's keys, sampled between.
 */

/** The numbers of a look a cinematic eases */
export const PICTURE_NUMBERS = [
	'exposure',
	'contrast',
	'saturation',
	'tintAmount',
	'gradeAmount',
	'bloom',
	'bloomThreshold',
	'bloomSpread',
	'vignette',
	'sharpen'
] as const

/**
 * What the stage's picture is to a cinematic (`Stage.picture`): the cinematic's say as it is (`get`), set whole or in
 * parts (`set`), taken away (`reset`), the look the game and the map give beneath it (`now`), and whether the picture
 * is finished at all
 *
 * @beta
 */
export interface StagePicture {
	/** Returns the picture state the cinematic has set (its grade, lens and effects) */
	get(): CinematicPicture
	/** Sets the cinematic's picture state, whole or in parts */
	set(state: CinematicPicture): void
	/** Takes the cinematic's picture state away, back to the look the game and the map give */
	reset(): void
	/** Returns the look the game and the map give beneath the cinematic's picture state */
	now(): MapPictureLook
	/** Whether the picture is finished at all, with nothing left to settle */
	finished(): boolean
}

/**
 * Two looks `t` of the way: the numbers and the tint eased, the rest the one being reached's once on the way
 *
 * @internal
 */
export function betweenLooks(from: MapPictureLook, to: MapPictureLook, t: number): MapPictureLook {
	const out: MapPictureLook = { ...from, ...to }
	for (const key of PICTURE_NUMBERS) {
		const a = from[key]
		const b = to[key]
		if (a !== undefined && b !== undefined) out[key] = a + (b - a) * t
	}
	if (from.tint && to.tint) out.tint = from.tint.map((value, i) => value + (to.tint![i] - value) * t) as [number, number, number]
	if (t <= 0) {
		if (to.tone !== undefined) out.tone = from.tone
		if (to.grade !== undefined) out.grade = from.grade
	}
	return out
}

/**
 * The picture as a script drives it (`cut.picture`): see the top of this file. Each call eases from where the
 * picture is to what is asked over `seconds` on the cut's clock, and settles when it is there
 *
 * @beta
 */
export class CutPicture {
	private told = false

	constructor(private readonly cut: Cut) {}

	/** The cinematic's say over the picture now */
	get state(): CinematicPicture {
		return this.cut.stage.picture?.get() ?? {}
	}

	/**
	 * The grade: exposure, contrast, saturation, a tint and how much, a look-up table (`grade`, a path of the game's
	 * files) and how much, the tone mapping. What it does not name stays as it is
	 */
	grade(
		look: Pick<MapPictureLook, 'exposure' | 'contrast' | 'saturation' | 'tint' | 'tintAmount' | 'grade' | 'gradeAmount' | 'tone'>,
		seconds = 1,
		ease?: Ease | string
	): Promise<void> {
		return this.look(look, seconds, ease)
	}

	/** Light bleeding round what is bright: how much (0 none), above what brightness (0.9), how far (1) */
	bloom(amount: number, seconds = 0.5, options: { threshold?: number; spread?: number } = {}): Promise<void> {
		return this.look(
			{
				bloom: amount,
				...(options.threshold !== undefined && { bloomThreshold: options.threshold }),
				...(options.spread !== undefined && { bloomSpread: options.spread })
			},
			seconds
		)
	}

	/** The picture's edges made crisper: 0 none, 1 a lot */
	sharpen(amount: number, seconds = 0.5): Promise<void> {
		return this.look({ sharpen: amount }, seconds)
	}

	/** The picture's edges darker: how much (0 none, 1 a lot), in what colour */
	vignette(amount: number, seconds = 0.5, color?: [number, number, number]): Promise<void> {
		return this.look({ vignette: amount, ...(color && { vignetteColor: color }) }, seconds)
	}

	/**
	 * Depth of field: the picture sharp on a unit (a name or a ref, or `{ entity }`: found each frame as it moves), at a spot, or at a
	 * distance from the camera (a number), blurred before and behind it, the more for a smaller `aperture` (the f-stop: 1.4 when left
	 * out). Null lets go of it. Its aperture eases over `seconds`; where it is sharp moves at once
	 */
	focus(
		on: string | number | Vec2 | { entity: number } | null,
		options: { aperture?: number; seconds?: number; ease?: Ease | string } = {}
	): Promise<void> {
		const picture = this.cut.stage.picture
		this.warnIfOff()
		if (on === null) {
			picture?.set({ focus: null })
			return this.cut.wait(0)
		}
		const at = this.targetOf(on)
		const from = picture?.get().focus?.aperture ?? 16
		const to = options.aperture ?? 1.4
		const base = { ...(at ? { at } : {}), ...(typeof on === 'number' && !at && { distance: on }) }
		return this.cut.tween(options.seconds ?? 0.5, (t) => picture?.set({ focus: { ...base, aperture: from + (to - from) * t } }), options.ease)
	}

	/** Film grain: how much (0 none, 1 a lot) */
	grain(amount: number, seconds = 0.5): Promise<void> {
		return this.ease('grain', amount, seconds)
	}

	/** The colours split at the picture's edges, as a cheap lens does: how much (0 none, 1 a lot) */
	aberration(amount: number, seconds = 0.5): Promise<void> {
		return this.ease('aberration', amount, seconds)
	}

	/** The picture as the game and the map have it again, over `seconds` (at once when 0) */
	reset(seconds = 0): Promise<void> {
		const picture = this.cut.stage.picture
		if (!picture || seconds <= 0) {
			picture?.reset()
			return this.cut.wait(0)
		}
		const state = picture.get()
		// the map's own look, to ease back to: what it is under the cinematic's
		const plain = picture.now()
		const from = state.look ?? {}
		const to: MapPictureLook = {}
		for (const key of Object.keys(from) as (keyof MapPictureLook)[]) (to as Record<string, unknown>)[key] = plain[key]
		return this.cut
			.tween(seconds, (t) => {
				picture.set({ look: betweenLooks(from, to, t), grain: (state.grain ?? 0) * (1 - t), aberration: (state.aberration ?? 0) * (1 - t) })
			})
			.then(() => picture.reset())
	}

	/** Eases the look the cinematic lays over the picture to `look`, from the picture as it is */
	private look(look: MapPictureLook, seconds: number, ease?: Ease | string): Promise<void> {
		const picture = this.cut.stage.picture
		this.warnIfOff()
		if (!picture) return this.cut.wait(seconds)
		const now = picture.now()
		const own = picture.get().look ?? {}
		// from what shows now for every field asked: the cinematic's, else the map's
		const from: MapPictureLook = {}
		for (const key of Object.keys(look) as (keyof MapPictureLook)[]) (from as Record<string, unknown>)[key] = own[key] ?? now[key]
		return this.cut.tween(seconds, (t) => picture.set({ look: { ...picture.get().look, ...betweenLooks(from, look, t) } }), ease)
	}

	private ease(key: 'grain' | 'aberration', amount: number, seconds: number): Promise<void> {
		const picture = this.cut.stage.picture
		this.warnIfOff()
		const from = picture?.get()[key] ?? 0
		return this.cut.tween(seconds, (t) => picture?.set({ [key]: from + (amount - from) * t }))
	}

	private targetOf(on: string | number | Vec2 | { entity: number }): { entity: number } | Vec2 | undefined {
		if (typeof on === 'object') return 'entity' in on ? { entity: on.entity } : { x: on.x, z: on.z }
		if (typeof on === 'number') return undefined
		const entity = this.cut.entity(on)
		if (entity === undefined) this.cut.log.warn('cinematic', `nothing to focus on: "${on}" is not here`, { focus: on })
		return entity === undefined ? undefined : { entity }
	}

	/** Said once a cinematic: the picture is not finished here, so what it asks of it does not show */
	warnIfOff(): void {
		const picture = this.cut.stage.picture
		if (this.told || !picture || picture.finished()) return
		this.told = true
		this.cut.log.info('cinematic', 'the picture is not finished at this quality (picture off): its grade, bloom and lens do not show', {})
	}
}
