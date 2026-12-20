import { swingTiming } from '@v12-engine/engine'
import type { AttackLook, CastLook, ModelDef, ShotDef } from '@v12-engine/client'
import { damagePointFromClip } from '#editor/editor/sides'
import { fitAboutHit } from '#editor/editor/sides'

/*
 * The Model view's Attack tab, worked out (items-and-spells plan, phase 9): an attack's swing as the simulation times
 * it at an attack speed (`swingTiming`) and its clip as the client fits it to the swing (`fitAboutHit`), the blow and
 * the backswing as places on the clip's timeline and back (a marker dragged), the blow from the clip's own `hit` mark,
 * and the looks the tab writes into looks.json (`LooksEntry.attacks`, `casts`) a field at a time. The timing is the
 * engine's (`AttackDef.damagePoint`, `recovery`: data.json), the look the client's (looks.json).
 */

/**
 * What a swing is worked out from
 *
 * @beta
 */
export interface SwingInput {
	/** Seconds from the start of the swing to the blow, at the type's own attack speed (`AttackDef.damagePoint`) */
	damagePoint: number
	/** Seconds it is held after the blow, at the type's own attack speed (`AttackDef.recovery`) */
	recovery?: number
	/** The type's own attacks a second (its `attackSpeed`) */
	base: number
	/** The attacks a second it is seen at: `base` for as it is made, more for a unit made faster */
	speed: number
	/** The clip's seconds at its own pace, where it plays one */
	length?: number
	/** Where the clip's blow is, 0..1 (its `hit` mark: `hitAtOf`) */
	hitAt?: number
	/** How fast the look plays its clip (`AttackLook.speed`): a factor on the fitted pace, or its own pace */
	lookSpeed?: number | 'fixed'
}

/**
 * A swing as the simulation times it and the clip as it is played to it, in seconds from the start of the swing
 *
 * @beta
 */
export interface SwingPlan {
	/** From one swing to the next */
	period: number
	/** From the start of the swing to the blow */
	swing: number
	/** The backswing: held after the blow */
	recovery: number
	/** The clip as played: to its blow, and to its end; whether it could not be fitted within the limits */
	clip?: { toHit: number; end: number; clamped: boolean; fixed: boolean }
}

/**
 * The swing of an attack at an attack speed, and its clip as the client plays it to it. Nothing for what does not attack
 *
 * @beta
 */
export function swingPlan(input: SwingInput): SwingPlan | undefined {
	const timing = swingTiming(input.damagePoint, input.base, input.speed, input.recovery)
	if (!timing) return undefined
	const plan: SwingPlan = { period: timing.period, swing: timing.swing, recovery: timing.recovery }
	if (input.length === undefined || !(input.length > 0)) return plan
	const hitAt = Math.min(Math.max(input.hitAt ?? 0.4, 0), 1)
	if (input.lookSpeed === 'fixed') return { ...plan, clip: { toHit: input.length * hitAt, end: input.length, clamped: false, fixed: true } }
	const fit = fitAboutHit(input.length, hitAt, timing.swing, timing.recovery || undefined, input.lookSpeed ?? 1)
	return { ...plan, clip: { toHit: fit.toHit, end: fit.left, clamped: fit.clamped, fixed: false } }
}

/**
 * How long the tab's timeline is, in seconds: the swing to the next, or the clip where it plays longer
 *
 * @beta
 */
export const timelineLength = (plan: SwingPlan): number => Math.max(plan.period, plan.clip?.end ?? 0, plan.swing + plan.recovery)

/** Seconds as the data keeps them: to the thousandth */
const thousandth = (value: number) => Math.round(value * 1000) / 1000

/**
 * The damage point a blow dragged to `at` seconds into the swing says, seen at `speed` attacks a second for a type of
 * `base`: what the simulation scales back to the swing's place (`swingTiming`)
 *
 * @beta
 */
export function damagePointAt(at: number, base: number, speed: number): number {
	return thousandth(Math.max(at, 0.01) * (speed / base))
}

/**
 * The recovery a backswing dragged to end at `at` seconds into the swing says: the time after the blow, scaled back as
 * the damage point is. None before the blow
 *
 * @beta
 */
export function recoveryAt(at: number, plan: SwingPlan, base: number, speed: number): number {
	return thousandth(Math.max(at - plan.swing, 0) * (speed / base))
}

/**
 * The damage point and recovery a clip says (`damagePointFromClip`): the blow at its `hit` mark, the backswing the rest,
 * at its look's pace. What From the clip writes
 *
 * @beta
 */
export function timingFromClip(model: ModelDef, clip: string, length: number, lookSpeed?: number | 'fixed'): { damagePoint: number; recovery: number } {
	const { damagePoint, recovery } = damagePointFromClip(model, clip, length, typeof lookSpeed === 'number' ? lookSpeed : 1)
	return { damagePoint, recovery }
}

/** A look with what is left out taken out: nothing for one that says nothing */
function clean<T extends object>(look: T): T | undefined {
	const out: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(look)) if (value !== undefined && !(Array.isArray(value) && !value.length)) out[key] = value
	return Object.keys(out).length ? (out as T) : undefined
}

/**
 * A type's attacks' looks with one of them changed (`LooksEntry.attacks`): the fields given over those of its place,
 * `undefined` taking one out, its shot field by field (`shot`), the places before it kept (empty where there were none).
 * Nothing where no attack says anything
 *
 * @beta
 */
export function withAttackLook(
	attacks: readonly AttackLook[] | undefined,
	place: number,
	change: Partial<Omit<AttackLook, 'shot'>> & { shot?: Partial<ShotDef> | null }
): AttackLook[] | undefined {
	const list: AttackLook[] = [...(attacks ?? [])]
	while (list.length <= place) list.push({})
	const { shot, ...rest } = change
	const before = list[place]
	const nextShot = shot === null ? undefined : shot ? clean({ ...before.shot, ...shot } as ShotDef) : before.shot
	list[place] = clean({ ...before, ...rest, shot: nextShot } as AttackLook) ?? {}
	while (list.length && !Object.keys(list[list.length - 1]).length) list.pop()
	return list.length ? list : undefined
}

/**
 * A type's casts' looks with one ability's changed (`LooksEntry.casts`): the fields given over its own, `undefined`
 * taking one out. Nothing where no cast says anything
 *
 * @beta
 */
export function withCastLook(casts: Readonly<Record<string, CastLook>> | undefined, ability: string, change: Partial<CastLook>): Record<string, CastLook> | undefined {
	const out: Record<string, CastLook> = { ...casts }
	const next = clean({ ...out[ability], ...change })
	if (next) out[ability] = next
	else delete out[ability]
	return Object.keys(out).length ? out : undefined
}

/**
 * Where a shot is, `t` (0..1) of the way from where it left to where it lands: on a line, risen by its `arc` (a part of
 * how far it goes) at the middle
 *
 * @beta
 */
export function shotAt(
	from: { x: number; y: number; z: number },
	to: { x: number; y: number; z: number },
	arc: number,
	t: number
): { x: number; y: number; z: number } {
	const far = Math.hypot(to.x - from.x, to.z - from.z)
	return {
		x: from.x + (to.x - from.x) * t,
		y: from.y + (to.y - from.y) * t + arc * far * 4 * t * (1 - t),
		z: from.z + (to.z - from.z) * t
	}
}
