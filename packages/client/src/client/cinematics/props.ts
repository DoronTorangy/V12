import { type ClipOptions } from '#client/client/Animator'

/*
 * A prop of a cinematic (cinematic plan B6): a model placed in the scene for the cinematic alone, no unit of the game's,
 * drawn from the model library as a unit's character is (its own skeleton and clips), on the ground at a spot, turned
 * and sized, playing a clip where asked. The stage places it (`Stage.prop`) and the cut takes it away when it is over
 */

/**
 * What a prop's clip is played with (`PlacedProp.play`): `ClipOptions`, its marks given as a share of the clip or `'hit'`
 * (where the clip's blow lands: its `hit` mark, `ClipDef.marks`)
 *
 * @beta
 */
export interface PropClipOptions extends Omit<ClipOptions, 'marks' | 'loop'> {
	/** Moments of the clip and what happens at each (a share of its length, or `'hit'`) */
	marks?: { at: number | 'hit'; run: () => void }[]
}
