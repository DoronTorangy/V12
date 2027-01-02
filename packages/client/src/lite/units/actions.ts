/**
 * What a unit plays once as the simulation says it does something: the client's `UnitMotion.attack`, `act` and
 * `casting` (`render/unitMotion.ts`) with no Babylon, as far as they choose a clip and time it.
 *
 * - **An attack** plays the clip of its weapon's look (`UnitLook.attacks[weapon]`: one, or several taking turns, as
 *   a buff the unit carries changes them), the game's code over it (`attackClip`), the model's `attack` otherwise;
 *   timed about its blow: the swing's windup before the clip's `hit` mark, its recovery after (`attackTiming`, the
 *   simulation's damage point), by the look's factor (`speed`, or `fixed`: at the clip's own pace). What shoots as it
 *   walks is not cut short by walking.
 * - **A cast** plays the clip the game's code says (`castClip`), else the model's for the ability (`casts`; `''`: no
 *   gesture), else the cast's look (the ability's, the unit's own over it): over the model's time for it
 *   (`castTimes`), else fitted to the windup; with neither a clip, the model's `channel` while it winds up and its
 *   `cast` as it goes off. A cast that began with a windup is not played again as it goes off.
 * - **Work** plays the model's `work`.
 *
 * What has no model, or none yet, lunges instead (not what shoots).
 * What plays on the caster meanwhile (`CastLook.fx`) is `castEffects.ts`'. TODO(effects): its sound (`CastLook.sound`).
 */
import type { EntityView } from '#client/client/GameState'
import type { CastLook, ClipOrder, ModelDef } from '#client/client/looks'
import type { Animator } from './Animator'
import { attackLookOf, ClipTurns, clipsOf } from './attackLooks'
import type { BakedAnimator } from './bake'
import type { UnitVisual } from './looks'

/** What acts: a unit as far as its actions read and write it */
export interface Acting {
	entity: EntityView
	visual: UnitVisual
	/** The model it is drawn with */
	model?: ModelDef
	/** 1 right after an attack started, decays to 0 */
	lunge: number
	/** Which of its attacks it swung last */
	weapon?: number
	/** The clips of its looks' lists it played last, for the next to take its turn */
	turns?: ClipTurns
	/** The ability whose cast it has started to play, and until when that counts (milliseconds of the drawn world) */
	cast?: { ability: string; until: number }
	/** The swing under way has its blow told by its clip's `hit` mark, once it is reached */
	blow?: boolean
	/** Where one shown where it is predicted to be was as the swing it is at began (`staysToStrike`) */
	swungAt?: { x: number; z: number }
}

type Plays = Animator | BakedAnimator

/** The clip of a look's list to play now: in turn or at random, never the last again */
function pick(record: Acting, key: string, clip: string | readonly string[] | undefined, order: ClipOrder | undefined): string | undefined {
	const clips = clipsOf(clip)
	if (!clips.length) return undefined
	if (clips.length === 1) return clips[0]
	record.turns ??= new ClipTurns()
	return record.turns.pick(key, clips, order)
}

/**
 * Swings or shoots with the attack at that place, the blow landing when the simulation says it does. `target`: what
 * it is at, where the player sees it. Says the clip its look chose (nothing: the model's own)
 */
export function attack(record: Acting, animator: Plays | undefined, target: EntityView | undefined, weapon = 0): string | undefined {
	const { entity, visual } = record
	record.weapon = weapon
	const def = entity.def.attacks?.[weapon]
	if (!animator) {
		// what shoots does not lunge
		if (!def?.projectileSpeed) record.lunge = 1
		return undefined
	}
	const timing = entity.attackTiming(weapon)
	const look = attackLookOf(visual, weapon, entity.state.buffs)
	const clip = visual.attackClip?.(entity, target) ?? pick(record, `attack:${weapon}`, look?.clip, look?.order)
	animator.play('attack', timing?.period, timing?.swing, clip, { recovery: timing?.recovery, walks: !!def?.onTheMove, speed: look?.speed })
	// the blow told where the clip's mark puts it, except a shot's: that is heard when it arrives
	record.blow = !def?.projectileSpeed && animator.marking('hit')
	return clip
}

/** How far one goes off from where it swings before that is a walk, in cells: more than what is predicted is evened out by */
const SWUNG_OFF = 0.3

/**
 * Whether one shown where it is predicted to be still stands to strike: until its blow, evened out by a little where the
 * host had it a little elsewhere, it is not walking, and that cuts no swing. Gone off a step from where it swings, it is
 */
export function staysToStrike(record: Acting, winding: boolean): boolean {
	const { pos, predicted } = record.entity
	if (!winding || !predicted) {
		record.swungAt = undefined
		return false
	}
	const at = (record.swungAt ??= { x: pos.x, z: pos.z })
	return Math.hypot(pos.x - at.x, pos.z - at.z) < SWUNG_OFF
}

/** Its swing called off before the blow: the attack cut at once, back to what it keeps doing */
export function attackCancelled(record: Acting, animator: Plays | undefined): void {
	if (animator) animator.cancelAttack()
	else record.lunge = 0
}

/** Does something once: works. What has no clips for it lunges forward */
export function act(record: Acting, animator: Plays | undefined, kind: 'work' | 'cast' | 'channel', seconds?: number): void {
	if (animator) animator.play(kind, seconds)
	else record.lunge = 1
}

/** An ability's look of casting (`general`), with the unit's own for it over it */
export function castLookOver(visual: UnitVisual, ability: string, general: CastLook | undefined): CastLook | undefined {
	const own = visual.casts?.[ability]
	return own ? { ...general, ...own } : general
}

/**
 * Plays what casting an ability looks like. With `windup` it has started and goes off that many seconds from now:
 * the clip is timed to it, and is not started again when it does go off. `now`: milliseconds of the drawn world;
 * `general`: the ability's own look of casting. Says the clip chosen, `''` for a cast with no gesture, nothing where
 * the model's own kind was played or nothing was
 */
export function casting(
	record: Acting,
	animator: Plays | undefined,
	ability: string,
	windup: number | undefined,
	level: number | undefined,
	now: number,
	general?: CastLook
): string | undefined {
	const { entity, visual, model } = record
	// the game's code first, then the model's for this ability, then the ability's look
	const decided = visual.castClip?.(entity, ability, level) ?? model?.casts?.[ability]
	// said to go off without a gesture
	if (decided === '') return ''
	if (windup === undefined) {
		const begun = record.cast?.ability === ability && now < record.cast.until
		record.cast = undefined
		if (begun) return undefined
	} else record.cast = { ability, until: now + (windup + 0.5) * 1000 }
	const cast = castLookOver(visual, ability, general)
	const clip = decided ?? pick(record, `cast:${ability}`, cast?.clip, cast?.order)
	const seconds = model?.castTimes?.[ability]
	const options = { speed: cast?.speed }
	if (!animator) record.lunge = 1
	else if (clip && seconds) animator.play('cast', seconds, undefined, clip, options)
	else if (clip) animator.play('cast', undefined, windup, clip, options)
	else animator.play(windup === undefined ? 'cast' : 'channel', windup, undefined, undefined, options)
	return clip
}
