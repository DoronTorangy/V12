/**
 * How a unit its enemies cannot see (invisible, camouflaged: `EntityView.unseen`) fades out and in (`UnseenLook`): to
 * see-through for its own side, to nothing before an enemy's eyes. Interrupted halfway it turns back from where it is
 */
import { smoothstep } from '@v12-engine/engine'
import type { UnseenLook } from '#client/client/looks'
import type { Rgb } from './looks'

/** A look with everything said */
export interface UnseenResolved {
	opacity: number
	out: number
	in: number
	/** The colour of its edges and how strong they are: strength 0 for none */
	rim: Rgb
	strength: number
	/** What is played as it fades out and as it comes back */
	fxOut?: string
	fxIn?: string
}

const OPACITY = 0.58
const OUT = 0.6
const IN = 0.35
const RIM: Rgb = [0.72, 0.88, 1]
const RIM_STRENGTH = 0.8
/** How tall a body the effects of a fade are made for: a taller unit's are that much bigger (`UnseenLook.fx`) */
export const UNSEEN_FX_HEIGHT = 1.8
/** How much of its bar a unit its own side sees faded keeps: it has to be read in a fight */
const BAR_OPACITY = 0.8

/** The view's look with the type's laid over it, and the client's own for what neither says */
export function unseenLookOf(view: UnseenLook | undefined, type: UnseenLook | undefined): UnseenResolved {
	const said = { ...view, ...type }
	const rim = said.rim === false ? undefined : { color: RIM, strength: RIM_STRENGTH, ...said.rim }
	const fx = typeof said.fx === 'string' ? { out: said.fx, in: said.fx } : said.fx
	return {
		opacity: said.opacity ?? OPACITY,
		out: said.out ?? OUT,
		in: said.in ?? IN,
		rim: rim?.color ?? RIM,
		strength: rim?.strength ?? 0,
		fxOut: fx?.out,
		fxIn: fx?.in
	}
}

/** What a unit is to the player at this screen: `seen` as it is, `faded` where only its side sees it, `gone` for its enemies */
export type UnseenState = 'seen' | 'faded' | 'gone'

/** How far a unit is into its fade */
export interface UnseenFade {
	state: UnseenState
	/** 0 whole, 1 faded as far as it goes: even in time, eased as it is drawn (`unseenShare`) */
	far: number
	/** How much of it is left at the end of the fade: its look's opacity for its own side, 0 for its enemies */
	least: number
}

/** A fade that is already where a state has it: nothing to see of the way there */
export function fadeAt(state: UnseenState, look: UnseenResolved): UnseenFade {
	return { state, far: state === 'seen' ? 0 : 1, least: state === 'gone' ? 0 : look.opacity }
}

const toward = (value: number, end: number, step: number): number => (value < end ? Math.min(value + step, end) : Math.max(value - step, end))

/** A fade `dt` seconds on towards a state, from wherever it is. Whether there is nothing left to do */
export function stepUnseen(fade: UnseenFade, state: UnseenState, look: UnseenResolved, dt: number): boolean {
	fade.state = state
	const end = state === 'seen' ? 0 : 1
	const least = state === 'gone' ? 0 : look.opacity
	// (whole, there is nothing to see of where it would fade to. Coming back, it goes on from where it had faded to)
	if (fade.far === 0) fade.least = least
	else if (end) fade.least = toward(fade.least, least, dt / (least < fade.least ? look.out : look.in))
	fade.far = toward(fade.far, end, dt / (end ? look.out : look.in))
	return fade.far === end && (!end || fade.least === least)
}

/** How much of a unit is drawn now, 0 to 1 */
export function unseenShare(fade: UnseenFade): number {
	return 1 - (1 - fade.least) * smoothstep(0, 1, fade.far)
}

/** How much of its bar and name is drawn now */
export function unseenBarShare(fade: UnseenFade): number {
	return 1 - (1 - (fade.least > 0 ? BAR_OPACITY : 0)) * smoothstep(0, 1, fade.far)
}

/** How strong its edges shine now */
export function unseenRim(fade: UnseenFade, look: UnseenResolved): number {
	return look.strength * smoothstep(0, 1, fade.far)
}
