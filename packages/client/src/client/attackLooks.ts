import { hitAtOf } from './Animator'
import type { AttackLook, CastLook, ClipOrder, ModelDef, ShotDef, ShotFx, UnitLook } from './looks'
import type { FxDef, FxParams } from './fx/types'

/*
 * How each attack and cast of a unit looks, as data (`UnitLook.attacks`, `AbilityLook.cast`): which clip it plays this
 * time (in turn or at random, never the same twice running), what is different while it carries a buff, and the damage
 * point a clip's `hit` mark says. View only: the simulation keeps its own timing.
 */

/**
 * The look of one of a unit's attacks as it is now (`UnitLook.attacks`): its own, with what a buff the unit carries
 * changes laid over it (`AttackLook.whileBuff`: the first buff named that it carries; the shot field by field over its
 * shot). Nothing where the unit's look says nothing of that attack
 *
 * @beta
 */
export function attackLookOf(visual: Pick<UnitLook, 'attacks'>, weapon = 0, buffs: readonly string[] = []): AttackLook | undefined {
	const own = visual.attacks?.[weapon]
	if (!own) return undefined
	const changes = own.whileBuff && buffs.length ? Object.entries(own.whileBuff).find(([buff]) => buffs.includes(buff))?.[1] : undefined
	if (!changes) return own
	const { whileBuff: _whileBuff, ...base } = own
	return { ...base, ...changes, ...((base.shot || changes.shot) && { shot: { ...base.shot, ...changes.shot } }) }
}

/**
 * A shot's look as it is now: its own, with what a buff the shooter carries changes laid over it (`ShotDef.whileBuff`:
 * any field, the first buff named that it carries)
 *
 * @beta
 */
export function shotWhileBuffed(shot: ShotDef | undefined, buffs: readonly string[] = []): ShotDef | undefined {
	if (!shot?.whileBuff || !buffs.length) return shot
	const changes = Object.entries(shot.whileBuff).find(([buff]) => buffs.includes(buff))?.[1]
	return changes ? { ...shot, ...changes } : shot
}

/**
 * What a unit shoots with one of its attacks: its attack's shot (`AttackLook.shot`) over its own (`UnitLook.shot`) field
 * by field, each as a buff it carries changes it. `shotFor` in code says over both, where it says
 *
 * @beta
 */
export function attackShotOf(visual: Pick<UnitLook, 'attacks' | 'shot'>, weapon = 0, buffs: readonly string[] = []): ShotDef | undefined {
	const look = attackLookOf(visual, weapon, buffs)
	const own = shotWhileBuffed(visual.shot, buffs)
	if (!look?.shot) return own
	return shotWhileBuffed(own ? { ...own, ...look.shot, whileBuff: look.shot.whileBuff ?? own.whileBuff } : look.shot, buffs)
}

/**
 * An effect of a look in one shape (`ShotFx`): what plays, its knobs, how big
 *
 * @internal
 */
export const shotEffect = (effect: ShotFx): { fx: string | FxDef; params?: FxParams; scale?: number } =>
	typeof effect === 'object' && 'fx' in effect ? effect : { fx: effect }

/** The clips a look names, as a list */
export const clipsOf = (clip: string | readonly string[] | undefined): readonly string[] =>
	clip === undefined ? [] : typeof clip === 'string' ? [clip] : clip

/**
 * Which of several clips plays next (`ClipOrder`): the one after the last in turn, or one at random (`random`, from 0
 * to 1) that is not the last. Never the same twice running where there are several. The place of the one to play
 *
 * @beta
 */
export function nextClip(count: number, order: ClipOrder = 'turn', last = -1, random: number = Math.random()): number {
	if (count <= 1) return 0
	if (order === 'random') {
		// one of the others: the last left out of the draw
		const pick = Math.min(Math.floor(random * (last >= 0 && last < count ? count - 1 : count)), count - 1)
		return last >= 0 && last < count && pick >= last ? pick + 1 : pick
	}
	return last >= 0 ? (last + 1) % count : 0
}

/**
 * The clips a unit has played of each of its looks' lists, by what the list is of (`attack:0`, `cast:fireball`): the
 * place of the last of each, for the next to take its turn (`nextClip`). One for each unit drawn
 *
 * @beta
 */
export class ClipTurns {
	private readonly last = new Map<string, number>()

	/** The clip of a list to play now, by what the list is of: in its turn or at random, never the last again */
	pick(key: string, clips: readonly string[], order?: ClipOrder, random?: number): string | undefined {
		if (!clips.length) return undefined
		const index = nextClip(clips.length, order, this.last.get(key) ?? -1, random)
		this.last.set(key, index)
		return clips[index]
	}
}

/**
 * The clips the looks of a unit type swing and cast with, besides its model's kinds: what a crowd of it bakes, to play
 * them far off as well (`bakeFrames`). Its attacks' clips and crit clips (and those of their buffs'), and the clips of
 * the casts given
 *
 * @beta
 */
export function clipsOfLook(visual: Pick<UnitLook, 'attacks'>, casts: readonly (CastLook | undefined)[] = []): string[] {
	const out = new Set<string>()
	for (const attack of visual.attacks ?? []) {
		for (const look of [attack, ...Object.values(attack.whileBuff ?? {})]) {
			for (const clip of clipsOf(look.clip)) out.add(clip)
			if (look.crit) out.add(look.crit)
		}
	}
	for (const cast of casts) for (const clip of clipsOf(cast?.clip)) out.add(clip)
	return [...out]
}

/**
 * The timing of an attack a clip says (`AttackDef.damagePoint`, `recovery`), so the swing and the blow agree: the blow
 * at the clip's `hit` mark (`ClipDef.marks`; two fifths in where it has none), the backswing the rest of it. `length` is
 * the clip's seconds at its own pace (`Animator.seconds`), `speed` how much faster it is to be played (`AttackLook.speed`).
 * What the editor's Attack tab writes with From the clip; the simulation keeps its own numbers, so games stay in step
 *
 * @beta
 */
export function damagePointFromClip(
	model: ModelDef,
	clip: string,
	length: number,
	speed = 1
): { damagePoint: number; recovery: number; hitAt: number } {
	const hitAt = hitAtOf(model, clip)
	const factor = speed > 0 && Number.isFinite(speed) ? speed : 1
	const seconds = Math.max(length, 0) / factor
	const round = (value: number) => Math.round(value * 1000) / 1000
	return { damagePoint: round(seconds * hitAt), recovery: round(seconds * (1 - hitAt)), hitAt }
}
