import type { EntityView } from './GameState'
import type { FloatDef } from './game/floats'
import type { SwingTrailLook } from './looks'
import type { Rgb } from './render/kit'
import type { LiteRenderKit as RenderKit } from '../lite/kit/kit'

/*
 * How hits feel on the screen (`GameView.feel`): the struck flash, flinch, the attacker and the struck pause a few
 * frames on a critical strike or a kill, a streak behind a swing, a shake and a sound for what is big. View only: the
 * simulation goes on as it does. On by default, each piece with its own values or off, and a hook for a game's own.
 */

/**
 * How the struck flashes (`FeelLook.flash`): a colour laid over its model for a moment, fading
 *
 * @beta
 */
export interface FlashFeel {
	/** The colour, 0..1 each: white when left out */
	color?: Rgb
	/** Seconds it lasts: 0.12 when left out */
	time?: number
	/** How strongly the colour is laid over it at first, 0..1: 0.35 when left out */
	strength?: number
	/** The same for a critical strike: stronger and warmer (`[1, 0.8, 0.45]`, 0.18 s, 0.7) where it says nothing */
	crit?: { color?: Rgb; time?: number; strength?: number }
}

/**
 * How the struck reacts to a heavy hit (`FeelLook.reaction`): a short flinch clip on its upper body, a nudge away from the
 * blow where it cannot. Nothing waits for a flinch: one is played only while the unit does nothing else or its own blow
 * has landed already, and its next swing takes over from it, on time and blended
 *
 * @beta
 */
export interface ReactionFeel {
	/** The flinch clip, by name: the shared characters' `Hit_A` when left out; `false` for a nudge always */
	clip?: string | false
	/** How far it is nudged away from what struck it, in world units: 0.12 when left out, 0 for none */
	nudge?: number
	/** What share of its health a hit must take to count as heavy: 0.08 when left out */
	heavy?: number
	/** Whether a critical strike always counts as heavy: yes when left out */
	crits?: boolean
	/** The whole body flinches where the unit stands, not its upper body alone (which it still is as it walks): no when left out */
	whole?: boolean
	/** Seconds between two reactions of a unit at least, so that one set upon by many does not only twitch: 0 when left out */
	every?: number
}

/**
 * How long the attacker and the struck pause on the screen (`FeelLook.hitStop`), in seconds: a few frames. Times the
 * player's setting (`hitStop`); the simulation goes on
 *
 * @beta
 */
export interface HitStopFeel {
	/** On a critical strike: 0.07 when left out, 0 for none */
	crit?: number
	/** On a killing blow: 0.09 when left out, 0 for none */
	kill?: number
	/** On a heavy hit (`ReactionFeel.heavy`): none when left out */
	heavy?: number
}

/**
 * The streaks behind melee swings (`FeelLook.trails`): the look of every weapon's where its `AttackLook.trail` says
 * nothing of a field, and how many are drawn
 *
 * @beta
 */
export interface TrailsFeel extends SwingTrailLook {
	/** Whether a melee attack whose look says nothing of a trail has one: yes when left out */
	melee?: boolean
	/** Drawn for swings this near the camera, in world units: 45 when left out */
	near?: number
	/** At most this many at once: 16 when left out */
	most?: number
}

/**
 * What a critical strike or a kill adds (`FeelLook.crit`, `FeelLook.kill`): a shake of the view, a sound layered over the
 * hit's, words floated over the struck
 *
 * @beta
 */
export interface EmphasisFeel {
	/** How hard the view shakes, about 1 for a big blast: 0.15 for a crit, 0.2 for a kill when left out, 0 for none */
	shake?: number
	/** A sound of the game's layered over the hit's, heard from the struck */
	sound?: string
	/** How loud the sound is, 0..1: 0.7 when left out */
	volume?: number
	/** Words floated over the struck (`FloatDef`, or just words): none when left out (the floats' `crit` is bigger already) */
	float?: FloatDef | string
	/**
	 * Whose: every one (`all`), those where a hero struck or died (`heroes`), or those where the player's own struck or
	 * were struck (`mine`). `all` for a crit, `heroes` for a kill when left out
	 */
	who?: 'all' | 'heroes' | 'mine'
}

/**
 * A hit or a kill as the feel is told it (`FeelLook.on`)
 *
 * @beta
 */
export interface FeelHit {
	/** A hit, or a killing blow */
	kind: 'hit' | 'kill'
	/** What was struck */
	target: EntityView
	/** What struck it, where the player sees it */
	source?: EntityView
	/** How much it took */
	amount: number
	/** Whether it was a critical strike */
	crit: boolean
	/** Whether an attack dealt it (not a spell) */
	attack: boolean
	/** Which of the source's attacks, where an attack dealt it */
	weapon?: number
	/** Whether it counts as heavy (`ReactionFeel.heavy`) */
	heavy: boolean
	/** The render kit: the models, the effects, the sounds */
	kit: RenderKit
}

/**
 * How hits feel on the screen (`GameView.feel`), each piece on by default with the values it says, `false` for none:
 * the struck flashes (`flash`), flinches or is nudged on a heavy hit (`reaction`), the attacker and the struck pause a few
 * frames on a crit or a kill (`hitStop`), a streak follows a melee swing (`trails`), and a crit and a kill shake the view
 * and sound (`crit`, `kill`). `false` for the whole of it off. View only: the simulation goes on as it does
 *
 * @beta
 */
export interface FeelLook {
	/** The struck flashes (`FlashFeel`) */
	flash?: FlashFeel | false
	/** The struck flinches or is nudged on a heavy hit (`ReactionFeel`) */
	reaction?: ReactionFeel | false
	/** The attacker and the struck pause on a crit or a kill (`HitStopFeel`) */
	hitStop?: HitStopFeel | false
	/** A streak behind a melee swing (`TrailsFeel`) */
	trails?: TrailsFeel | false
	/** What a critical strike adds (`EmphasisFeel`) */
	crit?: EmphasisFeel | false
	/** What a killing blow adds (`EmphasisFeel`) */
	kill?: EmphasisFeel | false
	/**
	 * Told every hit and killing blow first (`FeelHit`): the game's own feel. `true` says it is done with, and the client
	 * does none of its own for it
	 */
	on?: (hit: FeelHit) => boolean | void
}

/**
 * The feel as it is played, every value there: what `FeelLook` says, the client's where it says nothing, `undefined` for a
 * piece that is off
 *
 * @beta
 */
export interface Feel {
	flash?: Required<Omit<FlashFeel, 'crit'>> & { crit: Required<NonNullable<FlashFeel['crit']>> }
	reaction?: { clip: string | false; nudge: number; heavy: number; crits: boolean; whole: boolean; every: number }
	hitStop?: Required<HitStopFeel>
	trails?: { color: Rgb | 'team'; width: number; seconds: number; at: string; offset?: [number, number, number]; alpha: number; melee: boolean; near: number; most: number }
	crit?: Omit<EmphasisFeel, 'shake' | 'volume' | 'who'> & { shake: number; volume: number; who: 'all' | 'heroes' | 'mine' }
	kill?: Omit<EmphasisFeel, 'shake' | 'volume' | 'who'> & { shake: number; volume: number; who: 'all' | 'heroes' | 'mine' }
	on?: FeelLook['on']
}

/** The flinch clip of the shared characters (KayKit's) */
const FLINCH = 'Hit_A'

/**
 * The feel a game's view says (`GameView.feel`), with the client's values where it says nothing: every piece on, but
 * those it turns off. `false` turns all of it off
 *
 * @internal
 */
export function resolveFeel(look: FeelLook | false | undefined): Feel {
	if (look === false) return {}
	const given = look ?? {}
	const out: Feel = { on: given.on }
	if (given.flash !== false) {
		const flash = given.flash ?? {}
		out.flash = {
			color: flash.color ?? [1, 1, 1],
			time: flash.time ?? 0.12,
			strength: flash.strength ?? 0.35,
			crit: { color: flash.crit?.color ?? [1, 0.8, 0.45], time: flash.crit?.time ?? 0.18, strength: flash.crit?.strength ?? 0.7 }
		}
	}
	if (given.reaction !== false) {
		const reaction = given.reaction ?? {}
		out.reaction = { clip: reaction.clip ?? FLINCH, nudge: reaction.nudge ?? 0.12, heavy: reaction.heavy ?? 0.08, crits: reaction.crits ?? true, whole: reaction.whole ?? false, every: reaction.every ?? 0 }
	}
	if (given.hitStop !== false) {
		const stop = given.hitStop ?? {}
		out.hitStop = { crit: stop.crit ?? 0.07, kill: stop.kill ?? 0.09, heavy: stop.heavy ?? 0 }
	}
	if (given.trails !== false) {
		const trails = given.trails ?? {}
		out.trails = {
			color: trails.color ?? 'team',
			width: trails.width ?? 0.12,
			seconds: trails.seconds ?? 0.16,
			at: trails.at ?? 'handslot.r',
			offset: trails.offset,
			alpha: trails.alpha ?? 0.7,
			melee: trails.melee ?? true,
			near: trails.near ?? 45,
			most: trails.most ?? 16
		}
	}
	if (given.crit !== false) {
		const crit = given.crit ?? {}
		out.crit = { ...crit, shake: crit.shake ?? 0.15, volume: crit.volume ?? 0.7, who: crit.who ?? 'all' }
	}
	if (given.kill !== false) {
		const kill = given.kill ?? {}
		out.kill = { ...kill, shake: kill.shake ?? 0.2, volume: kill.volume ?? 0.7, who: kill.who ?? 'heroes' }
	}
	return out
}
