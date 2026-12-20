/**
 * How each attack and cast of a unit looks, as data (`UnitLook.attacks`, `AbilityLook.cast`): which clip it plays
 * this time (in turn or at random, never the same twice running) and what is different while it carries a buff. The
 * client's `attackLooks.ts` where it is about clips, word for word (that file reads the client's `Animator`, which is
 * Babylon's): kept beside it while both renderers draw the game.
 */
import type { AttackLook, CastLook, ClipOrder, UnitLook } from '#client/client/looks'

/**
 * The look of one of a unit's attacks as it is now (`UnitLook.attacks`): its own, with what a buff the unit carries
 * changes laid over it (`AttackLook.whileBuff`: the first buff named that it carries; the shot field by field over its
 * shot). Nothing where the unit's look says nothing of that attack
 */
export function attackLookOf(visual: Pick<UnitLook, 'attacks'>, weapon = 0, buffs: readonly string[] = []): AttackLook | undefined {
	const own = visual.attacks?.[weapon]
	if (!own) return undefined
	const changes = own.whileBuff && buffs.length ? Object.entries(own.whileBuff).find(([buff]) => buffs.includes(buff))?.[1] : undefined
	if (!changes) return own
	const { whileBuff: _whileBuff, ...base } = own
	return { ...base, ...changes, ...((base.shot || changes.shot) && { shot: { ...base.shot, ...changes.shot } }) }
}

/** The clips a look names, as a list */
export const clipsOf = (clip: string | readonly string[] | undefined): readonly string[] =>
	clip === undefined ? [] : typeof clip === 'string' ? [clip] : clip

/**
 * Which of several clips plays next (`ClipOrder`): the one after the last in turn, or one at random (`random`, from 0
 * to 1) that is not the last. Never the same twice running where there are several. The place of the one to play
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
